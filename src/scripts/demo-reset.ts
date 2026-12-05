import { required } from "../config.js";
import { GitHub } from "../github/app.js";
import { args } from "./args.js";

// Usage: pnpm demo:reset [--label test-1]
// Starts a fresh run: archives the trust repo's audit log and clears denouncements left by earlier test runs.
// Then redeploy (npx vercel deploy --prod) so no warm instance keeps the old denylist in memory.
const a = args();
const trust = required("RECOURSE_TRUST_REPO");
const label = typeof a.label === "string" ? a.label : `test-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`;
const gh = new GitHub();

const ledger = await gh.readFile(trust, "ledger/recourse.jsonl");
if (ledger) {
  await gh.putFile(trust, `ledger/archive/${label}.jsonl`, ledger.text, `recourse: archive ${label} audit log`);
  await gh.writeFileIfUnchanged(trust, "ledger/recourse.jsonl", "", ledger.sha, `recourse: start a fresh audit log after ${label}`);
  console.log(`archived ${ledger.text.split("\n").filter(Boolean).length} entries to ledger/archive/${label}.jsonl`);
}
for (const path of ["VOUCHED.td", "DENOUNCED.badges"]) {
  const f = await gh.readFile(trust, path);
  if (!f) continue;
  const kept = f.text.split(/\r?\n/).filter((l) => !/recourse: spam|spam in /.test(l));
  await gh.putFile(trust, path, `${kept.join("\n").trim()}\n`, `recourse: clear test denouncements (${label})`);
  console.log(`${path}: removed ${f.text.split(/\r?\n/).length - kept.length} test line(s)`);
}
console.log("Now redeploy so warm instances drop the old denylist: npx vercel deploy --prod");
process.exit(0);
