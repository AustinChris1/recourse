import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Wallet } from "ethers";
import { describe, expect, it } from "vitest";
import { canonicalMessage, declaredBadge, recoverPublicKey, signAttestation, uncompressedPublicKey, type Attestation } from "../src/attest/message.js";
import { verifyAttestation, type PullContext } from "../src/attest/verify.js";
import { FileStore, GitHubStore, Ledger, RedisStore } from "../src/ledger/log.js";
import { parsePolicy, parseVouched } from "../src/github/policy.js";
import { BadgeDenylist } from "../src/gatekeeper/denylist.js";
import { extractAccount } from "../src/registry/client.js";

const wallet = Wallet.createRandom();
const OWNER = "3dt3UMPzRASZndjmKpSWgCP2HhmoxZrgs8FDPtZjNHZzj13hhB";
const BADGE = "JyP9TtQC3HCNrTYR3sc2T";
const HEAD = "a".repeat(40);

function attestation(over: Partial<Attestation> = {}): Attestation {
  return { repo: "acme/widgets", pull: 7, head: HEAD, author: "helper-bot", badge: BADGE, network: "testnet", issued: new Date().toISOString(), ...over };
}

const tmp = () => mkdtempSync(join(tmpdir(), "recourse-"));

describe("attestation message", () => {
  it("is deterministic and case-normalised", () => {
    const a = attestation({ repo: "Acme/Widgets", author: "Helper-Bot" });
    expect(canonicalMessage(a)).toContain("repo: acme/widgets");
    expect(canonicalMessage(a)).toContain("author: helper-bot");
  });

  it("recovers the signer's uncompressed public key", async () => {
    const a = attestation();
    const sig = await signAttestation(a, wallet.privateKey);
    expect(recoverPublicKey(a, sig)).toBe(uncompressedPublicKey(wallet.privateKey));
    expect(uncompressedPublicKey(wallet.privateKey)).toMatch(/^04[0-9a-f]{128}$/);
  });

  it("a signature over one PR does not verify for another", async () => {
    const sig = await signAttestation(attestation(), wallet.privateKey);
    expect(recoverPublicKey(attestation({ pull: 8 }), sig)).not.toBe(uncompressedPublicKey(wallet.privateKey));
  });

  it("parses the badge declaration from a PR body", () => {
    expect(declaredBadge(`Fixes #3\n\nrecourse-badge: ${BADGE}\n`)).toBe(BADGE);
    expect(declaredBadge("no badge here")).toBeUndefined();
  });
});

describe("ledger", () => {
  it("chains entries and detects tampering", async () => {
    const dir = tmp();
    const path = join(dir, "ledger.jsonl");
    const l = await Ledger.open(new FileStore(path));
    await l.append("a", { repo: "x/y", pull: 1 });
    await l.append("b", { repo: "x/y", pull: 1, n: 2 });
    expect(l.verify()).toBeNull();
    expect((await Ledger.open(new FileStore(path))).head()).toBe(l.head());
    const lines = readFileSync(path, "utf8").trim().split("\n");
    lines[0] = lines[0]!.replace('"pull":1', '"pull":2');
    writeFileSync(path, lines.join("\n") + "\n");
    await expect(Ledger.open(new FileStore(path))).rejects.toThrow(/chain broken at seq 0/);
  });

  it("stores the log in a GitHub repo file and survives a racing writer", async () => {
    // Fake contents API: a write with a stale sha is refused, like GitHub's 409.
    let file: { text: string; sha: string } | null = null;
    let n = 0;
    const gh = {
      readFile: async () => (file ? { ...file } : null),
      writeFileIfUnchanged: async (_r: string, _p: string, content: string, sha: string | undefined) => {
        if ((file?.sha ?? undefined) !== sha) return false;
        file = { text: content, sha: `s${++n}` };
        return true;
      },
    };
    const a = await Ledger.open(new GitHubStore(gh, "o/trust"));
    const b = await Ledger.open(new GitHubStore(gh, "o/trust"));
    await a.append("x", { n: 1 });
    await b.append("y", { n: 2 });
    const c = await Ledger.open(new GitHubStore(gh, "o/trust"));
    expect(c.all().map((e) => e.type)).toEqual(["x", "y"]);
    expect(c.verify()).toBeNull();
  });

  it("two writers on one store never fork the chain (Redis compare-and-set)", async () => {
    // Fake that mirrors the Lua script: append only when ARGV[1] equals the stored head.
    const list: string[] = [];
    let head: string | null = null;
    const redis = {
      lrange: async () => [...list],
      eval: async (_s: string, _k: string[], args: string[]) => {
        if ((head ?? args[2]) !== args[0]) return 0;
        list.push(args[1]!);
        head = args[3]!;
        return 1;
      },
    };
    const a = await Ledger.open(new RedisStore(redis as never));
    const b = await Ledger.open(new RedisStore(redis as never));
    await a.append("x", { n: 1 });
    await b.append("y", { n: 2 }); // b's view is stale: it must reload and retry
    const c = await Ledger.open(new RedisStore(redis as never));
    expect(c.size()).toBe(2);
    expect(c.verify()).toBeNull();
    expect(c.all().map((e) => e.type)).toEqual(["x", "y"]);
  });
});

