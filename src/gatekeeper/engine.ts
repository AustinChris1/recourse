import { randomUUID } from "node:crypto";
import { canonicalMessage, type Attestation } from "../attest/message.js";
import { verifyAttestation, type Check } from "../attest/verify.js";
import { config, explorerAccount, explorerTx } from "../config.js";
import type { GitHub } from "../github/app.js";
import type { Policy } from "../github/policy.js";
import type { Ledger, LedgerEntry } from "../ledger/log.js";
import type { RegistryClient } from "../registry/client.js";
import type { CcdSigner, TxOutcome } from "../chain/concordium.js";
import type { BadgeDenylist } from "./denylist.js";
import type { Fee, TriagePayments } from "./x402.js";
import * as render from "./render.js";

type GitHubLike = Pick<
  GitHub,
  | "getPull"
  | "policy"
  | "vouchState"
  | "hasWriteAccess"
  | "upsertStatus"
  | "setLabels"
  | "closePull"
  | "bypassAdd"
  | "bypassRemove"
  | "bypassList"
  | "appendLine"
  | "readFile"
>;

export interface EngineDeps {
  gh: GitHubLike;
  registry: Pick<RegistryClient, "checkBadge" | "ownerOfKey" | "build">;
  payments: Pick<TriagePayments, "paymentRequired" | "settle">;
  ledger: Ledger;
  denylist: BadgeDenylist;
  maintainer: CcdSigner;
  sponsor: CcdSigner;
  transfer: (from: CcdSigner, to: string, amount: string, asset: string, sponsor?: CcdSigner) => Promise<TxOutcome>;
  submitBuild: (build: Awaited<ReturnType<RegistryClient["build"]>>, from: CcdSigner, sponsor?: CcdSigner) => Promise<TxOutcome>;
  trustRepo?: string;
  gatekeeperBadge?: string;
  gatekeeperTokenId?: string;
  publicUrl: string;
}

export interface AttestRequest {
  attestation: Attestation;
  signature: string;
}

export interface HttpResult {
  status: number;
  headers?: Record<string, string>;
  body: unknown;
}

export interface PullState {
  gated?: LedgerEntry;
  accepted?: LedgerEntry<AcceptedData>;
  refunded?: LedgerEntry;
  forfeited?: LedgerEntry;
  expired?: LedgerEntry;
}

export interface AcceptedData extends Record<string, unknown> {
  repo: string;
  pull: number;
  login: string;
  badge: string;
  owner: string;
  payer: string;
  amount: string;
  asset: string;
  paymentTx: string;
  message: string;
  signature: string;
  externalKey: unknown;
  checks: Check[];
  bypass: { ok: boolean; status: number };
}

const BYPASS_CAP = 100;
const CLAIM_TTL_MS = 10 * 60_000;
const DEFAULT_EXEMPT = ["dependabot[bot]", "renovate[bot]", "github-actions[bot]"];

export class Gatekeeper {
  constructor(private readonly d: EngineDeps) {}

  state(repo: string, pull: number): PullState {
    const s: PullState = {};
    for (const e of this.d.ledger.forPull(repo, pull)) {
      if (e.type === "pull.gated") s.gated = e;
      if (e.type === "attest.accepted") s.accepted = e as LedgerEntry<AcceptedData>;
      // A refund only counts once it succeeded on-chain; failures stay retryable.
      if (e.type === "fee.refunded" && (e.data as { success?: boolean }).success !== false) s.refunded = e;
      if (e.type === "fee.forfeited") s.forfeited = e;
      if (e.type === "pull.expired") s.expired = e;
    }
    return s;
  }

  private evidenceUrl(repo: string, pull: number) {
    return `${this.d.publicUrl}/v1/evidence/${repo}/${pull}`;
  }

  private fee(policy: Policy): Fee {
    return { amount: policy.triage_fee.amount, asset: policy.triage_fee.asset };
  }

