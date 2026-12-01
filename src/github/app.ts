import { randomBytes } from "node:crypto";
import { App, type Octokit } from "octokit";
import { required, secret } from "../config.js";
import type { PullContext } from "../attest/verify.js";
import { parsePolicy, parseVouched, type Policy } from "./policy.js";

/** GitHub REST API version that documents the pull-request bypass list (Interactions API). */
const API_VERSION = "2026-03-10";
const MARKER = "<!-- recourse:status -->";

export function split(repo: string): { owner: string; repo: string } {
  const [owner, name] = repo.split("/");
  if (!owner || !name) throw new Error(`expected owner/repo, got ${repo}`);
  return { owner, repo: name };
}

// GitHub App, not GITHUB_TOKEN: the bypass list needs Administration: write.
export class GitHub {
  readonly app: App;
  private installs = new Map<string, Octokit>();

  constructor() {
    const privateKey = secret("GITHUB_APP_PRIVATE_KEY");
    if (!privateKey) throw new Error("Missing GITHUB_APP_PRIVATE_KEY or GITHUB_APP_PRIVATE_KEY_PATH");
    this.app = new App({
      appId: required("GITHUB_APP_ID"),
      privateKey,
      // Without a configured secret, use an unguessable one so no webhook can ever verify.
      webhooks: { secret: process.env.GITHUB_WEBHOOK_SECRET || randomBytes(32).toString("hex") },
    });
  }

  async kit(fullRepo: string): Promise<Octokit> {
    const key = fullRepo.toLowerCase();
    const cached = this.installs.get(key);
    if (cached) return cached;
    const { owner, repo } = split(fullRepo);
    const { data } = await this.app.octokit.request("GET /repos/{owner}/{repo}/installation", { owner, repo });
    const kit = await this.app.getInstallationOctokit(data.id);
    this.installs.set(key, kit);
    return kit;
  }

  async getPull(fullRepo: string, pull: number): Promise<(PullContext & { merged: boolean; labels: string[]; authorType: string; createdAt: string }) | null> {
    const kit = await this.kit(fullRepo);
    try {
      const { data } = await kit.rest.pulls.get({ ...split(fullRepo), pull_number: pull });
      return {
        state: data.state as "open" | "closed",
        headSha: data.head.sha,
        author: data.user?.login ?? "",
        authorType: data.user?.type ?? "User",
        body: data.body ?? null,
        merged: data.merged,
        labels: data.labels.map((l) => l.name ?? "").filter(Boolean),
        createdAt: data.created_at,
      };
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null;
      throw err;
    }
  }

  async readFile(fullRepo: string, path: string): Promise<{ text: string; sha: string } | null> {
    const kit = await this.kit(fullRepo);
    try {
      const { data } = await kit.rest.repos.getContent({ ...split(fullRepo), path });
      if (Array.isArray(data) || data.type !== "file") return null;
      return { text: Buffer.from(data.content, "base64").toString("utf8"), sha: data.sha };
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null;
      throw err;
    }
  }

  async policy(fullRepo: string): Promise<Policy> {
    const f = await this.readFile(fullRepo, ".github/recourse.yml");
    return parsePolicy(f?.text ?? null);
  }

  /** Vouch compatibility: honour a repo's own VOUCHED.td if it has one. */
  async vouchState(fullRepo: string, login: string): Promise<"vouched" | "denounced" | "unknown"> {
    const f = (await this.readFile(fullRepo, ".github/VOUCHED.td")) ?? (await this.readFile(fullRepo, "VOUCHED.td"));
    const { vouched, denounced } = parseVouched(f?.text ?? null);
    const l = login.toLowerCase();
    if (denounced.has(l)) return "denounced";
    if (vouched.has(l)) return "vouched";
    return "unknown";
  }

  async hasWriteAccess(fullRepo: string, login: string): Promise<boolean> {
    const kit = await this.kit(fullRepo);
    try {
      const { data } = await kit.rest.repos.getCollaboratorPermissionLevel({ ...split(fullRepo), username: login });
      return ["admin", "maintain", "write"].includes(data.role_name ?? data.permission);
    } catch {
      return false;
    }
  }

