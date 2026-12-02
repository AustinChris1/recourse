import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Wallet } from "ethers";
import { describe, expect, it, vi } from "vitest";
import { signAttestation, uncompressedPublicKey, type Attestation } from "../src/attest/message.js";
import { BadgeDenylist } from "../src/gatekeeper/denylist.js";
import { Gatekeeper } from "../src/gatekeeper/engine.js";
import { parsePolicy } from "../src/github/policy.js";
import { FileStore, Ledger } from "../src/ledger/log.js";

const agentKey = Wallet.createRandom();
const OWNER = "3dt3UMPzRASZndjmKpSWgCP2HhmoxZrgs8FDPtZjNHZzj13hhB";
const PAYER = "4FmiTW2L4RvCsSVTjFAavYvrgnPLGNj43eiwPYmbhNqtAcMbWW";
const BADGE = "Mf22soLh1NuZYFgBK8iSs";
const REPO = "acme/widgets";
const HEAD = "c".repeat(40);

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), "recourse-engine-"));
  const pr = { state: "open" as "open" | "closed", headSha: HEAD, author: "helper-bot", authorType: "User", body: `recourse-badge: ${BADGE}`, merged: false, labels: [] as string[], createdAt: new Date().toISOString() };
  const calls: string[] = [];
  const files = new Map<string, string>();
  const gh = {
    getPull: vi.fn(async () => ({ ...pr })),
    policy: vi.fn(async () => parsePolicy(null)),
    vouchState: vi.fn(async () => "unknown" as const),
    hasWriteAccess: vi.fn(async () => false),
    upsertStatus: vi.fn(async (_r: string, _p: number, body: string) => void calls.push(`comment:${body.split("\n")[0]}`)),
    setLabels: vi.fn(async (_r: string, _p: number, add: string[]) => void calls.push(`labels:${add.join(",")}`)),
    closePull: vi.fn(async () => void calls.push("close")),
    bypassAdd: vi.fn(async (_r: string, login: string) => (calls.push(`bypass+:${login}`), { ok: true, status: 204 })),
    bypassRemove: vi.fn(async (_r: string, login: string) => (calls.push(`bypass-:${login}`), { ok: true, status: 204 })),
    bypassList: vi.fn(async (): Promise<string[]> => []),
    appendLine: vi.fn(async (_r: string, path: string, line: string) => void files.set(path, `${files.get(path) ?? ""}${line}\n`)),
    readFile: vi.fn(async (_r: string, path: string) => (files.has(path) ? { text: files.get(path)!, sha: "x" } : null)),
  };
  const registry = {
    checkBadge: vi.fn(async () => ({ token_id: 1, token_address: BADGE, checks: {}, badge_valid: true, issues: [], network: "testnet", on_chain: { owner_account: OWNER, status: "Active" } })),
    ownerOfKey: vi.fn(async (k: { public_key_hex: string }) => (k.public_key_hex === uncompressedPublicKey(agentKey.privateKey) ? { account: OWNER, raw: {} } : null)),
    build: vi.fn(async () => ({ network: "testnet", contract_address: { index: 12802, subindex: 0 }, receive_name: "CIS-8004.setMetadata", parameter_hex: "00", suggested_energy: 30000, sender: "M" })),
  };
  const payments = {
    paymentRequired: vi.fn(async () => ({ header: "REQUIRED", body: { x402Version: 2, resource: { url: "u" }, accepts: [] } })),
    settle: vi.fn(async () => ({ ok: true as const, header: "RESPONSE", payload: {} as never, settlement: { success: true, transaction: "f".repeat(64), network: "ccd:x" as const, payer: PAYER } })),
  };
  const transfer = vi.fn(async () => ({ hash: "e".repeat(64), url: "https://ccdexplorer.io/testnet/transaction/eee", success: true }));
  const submitBuild = vi.fn(async () => ({ hash: "d".repeat(64), url: "u", success: true }));
  const signer = (b: string) => ({ base58: b, address: {} as never, signer: {} as never });
  const ledger = await Ledger.open(new FileStore(join(dir, "ledger.jsonl")));
  const engine = new Gatekeeper({
    gh: gh as never,
    registry: registry as never,
    payments: payments as never,
    ledger,
    denylist: new BadgeDenylist(join(dir, "DENOUNCED.badges")),
    maintainer: signer("MAINTAINER") as never,
    sponsor: signer("SPONSOR") as never,
    transfer: transfer as never,
    submitBuild: submitBuild as never,
    trustRepo: "acme/recourse-trust",
    gatekeeperTokenId: "1590",
    publicUrl: "https://recourse.example",
  });
  return { engine, gh, registry, payments, transfer, submitBuild, ledger, pr, calls, files };
}

