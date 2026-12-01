import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { config } from "../config.js";
import type { Denylist } from "../attest/verify.js";

interface Entry {
  badge: string;
  owner: string;
  reason: string;
}

// No same-person proof exists on Concordium, so a fresh identity escapes this list by design.
export class BadgeDenylist implements Denylist {
  private entries = new Map<string, Entry>();

  constructor(private readonly path = join(config.dataDir, "DENOUNCED.badges")) {
    mkdirSync(dirname(path), { recursive: true });
    if (existsSync(path)) this.merge(readFileSync(path, "utf8"));
  }

  static line(e: Entry): string {
    return `${e.badge} ${e.owner || "-"} ${e.reason.replace(/\s+/g, " ").trim()}`;
  }

  merge(text: string): void {
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const [badge, owner, ...reason] = line.split(/\s+/);
      if (badge) this.entries.set(badge, { badge, owner: owner && owner !== "-" ? owner : "", reason: reason.join(" ") });
    }
  }

  add(badge: string, owner: string, reason: string): string {
    const e = { badge, owner, reason };
    this.entries.set(badge, e);
    writeFileSync(this.path, `${this.serialize()}\n`);
    return BadgeDenylist.line(e);
  }

  serialize(): string {
    return ["# Recourse DENOUNCED.badges: <badge> <owner_account> <reason>", ...[...this.entries.values()].map(BadgeDenylist.line)].join("\n");
  }

  hasBadge(badge: string): boolean {
    return this.entries.has(badge);
  }

  hasAccount(account: string): boolean {
    for (const e of this.entries.values()) if (e.owner === account) return true;
    return false;
  }
}
