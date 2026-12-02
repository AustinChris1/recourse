import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { config } from "../config.js";
import api, { ctx, fresh, log, sweepAll } from "./app.js";

// Local runner. On Vercel, src/index.ts is the entry, the CDN serves public/, and webhooks + cron replace this loop.
const c = await ctx().catch((err) => {
  log(`gatekeeper not configured (${(err as Error).message}); serving status and site only`);
  return undefined;
});

const app = new Hono();
app.route("/", api);
if (existsSync("public/index.html")) {
  app.use("/*", serveStatic({ root: "./public" }));
  app.get("/live", serveStatic({ path: "./public/live/index.html" }));
  app.get("/docs", serveStatic({ path: "./public/docs/index.html" }));
}

serve({ fetch: app.fetch, port: config.port }, () => {
  log(`Recourse gatekeeper on :${config.port} (${config.network}), public URL ${config.publicUrl}`);
  log(`trust repo ${c?.trustRepo ?? "(none)"}, mode ${process.env.RECOURSE_MODE ?? "poll"}`);
});

if (c && (process.env.RECOURSE_MODE ?? "poll") === "poll") {
  const every = Number(process.env.RECOURSE_POLL_SECONDS ?? 20) * 1000;
  const tick = async () => {
    try {
      await sweepAll(await fresh());
    } catch (err) {
      log("poll error", (err as Error).message);
    } finally {
      setTimeout(tick, every);
    }
  };
  void tick();
}
