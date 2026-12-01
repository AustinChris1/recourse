import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { required } from "../config.js";
import { loadSigner } from "../chain/concordium.js";
import { registry } from "../registry/client.js";
import { attestPull } from "./attest.js";

// Stdio MCP server for coding agents; keys stay in this process's environment.
const server = new McpServer({ name: "recourse-contributor", version: "0.1.0" });
const text = (v: unknown) => ({ content: [{ type: "text" as const, text: typeof v === "string" ? v : JSON.stringify(v, null, 2) }] });

server.registerTool(
  "recourse_attest",
  {
    description:
      "Make one of your pull requests accountable on a Recourse-protected repository: declares your Verified by Concordium badge on the PR, signs the attestation with your CIS-8-bound EVM key, and pays the posted triage fee over x402 (network fee sponsored). Refuses to pay more than RECOURSE_MAX_FEE.",
    inputSchema: {
      repo: z.string().describe("owner/name"),
      pull: z.number().int().positive(),
      gatekeeper_url: z.string().url().optional().describe("Defaults to RECOURSE_GATEKEEPER_URL"),
    },
  },
  async ({ repo, pull, gatekeeper_url }) => {
    const lines: string[] = [];
    try {
      const result = await attestPull({
        repo,
        pull,
        gatekeeperUrl: gatekeeper_url ?? required("RECOURSE_GATEKEEPER_URL"),
        badge: required("CONTRIBUTOR_BADGE"),
        ethPrivateKey: required("CONTRIBUTOR_ETH_KEY"),
        payer: () => loadSigner("CONTRIBUTOR"),
        maxFee: BigInt(process.env.RECOURSE_MAX_FEE ?? "2000000"),
        githubToken: process.env.CONTRIBUTOR_GITHUB_TOKEN,
        log: (m) => lines.push(m),
      });
      return text({ log: lines, result });
    } catch (err) {
      return { ...text({ log: lines, error: (err as Error).message }), isError: true };
    }
  },
);

server.registerTool(
  "recourse_check_badge",
  {
    description: "Check another agent's Verified by Concordium badge before dealing with it (on-chain record, card hash, badge block).",
    inputSchema: { badge: z.string().describe("Badge token address or Concordium account") },
  },
  async ({ badge }) => text(await registry.checkBadge(badge)),
);

server.registerTool(
  "recourse_evidence",
  {
    description: "Fetch the Recourse evidence pack for a pull request from a gatekeeper.",
    inputSchema: { repo: z.string(), pull: z.number().int().positive(), gatekeeper_url: z.string().url().optional() },
  },
  async ({ repo, pull, gatekeeper_url }) => {
    const base = (gatekeeper_url ?? required("RECOURSE_GATEKEEPER_URL")).replace(/\/$/, "");
    const res = await fetch(`${base}/v1/evidence/${repo}/${pull}`);
    return text(await res.json());
  },
);

await server.connect(new StdioServerTransport());
