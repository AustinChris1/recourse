import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  Anchor,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  BadgeCheck,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Copy,
  DoorClosed,
  FileSearch,
  Link2,
  Loader2,
  RefreshCw,
  ShieldX,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getJson, REPO_URL, useLive, type Ledger, type LedgerEntry, type Network, type Status } from "../shared/api";
import { BadgeChecker } from "../shared/BadgeChecker";
import { accountUrl, ago, num, short, txUrl } from "../shared/format";
import { Logo, Mark, Wordmark } from "../shared/Mark";

const ease = [0.16, 1, 0.3, 1] as const;

const EVENTS: Record<string, { icon: LucideIcon; label: string; tone: "seal" | "neg" | "mute" }> = {
  "pull.gated": { icon: DoorClosed, label: "Pull request gated", tone: "mute" },
  "attest.rejected": { icon: ShieldX, label: "Attestation rejected, nothing charged", tone: "neg" },
  "attest.accepted": { icon: BadgeCheck, label: "Accountable agent admitted, fee paid", tone: "seal" },
  "fee.refunded": { icon: Undo2, label: "Merged: fee refunded", tone: "seal" },
  "fee.forfeited": { icon: Coins, label: "Spam: fee kept by the maintainer", tone: "neg" },
  "fee.kept": { icon: Coins, label: "Closed: fee kept", tone: "mute" },
  "agent.denounced": { icon: Ban, label: "Badge denounced across repos", tone: "neg" },
  "pull.expired": { icon: Clock, label: "Closed: nobody attested in time", tone: "mute" },
  "pull.denounced_author": { icon: Ban, label: "Denounced author closed on sight", tone: "neg" },
  "ledger.anchored": { icon: Anchor, label: "Log head anchored on-chain", tone: "seal" },
  "fee.refund_failed": { icon: Clock, label: "Refund failed: retrying on the next sweep", tone: "neg" },
  "attest.unadmitted": { icon: Undo2, label: "Paid but GitHub refused the bypass list", tone: "neg" },
  "fee.returned": { icon: Undo2, label: "Fee returned to the agent", tone: "seal" },
  "fee.return_failed": { icon: Clock, label: "Fee return failed: retrying on the next sweep", tone: "neg" },
  "bypass.removed": { icon: Ban, label: "Removed from the bypass list", tone: "neg" },
};
// Seal marks accepted and on-chain outcomes only; refusals read in paper, routine events in mute.
const toneClass = { seal: "bg-seal/15 text-seal", neg: "bg-ink-3 text-paper", mute: "bg-ink-3 text-mute" };

export function Live() {
  const status = useLive<Status>("/v1/status", 15_000);
  const network = useLive<Network>("/v1/network", 8_000);
  const ledger = useLive<Ledger>(status.data?.configured ? "/v1/ledger" : null, 10_000);
  const s = status.data;

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-5">
          <a href="/" className="flex items-center gap-2.5 text-paper" aria-label="Recourse home">
            <Mark size={28} />
            <Wordmark className="text-lg" />
            <span className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-seal/15 px-2.5 py-0.5 font-mono text-xs text-seal">
              <span className="size-1.5 animate-pulse rounded-full bg-seal" /> live
            </span>
          </a>
          <nav className="flex items-center gap-1 text-sm" aria-label="Live page">
            <a href="/" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-mute hover:text-paper sm:inline-flex">
              <ArrowLeft className="size-4" aria-hidden /> Overview
            </a>
            <a href="/docs" className="rounded-lg px-3 py-2 text-mute hover:text-paper">Docs</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-mute hover:text-paper">
              <Logo name="github" label="GitHub" className="size-4" /> <span className="hidden sm:inline">Source</span>
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1360px] flex-col gap-6 px-5 py-8">
        <Strip status={s} statusError={status.error} network={network.data} networkError={network.error} ledger={ledger.data} />
        {s && !s.configured && <NotConnected status={s} />}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <Timeline ledger={ledger} status={s} />
          <aside className="flex flex-col gap-6">
            <Panel title="Gatekeeper identity" icon={BadgeCheck}>
              <Identity status={s} />
            </Panel>
            <Panel title="Evidence pack" icon={FileSearch}>
              <Evidence explorer={s?.explorer} />
            </Panel>
          </aside>
          <div className="lg:col-span-2">
            <Panel title="Run the gate" icon={DoorClosed}>
              <BadgeChecker gatekeeperBadge={s?.gatekeeperBadge ?? null} explorer={s?.explorer} compact embedded />
            </Panel>
          </div>
        </div>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-mute">
          <p>Every value on this page is read live from the gatekeeper API and Concordium testnet.</p>
          <div className="flex items-center gap-5 text-paper/60">
            <Logo name="concordium" label="Concordium" className="h-3 w-24" />
            <Logo name="x402" label="x402" className="h-5 w-12" />
          </div>
        </div>
      </footer>
    </div>
  );
}

