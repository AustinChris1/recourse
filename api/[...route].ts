import { Hono } from "hono";
import { handle } from "hono/vercel";
import app from "../src/gatekeeper/app.js";

// Vercel Node function for every API path; rewrites in vercel.json send /v1/* and /github/* here.
const root = new Hono();
root.route("/api", app);
root.route("/", app);

export const GET = handle(root);
export const POST = handle(root);
