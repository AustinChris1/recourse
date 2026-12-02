import { required } from "../config.js";
import { openAgentPr } from "../contributor/pr.js";
import { args, need } from "./args.js";

// Usage: pnpm agent:pr --repo owner/name [--role CONTRIBUTOR] [--title "Fix typo"] [--badge]
const a = args();
const role = typeof a.role === "string" ? a.role : "CONTRIBUTOR";
const pr = await openAgentPr({
  repo: need(a, "repo"),
  token: required(`${role}_GITHUB_TOKEN`),
  title: typeof a.title === "string" ? a.title : "Clarify the README",
  badge: a.badge === true ? process.env[`${role}_BADGE`] : undefined,
});
console.log(`opened #${pr.number} as ${pr.author}: ${pr.url}`);
process.exit(0);
