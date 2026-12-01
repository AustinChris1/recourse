import { waitUntil } from "@vercel/functions";
import { Hono } from "hono";
import { config } from "../config.js";
import { loadSigner, submitBuild, transfer } from "../chain/concordium.js";
import { GitHub } from "../github/app.js";
import { Ledger } from "../ledger/log.js";
import { registry } from "../registry/client.js";
import { BadgeDenylist } from "./denylist.js";
import { Gatekeeper, type AttestRequest } from "./engine.js";
import { TriagePayments } from "./x402.js";

export const log = (...args: unknown[]) => console.log(new Date().toISOString(), ...args);

export interface Ctx {
  engine: Gatekeeper;
  ledger: Ledger;
  gh: GitHub;
  denylist: BadgeDenylist;
  trustRepo?: string;
}

let ctxPromise: Promise<Ctx> | undefined;

// Built once per process (or warm serverless instance); every request then refreshes shared state.
export function ctx(): Promise<Ctx> {
  ctxPromise ??= (async () => {
    const maintainer = loadSigner("MAINTAINER");
    const sponsor = loadSigner("SPONSOR");
    const gh = new GitHub();
    const ledger = await Ledger.open();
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
    registerWebhooks(gh, engine);
    return { engine, ledger, gh, denylist, trustRepo };
  })();
  ctxPromise.catch(() => (ctxPromise = undefined));
  return ctxPromise;
}

/** Pulls the latest ledger and shared denylist so state written by other instances is seen. */
export async function fresh(): Promise<Ctx> {
  const c = await ctx();
  await c.ledger.refresh();
  if (c.trustRepo) {
    const f = await c.gh.readFile(c.trustRepo, "DENOUNCED.badges").catch(() => null);
    if (f) c.denylist.merge(f.text);
  }
  return c;
}

function registerWebhooks(gh: GitHub, engine: Gatekeeper) {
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
}

/** One pass over a repo: gate new PRs, expire overdue ones, settle closed and spam-labelled ones. */
export async function sweepRepo(c: Ctx, repo: string): Promise<void> {
  const kit = await c.gh.kit(repo);
  const [owner, name] = repo.split("/") as [string, string];
  const policy = await c.gh.policy(repo);
  const open = await kit.rest.pulls.list({ owner, repo: name, state: "open", per_page: 30 });
  for (const pr of open.data) {
    const r = await c.engine.onOpened(repo, pr.number);
    if (r !== "already" && r !== "skipped") log("sweep opened", repo, pr.number, r);
    if (pr.labels.some((l) => l.name === policy.labels.spam)) log("sweep labeled", repo, pr.number, await c.engine.onLabeled(repo, pr.number, policy.labels.spam));
    if (await c.engine.expireIfDue(repo, pr.number)) log("sweep expired", repo, pr.number);
  }
  const closed = await kit.rest.pulls.list({ owner, repo: name, state: "closed", sort: "updated", direction: "desc", per_page: 15 });
  for (const pr of closed.data) {
    const r = await c.engine.onClosed(repo, pr.number);
    if (r !== "noop") log("sweep closed", repo, pr.number, r);
  }
}

export async function sweepAll(c: Ctx): Promise<string[]> {
  const repos: string[] = [];
  for await (const repo of c.gh.repositories()) {
    if (repo.toLowerCase() === c.trustRepo?.toLowerCase()) continue;
    repos.push(repo);
    await sweepRepo(c, repo).catch((err) => log("sweep error", repo, (err as Error).message));
  }
  return repos;
}

const app = new Hono();

app.get("/", async (c) => {
  const { ledger } = await fresh();
  return c.json({
    service: "Recourse gatekeeper",
    network: config.network,
    attest: `${config.publicUrl}/v1/attest`,
    gatekeeperBadge: process.env.GATEKEEPER_BADGE ?? null,
    ledger: { head: ledger.head(), size: ledger.size(), intact: ledger.verify() === null },
  });
});
app.get("/healthz", (c) => c.json({ ok: true }));

app.post("/v1/attest", async (c) => {
  let body: AttestRequest;
  try {
    body = await c.req.json<AttestRequest>();
  } catch {
    return c.json({ error: "invalid JSON" }, 400);
  }
  try {
    const { engine } = await fresh();
    const result = await engine.attest(body, c.req.header("PAYMENT-SIGNATURE") ?? c.req.header("X-PAYMENT"));
    log("attest", body.attestation?.repo, body.attestation?.pull, result.status);
    return c.json(result.body as object, result.status as 200, result.headers);
  } catch (err) {
    log("attest error", err);
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.get("/v1/evidence/:owner/:repo/:pull", async (c) => {
  const { owner, repo, pull } = c.req.param();
  const { engine } = await fresh();
  return c.json(engine.evidence(`${owner}/${repo}`, Number(pull)));
});

app.get("/v1/ledger", async (c) => {
  const { ledger } = await fresh();
  return c.json({ head: ledger.head(), size: ledger.size(), intact: ledger.verify() === null, entries: ledger.all().slice(-50) });
});

const bearer = (c: { req: { header(n: string): string | undefined } }, secret?: string) => !!secret && c.req.header("authorization") === `Bearer ${secret}`;

app.post("/v1/ledger/anchor", async (c) => {
  if (!bearer(c, process.env.RECOURSE_ADMIN_TOKEN)) return c.json({ error: "unauthorized" }, 401);
  const { engine } = await fresh();
  return c.json(await engine.anchor());
});

// Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET" (Hobby plans allow one run a day).
app.get("/v1/cron/sweep", async (c) => {
  if (!bearer(c, process.env.CRON_SECRET) && !bearer(c, process.env.RECOURSE_ADMIN_TOKEN)) return c.json({ error: "unauthorized" }, 401);
  try {
    return c.json({ swept: await sweepAll(await fresh()) });
  } catch (err) {
    log("cron sweep failed", (err as Error).message);
    return c.json({ error: (err as Error).message }, 502);
  }
});

// GitHub drops deliveries after 10 s and refunds wait for finality, so ack first and finish in waitUntil.
app.post("/github/webhook", async (c) => {
  const raw = await c.req.text();
  const { gh } = await ctx();
  const signature = c.req.header("x-hub-signature-256");
  const valid = !!signature && (await gh.app.webhooks.verify(raw, signature).catch(() => false));
  if (!valid) return c.text("bad signature", 401);
  const name = c.req.header("x-github-event") as never;
  const payload = JSON.parse(raw) as { repository?: { full_name?: string } };
  const work = (async () => {
    const fc = await fresh();
    await gh.app.webhooks.receive({ id: c.req.header("x-github-delivery") ?? "", name, payload: payload as never });
    const repo = payload.repository?.full_name;
    if (repo && repo.toLowerCase() !== fc.trustRepo?.toLowerCase()) await sweepRepo(fc, repo);
  })().catch((err) => log("webhook work failed", (err as Error).message));
  waitUntil(work);
  return c.text("accepted", 202);
});

export default app;
