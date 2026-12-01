import { parse } from "yaml";
import { z } from "zod";

// .github/recourse.yml; every field defaults, so no file is needed.
export const PolicySchema = z.object({
  mode: z.enum(["gate", "bypass-only"]).default("bypass-only"),
  triage_fee: z
    .object({
      amount: z.string().regex(/^\d+$/).default("1000000"),
      asset: z.string().default("CCD"),
      display: z.string().default("1 CCD"),
    })
    .default({ amount: "1000000", asset: "CCD", display: "1 CCD" }),
  grace_minutes: z.number().int().min(1).default(60),
  refund_on: z.array(z.enum(["merged", "closed"])).default(["merged"]),
  labels: z
    .object({
      pending: z.string().default("recourse:pending"),
      accountable: z.string().default("recourse:accountable"),
      spam: z.string().default("recourse:spam"),
    })
    .default({ pending: "recourse:pending", accountable: "recourse:accountable", spam: "recourse:spam" }),
  exempt: z.array(z.string()).default([]),
  eth_namespace: z.string().default("eip155:1"),
});

export type Policy = z.infer<typeof PolicySchema>;

export function parsePolicy(yamlText: string | null): Policy {
  const raw = yamlText ? (parse(yamlText) ?? {}) : {};
  return PolicySchema.parse(raw);
}

// Vouch Trustdown: `platform:user` or `user` per line, leading `-` denounces, rest is a reason.
export function parseVouched(text: string | null): { vouched: Set<string>; denounced: Set<string> } {
  const vouched = new Set<string>();
  const denounced = new Set<string>();
  for (const line of (text ?? "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const handle = t.split(/\s+/)[0]!;
    const neg = handle.startsWith("-");
    const h = (neg ? handle.slice(1) : handle).toLowerCase();
    if (h.includes(":") && !h.startsWith("github:")) continue;
    const user = h.replace(/^github:/, "");
    (neg ? denounced : vouched).add(user);
  }
  return { vouched, denounced };
}