async function request(key = agentKey) {
  const a: Attestation = { repo: REPO, pull: 7, head: HEAD, author: "helper-bot", badge: BADGE, network: "testnet", issued: new Date().toISOString() };
  return { attestation: a, signature: await signAttestation(a, key.privateKey) };
}

describe("Gatekeeper", () => {
  it("gates an unknown author and skips collaborators", async () => {
    const t = await setup();
    expect(await t.engine.onOpened(REPO, 7)).toBe("gated");
    expect(t.calls).toContain("labels:recourse:pending");
    expect(await t.engine.onOpened(REPO, 7)).toBe("already");
    const t2 = await setup();
    t2.gh.hasWriteAccess.mockResolvedValue(true);
    expect(await t2.engine.onOpened(REPO, 7)).toBe("skipped");
  });

  it("rejects a key that is not bound to the badge owner, without asking for payment", async () => {
    const t = await setup();
    const res = await t.engine.attest(await request(Wallet.createRandom()), undefined);
    expect(res.status).toBe(403);
    expect(t.payments.paymentRequired).not.toHaveBeenCalled();
    expect(t.ledger.all().at(-1)?.type).toBe("attest.rejected");
  });

  it("asks for payment (402), then settles, adds to the bypass list and records evidence", async () => {
    const t = await setup();
    const req = await request();
    const first = await t.engine.attest(req, undefined);
    expect(first.status).toBe(402);
    expect(first.headers?.["PAYMENT-REQUIRED"]).toBe("REQUIRED");
    const second = await t.engine.attest(req, "PAYMENT");
    expect(second.status).toBe(200);
    expect(t.calls).toContain("bypass+:helper-bot");
    expect(t.calls).toContain("labels:recourse:accountable");
    const ev = t.engine.evidence(REPO, 7);
    expect(ev.subject?.ownerAccount).toBe(OWNER);
    expect(ev.chain.intact).toBe(true);
    expect((await t.engine.attest(req, "PAYMENT")).body).toMatchObject({ status: "already-accountable" });
  });

  it("refunds the payer when the PR is merged", async () => {
    const t = await setup();
    const req = await request();
    await t.engine.attest(req, "PAYMENT");
    t.gh.getPull.mockResolvedValue({ ...t.pr, state: "closed", merged: true });
    expect(await t.engine.onClosed(REPO, 7)).toBe("refunded");
    expect(t.transfer).toHaveBeenCalledWith(expect.objectContaining({ base58: "MAINTAINER" }), PAYER, "1000000", "CCD", expect.objectContaining({ base58: "SPONSOR" }));
    expect(await t.engine.onClosed(REPO, 7)).toBe("noop");
  });

  it("forfeits, removes from the bypass list and denounces across repos on spam", async () => {
    const t = await setup();
    await t.engine.attest(await request(), "PAYMENT");
    t.gh.getPull.mockResolvedValue({ ...t.pr, labels: ["recourse:spam"] });
    expect(await t.engine.onLabeled(REPO, 7, "recourse:spam")).toBe("forfeited");
    expect(t.calls).toContain("bypass-:helper-bot");
    expect(t.calls).toContain("close");
    expect(t.files.get("VOUCHED.td")).toContain("-github:helper-bot");
    expect(t.files.get("DENOUNCED.badges")).toContain(`${BADGE} ${OWNER}`);
    expect(t.transfer).not.toHaveBeenCalled();

    // The same badge attesting a different PR is now refused before any payment.
    t.gh.getPull.mockResolvedValue({ ...t.pr, labels: [] });
    const a: Attestation = { repo: "other/project", pull: 3, head: HEAD, author: "helper-bot", badge: BADGE, network: "testnet", issued: new Date().toISOString() };
    const res = await t.engine.attest({ attestation: a, signature: await signAttestation(a, agentKey.privateKey) }, undefined);
    expect(res.status).toBe(403);
    expect((res.body as { checks: Array<{ id: string; pass: boolean }> }).checks.find((c) => c.id === "not_denounced_badge")?.pass).toBe(false);
    expect(t.payments.paymentRequired).not.toHaveBeenCalled();
  });

  it("a denounced author is closed on sight in a gate-mode repo sharing the trust list", async () => {
    const t = await setup();
    t.gh.policy.mockResolvedValue(parsePolicy("mode: gate"));
    t.files.set("VOUCHED.td", "-github:helper-bot recourse: spam in other/repo#1\n");
    expect(await t.engine.onOpened(REPO, 7)).toBe("closed-denounced");
    expect(t.calls).toContain("close");
  });

  it("the default bypass-only mode never closes a pull request", async () => {
    const t = await setup();
    t.files.set("VOUCHED.td", "-github:helper-bot recourse: spam\n");
    await t.engine.onOpened(REPO, 7);
    expect(t.calls).not.toContain("close");
  });

  it("refuses before payment when the bypass list is full or unreadable", async () => {
    const t = await setup();
    t.gh.bypassList.mockResolvedValue(Array.from({ length: 100 }, (_, i) => `user${i}`));
    const full = await t.engine.attest(await request(), undefined);
    expect(full.status).toBe(409);
    t.gh.bypassList.mockRejectedValue(Object.assign(new Error("Forbidden"), { status: 403 }));
    const denied = await t.engine.attest(await request(), "PAYMENT");
    expect(denied.status).toBe(503);
    expect(t.payments.paymentRequired).not.toHaveBeenCalled();
    expect(t.payments.settle).not.toHaveBeenCalled();
  });

  it("refunds at once when GitHub refuses the bypass list after payment", async () => {
    const t = await setup();
    t.gh.bypassAdd.mockResolvedValue({ ok: false, status: 422 });
    const res = await t.engine.attest(await request(), "PAYMENT");
    expect(res.status).toBe(502);
    expect(t.transfer).toHaveBeenCalledWith(expect.anything(), PAYER, "1000000", "CCD", expect.anything());
    expect(t.engine.state(REPO, 7).accepted).toBeUndefined();
    expect(t.ledger.all().map((e) => e.type)).toEqual(expect.arrayContaining(["attest.unadmitted", "fee.returned"]));
  });

  it("a failed merge refund is retried on the next close event", async () => {
    const t = await setup();
    await t.engine.attest(await request(), "PAYMENT");
    t.gh.getPull.mockResolvedValue({ ...t.pr, state: "closed", merged: true });
    t.transfer.mockRejectedValueOnce(new Error("node unavailable"));
    expect(await t.engine.onClosed(REPO, 7)).toBe("refund-failed");
    expect(t.ledger.all().map((e) => e.type)).toContain("fee.refund_failed");
    expect(await t.engine.onClosed(REPO, 7)).toBe("refunded");
    expect(await t.engine.onClosed(REPO, 7)).toBe("noop");
  });

  it("binds payment to the badge owner", async () => {
    const t = await setup();
    await t.engine.attest(await request(), "PAYMENT");
    expect(t.payments.settle).toHaveBeenCalledWith(expect.anything(), "PAYMENT", [OWNER]);
  });

  it("lets only one of two overlapping payments settle", async () => {
    const t = await setup();
    let release!: () => void;
    t.payments.settle.mockImplementationOnce(async () => {
      await new Promise<void>((r) => (release = r));
      return { ok: true as const, header: "RESPONSE", payload: {} as never, settlement: { success: true, transaction: "f".repeat(64), network: "ccd:x" as const, payer: PAYER } };
    });
    const first = t.engine.attest(await request(), "PAYMENT");
    await new Promise((r) => setTimeout(r, 30));
    const second = await t.engine.attest(await request(), "PAYMENT");
    expect(second.status).toBe(409);
    release();
    expect((await first).status).toBe(200);
    expect(t.payments.settle).toHaveBeenCalledTimes(1);
  });

  it("ignores a spam label event when the PR does not carry the label", async () => {
    const t = await setup();
    await t.engine.attest(await request(), "PAYMENT");
    expect(await t.engine.onLabeled(REPO, 7, "recourse:spam")).toBe("noop");
    expect(t.calls).not.toContain("close");
  });

  it("retries a failed fee return and a failed bypass removal on the next sweep", async () => {
    const t = await setup();
    t.gh.bypassAdd.mockResolvedValue({ ok: false, status: 422 });
    t.transfer.mockRejectedValueOnce(new Error("node down"));
    await t.engine.attest(await request(), "PAYMENT");
    expect(t.ledger.all().map((e) => e.type)).toContain("fee.return_failed");
    expect(await t.engine.retryPending(REPO)).toEqual(["return 7: ok"]);
    expect(await t.engine.retryPending(REPO)).toEqual([]);

    const u = await setup();
    await u.engine.attest(await request(), "PAYMENT");
    u.gh.getPull.mockResolvedValue({ ...u.pr, labels: ["recourse:spam"] });
    u.gh.bypassRemove.mockResolvedValueOnce({ ok: false, status: 502 });
    await u.engine.onLabeled(REPO, 7, "recourse:spam");
    expect(await u.engine.retryPending(REPO)).toEqual(["remove helper-bot: ok"]);
    expect(await u.engine.retryPending(REPO)).toEqual([]);
  });

  it("anchors the ledger head in CIS-8004 metadata", async () => {
    const t = await setup();
    await t.engine.onOpened(REPO, 7);
    const head = t.ledger.head();
    const r = await t.engine.anchor();
    expect(t.registry.build).toHaveBeenCalledWith("build_set_metadata", expect.objectContaining({ key: "recourse.logHead", value_hex: Buffer.from(head, "utf8").toString("hex"), token_id: "1590" }));
    expect(r?.head).toBe(head);
    expect(t.ledger.all().at(-1)?.type).toBe("ledger.anchored");
  });
});