describe("policy and Vouch compatibility", () => {
  it("defaults everything", () => {
    const p = parsePolicy(null);
    expect(p.mode).toBe("bypass-only");
    expect(p.triage_fee).toEqual({ amount: "1000000", asset: "CCD", display: "1 CCD" });
    expect(p.refund_on).toEqual(["merged"]);
  });
  it("reads overrides", () => {
    const p = parsePolicy("triage_fee:\n  amount: '2500000'\n  asset: EURR\n  display: 2.5 EURR\ngrace_minutes: 5\n");
    expect(p.triage_fee.asset).toBe("EURR");
    expect(p.grace_minutes).toBe(5);
  });
  it("parses Trustdown handles", () => {
    const { vouched, denounced } = parseVouched("# c\nalice\ngithub:Bob\n-github:spammer reason here\n-gitlab:other\n");
    expect([...vouched]).toEqual(["alice", "bob"]);
    expect([...denounced]).toEqual(["spammer"]);
  });
});

describe("denylist", () => {
  it("round-trips badge and owner", () => {
    const path = join(tmp(), "DENOUNCED.badges");
    const d = new BadgeDenylist(path);
    d.add(BADGE, OWNER, "spam in acme/widgets#7");
    const again = new BadgeDenylist(path);
    expect(again.hasBadge(BADGE)).toBe(true);
    expect(again.hasAccount(OWNER)).toBe(true);
    expect(again.hasAccount("someone-else")).toBe(false);
  });
});

describe("registry helpers", () => {
  it("extracts the account from a CIS-8 registration", () => {
    expect(extractAccount({ concordium_account: OWNER })).toBe(OWNER);
    expect(extractAccount({ registration: { account: OWNER } })).toBe(OWNER);
    expect(extractAccount({ foo: "bar" })).toBeUndefined();
  });
});

describe("verifyAttestation", () => {
  const pr: PullContext = { state: "open", headSha: HEAD, author: "helper-bot", body: `recourse-badge: ${BADGE}` };
  const goodRegistry = {
    checkBadge: async () => ({ token_id: 0, token_address: BADGE, checks: {}, badge_valid: true, issues: [], network: "testnet", on_chain: { owner_account: OWNER, status: "Active" } }),
    ownerOfKey: async (k: { public_key_hex: string }) => (k.public_key_hex === uncompressedPublicKey(wallet.privateKey) ? { account: OWNER, raw: {} } : null),
  };
  const deps = (over = {}) => ({ registry: goodRegistry, getPull: async () => pr, denylist: { hasBadge: () => false, hasAccount: () => false }, ...over });

  it("passes when badge, binding and PR all line up", async () => {
    const a = attestation();
    const v = await verifyAttestation(a, await signAttestation(a, wallet.privateKey), "eip155:1", "testnet", deps());
    expect(v.checks.filter((c) => !c.pass)).toEqual([]);
    expect(v.pass).toBe(true);
    expect(v.ownerAccount).toBe(OWNER);
  });

  it("fails when the key is not bound to the badge owner", async () => {
    const a = attestation();
    const other = Wallet.createRandom();
    const v = await verifyAttestation(a, await signAttestation(a, other.privateKey), "eip155:1", "testnet", deps());
    expect(v.pass).toBe(false);
    expect(v.checks.find((c) => c.id === "key_bound")?.pass).toBe(false);
  });

  it("fails on a stale head commit and on a denounced badge", async () => {
    const a = attestation({ head: "b".repeat(40) });
    const v = await verifyAttestation(a, await signAttestation(a, wallet.privateKey), "eip155:1", "testnet", deps({ denylist: { hasBadge: () => true, hasAccount: () => false } }));
    expect(v.checks.find((c) => c.id === "head_matches")?.pass).toBe(false);
    expect(v.checks.find((c) => c.id === "not_denounced_badge")?.pass).toBe(false);
  });

  it("fails an old attestation", async () => {
    const a = attestation({ issued: new Date(Date.now() - 3_600_000).toISOString() });
    const v = await verifyAttestation(a, await signAttestation(a, wallet.privateKey), "eip155:1", "testnet", deps());
    expect(v.checks.find((c) => c.id === "fresh")?.pass).toBe(false);
  });
});
