export const short = (s: string | null | undefined, head = 6, tail = 4) =>
  !s ? "" : s.length <= head + tail + 1 ? s : `${s.slice(0, head)}…${s.slice(-tail)}`;

export const num = (n: number | undefined) => (n === undefined ? "…" : n.toLocaleString("en-GB"));

export function ago(iso: string | number | undefined): string {
  if (iso === undefined) return "";
  const t = typeof iso === "number" ? iso : Date.parse(iso);
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const txUrl = (explorer: string, hash: string) => `${explorer}/transaction/${hash}`;
export const accountUrl = (explorer: string, acct: string) => `${explorer}/account/${acct}`;
