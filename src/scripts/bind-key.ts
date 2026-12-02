import { getBytes, Wallet } from "ethers";
import { config } from "../config.js";
import { loadSigner, submitBuild } from "../chain/concordium.js";
import { uncompressedPublicKey } from "../attest/message.js";
import { registry, type ExternalKey } from "../registry/client.js";
import { args } from "./args.js";
import { setEnv } from "./envfile.js";

// Usage: pnpm agent:bind-key --role CONTRIBUTOR [--namespace eip155:1] [--token-id N]
const a = args();
const role = typeof a.role === "string" ? a.role : "CONTRIBUTOR";
const namespace = typeof a.namespace === "string" ? a.namespace : "eip155:1";
const tokenId = typeof a["token-id"] === "string" ? a["token-id"] : process.env[`${role}_TOKEN_ID`];

const ethKey = process.env[`${role}_ETH_KEY`];
if (!ethKey) {
  const w = Wallet.createRandom();
  setEnv({ [`${role}_ETH_KEY`]: w.privateKey });
  console.log(`No ${role}_ETH_KEY set: generated one and saved it to .env (address ${w.address}). Run this command again to bind it.`);
  process.exit(0);
}

const owner = loadSigner(role);
const sponsor = process.env.SPONSOR_CCD_ADDRESS && role !== "SPONSOR" ? loadSigner("SPONSOR") : undefined;
const key: ExternalKey = { namespace, key_type: "secp256k1-uncompressed", public_key_hex: uncompressedPublicKey(ethKey) };
console.log(`· ${new Wallet(ethKey).address} → ${owner.base58}`);

const existing = await registry.ownerOfKey(key);
if (existing) {
  console.log(`· already bound to ${existing.account}`);
} else {
  const canon = await registry.call<{ bytes_hex: string }>("build_cis8_canonical_bytes", {
    network: config.network,
    concordium_account: owner.base58,
    external_namespace: namespace,
    external_key_namespace: namespace,
    external_key_type: key.key_type,
    external_public_key_hex: key.public_key_hex,
    proof_scheme: "ethereum-personal-sign",
  });
  const sig = await new Wallet(ethKey).signMessage(getBytes(`0x${canon.bytes_hex}`));
  const build = await registry.build("build_cis8_register", {
    external_key: key,
    proof: { scheme: "ethereum-personal-sign", signature_hex: sig.replace(/^0x/, "") },
    sender: owner.base58,
  });
  const tx = await submitBuild(build, owner, sponsor);
  console.log(`· CIS-8 register ${tx.success ? "finalized" : "REJECTED"}: ${tx.url}`);
  if (!tx.success) throw new Error(JSON.stringify(tx.rejectReason));
  const check = await registry.ownerOfKey(key);
  console.log(`· owner_of_key → ${check?.account ?? "null"}`);
  console.log(`  raw registration: ${JSON.stringify(check?.raw)}`);
}

if (tokenId) {
  const build = await registry.build("build_set_external_reference", {
    token_id: tokenId,
    external_reference: { kind: "Cis8", contract_address: { index: config.contracts.cis8, subindex: 0 }, key },
    sender: owner.base58,
  });
  const tx = await submitBuild(build, owner, sponsor);
  console.log(`· agent ${tokenId} external_reference ${tx.success ? "set" : "REJECTED"}: ${tx.url}`);
}
process.exit(0);
