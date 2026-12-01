import { AccountAddress } from "@concordium/web-sdk";
import { config } from "../config.js";
import { grpc, loadSigner } from "../chain/concordium.js";
import { uncompressedPublicKey } from "../attest/message.js";
import { registry } from "../registry/client.js";

/** Checks every moving part of a Recourse setup and prints what is missing. */
const ok = (m: string) => console.log(`  ✅ ${m}`);
const bad = (m: string) => console.log(`  ❌ ${m}`);
const info = (m: string) => console.log(`  ·  ${m}`);

console.log(`Recourse doctor (${config.network}, gRPC ${config.grpc.host}:${config.grpc.port})`);

console.log("\nRegistry");
try {
  const ci = await registry.call<{ cis8004_contract: { index: number }; cis8_contract: { index: number } }>("contract_info", { network: config.network });
  const match = ci.cis8004_contract.index === config.contracts.cis8004 && ci.cis8_contract.index === config.contracts.cis8;
  (match ? ok : bad)(`CIS-8004 <${ci.cis8004_contract.index},0>, CIS-8 <${ci.cis8_contract.index},0>${match ? "" : " (differs from src/config.ts!)"}`);
} catch (e) {
  bad(`hosted MCP unreachable: ${(e as Error).message}`);
}

console.log("\nConcordium accounts");
for (const role of ["MAINTAINER", "SPONSOR", "CONTRIBUTOR", "ROGUE"]) {
  try {
    const s = loadSigner(role);
    const acct = await grpc().getAccountInfo(AccountAddress.fromBase58(s.base58));
    ok(`${role} ${s.base58} balance ${Number(acct.accountAmount.microCcdAmount) / 1e6} CCD`);
  } catch (e) {
    const msg = (e as Error).message;
    (role === "ROGUE" ? info : bad)(`${role}: ${msg.startsWith("Missing") ? "not configured" : msg}`);
  }
}

console.log("\nBadges and key bindings");
for (const role of ["MAINTAINER", "CONTRIBUTOR", "ROGUE"]) {
  const badge = process.env[`${role}_BADGE`] ?? (role === "MAINTAINER" ? process.env.GATEKEEPER_BADGE : undefined);
  if (!badge) {
    info(`${role}_BADGE not set`);
    continue;
  }
  const c = await registry.checkBadge(badge).catch((e) => ({ badge_valid: false, issues: [{ field: "error", message: (e as Error).message }], on_chain: undefined }));
  (c.badge_valid ? ok : role === "ROGUE" ? info : bad)(`${role} badge ${badge} ${c.badge_valid ? "valid" : "NOT valid"} (owner ${c.on_chain?.owner_account ?? "?"})`);
  for (const i of c.issues ?? []) info(`   ${i.field}: ${i.message}`);
  const eth = process.env[`${role}_ETH_KEY`];
  if (eth) {
    const key = { namespace: process.env.ETH_NAMESPACE ?? "eip155:1", key_type: "secp256k1-uncompressed", public_key_hex: uncompressedPublicKey(eth) };
    const b = await registry.ownerOfKey(key);
    const same = b && c.on_chain?.owner_account === b.account;
    (same ? ok : role === "ROGUE" ? info : bad)(`${role} EVM key ${b ? `bound to ${b.account}${same ? " (badge owner)" : " (NOT the badge owner)"}` : "has no CIS-8 binding"}`);
  }
}

console.log("\nGitHub App");
if (process.env.GITHUB_APP_ID) {
  try {
    const { GitHub } = await import("../github/app.js");
    const gh = new GitHub();
    const repos: string[] = [];
    for await (const r of gh.repositories()) repos.push(r);
    ok(`installed on ${repos.length} repo(s): ${repos.join(", ") || "-"}`);
    for (const r of repos) {
      try {
        const list = await gh.bypassList(r);
        ok(`${r}: bypass list readable (${list.length}/100 users)`);
      } catch (e) {
        bad(`${r}: cannot read bypass list (needs Administration: write): ${(e as Error).message}`);
      }
    }
  } catch (e) {
    bad((e as Error).message);
  }
} else info("GITHUB_APP_ID not set");
process.exit(0);