  /** Decides whether a newly opened PR needs an accountable agent behind it. */
  async onOpened(repo: string, pull: number): Promise<"skipped" | "gated" | "closed-denounced" | "already"> {
    const s = this.state(repo, pull);
    if (s.gated || s.accepted) return "already";
    const pr = await this.d.gh.getPull(repo, pull);
    if (!pr || pr.state !== "open") return "skipped";
    const policy = await this.d.gh.policy(repo);
    const login = pr.author;
    const exempt = [...DEFAULT_EXEMPT, ...policy.exempt].map((x) => x.toLowerCase());
    if (exempt.includes(login.toLowerCase())) return "skipped";
    if (await this.d.gh.hasWriteAccess(repo, login)) return "skipped";

    const vouch = await this.d.gh.vouchState(repo, login);
    const trustVouch = this.d.trustRepo ? await this.trustVouch(login) : "unknown";
    if (vouch === "denounced" || trustVouch === "denounced") {
      await this.d.ledger.append("pull.denounced_author", { repo, pull, login });
      await this.d.gh.upsertStatus(repo, pull, render.denouncedAuthorComment(login));
      if (policy.mode === "gate") await this.d.gh.closePull(repo, pull);
      return "closed-denounced";
    }
    if (vouch === "vouched") return "skipped";

    const deadline = new Date(Date.parse(pr.createdAt) + policy.grace_minutes * 60_000);
    await this.d.ledger.append("pull.gated", { repo, pull, login, head: pr.headSha, deadline: deadline.toISOString(), mode: policy.mode });
    await this.d.gh.setLabels(repo, pull, [policy.labels.pending]);
    await this.d.gh.upsertStatus(
      repo,
      pull,
      render.gatedComment({ policy, publicUrl: this.d.publicUrl, deadline, gatekeeperBadge: this.d.gatekeeperBadge }),
    );
    return "gated";
  }

  private async trustVouch(login: string): Promise<"denounced" | "unknown"> {
    const f = await this.d.gh.readFile(this.d.trustRepo!, "VOUCHED.td");
    const denounced = (f?.text ?? "").split(/\r?\n/).some((l) => l.trim().toLowerCase().split(/\s+/)[0] === `-github:${login.toLowerCase()}`);
    return denounced ? "denounced" : "unknown";
  }

