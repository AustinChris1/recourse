import { Hono } from "hono";
import app from "../src/gatekeeper/app.js";

// One Vercel Node function for the whole API; vercel.json rewrites pass the original path as ?__route=.
const root = new Hono();
root.route("/api", app);
root.route("/", app);

async function restore(req: Request): Promise<Request> {
  const url = new URL(req.url);
  const route = url.searchParams.get("__route");
  if (!route) return req;
  url.pathname = route;
  url.searchParams.delete("__route");
  // Forward the exact body bytes so GitHub webhook signatures still verify.
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  return new Request(url, { method: req.method, headers: req.headers, body });
}

export async function GET(req: Request) {
  return root.fetch(await restore(req));
}

export async function POST(req: Request) {
  return root.fetch(await restore(req));
}