  /** Creates or updates the single Recourse status comment on a PR. */
  async upsertStatus(fullRepo: string, pull: number, body: string): Promise<void> {
    const kit = await this.kit(fullRepo);
    const { owner, repo } = split(fullRepo);
    const comments = await kit.paginate(kit.rest.issues.listComments, { owner, repo, issue_number: pull, per_page: 100 });
    const mine = comments.find((c) => c.body?.includes(MARKER));
    const text = `${MARKER}\n${body}`;
    if (mine) await kit.rest.issues.updateComment({ owner, repo, comment_id: mine.id, body: text });
    else await kit.rest.issues.createComment({ owner, repo, issue_number: pull, body: text });
  }

  async setLabels(fullRepo: string, pull: number, add: string[], remove: string[] = []): Promise<void> {
    const kit = await this.kit(fullRepo);
    const { owner, repo } = split(fullRepo);
    for (const name of remove) {
      await kit.rest.issues.removeLabel({ owner, repo, issue_number: pull, name }).catch(() => undefined);
    }
    if (add.length) await kit.rest.issues.addLabels({ owner, repo, issue_number: pull, labels: add });
  }

  async closePull(fullRepo: string, pull: number): Promise<void> {
    const kit = await this.kit(fullRepo);
    await kit.rest.pulls.update({ ...split(fullRepo), pull_number: pull, state: "closed" });
  }

  /** PUT adds users to the pull-request cap bypass list (max 100 entries per repo). */
  async bypassAdd(fullRepo: string, login: string): Promise<{ ok: boolean; status: number; message?: string }> {
    return this.bypass("PUT", fullRepo, login);
  }

  /** DELETE removes them again (used when a PR is closed as spam). */
  async bypassRemove(fullRepo: string, login: string): Promise<{ ok: boolean; status: number; message?: string }> {
    return this.bypass("DELETE", fullRepo, login);
  }

  async bypassList(fullRepo: string): Promise<string[]> {
    const kit = await this.kit(fullRepo);
    const { data } = await kit.request("GET /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list", {
      ...split(fullRepo),
      headers: { "X-GitHub-Api-Version": API_VERSION },
    });
    const list = (Array.isArray(data) ? data : ((data as { users?: unknown[] }).users ?? [])) as Array<string | { login?: string }>;
    return list.map((u) => (typeof u === "string" ? u : (u.login ?? ""))).filter(Boolean);
  }

  private async bypass(method: "PUT" | "DELETE", fullRepo: string, login: string) {
    const kit = await this.kit(fullRepo);
    try {
      const res = await kit.request(`${method} /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list`, {
        ...split(fullRepo),
        users: [login],
        headers: { "X-GitHub-Api-Version": API_VERSION },
      });
      return { ok: true, status: res.status };
    } catch (err) {
      const e = err as { status?: number; message?: string };
      return { ok: false, status: e.status ?? 0, message: e.message };
    }
  }

  /** Creates or updates a file only if it is still at `sha`; false on a concurrent change. */
  async writeFileIfUnchanged(fullRepo: string, path: string, content: string, sha: string | undefined, message: string): Promise<boolean> {
    const kit = await this.kit(fullRepo);
    try {
      await kit.rest.repos.createOrUpdateFileContents({ ...split(fullRepo), path, message, content: Buffer.from(content).toString("base64"), sha });
      return true;
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 409 || status === 422) return false;
      throw err;
    }
  }

  /** Writes a whole file (used to publish Agent Cards to a public repo). */
  async putFile(fullRepo: string, path: string, content: string, message: string): Promise<void> {
    const kit = await this.kit(fullRepo);
    const existing = await this.readFile(fullRepo, path);
    if (existing?.text === content) return;
    await kit.rest.repos.createOrUpdateFileContents({
      ...split(fullRepo),
      path,
      message,
      content: Buffer.from(content).toString("base64"),
      sha: existing?.sha,
    });
  }

  /** Appends a line to a file in the shared trust repo (creates the file if needed). */
  async appendLine(fullRepo: string, path: string, line: string, message: string): Promise<void> {
    const kit = await this.kit(fullRepo);
    const existing = await this.readFile(fullRepo, path);
    const lines = (existing?.text ?? "").split(/\r?\n/).filter((l) => l.length > 0);
    if (lines.includes(line)) return;
    lines.push(line);
    await kit.rest.repos.createOrUpdateFileContents({
      ...split(fullRepo),
      path,
      message,
      content: Buffer.from(`${lines.join("\n")}\n`).toString("base64"),
      sha: existing?.sha,
    });
  }

  /** Repositories this App is installed on (for poll mode). */
  async *repositories(): AsyncGenerator<string> {
    for await (const { repository } of this.app.eachRepository.iterator()) yield repository.full_name;
  }
}