  /** POST /v1/attest. Free checks first; payment is requested only when they all pass. */
  async attest(req: AttestRequest, paymentHeader: string | undefined): Promise<HttpResult> {
    const a = req.attestation;
    if (!a?.repo || !a.pull || !a.badge || !req.signature) {
      return { status: 400, body: { error: "expected { attestation: {repo, pull, head, author, badge, network, issued}, signature }" } };
    }
    const repo = a.repo;
    const existing = this.state(repo, a.pull).accepted;
    if (existing) {
      return { status: 200, body: { status: "already-accountable", paymentTx: existing.data.paymentTx, evidence: this.evidenceUrl(repo, a.pull) } };
    }
    const policy = await this.d.gh.policy(repo);
    const verdict = await verifyAttestation(a, req.signature, policy.eth_namespace, config.network, {
      registry: this.d.registry,
      getPull: (r, p) => this.d.gh.getPull(r, p),
      denylist: this.d.denylist,
    });

    if (!verdict.pass) {
      await this.d.ledger.append("attest.rejected", { repo, pull: a.pull, badge: a.badge, checks: verdict.checks });
      // Gated PRs only, so junk attestations can't overwrite an accepted PR's status.
      if (this.state(repo, a.pull).gated) {
        await this.d.gh.upsertStatus(repo, a.pull, render.rejectedComment(verdict.checks, a.badge)).catch(() => undefined);
      }
      return { status: 403, body: { status: "rejected", checks: verdict.checks } };
    }

    // Never take a fee we cannot honour: the bypass list must be reachable and have room first.
    const room = await this.bypassRoom(repo, a.author);
    if (!room.ok) return { status: room.status, body: { status: room.code, reason: room.reason, checks: verdict.checks } };

    const fee = this.fee(policy);
    const resourceUrl = `${this.d.publicUrl}/v1/attest?pr=${encodeURIComponent(`${repo}#${a.pull}`)}`;
    const description = `Recourse triage fee for ${repo}#${a.pull}`;
    if (!paymentHeader) {
      const pr = await this.d.payments.paymentRequired(fee, resourceUrl, description);
      return { status: 402, headers: { "PAYMENT-REQUIRED": pr.header }, body: { status: "payment-required", checks: verdict.checks, ...pr.body } };
    }

    // One settlement per PR at a time; the ledger's compare-and-set append decides who goes first.
    const claim = await this.claim("pay", repo, a.pull);
    if (!claim) return { status: 409, body: { status: "payment-in-progress", reason: "another payment for this pull request is being settled; nothing was charged" } };
    try {
      if (this.state(repo, a.pull).accepted) {
        return { status: 200, body: { status: "already-accountable", evidence: this.evidenceUrl(repo, a.pull) } };
      }
      // The payment must come from the badge owner, so a captured payment cannot admit another agent.
      const paid = await this.d.payments.settle(fee, paymentHeader, [verdict.ownerAccount!]);
      if (!paid.ok) {
        const pr = await this.d.payments.paymentRequired(fee, resourceUrl, description, paid.reason);
        return { status: 402, headers: { "PAYMENT-REQUIRED": pr.header }, body: { status: "payment-failed", reason: paid.reason, ...pr.body } };
      }
      const payer = paid.settlement.payer ?? "";

      const bypass = await this.d.gh.bypassAdd(repo, a.author);
      if (!bypass.ok) {
        // Paid but not admitted: return the fee now; a failed return is retried by sweeps.
        await this.d.ledger.append("attest.unadmitted", {
          repo, pull: a.pull, login: a.author, badge: a.badge, payer, amount: fee.amount, asset: fee.asset,
          paymentTx: paid.settlement.transaction, bypassStatus: bypass.status, bypassMessage: bypass.message,
        });
        const ret = await this.returnFee(repo, a.pull, paid.settlement.transaction, payer, fee.amount, fee.asset);
        return {
          status: 502,
          headers: { "PAYMENT-RESPONSE": paid.header },
          body: { status: "not-admitted", reason: `GitHub refused the bypass list update (HTTP ${bypass.status})`, paymentTx: paid.settlement.transaction, returnTx: ret.hash, returned: ret.success },
        };
      }
      const data: AcceptedData = {
        repo,
        pull: a.pull,
        login: a.author,
        badge: a.badge,
        owner: verdict.ownerAccount!,
        payer,
        amount: fee.amount,
        asset: fee.asset,
        paymentTx: paid.settlement.transaction,
        message: canonicalMessage(a),
        signature: req.signature,
        externalKey: verdict.externalKey,
        checks: verdict.checks,
        bypass: { ok: bypass.ok, status: bypass.status },
      };
      await this.d.ledger.append("attest.accepted", data);
      await this.d.gh.setLabels(repo, a.pull, [policy.labels.accountable], [policy.labels.pending]);
      await this.d.gh.upsertStatus(
        repo,
        a.pull,
        render.acceptedComment({ checks: verdict.checks, badge: a.badge, owner: data.owner, fee: policy.triage_fee.display, paymentUrl: explorerTx(data.paymentTx), bypass, evidenceUrl: this.evidenceUrl(repo, a.pull) }),
      );
      return {
        status: 200,
        headers: { "PAYMENT-RESPONSE": paid.header },
        body: { status: "accountable", paymentTx: data.paymentTx, paymentUrl: explorerTx(data.paymentTx), bypassList: bypass, evidence: this.evidenceUrl(repo, a.pull) },
      };
    } finally {
      await this.release("pay", repo, a.pull, claim);
    }
  }

