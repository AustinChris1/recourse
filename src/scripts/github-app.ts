import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { exec } from "node:child_process";
import { args } from "./args.js";
import { setEnv } from "./envfile.js";

// Usage: pnpm github:app --name recourse-yourname [--url https://recourse-kohl.vercel.app]
// GitHub's App manifest flow: every permission and the webhook arrive pre-filled; you click Create once.
const a = args();
const name = typeof a.name === "string" ? a.name : `recourse-${randomBytes(3).toString("hex")}`;
const site = (typeof a.url === "string" ? a.url : "https://recourse-kohl.vercel.app").replace(/\/$/, "");
const port = 8403;
const state = randomBytes(16).toString("hex");

const manifest = {
  name,
  url: site,
  description: "Recourse: AI agents show a Verified by Concordium badge, a CIS-8-bound key and an x402 fee before skipping GitHub's pull-request limit.",
  hook_attributes: { url: `${site}/github/webhook`, active: true },
  redirect_url: `http://localhost:${port}/callback`,
  public: false,
  default_permissions: { administration: "write", contents: "write", issues: "write", pull_requests: "write", metadata: "read" },
  default_events: ["pull_request"],
};

const page = `<!doctype html><meta charset="utf-8"><title>Create the Recourse GitHub App</title>
<body style="font-family:system-ui;background:#101318;color:#F4F5F2;display:grid;place-items:center;height:100vh;margin:0">
<form method="post" action="https://github.com/settings/apps/new?state=${state}" style="text-align:center">
<p>Creating GitHub App <b>${name}</b> with Administration, Contents, Issues and Pull requests write, webhook to ${site}/github/webhook.</p>
<input type="hidden" name="manifest" value='${JSON.stringify(manifest).replace(/'/g, "&#39;")}'>
<button style="font-size:18px;padding:12px 22px;background:#E4572E;color:#101318;border:0;border-radius:10px;cursor:pointer">Continue to GitHub</button>
</form></body>`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  if (url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html" }).end(page);
    return;
  }
  if (url.pathname === "/callback") {
    if (url.searchParams.get("state") !== state) {
      res.writeHead(400).end("State mismatch; start again with pnpm github:app");
      return;
    }
    const code = url.searchParams.get("code");
    const r = await fetch(`https://api.github.com/app-manifests/${code}/conversions`, { method: "POST", headers: { accept: "application/vnd.github+json" } });
    if (!r.ok) {
      res.writeHead(500).end(`GitHub refused the conversion: HTTP ${r.status}`);
      return;
    }
    const app = (await r.json()) as { id: number; slug: string; pem: string; webhook_secret: string; html_url: string };
    writeFileSync("recourse-app.pem", app.pem);
    setEnv({ GITHUB_APP_ID: String(app.id), GITHUB_APP_PRIVATE_KEY_PATH: "./recourse-app.pem", GITHUB_WEBHOOK_SECRET: app.webhook_secret });
    const install = `https://github.com/apps/${app.slug}/installations/new`;
    res.writeHead(302, { location: install }).end();
    console.log(`\nCreated ${app.html_url}`);
    console.log("Saved GITHUB_APP_ID, GITHUB_WEBHOOK_SECRET and recourse-app.pem into .env (not printed).");
    console.log(`Now install it on your trust and demo repos: ${install}`);
    setTimeout(() => process.exit(0), 500);
  }
});

server.listen(port, () => {
  const open = `http://localhost:${port}/`;
  console.log(`Opening ${open} (click "Continue to GitHub", then "Create GitHub App")`);
  exec(process.platform === "win32" ? `start "" "${open}"` : process.platform === "darwin" ? `open ${open}` : `xdg-open ${open}`);
});
