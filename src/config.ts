import "dotenv/config";
import { readFileSync, existsSync } from "node:fs";

export type NetworkId = "testnet" | "mainnet";

/** CAIP-2 chain ids, as used by @x402/concordium and the Agent Registry. */
export const CAIP2: Record<NetworkId, `ccd:${string}`> = {
  testnet: "ccd:4221332d34e1694168c2a0c0b3fd0f27",
  mainnet: "ccd:9dd9ca4d19e9393877d2c44b70f89acb",
};

// Testnet indexes read from the hosted MCP contract_info tool on 2026-12-01; mainnet from the badge docs.
export const REGISTRY_CONTRACTS: Record<NetworkId, { cis8004: number; cis8: number }> = {
  testnet: { cis8004: 12802, cis8: 12801 },
  mainnet: { cis8004: 10082, cis8: 10081 },
};

const GRPC_DEFAULT: Record<NetworkId, { host: string; port: number }> = {
  testnet: { host: "grpc.testnet.concordium.com", port: 20000 },
  mainnet: { host: "grpc.mainnet.concordium.software", port: 20000 },
};

export const EXPLORER: Record<NetworkId, string> = {
  testnet: "https://ccdexplorer.io/testnet",
  mainnet: "https://ccdexplorer.io/mainnet",
};

function env(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}

export function required(name: string): string {
  const v = env(name);
  if (!v) throw new Error(`Missing required env var ${name} (see .env.example)`);
  return v;
}

/** Reads a value either inline (NAME) or from a file path (NAME_PATH). */
export function secret(name: string): string | undefined {
  const inline = env(name);
  if (inline) return inline.replace(/\\n/g, "\n");
  const path = env(`${name}_PATH`);
  if (path && existsSync(path)) return readFileSync(path, "utf8");
  return undefined;
}

const network = (env("RECOURSE_NETWORK", "testnet") as NetworkId);
if (network !== "testnet" && network !== "mainnet") {
  throw new Error(`RECOURSE_NETWORK must be testnet or mainnet, got ${network}`);
}

export const config = {
  network,
  caip2: CAIP2[network],
  contracts: REGISTRY_CONTRACTS[network],
  explorer: EXPLORER[network],
  grpc: {
    host: env("CCD_GRPC_HOST", GRPC_DEFAULT[network].host)!,
    port: Number(env("CCD_GRPC_PORT", String(GRPC_DEFAULT[network].port))),
    useTls: env("CCD_GRPC_TLS", "true") !== "false",
  },
  registryMcpUrl: env("REGISTRY_MCP_URL", "https://agent-registry-mcp.concordium.com/mcp")!,
  dataDir: env("RECOURSE_DATA_DIR", process.env.VERCEL ? "/tmp/recourse" : "./data")!,
  port: Number(env("PORT", "8402")),
  // Vercel provides its production domain itself, so PUBLIC_URL is optional there.
  publicUrl: env("PUBLIC_URL", process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${env("PORT", "8402")}`)!,
};

export function explorerTx(hash: string): string {
  return `${config.explorer}/transaction/${hash}`;
}
export function explorerAccount(address: string): string {
  return `${config.explorer}/account/${address}`;
}
