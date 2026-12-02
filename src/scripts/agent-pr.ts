import { required } from "../config.js";
import { args, need } from "./args.js";

// Usage: pnpm agent:pr --repo owner/name [--role CONTRIBUTOR] [--title "Fix typo"] [--badge]
// Opens a real pull request as the agent's own GitHub account (fork, branch, one-line change).
const a = args();
const repo = need(a, "repo");
const role = typeof a.role === "string" ? a.role : "CONTRIBUTOR";
const token = required(`${role}_GITHUB_TOKEN`);
const title = typeof a.title === "string" ? a.title : "Clarify the README";
const badge = a.badge === true ? process.env[`${role}_BADGE`] : undefined;

async function gh<T = Record<string, any>>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "content-type": "application/json" },
  });
  if (!res.ok) throw new Error(`GitHub ${init?.method ?? "GET"} ${path}: HTTP ${res.status} ${await res.text()}`);
  return res.status === 204 ? ({} as T) : ((await res.json()) as T);
}

const me = (await gh<{ login: string }>("/user")).login;
const [, name] = repo.split("/");
await gh(`/repos/${repo}/forks`, { method: "POST", body: "{}" }).catch(() => undefined);
const fork = `${me}/${name}`;
for (let i = 0; i < 20; i++) {
  try {
    await gh(`/repos/${fork}`);
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 2000));
  }
}
await gh(`/repos/${fork}/merge-upstream`, { method: "POST", body: JSON.stringify({ branch: "main" }) }).catch(() => undefined);
const base = await gh<{ object: { sha: string } }>(`/repos/${fork}/git/ref/heads/main`);
const branch = `agent-${Date.now().toString(36)}`;
await gh(`/repos/${fork}/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: base.object.sha }) });
const readme = await gh<{ content: string; sha: string }>(`/repos/${fork}/contents/README.md?ref=${branch}`);
const text = Buffer.from(readme.content, "base64").toString("utf8").trimEnd() + `\n\nSmall wording fix proposed by ${me} (${new Date().toISOString().slice(0, 10)}).\n`;
await gh(`/repos/${fork}/contents/README.md`, {
  method: "PUT",
  body: JSON.stringify({ message: title, content: Buffer.from(text).toString("base64"), sha: readme.sha, branch }),
});
const body = `A small documentation fix.${badge ? `\n\nrecourse-badge: ${badge}` : ""}`;
const pr = await gh<{ number: number; html_url: string }>(`/repos/${repo}/pulls`, {
  method: "POST",
  body: JSON.stringify({ title, head: `${me}:${branch}`, base: "main", body }),
});
console.log(`opened #${pr.number} as ${me}: ${pr.html_url}`);
process.exit(0);
