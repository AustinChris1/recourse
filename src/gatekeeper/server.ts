import { readFileSync, existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { config } from "../config.js";
import { loadSigner, submitBuild, transfer } from "../chain/concordium.js";
import { GitHub } from "../github/app.js";
import { Ledger } from "../ledger/log.js";
import { registry } from "../registry/client.js";
import { BadgeDenylist } from "./denylist.js";
import { Gatekeeper, type AttestRequest } from "./engine.js";
import { TriagePayments } from "./x402.js";

const maintainer = loadSigner("MAINTAINER");
const sponsor = loadSigner("SPONSOR");
const gh = new GitHub();
const ledger = new Ledger();
const denylist = new BadgeDenylist();
const trustRepo = process.env.RECOURSE_TRUST_REPO || undefined;

const engine = new Gatekeeper({
  gh,
  registry,
  payments: new TriagePayments(maintainer, sponsor),
  ledger,
  denylist,
  maintainer,
  sponsor,
  transfer,
  submitBuild,
  trustRepo,
  gatekeeperBadge: process.env.GATEKEEPER_BADGE || undefined,
  gatekeeperTokenId: process.env.GATEKEEPER_TOKEN_ID || undefined,
  publicUrl: config.publicUrl,
});

const log = (...args: unknown[]) => console.log(new Date().toISOString(), ...args);

async function syncTrustRepo() {
  if (!trustRepo) return;
  const f = await gh.readFile(trustRepo, "DENOUNCED.badges").catch(() => null);
  if (f) denylist.merge(f.text);
}

// ---- GitHub events -------------------------------------------------------------------
gh.app.webhooks.on(["pull_request.opened", "pull_request.reopened"], async ({ payload }) => {
  log("opened", payload.repository.full_name, payload.pull_request.number, await engine.onOpened(payload.repository.full_name, payload.pull_request.number));
});
gh.app.webhooks.on("pull_request.closed", async ({ payload }) => {
  log("closed", payload.repository.full_name, payload.pull_request.number, await engine.onClosed(payload.repository.full_name, payload.pull_request.number));
});
gh.app.webhooks.on("pull_request.labeled", async ({ payload }) => {
  const label = payload.label?.name ?? "";
  log("labeled", payload.repository.full_name, payload.pull_request.number, label, await engine.onLabeled(payload.repository.full_name, payload.pull_request.number, label));
});
gh.app.webhooks.onError((err) => log("webhook error", err.message));

// ---- HTTP ----------------------------------------------------------------------------
const app = new Hono();

app.get("/", (c) =>
  c.json({
    service: "Recourse gatekeeper",
    network: config.network,
    attest: `${config.publicUrl}/v1/attest`,
    gatekeeperBadge: process.env.GATEKEEPER_BADGE ?? null,
    ledger: { head: ledger.head(), size: ledger.size(), intact: ledger.verify() === null },
  }),
);
app.get("/healthz", (c) => c.json({ ok: true }));

/** The gatekeeper's own Agent Card, served byte-for-byte so its SHA-256 matches the on-chain pin. */
app.get("/.well-known/agent-card.json", (c) => {
  const path = process.env.GATEKEEPER_CARD_PATH ?? "agents/gatekeeper.card.json";
  if (!existsSync(path)) return c.json({ error: "card not published yet" }, 404);
  return c.body(readFileSync(path), 200, { "content-type": "application/json" });
});

app.post("/v1/attest", async (c) => {
  let body: AttestRequest;
  try {
    body = await c.req.json<AttestRequest>();
  } catch {
    return c.json({ error: "invalid JSON" }, 400);
  }
  try {
    const result = await engine.attest(body, c.req.header("PAYMENT-SIGNATURE") ?? c.req.header("X-PAYMENT"));
    log("attest", body.attestation?.repo, body.attestation?.pull, result.status);
    return c.json(result.body as object, result.status as 200, result.headers);
  } catch (err) {
    log("attest error", err);
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.get("/v1/evidence/:owner/:repo/:pull", (c) => {
  const { owner, repo, pull } = c.req.param();
  return c.json(engine.evidence(`${owner}/${repo}`, Number(pull)));
});

app.get("/v1/ledger", (c) => c.json({ head: ledger.head(), size: ledger.size(), intact: ledger.verify() === null, entries: ledger.all().slice(-50) }));

app.post("/v1/ledger/anchor", async (c) => {
  if (c.req.header("authorization") !== `Bearer ${process.env.RECOURSE_ADMIN_TOKEN ?? ""}` || !process.env.RECOURSE_ADMIN_TOKEN) {
    return c.json({ error: "unauthorized" }, 401);
  }
  return c.json(await engine.anchor());
});

app.post("/github/webhook", async (c) => {
  const raw = await c.req.text();
  try {
    await gh.app.webhooks.verifyAndReceive({
      id: c.req.header("x-github-delivery") ?? "",
      name: c.req.header("x-github-event") as never,
      signature: c.req.header("x-hub-signature-256") ?? "",
      payload: raw,
    });
    return c.text("ok");
  } catch (err) {
    log("webhook rejected", (err as Error).message);
    return c.text("bad signature", 401);
  }
});

// ---- Poll mode (no public URL needed for GitHub events) ------------------------------
async function poll() {
  for await (const repo of gh.repositories()) {
    const kit = await gh.kit(repo);
    const [owner, name] = repo.split("/") as [string, string];
    const open = await kit.rest.pulls.list({ owner, repo: name, state: "open", per_page: 30 });
    for (const pr of open.data) {
      const r = await engine.onOpened(repo, pr.number);
      if (r !== "already" && r !== "skipped") log("poll opened", repo, pr.number, r);
      if (pr.labels.some((l) => l.name === "recourse:spam")) log("poll labeled", repo, pr.number, await engine.onLabeled(repo, pr.number, "recourse:spam"));
      if (await engine.expireIfDue(repo, pr.number)) log("poll expired", repo, pr.number);
    }
    const closed = await kit.rest.pulls.list({ owner, repo: name, state: "closed", sort: "updated", direction: "desc", per_page: 15 });
    for (const pr of closed.data) {
      const r = await engine.onClosed(repo, pr.number);
      if (r !== "noop") log("poll closed", repo, pr.number, r);
    }
  }
}

await syncTrustRepo();
serve({ fetch: app.fetch, port: config.port }, () => {
  log(`Recourse gatekeeper on :${config.port} (${config.network}), public URL ${config.publicUrl}`);
  log(`maintainer ${maintainer.base58}, sponsor ${sponsor.base58}, trust repo ${trustRepo ?? "(none)"}`);
});

if ((process.env.RECOURSE_MODE ?? "poll") === "poll") {
  const every = Number(process.env.RECOURSE_POLL_SECONDS ?? 20) * 1000;
  const tick = async () => {
    try {
      await syncTrustRepo();
      await poll();
    } catch (err) {
      log("poll error", (err as Error).message);
    } finally {
      setTimeout(tick, every);
    }
  };
  void tick();
}
