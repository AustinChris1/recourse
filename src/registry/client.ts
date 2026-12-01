import { config, type NetworkId } from "../config.js";

// The hosted MCP holds no keys: build_* payloads are signed locally in chain/concordium.ts.

export interface ExternalKey {
  namespace: string;
  key_type: string;
  public_key_hex: string;
}

export interface AgentRecord {
  network: NetworkId;
  token_address: string;
  token_id: string;
  token_id_u64: number;
  owner_account: string;
  agent_uri?: string | null;
  metadata_hash_hex?: string | null;
  agent_wallet?: string | null;
  external_reference?: unknown;
  status: "Active" | "Revoked" | string;
  registered_at?: string;
}

export interface BadgeCheck {
  token_id: number;
  token_address: string;
  agent_uri?: string;
  http_status?: number;
  card_sha256?: string;
  on_chain?: { owner_account: string; status: string; agent_uri?: string; metadata_hash_hex?: string };
  checks: Record<string, boolean>;
  badge_valid: boolean;
  issues: Array<{ severity: string; field: string; message: string; expected?: string; actual?: string }>;
  network: string;
}

export interface BuildResult {
  network: string;
  contract_address: { index: number; subindex: number };
  receive_name: string;
  parameter_json?: unknown;
  parameter_hex: string;
  suggested_energy: number;
  sender: string;
  notes?: string[];
}

export class RegistryError extends Error {
  constructor(public readonly tool: string, message: string) {
    super(`registry ${tool}: ${message}`);
  }
}

let rpcId = 0;

export class RegistryClient {
  constructor(
    private readonly url: string = config.registryMcpUrl,
    readonly network: NetworkId = config.network,
  ) {}

  /** Calls one MCP tool and returns the parsed JSON body of its first text content block. */
  async call<T = unknown>(name: string, args: Record<string, unknown>): Promise<T> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name, arguments: args } }),
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 429) throw new RegistryError(name, `rate limited (retry after ${res.headers.get("retry-after") ?? "?"}s)`);
    if (!res.ok) throw new RegistryError(name, `HTTP ${res.status}`);
    let raw = await res.text();
    if (raw.startsWith("event:") || raw.startsWith("data:")) {
      const line = raw.split(/\r?\n/).find((l) => l.startsWith("data:"));
      raw = line ? line.slice(5) : "{}";
    }
    const msg = JSON.parse(raw) as {
      error?: { message: string };
      result?: { isError?: boolean; content?: Array<{ type: string; text?: string }> };
    };
    if (msg.error) throw new RegistryError(name, msg.error.message);
    const text = msg.result?.content?.find((c) => c.type === "text")?.text ?? "null";
    if (msg.result?.isError) throw new RegistryError(name, text);
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  checkBadge(badge: string): Promise<BadgeCheck> {
    return this.call<BadgeCheck>("check_badge", { id: badge, network: this.network });
  }

  agentByTokenAddress(badge: string): Promise<AgentRecord | null> {
    return this.call<AgentRecord | null>("agent_by_token_address", { token_address: badge, network: this.network });
  }

  agentOf(tokenId: string | number): Promise<AgentRecord | null> {
    return this.call<AgentRecord | null>("agent_of", { token_id: String(tokenId), network: this.network });
  }

  // The contract rejects with -7102 when no binding exists; normalised to null.
  async ownerOfKey(key: ExternalKey): Promise<{ account: string; raw: unknown } | null> {
    try {
      const reg = await this.call<Record<string, unknown> | null>("owner_of_key", { external_key: key, network: this.network });
      if (!reg) return null;
      const account = extractAccount(reg);
      return account ? { account, raw: reg } : null;
    } catch (err) {
      if (err instanceof RegistryError && /ownerOfKey rejected|-7102/.test(err.message)) return null;
      throw err;
    }
  }

  async getMetadata(tokenId: string | number, key: string): Promise<{ hex: string; text?: string } | null> {
    const r = await this.call<Record<string, unknown> | null>("get_metadata", { token_id: String(tokenId), key, network: this.network });
    if (!r) return null;
    const hex = (r.value_hex ?? r.hex) as string | undefined;
    if (hex === undefined) return null;
    return { hex, text: (r.value_text ?? r.text) as string | undefined };
  }

  build(tool: `build_${string}`, args: Record<string, unknown>): Promise<BuildResult> {
    return this.call<BuildResult>(tool, { ...args, network: this.network });
  }
}

/** The Registration shape is not fully documented; accept the field names the service is known to use. */
export function extractAccount(reg: Record<string, unknown>): string | undefined {
  for (const k of ["concordium_account", "owner_account", "account", "owner"]) {
    const v = reg[k];
    if (typeof v === "string" && v.length > 40) return v;
  }
  const nested = reg.registration ?? reg.binding;
  if (nested && typeof nested === "object") return extractAccount(nested as Record<string, unknown>);
  return undefined;
}

export const registry = new RegistryClient();
