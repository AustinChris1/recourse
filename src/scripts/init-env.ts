import { Wallet } from "ethers";
import { readEnv, setEnv } from "./envfile.js";

// Usage: pnpm env:init --trust owner/recourse-trust [--url https://recourse-kohl.vercel.app]
// Creates .env from .env.example and fills the values that are not secrets.
import { args } from "./args.js";
const a = args();
const site = (typeof a.url === "string" ? a.url : "https://recourse-kohl.vercel.app").replace(/\/$/, "");
const e = readEnv();
setEnv({
  ...(typeof a.trust === "string" ? { RECOURSE_TRUST_REPO: a.trust } : {}),
  PUBLIC_URL: site,
  RECOURSE_GATEKEEPER_URL: site,
  ...(e.ROGUE_ETH_KEY ? {} : { ROGUE_ETH_KEY: Wallet.createRandom().privateKey }),
});
console.log(".env ready; secrets still empty: fill them from the wallet, or run pnpm github:app for the App.");
process.exit(0);
