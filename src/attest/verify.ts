import { ATTESTATION_MAX_AGE_MS, declaredBadge, recoverPublicKey, type Attestation } from "./message.js";
import type { BadgeCheck, ExternalKey, RegistryClient } from "../registry/client.js";

export interface PullContext {
  state: "open" | "closed";
  headSha: string;
  author: string;
  body: string | null;
}

export interface Check {
  id: string;
  label: string;
  pass: boolean;
  detail?: string;
}

export interface Verdict {
  pass: boolean;
  checks: Check[];
  ownerAccount?: string;
  externalKey?: ExternalKey;
  badgeCheck?: BadgeCheck;
}

export interface Denylist {
  hasBadge(badge: string): boolean;
  hasAccount(account: string): boolean;
}

export interface VerifyDeps {
  registry: Pick<RegistryClient, "checkBadge" | "ownerOfKey">;
  getPull(repo: string, pull: number): Promise<PullContext | null>;
  denylist: Denylist;
  now?: () => number;
}

// Free checks only: payment is requested after these pass, so a failing agent is never charged.
export async function verifyAttestation(
  a: Attestation,
  signature: string,
  ethNamespace: string,
  network: string,
  deps: VerifyDeps,
): Promise<Verdict> {
  const checks: Check[] = [];
  const add = (id: string, label: string, pass: boolean, detail?: string) => {
    checks.push({ id, label, pass, detail });
    return pass;
  };
  const now = deps.now?.() ?? Date.now();

  // 1. Freshness and network.
  const issued = Date.parse(a.issued);
  add(
    "fresh",
    "Attestation is fresh",
    Number.isFinite(issued) && now - issued <= ATTESTATION_MAX_AGE_MS && issued - now < 60_000,
    a.issued,
  );
  add("network", `Attestation is for ${network}`, a.network === network, a.network);

  // 2. The pull request is the one being attested.
  const pr = await deps.getPull(a.repo, a.pull);
  if (!add("pull_exists", "Pull request exists and is open", !!pr && pr.state === "open", pr ? pr.state : "not found")) {
    return { pass: false, checks };
  }
  add("head_matches", "Signed head commit is the PR's current head", pr!.headSha.toLowerCase() === a.head.toLowerCase(), pr!.headSha);
  add("author_matches", "Signed author is the PR author", pr!.author.toLowerCase() === a.author.toLowerCase(), pr!.author);
  const declared = declaredBadge(pr!.body);
  add("badge_declared", "PR body declares this badge", declared === a.badge, declared ?? "no recourse-badge line");

  // 3. Verified by Concordium badge (hosted registry: on-chain record + card hash + badge block).
  let badgeCheck: BadgeCheck | undefined;
  try {
    badgeCheck = await deps.registry.checkBadge(a.badge);
  } catch (err) {
    add("badge_valid", "Verified by Concordium badge is valid", false, (err as Error).message);
    return { pass: false, checks };
  }
  const issues = badgeCheck.issues?.map((i) => i.message).join("; ");
  add("badge_valid", "Verified by Concordium badge is valid", badgeCheck.badge_valid === true, issues || "badge_valid");
  const owner = badgeCheck.on_chain?.owner_account;
  add("agent_active", "Agent is Active in the registry", badgeCheck.on_chain?.status === "Active", badgeCheck.on_chain?.status);

  // 4. The signing key belongs to the badge owner (CIS-8 External Key Registry).
  let externalKey: ExternalKey | undefined;
  try {
    const pub = recoverPublicKey(a, signature);
    externalKey = { namespace: ethNamespace, key_type: "secp256k1-uncompressed", public_key_hex: pub };
    add("signature", "Signature recovers to an EVM key", true, `0x${pub.slice(0, 16)}…`);
  } catch (err) {
    add("signature", "Signature recovers to an EVM key", false, (err as Error).message);
  }
  if (externalKey) {
    const binding = await deps.registry.ownerOfKey(externalKey);
    add(
      "key_bound",
      "CIS-8 binds that key to the badge owner",
      !!binding && !!owner && binding.account === owner,
      binding ? `bound to ${binding.account}` : "no CIS-8 binding for this key",
    );
  }

  // 5. Not previously denounced by a Recourse maintainer.
  add("not_denounced_badge", "Badge is not denounced", !deps.denylist.hasBadge(a.badge));
  if (owner) add("not_denounced_owner", "Owner account is not denounced", !deps.denylist.hasAccount(owner));

  return { pass: checks.every((c) => c.pass), checks, ownerAccount: owner, externalKey, badgeCheck };
}
