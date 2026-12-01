import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Redis } from "@upstash/redis";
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

// append() must succeed only when entry.prev is the stored head, so concurrent writers can't fork the chain.
export interface LedgerStore {
  load(): Promise<LedgerEntry[]>;
  append(entry: LedgerEntry): Promise<boolean>;
}

export class FileStore implements LedgerStore {
  constructor(readonly path: string = join(config.dataDir, "ledger.jsonl")) {
    mkdirSync(dirname(path), { recursive: true });
  }
  async load(): Promise<LedgerEntry[]> {
    if (!existsSync(this.path)) return [];
    return readFileSync(this.path, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as LedgerEntry);
  }
  async append(entry: LedgerEntry): Promise<boolean> {
    const all = await this.load();
    if ((all.at(-1)?.hash ?? GENESIS) !== entry.prev) return false;
    appendFileSync(this.path, `${JSON.stringify(entry)}\n`);
    return true;
  }
}

const APPEND_LUA = `
local head = redis.call('GET', KEYS[2]) or ARGV[3]
if head ~= ARGV[1] then return 0 end
redis.call('RPUSH', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[4])
return 1`;

export class RedisStore implements LedgerStore {
  constructor(
    private readonly redis: Pick<Redis, "lrange" | "eval">,
    private readonly key = "recourse:ledger",
  ) {}
  async load(): Promise<LedgerEntry[]> {
    const rows = await this.redis.lrange<string>(this.key, 0, -1);
    return rows.map((r) => (typeof r === "string" ? (JSON.parse(r) as LedgerEntry) : (r as LedgerEntry)));
  }
  async append(entry: LedgerEntry): Promise<boolean> {
    const ok = await this.redis.eval(APPEND_LUA, [this.key, `${this.key}:head`], [entry.prev, JSON.stringify(entry), GENESIS, entry.hash]);
    return Number(ok) === 1;
  }
}

// The GitHub contents API refuses a write whose sha is stale, which is exactly compare-and-set.
export interface RepoFiles {
  readFile(repo: string, path: string): Promise<{ text: string; sha: string } | null>;
  writeFileIfUnchanged(repo: string, path: string, content: string, sha: string | undefined, message: string): Promise<boolean>;
}

/** The audit log as a JSONL file in the public trust repo: no extra database, readable by anyone. */
export class GitHubStore implements LedgerStore {
  private sha: string | undefined;
  constructor(
    private readonly gh: RepoFiles,
    private readonly repo: string,
    private readonly path = "ledger/recourse.jsonl",
  ) {}
  async load(): Promise<LedgerEntry[]> {
    const f = await this.gh.readFile(this.repo, this.path);
    this.sha = f?.sha;
    return (f?.text ?? "").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as LedgerEntry);
  }
  async append(entry: LedgerEntry): Promise<boolean> {
    const f = await this.gh.readFile(this.repo, this.path);
    const lines = (f?.text ?? "").split(/\r?\n/).filter(Boolean);
    const head = lines.length ? (JSON.parse(lines[lines.length - 1]!) as LedgerEntry).hash : GENESIS;
    if (head !== entry.prev) return false;
    const ok = await this.gh.writeFileIfUnchanged(this.repo, this.path, `${[...lines, JSON.stringify(entry)].join("\n")}\n`, f?.sha, `recourse: ${entry.type} #${entry.seq}`);
    if (ok) this.sha = undefined;
    return ok;
  }
}

/** Upstash if configured; else the trust repo on GitHub; else a local file for development. */
export function defaultStore(gh?: RepoFiles): LedgerStore {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) return new RedisStore(new Redis({ url, token, automaticDeserialization: false }));
  const trust = process.env.RECOURSE_TRUST_REPO;
  if (gh && trust && (process.env.VERCEL || process.env.RECOURSE_LEDGER === "github")) return new GitHubStore(gh, trust);
  if (process.env.VERCEL) throw new Error("On Vercel the ledger needs RECOURSE_TRUST_REPO (stored in that repo) or Upstash Redis");
  return new FileStore();
}

export class Ledger {
  private entries: LedgerEntry[] = [];

  private constructor(private readonly store: LedgerStore) {}

  static async open(store: LedgerStore = defaultStore()): Promise<Ledger> {
    const l = new Ledger(store);
    await l.refresh();
    return l;
  }

  /** Reloads from the store; serverless instances call this at the start of each request. */
  async refresh(): Promise<void> {
    this.entries = await this.store.load();
    const bad = this.verify();
    if (bad !== null) throw new Error(`ledger chain broken at seq ${bad}`);
  }

  head(): string {
    return this.entries.at(-1)?.hash ?? GENESIS;
  }

  size(): number {
    return this.entries.length;
  }

  async append<T extends Record<string, unknown>>(type: string, data: T): Promise<LedgerEntry<T>> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const base = { seq: this.entries.length, ts: new Date().toISOString(), type, data, prev: this.head() };
      const entry = { ...base, hash: entryHash(base) } as LedgerEntry<T>;
      if (await this.store.append(entry as LedgerEntry)) {
        this.entries.push(entry as LedgerEntry);
        return entry;
      }
      await this.refresh();
    }
    throw new Error("ledger append kept conflicting with concurrent writers");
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