  /** Merge refunds the fee; a spam label forfeits it and denounces the agent. */
  async onClosed(repo: string, pull: number): Promise<string> {
    const s = this.state(repo, pull);
    const pr = await this.d.gh.getPull(repo, pull);
    if (!pr || !s.accepted || s.refunded || s.forfeited) return "noop";
    const policy = await this.d.gh.policy(repo);
    if (pr.labels.includes(policy.labels.spam)) return this.forfeit(repo, pull, policy, "closed as spam");
    const refund = (pr.merged && policy.refund_on.includes("merged")) || (!pr.merged && policy.refund_on.includes("closed"));
    if (!refund) {
      if (!this.d.ledger.forPull(repo, pull).some((e) => e.type === "fee.kept")) await this.d.ledger.append("fee.kept", { repo, pull, reason: pr.merged ? "merged" : "closed" });
      return "kept";
    }
    const claim = await this.claim("refund", repo, pull);
    if (!claim) return "refund-in-progress";
    try {
      if (this.state(repo, pull).refunded) return "noop";
      const a = s.accepted.data;
      const tx = await this.safeTransfer(a.payer, a.amount, a.asset);
      if (!tx.success) {
        await this.d.ledger.append("fee.refund_failed", { repo, pull, to: a.payer, amount: a.amount, asset: a.asset, tx: tx.hash, error: tx.error });
        return "refund-failed";
      }
      await this.d.ledger.append("fee.refunded", { repo, pull, to: a.payer, amount: a.amount, asset: a.asset, tx: tx.hash, success: true });
      await this.d.gh.upsertStatus(repo, pull, render.refundedComment(policy.triage_fee.display, tx.url));
      return "refunded";
    } finally {
      await this.release("refund", repo, pull, claim);
    }
  }

  /** Returns a fee taken for a PR that GitHub then refused to admit; keyed by the payment transaction. */
  private async returnFee(repo: string, pull: number, forTx: string, to: string, amount: string, asset: string) {
    const ret = await this.safeTransfer(to, amount, asset);
    await this.d.ledger.append(ret.success ? "fee.returned" : "fee.return_failed", { repo, pull, forTx, to, amount, asset, tx: ret.hash, error: ret.error });
    return ret;
  }

  /** Sweep-time retries: fee returns and bypass-list removals that failed earlier. */
  async retryPending(repo: string): Promise<string[]> {
    const done: string[] = [];
    const mine = () => this.d.ledger.all().filter((e) => (e.data as { repo?: string }).repo?.toLowerCase() === repo.toLowerCase());
    const returned = (tx: string) => mine().some((e) => e.type === "fee.returned" && (e.data as { forTx?: string }).forTx === tx);
    for (const u of mine().filter((e) => e.type === "attest.unadmitted")) {
      const d = u.data as { pull: number; paymentTx: string; payer: string; amount: string; asset: string };
      if (returned(d.paymentTx)) continue;
      const claim = await this.claim("refund", repo, d.pull);
      if (!claim) continue;
      try {
        if (returned(d.paymentTx)) continue;
        const r = await this.returnFee(repo, d.pull, d.paymentTx, d.payer, d.amount, d.asset);
        done.push(`return ${d.pull}: ${r.success ? "ok" : "failed"}`);
      } finally {
        await this.release("refund", repo, d.pull, claim);
      }
    }
    for (const den of mine().filter((e) => e.type === "agent.denounced" && (e.data as { bypassRemoved?: boolean }).bypassRemoved === false)) {
      const d = den.data as { pull: number; login: string };
      if (mine().some((e) => e.type === "bypass.removed" && (e.data as { login?: string }).login === d.login && e.seq > den.seq)) continue;
      const r = await this.d.gh.bypassRemove(repo, d.login);
      if (r.ok) await this.d.ledger.append("bypass.removed", { repo, pull: d.pull, login: d.login });
      done.push(`remove ${d.login}: ${r.ok ? "ok" : `HTTP ${r.status}`}`);
    }
    return done;
  }

