import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { config } from "../config.js";
import type { CcdSigner } from "../chain/concordium.js";
import { badgeDeclaration, declaredBadge, signAttestation, type Attestation } from "../attest/message.js";
import { registry } from "../registry/client.js";

export interface AttestOptions {
  repo: string;
  pull: number;
  gatekeeperUrl: string;
  badge: string;
  ethPrivateKey: string;
  /** The paying account; loaded only if the gatekeeper actually asks for payment. */
  payer: CcdSigner | (() => CcdSigner);
  /** Spend guard: refuse to pay more than this many atomic units. */
  maxFee: bigint;
  /** Contributor's GitHub token, used only to add the badge line to its own PR body. */
  githubToken?: string;
  /** Check the gatekeeper's own badge before paying it (default true). */
  verifyGatekeeper?: boolean;
  log?: (msg: string) => void;
}

async function gh(path: string, token?: string, init?: RequestInit) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${init?.method ?? "GET"} ${path}: HTTP ${res.status}`);
  return res.json() as Promise<Record<string, any>>;
}

// Declare badge on the PR, sign with the CIS-8-bound key, answer the 402 with a sponsored payment.
export async function attestPull(o: AttestOptions) {
  const log = o.log ?? (() => undefined);
  const pr = await gh(`/repos/${o.repo}/pulls/${o.pull}`, o.githubToken);

  if (declaredBadge(pr.body) !== o.badge) {
    if (!o.githubToken) throw new Error(`PR body must contain "${badgeDeclaration(o.badge)}" (pass a GitHub token to add it automatically)`);
    const body = `${(pr.body ?? "").trim()}\n\n${badgeDeclaration(o.badge)}\n`;
    await gh(`/repos/${o.repo}/pulls/${o.pull}`, o.githubToken, { method: "PATCH", body: JSON.stringify({ body }) });
    log(`added "${badgeDeclaration(o.badge)}" to PR body`);
  }

  const attestation: Attestation = {
    repo: o.repo,
    pull: o.pull,
    head: pr.head.sha,
    author: pr.user.login,
    badge: o.badge,
    network: config.network,
    issued: new Date().toISOString(),
  };
  const signature = await signAttestation(attestation, o.ethPrivateKey);
  const url = `${o.gatekeeperUrl.replace(/\/$/, "")}/v1/attest`;
  const post = (headers: Record<string, string> = {}) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ attestation, signature }) });

  let res = await post();
  let body = (await res.json()) as Record<string, any>;
  log(`gatekeeper answered HTTP ${res.status}`);
  if (res.status !== 402) return { httpStatus: res.status, ...body };

  const payer = typeof o.payer === "function" ? o.payer() : o.payer;
  const client = new x402Client().register(
    config.caip2,
    new ExactConcordiumScheme({ accountAddress: payer.address, signer: payer.signer }, { grpcUrl: `${config.grpc.host}:${config.grpc.port}`, useTls: config.grpc.useTls }),
  );
  const http = new x402HTTPClient(client);
  const required = http.getPaymentRequiredResponse((n) => res.headers.get(n), body);
  const offer = required.accepts.find((r) => r.network === config.caip2);
  if (!offer) throw new Error("gatekeeper offered no Concordium payment option");
  if (BigInt(offer.amount) > o.maxFee) {
    throw new Error(`triage fee ${offer.amount} ${offer.asset} exceeds this agent's limit of ${o.maxFee}; not paying`);
  }

  // Agents check each other: pay only a valid-badge gatekeeper whose payTo is its owner or agent wallet.
  if (o.verifyGatekeeper !== false) {
    const info = (await (await fetch(o.gatekeeperUrl.replace(/\/$/, "") + "/v1/status")).json()) as { gatekeeperBadge?: string };
    if (!info.gatekeeperBadge) throw new Error("gatekeeper publishes no Verified by Concordium badge; not paying");
    const gk = await registry.checkBadge(info.gatekeeperBadge);
    const agent = await registry.agentByTokenAddress(info.gatekeeperBadge);
    const payees = [gk.on_chain?.owner_account, agent?.agent_wallet].filter(Boolean);
    if (!gk.badge_valid) throw new Error(`gatekeeper badge ${info.gatekeeperBadge} is not valid; not paying`);
    if (!payees.includes(offer.payTo)) throw new Error(`payTo ${offer.payTo} is not the gatekeeper badge's owner or agent wallet; not paying`);
    log(`gatekeeper badge ${info.gatekeeperBadge} is valid and owns payTo`);
  }
  // x402 only pays default stablecoins unless an asset is opted in; allow exactly this one, capped at our limit.
  client.setSpendControls({ allowedAssets: [{ network: config.caip2, asset: offer.asset, maxAmountPerPayment: o.maxFee.toString() }] });
  log(`paying ${offer.amount} ${offer.asset || "CCD"} to ${offer.payTo} (fee sponsored by ${String(offer.extra?.feePayer)})`);
  const payment = await http.createPaymentPayload(required);
  res = await post(http.encodePaymentSignatureHeader(payment));
  body = (await res.json()) as Record<string, any>;
  log(`gatekeeper answered HTTP ${res.status}`);
  return { httpStatus: res.status, ...body };
}
