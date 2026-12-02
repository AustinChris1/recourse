import { required } from "../config.js";

// Usage: pnpm ledger:anchor  (asks the deployed gatekeeper to pin its audit-log head on chain)
const url = `${required("RECOURSE_GATEKEEPER_URL").replace(/\/$/, "")}/v1/ledger/anchor`;
const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${required("RECOURSE_ADMIN_TOKEN")}` } });
const body = (await res.json()) as { head?: string; seq?: number; tx?: { hash: string; url: string; success: boolean }; error?: string };
if (!res.ok || !body.tx) {
  console.error(`anchor failed: HTTP ${res.status} ${body.error ?? JSON.stringify(body)}`);
  process.exit(1);
}
console.log(`log head ${body.head} (entry ${body.seq})`);
console.log(`${body.tx.success ? "anchored" : "REJECTED"}: ${body.tx.url}`);
process.exit(0);