  private async claim(kind: "pay" | "refund", repo: string, pull: number): Promise<string | null> {
    const nonce = randomUUID();
    await this.d.ledger.append(`${kind}.start`, { repo, pull, nonce });
    const entries = this.d.ledger.forPull(repo, pull);
    const ended = new Set(entries.filter((e) => e.type === `${kind}.end`).map((e) => (e.data as { nonce: string }).nonce));
    const cutoff = Date.now() - CLAIM_TTL_MS;
    const open = entries.filter((e) => e.type === `${kind}.start` && Date.parse(e.ts) > cutoff && !ended.has((e.data as { nonce: string }).nonce));
    if ((open[0]?.data as { nonce?: string } | undefined)?.nonce === nonce) return nonce;
    await this.release(kind, repo, pull, nonce);
    return null;
  }

  private async release(kind: "pay" | "refund", repo: string, pull: number, nonce: string): Promise<void> {
    await this.d.ledger.append(`${kind}.end`, { repo, pull, nonce });
  }

  private async safeTransfer(to: string, amount: string, asset: string): Promise<{ hash: string; url: string; success: boolean; error?: string }> {
    try {
      return await this.d.transfer(this.d.maintainer, to, amount, asset, this.d.sponsor);
    } catch (err) {
      return { hash: "", url: "", success: false, error: (err as Error).message };
    }
  }

  private async bypassRoom(repo: string, login: string): Promise<{ ok: true } | { ok: false; status: number; code: string; reason: string }> {
    let list: string[];
    try {
      list = await this.d.gh.bypassList(repo);
    } catch (err) {
      const status = (err as { status?: number }).status;
      return { ok: false, status: 503, code: "gate-unavailable", reason: `cannot read this repo's bypass list (HTTP ${status ?? "?"}); nothing was charged` };
    }
    if (list.some((u) => u.toLowerCase() === login.toLowerCase())) return { ok: true };
    if (list.length >= BYPASS_CAP) return { ok: false, status: 409, code: "bypass-list-full", reason: `this repo's bypass list is full (${BYPASS_CAP} users); nothing was charged` };
    return { ok: true };
  }

  async onLabeled(repo: string, pull: number, label: string): Promise<string> {
    const policy = await this.d.gh.policy(repo);
    if (label !== policy.labels.spam) return "noop";
    const s = this.state(repo, pull);
    if (!s.accepted || s.forfeited || s.refunded) return "noop";
    // Trust the PR, not the event: the label must really be on it.
    const pr = await this.d.gh.getPull(repo, pull);
    if (!pr?.labels.includes(policy.labels.spam)) return "noop";
    const result = await this.forfeit(repo, pull, policy, "labelled spam");
    if (pr.state === "open") await this.d.gh.closePull(repo, pull);
    return result;
  }

  private async forfeit(repo: string, pull: number, policy: Policy, reason: string): Promise<string> {
    const a = this.state(repo, pull).accepted!.data;
    const removed = await this.d.gh.bypassRemove(repo, a.login);
    const why = `spam in ${repo}#${pull}`;
    const badgeLine = this.d.denylist.add(a.badge, a.owner, why);
    if (this.d.trustRepo) {
      await this.d.gh.appendLine(this.d.trustRepo, "VOUCHED.td", `-github:${a.login} recourse: ${why}`, `recourse: denounce ${a.login}`);
      await this.d.gh.appendLine(this.d.trustRepo, "DENOUNCED.badges", badgeLine, `recourse: denounce badge ${a.badge}`);
    }
    await this.d.ledger.append("fee.forfeited", { repo, pull, amount: a.amount, asset: a.asset, reason });
    await this.d.ledger.append("agent.denounced", { repo, pull, login: a.login, badge: a.badge, owner: a.owner, bypassRemoved: removed.ok, trustRepo: this.d.trustRepo });
    await this.d.gh.upsertStatus(
      repo,
      pull,
      render.forfeitedComment({ fee: policy.triage_fee.display, badge: a.badge, login: a.login, evidenceUrl: this.evidenceUrl(repo, pull), trustRepo: this.d.trustRepo }),
    );
    return "forfeited";
  }

