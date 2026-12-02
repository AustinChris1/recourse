import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { args } from "./args.js";
import { readEnv, setEnv } from "./envfile.js";

// Usage: pnpm vercel:env [--url https://recourse-kohl.vercel.app] [--dry]
// Pushes the gatekeeper's settings from .env to Vercel production; values go over stdin, never printed.
const a = args();
const site = (typeof a.url === "string" ? a.url : "https://recourse-kohl.vercel.app").replace(/\/$/, "");
const env = readEnv();

if (!env.RECOURSE_ADMIN_TOKEN) setEnv({ RECOURSE_ADMIN_TOKEN: randomBytes(24).toString("hex") });
if (!env.CRON_SECRET) setEnv({ CRON_SECRET: randomBytes(24).toString("hex") });
const e = readEnv();

const keyPath = e.GITHUB_APP_PRIVATE_KEY_PATH;
const values: Record<string, string | undefined> = {
  RECOURSE_NETWORK: e.RECOURSE_NETWORK || "testnet",
  // PUBLIC_URL is left to Vercel's own VERCEL_PROJECT_PRODUCTION_URL (the CLI refuses PUBLIC_* names).
  RECOURSE_MODE: "webhook",
  RECOURSE_TRUST_REPO: e.RECOURSE_TRUST_REPO,
  RECOURSE_ADMIN_TOKEN: e.RECOURSE_ADMIN_TOKEN,
  CRON_SECRET: e.CRON_SECRET,
  GITHUB_APP_ID: e.GITHUB_APP_ID,
  GITHUB_APP_PRIVATE_KEY: e.GITHUB_APP_PRIVATE_KEY || (keyPath && existsSync(keyPath) ? readFileSync(keyPath, "utf8") : undefined),
  GITHUB_WEBHOOK_SECRET: e.GITHUB_WEBHOOK_SECRET,
  MAINTAINER_CCD_ADDRESS: e.MAINTAINER_CCD_ADDRESS,
  MAINTAINER_CCD_KEY: e.MAINTAINER_CCD_KEY,
  GATEKEEPER_BADGE: e.GATEKEEPER_BADGE,
  GATEKEEPER_TOKEN_ID: e.GATEKEEPER_TOKEN_ID,
  SPONSOR_CCD_ADDRESS: e.SPONSOR_CCD_ADDRESS,
  SPONSOR_CCD_KEY: e.SPONSOR_CCD_KEY,
  RECOURSE_LOGO_URL: e.RECOURSE_LOGO_URL,
};

const missing = Object.entries(values).filter(([k, v]) => !v && k !== "RECOURSE_LOGO_URL").map(([k]) => k);
if (missing.length) console.log(`Not set in .env yet (skipped): ${missing.join(", ")}`);

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
for (const [k, v] of Object.entries(values)) {
  if (!v) continue;
  if (a.dry) {
    console.log(`would set ${k}`);
    continue;
  }
  spawnSync(npx, ["--yes", "vercel@latest", "env", "rm", k, "production", "--yes"], { stdio: "ignore", shell: true });
  const r = spawnSync(npx, ["--yes", "vercel@latest", "env", "add", k, "production"], { input: v, stdio: ["pipe", "ignore", "pipe"], shell: true });
  console.log(`${r.status === 0 ? "set" : "FAILED"} ${k}${r.status === 0 ? "" : `: ${r.stderr.toString().trim().split("\n").pop()}`}`);
}
if (!a.dry) console.log("\nRedeploy so the new values take effect: git push, or npx vercel deploy --prod");
