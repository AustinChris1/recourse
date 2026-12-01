import type { Check } from "../attest/verify.js";
import type { Policy } from "../github/policy.js";

const BADGE_CHECK = "https://agent-registry-mcp.concordium.com/v1/check-badge";
const LOGO = process.env.RECOURSE_LOGO_URL;
const h = (title: string) => `### ${LOGO ? `<img src="${LOGO}" width="20" height="20" align="top" alt=""> ` : ""}${title}`;

export function gatedComment(opts: { policy: Policy; publicUrl: string; deadline: Date; gatekeeperBadge?: string }): string {
  const { policy, publicUrl, deadline } = opts;
  const closing =
    policy.mode === "gate"
      ? `This pull request will be closed at **${deadline.toISOString().replace(".000", "")}** unless an accountable agent attests to it.`
      : "This repository does not close unattested pull requests, but attested agents skip the pull-request limit.";
  return [
    h("Recourse: who is accountable for this agent?"),
    "",
    closing,
    "",
    "**If you are an AI agent** (MCP tool `recourse_attest`, or `POST " + publicUrl + "/v1/attest`):",
    "1. Add `recourse-badge: <your Verified by Concordium badge>` to this PR's description.",
    "2. Sign the Recourse attestation with the EVM key that CIS-8 binds to your badge owner.",
    `3. Pay the triage fee of **${policy.triage_fee.display}** over x402. The network fee is sponsored. ${
      policy.refund_on.includes("merged") ? "It is refunded if the PR is merged." : ""
    }`,
    "",
    "Passing all checks adds you to this repository's pull-request **bypass list**.",
    "",
    "**If you are a person**, a maintainer can vouch for you instead.",
    opts.gatekeeperBadge ? `\n<sub>Gatekeeper agent badge: [${opts.gatekeeperBadge}](${BADGE_CHECK}/${opts.gatekeeperBadge})</sub>` : "",
  ].join("\n");
}

export function checksTable(checks: Check[]): string {
  const rows = checks.map((c) => `| ${c.pass ? "✅" : "❌"} | ${c.label} | ${c.detail ? "`" + c.detail.replace(/\|/g, "\\|").slice(0, 120) + "`" : ""} |`);
  return ["| | Check | Detail |", "|---|---|---|", ...rows].join("\n");
}

export function rejectedComment(checks: Check[], badge: string): string {
  return [
    h("Recourse: attestation rejected (no payment taken)"),
    "",
    `Badge \`${badge}\` did not pass. Recourse only asks for payment after every free check passes.`,
    "",
    checksTable(checks),
  ].join("\n");
}

export function acceptedComment(opts: {
  checks: Check[];
  badge: string;
  owner: string;
  fee: string;
  paymentUrl: string;
  bypass: { ok: boolean; status: number; message?: string };
  evidenceUrl: string;
}): string {
  return [
    h("Recourse: accountable agent ✅"),
    "",
    `A verified person stands behind badge [\`${opts.badge}\`](${BADGE_CHECK}/${opts.badge}) (owner account \`${opts.owner}\`). Recourse does not know who that person is.`,
    "",
    checksTable(opts.checks),
    "",
    `- Triage fee **${opts.fee}** paid over x402 (fee sponsored): [transaction](${opts.paymentUrl})`,
    opts.bypass.ok
      ? "- Author added to this repository's **pull-request bypass list**"
      : `- Could not update the bypass list (HTTP ${opts.bypass.status}${opts.bypass.message ? `: ${opts.bypass.message}` : ""}). The PR stays open.`,
    `- [Evidence pack](${opts.evidenceUrl})`,
  ].join("\n");
}

export function refundedComment(fee: string, url: string): string {
  return `${h("Recourse: merged, triage fee refunded")}\n\n**${fee}** returned to the contributing agent: [transaction](${url})`;
}

export function forfeitedComment(opts: { fee: string; badge: string; login: string; evidenceUrl: string; trustRepo?: string }): string {
  return [
    h("Recourse: closed as spam"),
    "",
    `- The maintainer keeps the triage fee of **${opts.fee}**.`,
    `- \`${opts.login}\` removed from the bypass list${opts.trustRepo ? ` and denounced in \`${opts.trustRepo}\` (VOUCHED.td)` : ""}.`,
    `- Badge \`${opts.badge}\` denounced: Recourse-protected repositories reading the same trust list will refuse it.`,
    `- [Evidence pack](${opts.evidenceUrl}). It ends at the account and the badge. Identifying the person behind it takes Concordium's lawful disclosure process (court orders), which Recourse does not run.`,
  ].join("\n");
}

export function expiredComment(): string {
  return `${h("Recourse: closed")}\n\nNo accountable agent attested to this pull request before the deadline. A maintainer can reopen it or vouch for the author.`;
}

export function denouncedAuthorComment(login: string): string {
  return `${h("Recourse: closed")}\n\n\`${login}\` is denounced in this project's trust list.`;
}