  /** Poll-mode housekeeping: closes gated PRs whose grace period ran out. */
  async expireIfDue(repo: string, pull: number): Promise<boolean> {
    const s = this.state(repo, pull);
    if (!s.gated || s.accepted || s.expired) return false;
    if ((s.gated.data as { mode?: string }).mode !== "gate") return false;
    if (Date.now() < Date.parse((s.gated.data as { deadline: string }).deadline)) return false;
    const pr = await this.d.gh.getPull(repo, pull);
    if (!pr || pr.state !== "open") return false;
    await this.d.ledger.append("pull.expired", { repo, pull, login: pr.author });
    await this.d.gh.upsertStatus(repo, pull, render.expiredComment());
    await this.d.gh.closePull(repo, pull);
    return true;
  }

  /** Pins the ledger head in the gatekeeper agent's CIS-8004 metadata. */
  async anchor(): Promise<{ head: string; seq: number; tx: TxOutcome } | null> {
    if (!this.d.gatekeeperTokenId) throw new Error("GATEKEEPER_TOKEN_ID is not set");
    if (this.d.ledger.size() === 0) return null;
    const head = this.d.ledger.head();
    const seq = this.d.ledger.size() - 1;
    const build = await this.d.registry.build("build_set_metadata", {
      token_id: this.d.gatekeeperTokenId,
      key: "recourse.logHead",
      // The registry rejects non-UTF-8 values (-7208), so the head is stored as its hex text.
      value_hex: Buffer.from(head, "utf8").toString("hex"),
      sender: this.d.maintainer.base58,
    });
    const tx = await this.d.submitBuild(build, this.d.maintainer, this.d.sponsor);
    await this.d.ledger.append("ledger.anchored", { head, seq, tx: tx.hash, success: tx.success });
    return { head, seq, tx };
  }

  evidence(repo: string, pull: number) {
    const entries = this.d.ledger.forPull(repo, pull);
    const accepted = entries.find((e) => e.type === "attest.accepted") as LedgerEntry<AcceptedData> | undefined;
    const lastSeq = entries.at(-1)?.seq ?? -1;
    const anchors = this.d.ledger.all().filter((e) => e.type === "ledger.anchored" && (e.data as { seq: number }).seq >= lastSeq);
    return {
      kind: "recourse.evidence.v1",
      network: config.network,
      generatedAt: new Date().toISOString(),
      pullRequest: `https://github.com/${repo}/pull/${pull}`,
      subject: accepted
        ? {
            githubLogin: accepted.data.login,
            badge: accepted.data.badge,
            badgeCheck: `https://agent-registry-mcp.concordium.com/v1/check-badge/${accepted.data.badge}`,
            ownerAccount: accepted.data.owner,
            ownerAccountExplorer: explorerAccount(accepted.data.owner),
            externalKey: accepted.data.externalKey,
            signedMessage: accepted.data.message,
            signature: accepted.data.signature,
            paymentTx: explorerTx(accepted.data.paymentTx),
          }
        : null,
      entries,
      chain: {
        ledgerHead: this.d.ledger.head(),
        ledgerSize: this.d.ledger.size(),
        intact: this.d.ledger.verify() === null,
        anchors: anchors.map((a) => ({ ...(a.data as Record<string, unknown>), url: explorerTx((a.data as { tx: string }).tx) })),
        howToVerify:
          "Recompute each entry hash as sha256 of canonical JSON {seq,ts,type,data,prev}; each prev must equal the previous hash. Compare an anchored head with CIS-8004 metadata key recourse.logHead on the gatekeeper agent.",
      },
      disclosure:
        "This pack ends at the Concordium account, the badge, the bound key and the payment. Recourse cannot name the person. Concordium identity disclosure happens only through a lawful, multi-party process (court orders to the Privacy Guardians and the identity provider).",
    };
  }
}
