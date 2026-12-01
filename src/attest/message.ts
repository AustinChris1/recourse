import { hashMessage, SigningKey, Wallet } from "ethers";

// Signed with the agent's CIS-8-bound EVM key; binds one PR revision to one badge.
export interface Attestation {
  repo: string; // owner/name
  pull: number;
  head: string; // full 40-char head commit SHA
  author: string; // GitHub login that opened the PR
  badge: string; // Verified by Concordium badge (CIS-8004 token address)
  network: string; // testnet | mainnet
  issued: string; // ISO-8601 UTC
}

export const ATTESTATION_MAX_AGE_MS = 30 * 60 * 1000;

export function canonicalMessage(a: Attestation): string {
  return [
    "Recourse attestation v1",
    `repo: ${a.repo.toLowerCase()}`,
    `pull: ${a.pull}`,
    `head: ${a.head.toLowerCase()}`,
    `author: ${a.author.toLowerCase()}`,
    `badge: ${a.badge}`,
    `network: ${a.network}`,
    `issued: ${a.issued}`,
  ].join("\n");
}

export async function signAttestation(a: Attestation, ethPrivateKey: string): Promise<string> {
  return new Wallet(ethPrivateKey).signMessage(canonicalMessage(a));
}

/** Recovers the uncompressed secp256k1 public key (hex, no 0x) that signed the attestation. */
export function recoverPublicKey(a: Attestation, signature: string): string {
  const pub = SigningKey.recoverPublicKey(hashMessage(canonicalMessage(a)), signature);
  return pub.replace(/^0x/, "").toLowerCase();
}

export function uncompressedPublicKey(ethPrivateKey: string): string {
  return new SigningKey(ethPrivateKey).publicKey.replace(/^0x/, "").toLowerCase();
}

/** The line a contributor puts in the PR body to declare which badge stands behind it. */
export function badgeDeclaration(badge: string): string {
  return `recourse-badge: ${badge}`;
}

export function declaredBadge(body: string | null | undefined): string | undefined {
  const m = /recourse-badge:\s*([1-9A-HJ-NP-Za-km-z]{10,64})/.exec(body ?? "");
  return m?.[1];
}
