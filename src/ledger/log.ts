import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { config } from "../config.js";

// Evidence after the fact, not a guardrail: the head is pinned in CIS-8004 metadata recourse.logHead.
export interface LedgerEntry<T = Record<string, unknown>> {
  seq: number;
  ts: string;
  type: string;
  data: T;
  prev: string;
  hash: string;
}

export const GENESIS = "0".repeat(64);

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const keys = Object.keys(value as Record<string, unknown>)
    .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
}

export function entryHash(e: Omit<LedgerEntry, "hash">): string {
  return createHash("sha256").update(canonical({ seq: e.seq, ts: e.ts, type: e.type, data: e.data, prev: e.prev })).digest("hex");
}

export class Ledger {
  private entries: LedgerEntry[] = [];

  constructor(readonly path: string = join(config.dataDir, "ledger.jsonl")) {
    mkdirSync(dirname(path), { recursive: true });
    if (existsSync(path)) {
      this.entries = readFileSync(path, "utf8")
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => JSON.parse(l) as LedgerEntry);
      const bad = this.verify();
      if (bad !== null) throw new Error(`ledger chain broken at seq ${bad} (${path})`);
    }
  }

  head(): string {
    return this.entries.at(-1)?.hash ?? GENESIS;
  }

  size(): number {
    return this.entries.length;
  }

  append<T extends Record<string, unknown>>(type: string, data: T): LedgerEntry<T> {
    const base = { seq: this.entries.length, ts: new Date().toISOString(), type, data, prev: this.head() };
    const entry = { ...base, hash: entryHash(base) } as LedgerEntry<T>;
    appendFileSync(this.path, `${JSON.stringify(entry)}\n`);
    this.entries.push(entry as LedgerEntry);
    return entry;
  }

  all(): readonly LedgerEntry[] {
    return this.entries;
  }

  /** Returns the seq of the first broken link, or null when the chain is intact. */
  verify(): number | null {
    let prev = GENESIS;
    for (const e of this.entries) {
      if (e.prev !== prev || entryHash(e) !== e.hash) return e.seq;
      prev = e.hash;
    }
    return null;
  }

  forPull(repo: string, pull: number): LedgerEntry[] {
    const r = repo.toLowerCase();
    return this.entries.filter((e) => (e.data as { repo?: string }).repo?.toLowerCase() === r && (e.data as { pull?: number }).pull === pull);
  }
}
