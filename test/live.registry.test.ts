import { Wallet } from "ethers";
import { describe, expect, it } from "vitest";
import { signAttestation, uncompressedPublicKey, type Attestation } from "../src/attest/message.js";
import { verifyAttestation } from "../src/attest/verify.js";
import { RegistryClient } from "../src/registry/client.js";

// Read-only, hits testnet: LIVE=1 pnpm test
describe.skipIf(!process.env.LIVE)("live testnet registry", () => {
  const registry = new RegistryClient(undefined, "testnet");
  // Testnet token 0: registered and Active, but its Agent Card URL returns 404.
  const BROKEN_BADGE = "JyP9TtQC3HCNrTYR3sc2T";

  it("reports a registered agent with a dead card as an invalid badge", async () => {
    const c = await registry.checkBadge(BROKEN_BADGE);
    expect(c.on_chain?.status).toBe("Active");
    expect(c.badge_valid).toBe(false);
    expect(c.issues.map((i) => i.field)).toContain("card_fetch");
  }, 60_000);

  it("returns null for an EVM key with no CIS-8 binding", async () => {
    const key = { namespace: "eip155:1", key_type: "secp256k1-uncompressed", public_key_hex: uncompressedPublicKey(Wallet.createRandom().privateKey) };
    expect(await registry.ownerOfKey(key)).toBeNull();
  }, 60_000);

  it("refuses an attestation that leans on that badge, before any payment", async () => {
    const w = Wallet.createRandom();
    const a: Attestation = { repo: "acme/widgets", pull: 1, head: "a".repeat(40), author: "bot", badge: BROKEN_BADGE, network: "testnet", issued: new Date().toISOString() };
    const v = await verifyAttestation(a, await signAttestation(a, w.privateKey), "eip155:1", "testnet", {
      registry,
      getPull: async () => ({ state: "open", headSha: "a".repeat(40), author: "bot", body: `recourse-badge: ${BROKEN_BADGE}` }),
      denylist: { hasBadge: () => false, hasAccount: () => false },
    });
    expect(v.pass).toBe(false);
    expect(v.checks.find((c) => c.id === "badge_valid")?.pass).toBe(false);
    expect(v.checks.find((c) => c.id === "key_bound")?.pass).toBe(false);
  }, 60_000);
});
