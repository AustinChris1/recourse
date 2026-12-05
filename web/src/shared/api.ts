import { useCallback, useEffect, useRef, useState } from "react";

export interface Status {
  service: string;
  network: string;
  caip2: string;
  contracts: { cis8004: number; cis8: number };
  explorer: string;
  attest: string;
  gatekeeperBadge: string | null;
  maintainer: string | null;
  sponsor: string | null;
  trustRepo: string | null;
  configured: boolean;
  missing: string[];
  error?: string;
  ledger: null | {
    head: string;
    size: number;
    intact: boolean;
    counts: Record<string, number>;
    lastAnchor: null | { head: string; seq: number; tx: string; success: boolean };
  };
}

export interface Network {
  network: string;
  blockHeight: number;
  blockHash: string;
  agentsRegistered: number;
  contracts: { cis8004: number; cis8: number };
  at: string;
}

export interface BadgeCheck {
  token_id: number;
  token_address: string;
  agent_uri?: string;
  http_status?: number;
  on_chain?: { owner_account: string; status: string; agent_uri?: string; metadata_hash_hex?: string };
  checks: Record<string, boolean>;
  badge_valid: boolean;
  issues: Array<{ severity: string; field: string; message: string }>;
  network: string;
  error?: string;
}

export interface LedgerEntry {
  seq: number;
  ts: string;
  type: string;
  data: Record<string, unknown>;
  prev: string;
  hash: string;
}

export interface Ledger {
  head: string;
  size: number;
  intact: boolean;
  entries: LedgerEntry[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, headers: { accept: "application/json" } });
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(res.ok ? "The server sent something that is not JSON." : `HTTP ${res.status}`, res.status);
  }
  if (!res.ok) throw new ApiError((body as { error?: string }).error ?? `HTTP ${res.status}`, res.status);
  return body as T;
}

export interface Live<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  updatedAt: number | undefined;
  refresh: () => void;
}

// Polls a JSON endpoint; keeps the last good value while a refresh is in flight or fails.
export function useLive<T>(path: string | null, everyMs = 0): Live<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(!!path);
  const [updatedAt, setUpdatedAt] = useState<number>();
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const mounted = useRef(true);
  useEffect(() => () => void (mounted.current = false), []);

  useEffect(() => {
    if (!path) return;
    const ctl = new AbortController();
    setLoading(true);
    getJson<T>(path, ctl.signal)
      .then((d) => {
        if (!mounted.current) return;
        setData(d);
        setError(undefined);
        setUpdatedAt(Date.now());
      })
      .catch((e: unknown) => {
        if (!mounted.current || (e as Error).name === "AbortError") return;
        setError((e as Error).message);
      })
      .finally(() => mounted.current && setLoading(false));
    return () => ctl.abort();
  }, [path, tick]);

  useEffect(() => {
    if (!everyMs || !path) return;
    const id = setInterval(() => document.visibilityState === "visible" && refresh(), everyMs);
    return () => clearInterval(id);
  }, [everyMs, path, refresh]);

  return { data, error, loading, updatedAt, refresh };
}

export const REPO_URL = "https://github.com/AustinChris1/recourse";
export const DEMO_VIDEO = "https://youtu.be/vtEm3uRqBtU";
export const BADGE_REST = "https://agent-registry-mcp.concordium.com/v1/check-badge";
// A real testnet agent (token 0) whose Agent Card URL returns 404: a genuine failing badge.
export const FAILING_BADGE = "JyP9TtQC3HCNrTYR3sc2T";
