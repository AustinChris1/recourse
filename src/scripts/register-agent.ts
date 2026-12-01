import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "../config.js";
import { loadSigner, submitBuild } from "../chain/concordium.js";
import { registry, type AgentRecord } from "../registry/client.js";
import { args, need } from "./args.js";

// Usage: pnpm agent:register --role MAINTAINER --name ... --description ... --out agents/x.card.json [--publish owner/repo]
const a = args();
const role = need(a, "role");
const name = need(a, "name");
const description = need(a, "description");
const out = need(a, "out");
// --publish: the App commits the card there; raw.githubusercontent.com caches it for ~5 min.
const publishRepo = typeof a.publish === "string" ? a.publish : undefined;
const publishPath = `agents/${out.split(/[\\/]/).pop()}`;
const cardUrl =
  typeof a["card-url"] === "string"
    ? a["card-url"]
    : publishRepo
      ? `https://raw.githubusercontent.com/${publishRepo}/main/${publishPath}`
      : need(a, "card-url");
// Minting only commits to the hash, so waiting for hosting is opt-in (--wait).
const noWait = a.wait !== true;
const existingTokenId = typeof a["token-id"] === "string" ? a["token-id"] : undefined;

const owner = loadSigner(role);
const sponsor = process.env.SPONSOR_CCD_ADDRESS && role !== "SPONSOR" ? loadSigner("SPONSOR") : undefined;
const skills = role === "MAINTAINER"
  ? [{ id: "recourse-gate", name: "Recourse gate", description: "Checks Verified by Concordium badges and CIS-8 key bindings on pull requests, and charges an x402 triage fee", tags: ["github", "x402", "accountability"] }]
  : [{ id: "code-contribution", name: "Code contribution", description: "Opens pull requests on open-source repositories", tags: ["github", "coding-agent"] }];

interface CardBuild {
  agent_card_json: string;
  metadata_hash_hex: string;
  token_address: string | null;
}

async function buildCard(tokenId?: string): Promise<CardBuild> {
  return registry.call<CardBuild>("build_agent_card", {
    network: config.network,
    name,
    description,
    agent_uri: cardUrl,
    owner_account: owner.base58,
    token_id: tokenId ?? null,
    skills,
    services: role === "MAINTAINER" ? { recourseAttest: `${config.publicUrl}/v1/attest` } : null,
  });
}

async function save(card: CardBuild) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, card.agent_card_json);
  const local = createHash("sha256").update(card.agent_card_json).digest("hex");
  if (local !== card.metadata_hash_hex) console.warn(`! local sha256 ${local} differs from registry hash ${card.metadata_hash_hex}`);
  console.log(`· wrote ${out} (sha256 ${card.metadata_hash_hex})`);
  if (publishRepo) {
    const { GitHub } = await import("../github/app.js");
    await new GitHub().putFile(publishRepo, publishPath, card.agent_card_json, `recourse: publish ${name} agent card`);
    console.log(`· published to ${cardUrl}`);
  }
}

async function waitHosted(hash: string) {
  if (noWait) return;
  console.log(`· waiting until ${cardUrl} serves exactly ${out} ...`);
  const until = Date.now() + 20 * 60_000;
  while (Date.now() < until) {
    try {
      const res = await fetch(cardUrl, { cache: "no-store" });
      if (res.ok) {
        const got = createHash("sha256").update(Buffer.from(await res.arrayBuffer())).digest("hex");
        if (got === hash) return console.log("· card is live");
        console.log(`  served hash ${got.slice(0, 12)}…, expected ${hash.slice(0, 12)}… (host the new file)`);
      } else console.log(`  HTTP ${res.status}`);
    } catch (err) {
      console.log(`  ${(err as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, 15_000));
  }
  throw new Error("card was not hosted within 20 minutes");
}

let tokenId = existingTokenId;
if (!tokenId) {
  const pre = await buildCard();
  await save(pre);
  await waitHosted(pre.metadata_hash_hex);
  const build = await registry.build("build_register", { agent_uri: cardUrl, metadata_hash_hex: pre.metadata_hash_hex, sender: owner.base58 });
  const tx = await submitBuild(build, owner, sponsor);
  console.log(`· register tx ${tx.success ? "finalized" : "REJECTED"}: ${tx.url}`);
  if (!tx.success) throw new Error(`register rejected: ${JSON.stringify(tx.rejectReason)}`);
  const mine = await registry.call<{ agents: AgentRecord[] }>("agents_by_owner", { owner_account: owner.base58, limit: 100, network: config.network });
  const match = mine.agents.filter((x) => x.agent_uri === cardUrl).sort((x, y) => Number(y.token_id) - Number(x.token_id))[0];
  if (!match) throw new Error("minted, but could not find the new token via agents_by_owner; rerun with --token-id <id>");
  tokenId = String(match.token_id);
}
console.log(`· token id ${tokenId}`);

const final = await buildCard(tokenId);
await save(final);
await waitHosted(final.metadata_hash_hex);
const pin = await registry.build("build_set_agent_uri", { token_id: tokenId, agent_uri: cardUrl, metadata_hash_hex: final.metadata_hash_hex, sender: owner.base58 });
const pinTx = await submitBuild(pin, owner, sponsor);
console.log(`· pin tx ${pinTx.success ? "finalized" : "REJECTED"}: ${pinTx.url}`);

const badge = final.token_address ?? (await registry.call<{ token_address: string }>("token_address", { contract_index: config.contracts.cis8004, token_id: tokenId })).token_address;
const check = await registry.checkBadge(badge);
console.log(`\nBadge ${badge}: ${check.badge_valid ? "VALID" : "NOT VALID"}`);
for (const i of check.issues ?? []) console.log(`  - ${i.field}: ${i.message}`);
console.log(`\nAdd to .env:\n${role}_BADGE=${badge}\n${role === "MAINTAINER" ? `GATEKEEPER_BADGE=${badge}\nGATEKEEPER_TOKEN_ID=${tokenId}` : `${role}_TOKEN_ID=${tokenId}`}`);
process.exit(0);
