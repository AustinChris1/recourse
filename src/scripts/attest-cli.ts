import { required } from "../config.js";
import { loadSigner } from "../chain/concordium.js";
import { attestPull } from "../contributor/attest.js";

// Usage: pnpm contributor:attest owner/repo 12 [--role CONTRIBUTOR|ROGUE]
const [repo, pullArg, ...rest] = process.argv.slice(2);
if (!repo || !pullArg) {
  console.error("usage: pnpm contributor:attest <owner/repo> <pull> [--role CONTRIBUTOR]");
  process.exit(1);
}
const roleIdx = rest.indexOf("--role");
const role = roleIdx >= 0 ? rest[roleIdx + 1]! : "CONTRIBUTOR";

const result = await attestPull({
  repo,
  pull: Number(pullArg),
  gatekeeperUrl: required("RECOURSE_GATEKEEPER_URL"),
  badge: required(`${role}_BADGE`),
  ethPrivateKey: required(`${role}_ETH_KEY`),
  payer: () => loadSigner(role),
  maxFee: BigInt(process.env.RECOURSE_MAX_FEE ?? "2000000"),
  githubToken: process.env[`${role}_GITHUB_TOKEN`],
  log: (m) => console.log(`· ${m}`),
});
console.log(JSON.stringify(result, null, 2));
process.exit(result.httpStatus === 200 ? 0 : 2);
