// Opens a real pull request as an agent's own GitHub account: fork, branch, one-line change.
export async function openAgentPr(opts: { repo: string; token: string; title: string; badge?: string }): Promise<{ number: number; url: string; author: string }> {
  const gh = async <T = Record<string, any>>(path: string, init?: RequestInit): Promise<T> => {
    // Retries dropped connections only; GitHub's own HTTP errors are reported as they are.
    let res: Response | undefined;
    for (let i = 0; !res; i++) {
      try {
        res = await fetch(`https://api.github.com${path}`, {
          ...init,
          headers: { accept: "application/vnd.github+json", authorization: `Bearer ${opts.token}`, "content-type": "application/json" },
        });
      } catch (err) {
        if (i >= 3) throw new Error(`cannot reach GitHub (${(err as Error).message}); check the connection`);
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
    }
    if (!res.ok) throw new Error(`GitHub ${init?.method ?? "GET"} ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.status === 204 ? ({} as T) : ((await res.json()) as T);
  };
  const me = (await gh<{ login: string }>("/user")).login;
  const name = opts.repo.split("/")[1]!;
  await gh(`/repos/${opts.repo}/forks`, { method: "POST", body: "{}" }).catch(() => undefined);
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
  const text = `${Buffer.from(readme.content, "base64").toString("utf8").trimEnd()}\n\nSmall wording fix proposed by ${me} (${new Date().toISOString().slice(0, 16)}).\n`;
  await gh(`/repos/${fork}/contents/README.md`, {
    method: "PUT",
    body: JSON.stringify({ message: opts.title, content: Buffer.from(text).toString("base64"), sha: readme.sha, branch }),
  });
  const body = `A small documentation fix.${opts.badge ? `\n\nrecourse-badge: ${opts.badge}` : ""}`;
  const pr = await gh<{ number: number; html_url: string }>(`/repos/${opts.repo}/pulls`, {
    method: "POST",
    body: JSON.stringify({ title: opts.title, head: `${me}:${branch}`, base: "main", body }),
  });
  return { number: pr.number, url: pr.html_url, author: me };
}