function Panel({ title, icon: Icon, children, action }: { title: string; icon: LucideIcon; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-ink-2" aria-label={title}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon className="size-4 text-mute" aria-hidden /> {title}
        </h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Stat({ label, value, sub, live }: { label: string; value: React.ReactNode; sub?: React.ReactNode; live?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-5 py-4">
      <dt className="flex items-center gap-1.5 text-xs text-mute">
        {live && <span className="size-1.5 rounded-full bg-seal" aria-hidden />}
        {label}
      </dt>
      <dd className="tnum truncate font-mono text-base text-paper sm:text-lg">{value}</dd>
      {sub && <dd className="truncate text-xs text-mute">{sub}</dd>}
    </div>
  );
}

function Strip({ status, statusError, network, networkError, ledger }: { status?: Status; statusError?: string; network?: Network; networkError?: string; ledger?: Ledger }) {
  const reduce = useReducedMotion();
  return (
    <motion.dl
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease }}
      className="grid grid-cols-2 divide-line overflow-hidden rounded-2xl border border-line bg-ink-2 md:grid-cols-4 md:divide-x [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-line md:[&>*:nth-child(n+3)]:border-t-0"
    >
      <Stat
        live
        label="Concordium testnet"
        value={networkError ? "unreachable" : network ? (
          <motion.span key={network.blockHeight} initial={reduce ? false : { opacity: 0.3 }} animate={{ opacity: 1 }}>
            #{num(network.blockHeight)}
          </motion.span>
        ) : "…"}
        sub={network ? `latest block · ${short(network.blockHash, 8, 6)}` : networkError}
      />
      <Stat label="Agent Registry" value={network ? `${num(network.agentsRegistered)} agents` : "…"} sub={network ? `CIS-8004 <${network.contracts.cis8004},0>` : undefined} />
      <Stat
        label="Gatekeeper"
        value={statusError ? "unreachable" : !status ? "…" : status.configured ? <span className="font-display text-seal">connected</span> : <span className="font-display text-paper">not connected</span>}
        sub={status?.attest ? short(status.attest.replace(/^https?:\/\//, ""), 22, 10) : statusError}
      />
      <Stat
        label="Audit log"
        value={status?.ledger ? `${status.ledger.size} entries` : status && !status.configured ? <span className="font-display">not started</span> : "…"}
        sub={
          status?.ledger ? (
            <span className={status.ledger.intact ? "text-seal" : "text-paper"}>{status.ledger.intact ? `chain intact · ${short(ledger?.head ?? status.ledger.head, 8, 6)}` : "chain broken"}</span>
          ) : status && !status.configured ? "waits for configuration" : undefined
        }
      />
    </motion.dl>
  );
}

function NotConnected({ status }: { status: Status }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-ink-2 p-5 sm:flex-row sm:items-start sm:gap-5">
      <ShieldX className="size-6 shrink-0 text-mute" aria-hidden />
      <div className="flex flex-col gap-2">
        <p className="font-semibold">The gatekeeper is deployed but not connected to its Concordium accounts and GitHub App yet.</p>
        <p className="text-sm leading-relaxed text-mute">
          Network and registry data above are live. Pull requests, payments and evidence appear here once these are set on the deployment:{" "}
          {status.missing.map((m, i) => (
            <span key={m}>
              <code className="rounded bg-ink-3 px-1.5 py-0.5 font-mono text-xs text-paper">{m}</code>
              {i < status.missing.length - 1 ? " " : ""}
            </span>
          ))}
          {status.error && !status.missing.length ? <span className="font-mono text-xs"> {status.error}</span> : null}
        </p>
      </div>
    </div>
  );
}

function Identity({ status }: { status?: Status }) {
  const [copied, setCopied] = useState(false);
  if (!status) return <p className="text-sm text-mute">Loading…</p>;
  const rows: Array<[string, string | null, string | undefined]> = [
    ["Badge", status.gatekeeperBadge, status.gatekeeperBadge ? `https://agent-registry-mcp.concordium.com/v1/check-badge/${status.gatekeeperBadge}` : undefined],
    ["Fees paid to", status.maintainer, status.maintainer ? accountUrl(status.explorer, status.maintainer) : undefined],
    ["Network fees from", status.sponsor, status.sponsor ? accountUrl(status.explorer, status.sponsor) : undefined],
    ["Trust list", status.trustRepo, status.trustRepo ? `https://github.com/${status.trustRepo}` : undefined],
  ];
  return (
    <div className="flex flex-col gap-4 text-sm">
      <dl className="flex flex-col divide-y divide-line">
        {rows.map(([k, v, href]) => (
          <div key={k} className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-mute">{k}</dt>
            <dd className="min-w-0 truncate font-mono text-xs">
              {v && href ? (
                <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-paper hover:text-white">
                  {short(v, 8, 6)} <ArrowUpRight className="size-3" aria-hidden />
                </a>
              ) : (
                <span className="font-display text-mute">not set</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-2 rounded-xl bg-ink-3 p-2 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-paper/85">POST {status.attest}</code>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(status.attest).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-xs text-mute transition-colors hover:text-paper"
          aria-label="Copy the attest endpoint"
        >
          {copied ? <Check className="size-3.5 text-seal" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function Timeline({ ledger, status }: { ledger: ReturnType<typeof useLive<Ledger>>; status?: Status }) {
  const [filter, setFilter] = useState<string>("all");
  const [open, setOpen] = useState<number | null>(null);
  // Claim bookkeeping (*.start / *.end) stays in the chain but out of the feed.
  const entries = useMemo(() => [...(ledger.data?.entries ?? [])].filter((e) => !/\.(start|end)$/.test(e.type)).reverse(), [ledger.data]);
  const types = useMemo(() => [...new Set(entries.map((e) => e.type))], [entries]);
  const shown = filter === "all" ? entries : entries.filter((e) => e.type === filter);
  const explorer = status?.explorer ?? "https://ccdexplorer.io/testnet";

  return (
    <Panel
      title="Audit log"
      icon={Link2}
      action={
        <button type="button" onClick={ledger.refresh} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-mute hover:text-paper" aria-label="Refresh the audit log">
          <RefreshCw className={`size-3.5 ${ledger.loading ? "animate-spin" : ""}`} aria-hidden /> {ledger.updatedAt ? ago(ledger.updatedAt) : "refresh"}
        </button>
      }
    >
      {types.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter events">
          {["all", ...types].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={filter === t}
              onClick={() => setFilter(t)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${filter === t ? "border-seal bg-seal/15 text-paper" : "border-line text-mute hover:text-paper"}`}
            >
              {t === "all" ? "Everything" : (EVENTS[t]?.label.split(":")[0] ?? t)}
            </button>
          ))}
        </div>
      )}

      {!status?.configured ? (
        <EmptyLog text="The log fills as soon as the gatekeeper is connected and the first pull request reaches it." />
      ) : ledger.error ? (
        <p className="text-sm text-paper">Could not read the log: {ledger.error}</p>
      ) : !ledger.data ? (
        <p className="flex items-center gap-2 text-sm text-mute">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Reading the log…
        </p>
      ) : entries.length === 0 ? (
        <EmptyLog text="No pull request has reached the gate yet. Open one on a Recourse-protected repository and it appears here within seconds." />
      ) : (
        <LayoutGroup>
          <ol className="relative flex flex-col">
            <span className="absolute bottom-3 left-[19px] top-3 w-px bg-line" aria-hidden />
            <AnimatePresence initial={false}>
              {shown.map((e) => (
                <EntryRow key={e.seq} e={e} explorer={explorer} open={open === e.seq} onToggle={() => setOpen(open === e.seq ? null : e.seq)} />
              ))}
            </AnimatePresence>
          </ol>
        </LayoutGroup>
      )}
    </Panel>
  );
}

function EmptyLog({ text }: { text: string }) {
  return (
    <div className="grid place-items-center gap-5 py-10 text-center">
      <img src="/img/ledger.webp" width={1280} height={960} alt="A chain of paper receipts tied with red thread, each sealed in red wax." className="w-64 rounded-2xl opacity-90" loading="lazy" />
      <p className="max-w-[42ch] text-sm leading-relaxed text-mute">{text}</p>
    </div>
  );
}

function EntryRow({ e, explorer, open, onToggle }: { e: LedgerEntry; explorer: string; open: boolean; onToggle: () => void }) {
  const meta = EVENTS[e.type] ?? { icon: Link2, label: e.type, tone: "mute" as const };
  const d = e.data as Record<string, unknown>;
  const repo = typeof d.repo === "string" ? d.repo : undefined;
  const pull = typeof d.pull === "number" ? d.pull : undefined;
  const tx = (d.paymentTx ?? d.tx) as string | undefined;
  return (
    <motion.li layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }} className="relative">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-4 rounded-xl py-3 pr-2 text-left transition-colors hover:bg-ink-3/40">
        <span className={`relative z-10 grid size-10 shrink-0 place-items-center rounded-full ${toneClass[meta.tone]}`}>
          <meta.icon className="size-4" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
          <span className="font-medium">{meta.label}</span>
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-mute">
            {repo && <span className="font-mono">{repo}{pull ? `#${pull}` : ""}</span>}
            {typeof d.login === "string" && <span>by {d.login}</span>}
            <span className="tnum">{ago(e.ts)}</span>
            <span className="font-mono">#{e.seq}</span>
          </span>
        </span>
        <ChevronDown className={`mt-2.5 size-4 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease }} className="overflow-hidden pl-14">
            <div className="flex flex-col gap-3 pb-4">
              <div className="flex flex-wrap gap-2 text-xs">
                {repo && pull && (
                  <a className="inline-flex items-center gap-1 rounded-lg bg-ink-3 px-2.5 py-1.5 hover:text-white" href={`https://github.com/${repo}/pull/${pull}`} target="_blank" rel="noreferrer">
                    Pull request <ArrowUpRight className="size-3" aria-hidden />
                  </a>
                )}
                {tx && (
                  <a className="inline-flex items-center gap-1 rounded-lg bg-ink-3 px-2.5 py-1.5 hover:text-white" href={txUrl(explorer, tx)} target="_blank" rel="noreferrer">
                    Transaction on CCDExplorer <ArrowUpRight className="size-3" aria-hidden />
                  </a>
                )}
                {repo && pull && (
                  <a className="inline-flex items-center gap-1 rounded-lg bg-ink-3 px-2.5 py-1.5 hover:text-white" href={`/v1/evidence/${repo}/${pull}`} target="_blank" rel="noreferrer">
                    Evidence pack <ArrowUpRight className="size-3" aria-hidden />
                  </a>
                )}
              </div>
              <dl className="grid gap-1 font-mono text-[0.7rem] text-mute">
                <div className="flex gap-2"><dt className="w-10 shrink-0">prev</dt><dd className="truncate">{e.prev}</dd></div>
                <div className="flex gap-2"><dt className="w-10 shrink-0 text-paper">hash</dt><dd className="truncate text-paper/85">{e.hash}</dd></div>
              </dl>
              <pre className="max-h-64 overflow-auto rounded-xl bg-ink p-3 font-mono text-[0.72rem] leading-relaxed text-paper/80">{JSON.stringify(e.data, null, 2)}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

interface EvidencePack {
  pullRequest: string;
  subject: null | { githubLogin: string; badge: string; ownerAccount: string; ownerAccountExplorer: string; paymentTx: string; signedMessage: string };
  entries: LedgerEntry[];
  chain: { intact: boolean; ledgerHead: string; anchors: Array<{ head: string; url: string }> };
  disclosure: string;
}

function Evidence({ explorer }: { explorer?: string }) {
  const [repo, setRepo] = useState("");
  const [pull, setPull] = useState("");
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading" } | { kind: "error"; msg: string } | { kind: "done"; pack: EvidencePack }>({ kind: "idle" });
  const valid = /^[\w.-]+\/[\w.-]+$/.test(repo.trim()) && /^\d+$/.test(pull.trim());

  return (
    <div className="flex flex-col gap-4 text-sm">
      <form
        className="flex flex-col gap-2"
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (!valid) return;
          setState({ kind: "loading" });
          try {
            setState({ kind: "done", pack: await getJson<EvidencePack>(`/v1/evidence/${repo.trim()}/${pull.trim()}`) });
          } catch (e) {
            setState({ kind: "error", msg: (e as Error).message });
          }
        }}
      >
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="ev-repo">Repository</label>
          <input id="ev-repo" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" spellCheck={false} className="placeholder:text-mute min-w-0 flex-1 rounded-xl border border-line bg-ink px-3 py-2.5 font-mono text-xs focus:border-seal focus:outline-none" />
          <label className="sr-only" htmlFor="ev-pull">Pull request number</label>
          <input id="ev-pull" value={pull} onChange={(e) => setPull(e.target.value)} placeholder="PR #" inputMode="numeric" className="placeholder:text-mute w-20 rounded-xl border border-line bg-ink px-3 py-2.5 font-mono text-xs focus:border-seal focus:outline-none" />
        </div>
        <button type="submit" disabled={!valid || state.kind === "loading"} className="inline-flex items-center justify-center gap-2 rounded-xl border border-line px-4 py-2.5 font-medium transition-colors hover:border-seal disabled:opacity-40">
          {state.kind === "loading" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileSearch className="size-4" aria-hidden />} Open evidence
        </button>
      </form>
      {state.kind === "error" && <p className="text-paper">{state.msg}</p>}
      {state.kind === "done" &&
        (state.pack.entries.length === 0 ? (
          <p className="text-mute">This gatekeeper has no record of that pull request.</p>
        ) : (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
            {state.pack.subject && (
              <dl className="flex flex-col divide-y divide-line rounded-xl bg-ink-3 px-3 text-xs">
                <Row k="Agent login" v={state.pack.subject.githubLogin} />
                <Row k="Badge" v={short(state.pack.subject.badge, 8, 6)} />
                <Row k="Owner account" v={short(state.pack.subject.ownerAccount, 8, 6)} href={state.pack.subject.ownerAccountExplorer} />
                <Row k="Payment" v="on CCDExplorer" href={state.pack.subject.paymentTx} />
              </dl>
            )}
            <p className="text-xs text-mute">
              {state.pack.entries.length} log entries · chain {state.pack.chain.intact ? "intact" : "broken"} · {state.pack.chain.anchors.length} on-chain anchor{state.pack.chain.anchors.length === 1 ? "" : "s"}
            </p>
            <p className="text-xs leading-relaxed text-mute">{state.pack.disclosure}</p>
            <a href={`/v1/evidence/${repo.trim()}/${pull.trim()}`} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-xs text-paper hover:text-white">
              Full JSON pack <ArrowUpRight className="size-3" aria-hidden />
            </a>
          </motion.div>
        ))}
      {state.kind === "idle" && <p className="text-xs text-mute">What a maintainer hands over if an agent misbehaves. It stops at the account and the badge.</p>}
    </div>
  );
}

function Row({ k, v, href }: { k: string; v: string; href?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-mute">{k}</dt>
      <dd className="truncate font-mono">
        {href ? (
          <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-white">
            {v} <ArrowUpRight className="size-3" aria-hidden />
          </a>
        ) : (
          v
        )}
      </dd>
    </div>
  );
}
