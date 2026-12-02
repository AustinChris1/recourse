import { createInterface } from "node:readline/promises";
import { loadSigner } from "../chain/concordium.js";
import { required } from "../config.js";
import { attestPull } from "../contributor/attest.js";
import { openAgentPr } from "../contributor/pr.js";
import { args } from "./args.js";

// Usage: pnpm demo:agent [--from 3]
// Every agent action in the demo video, in order. Press Enter to run the next one; PR numbers carry over.
const a = args();
const owner = required("RECOURSE_TRUST_REPO").split("/")[0]!;
const A = `${owner}/recourse-demo-a`;
const B = `${owner}/recourse-demo-b`;
const gatekeeper = required("RECOURSE_GATEKEEPER_URL").replace(/\/$/, "");

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;

async function openPr(role: "CONTRIBUTOR" | "ROGUE", repo: string, title: string) {
  console.log(dim(`opening a pull request in ${repo}…`));
  const pr = await openAgentPr({ repo, token: required(`${role}_GITHUB_TOKEN`), title, badge: required(`${role}_BADGE`) });
  console.log(`opened ${bold(`#${pr.number}`)} as ${pr.author}  ${dim(pr.url)}`);
  return pr.number;
}

async function attest(role: "CONTRIBUTOR" | "ROGUE", repo: string, pull: number) {
  console.log(dim(`\nattesting ${repo}#${pull} with ${gatekeeper}…`));
  const r = (await attestPull({
    repo,
    pull,
    gatekeeperUrl: gatekeeper,
    badge: required(`${role}_BADGE`),
    ethPrivateKey: required(`${role}_ETH_KEY`),
    payer: () => loadSigner(role),
    maxFee: BigInt(process.env.RECOURSE_MAX_FEE ?? "2000000"),
    githubToken: process.env[`${role}_GITHUB_TOKEN`],
    log: (m) => console.log(`· ${m}`),
  })) as Record<string, any>;
  const ok = r.httpStatus === 200;
  console.log((ok ? green : red)(bold(`HTTP ${r.httpStatus} ${r.status ?? ""}`)));
  for (const c of (r.checks ?? []) as Array<{ label: string; pass: boolean }>) console.log(`  ${c.pass ? green("✓") : red("✗")} ${c.label}`);
  if (r.paymentUrl) console.log(`payment: ${r.paymentUrl}`);
  if (r.reason) console.log(`reason: ${r.reason}`);
}

async function anchor() {
  console.log(dim("anchoring the audit log on chain…"));
  const res = await fetch(`${gatekeeper}/v1/ledger/anchor`, { method: "POST", headers: { authorization: `Bearer ${required("RECOURSE_ADMIN_TOKEN")}` } });
  const b = (await res.json()) as { head?: string; seq?: number; tx?: { url: string; success: boolean }; error?: string };
  if (!b.tx) return console.log(red(`anchor failed: HTTP ${res.status} ${b.error ?? ""}`));
  console.log(`log head ${b.head} (entry ${b.seq})`);
  console.log((b.tx.success ? green : red)(`${b.tx.success ? "anchored" : "rejected"}: ${b.tx.url}`));
}

const steps: Array<{ scene: string; title: string; run: () => Promise<void> }> = [
  { scene: "Scene 2", title: "A rogue agent opens a PR and tries to get through", run: async () => attest("ROGUE", B, await openPr("ROGUE", B, "Rewrite the README intro")) },
  { scene: "Scene 3", title: "An accountable agent opens a PR, proves itself and pays", run: async () => attest("CONTRIBUTOR", A, await openPr("CONTRIBUTOR", A, "Clarify the install section")) },
  { scene: "Scene 4", title: "The same agent opens a second PR past the limit", run: async () => attest("CONTRIBUTOR", A, await openPr("CONTRIBUTOR", A, "Reformat every file")) },
  { scene: "Scene 6", title: "The denounced agent tries another repo", run: async () => void (await openPr("CONTRIBUTOR", B, "Clarify the install section")) },
  { scene: "Scene 7", title: "Pin the audit log on chain", run: anchor },
];

const rl = createInterface({ input: process.stdin, output: process.stdout });
const from = Math.max(1, Number(a.from ?? 1));
for (const [i, s] of steps.entries()) {
  if (i + 1 < from) continue;
  await rl.question(dim(`\n[${i + 1}/${steps.length}] ${s.scene}: press Enter`));
  console.log(`\n${bold(s.title)}`);
  try {
    await s.run();
  } catch (err) {
    console.log(red(`stopped: ${(err as Error).message}`));
    console.log(dim(`fix it, then rerun from here: pnpm demo:agent --from ${i + 1}`));
    break;
  }
}
rl.close();
process.exit(0);
