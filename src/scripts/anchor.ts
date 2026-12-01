import { loadSigner, submitBuild, transfer } from "../chain/concordium.js";
import { Ledger } from "../ledger/log.js";
import { registry } from "../registry/client.js";
import { config } from "../config.js";
import { BadgeDenylist } from "../gatekeeper/denylist.js";
import { Gatekeeper } from "../gatekeeper/engine.js";

/** Pins the audit-log head in the gatekeeper agent's CIS-8004 metadata (`recourse.logHead`). */
const maintainer = loadSigner("MAINTAINER");
const sponsor = loadSigner("SPONSOR");
const engine = new Gatekeeper({
  gh: {} as never,
  registry,
  payments: {} as never,
  ledger: await Ledger.open(),
  denylist: new BadgeDenylist(),
  maintainer,
  sponsor,
  transfer,
  submitBuild,
  gatekeeperTokenId: process.env.GATEKEEPER_TOKEN_ID,
  publicUrl: config.publicUrl,
});
const r = await engine.anchor();
console.log(r ? `anchored head ${r.head} (seq ${r.seq}): ${r.tx.url}` : "ledger is empty; nothing to anchor");
process.exit(0);
