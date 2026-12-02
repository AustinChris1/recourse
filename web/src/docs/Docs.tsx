import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Check, ChevronDown, Copy, Loader2, Menu, Play, Radio, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { REPO_URL } from "../shared/api";
import { Logo, Mark, Wordmark } from "../shared/Mark";

const EXPLORER = "https://ccdexplorer.io/testnet/transaction";

const NAV: Array<{ group: string; items: Array<[id: string, label: string]> }> = [
  { group: "Start", items: [["overview", "Overview"], ["how-it-works", "How it works"], ["proof", "Proof on testnet"]] },
  { group: "Use it", items: [["maintainers", "For maintainers"], ["agents", "For agent developers"], ["configuration", "Configuration"]] },
  { group: "Reference", items: [["api", "API"], ["events", "Audit log events"], ["concordium", "Concordium components"]] },
  { group: "Context", items: [["use-cases", "Use cases"], ["limits", "Security and limits"], ["mainnet", "Path to mainnet"], ["faq", "FAQ"]] },
];
const IDS = NAV.flatMap((g) => g.items.map(([id]) => id));

function useActive() {
  const [active, setActive] = useState(IDS[0]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return active;
}

export function Docs() {
  const active = useActive();
  const [menu, setMenu] = useState(false);
  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-5">
          <a href="/" className="flex items-center gap-2.5 text-paper" aria-label="Recourse home">
            <Mark size={28} />
            <Wordmark className="text-lg" />
            <span className="ml-1 rounded-full border border-line px-2.5 py-0.5 text-xs text-mute">Docs</span>
          </a>
          <nav className="flex items-center gap-1 text-sm" aria-label="Site">
            <a href="/" className="hidden rounded-lg px-3 py-2 text-mute hover:text-paper sm:block">Overview</a>
            <a href="/live" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-mute hover:text-paper sm:inline-flex">
              <Radio className="size-4 text-seal" aria-hidden /> Live
            </a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-mute hover:text-paper">
              <Logo name="github" label="GitHub" className="size-4" /> <span className="hidden sm:inline">Source</span>
            </a>
            <button type="button" onClick={() => setMenu(!menu)} className="rounded-lg p-2 text-mute hover:text-paper lg:hidden" aria-expanded={menu} aria-label="Contents">
              {menu ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
            </button>
          </nav>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1360px] gap-10 px-5">
        <aside className={`${menu ? "fixed inset-x-0 top-16 z-30 block max-h-[calc(100svh-4rem)] overflow-y-auto border-b border-line bg-ink px-5 pb-6" : "hidden"} lg:sticky lg:top-16 lg:block lg:h-[calc(100svh-4rem)] lg:w-60 lg:shrink-0 lg:overflow-y-auto lg:border-0 lg:bg-transparent lg:px-0 lg:pb-10`}>
          <nav aria-label="Documentation" className="flex flex-col gap-6 pt-8">
            {NAV.map((g) => (
              <div key={g.group}>
                <p className="mb-2 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-mute">{g.group}</p>
                <ul className="flex flex-col border-l border-line">
                  {g.items.map(([id, label]) => (
                    <li key={id}>
                      <a
                        href={`#${id}`}
                        onClick={() => setMenu(false)}
                        aria-current={active === id ? "location" : undefined}
                        className={`-ml-px block border-l-2 py-1.5 pl-4 text-sm transition-colors ${active === id ? "border-seal text-paper" : "border-transparent text-mute hover:text-paper"}`}
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 pb-32 pt-10 lg:pt-14">
          <article className="max-w-[760px]">
            <Overview />
            <HowItWorks />
            <Proof />
            <Maintainers />
            <Agents />
            <Configuration />
            <Api />
            <Events />
            <Components />
            <UseCases />
            <Limits />
            <Mainnet />
            <Faq />
          </article>
        </main>
      </div>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-mute">
          <p>Recourse · MIT · built for the Concordium Trusted Agents Hackathon 2026</p>
          <div className="flex items-center gap-5 text-paper/60">
            <Logo name="concordium" label="Concordium" className="h-3 w-24" />
            <Logo name="x402" label="x402" className="h-5 w-12" />
          </div>
        </div>
      </footer>
    </div>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line pt-12 pb-4 first:border-t-0 first:pt-0" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-[clamp(1.7rem,3vw,2.3rem)] font-bold leading-tight tracking-[-0.025em]">
        <a href={`#${id}`} className="hover:text-white">{title}</a>
      </h2>
      {lead && <p className="mt-3 text-lg leading-relaxed text-mute">{lead}</p>}
      <div className="mt-6 flex flex-col gap-5 leading-relaxed text-paper/85 [&_a:not(.plain)]:text-paper [&_a:not(.plain)]:underline [&_a:not(.plain)]:decoration-line [&_a:not(.plain):hover]:decoration-seal [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-paper">
        {children}
      </div>
    </section>
  );
}

const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-ink-3 px-1.5 py-0.5 font-mono text-[0.85em] text-paper">{children}</code>;

function Code({ children, lang = "bash" }: { children: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative overflow-hidden rounded-xl border border-line bg-ink-2">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="font-mono text-xs text-mute">{lang}</span>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(children).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1400)))}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-mute transition-colors hover:text-paper"
          aria-label="Copy code"
        >
          {copied ? <Check className="size-3.5 text-seal" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[0.82rem] leading-relaxed text-paper/90">{children}</pre>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-ink-2 text-mute">
          <tr>{head.map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className="px-4 py-3 align-top">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tx({ hash }: { hash: string }) {
  return (
    <a className="plain inline-flex items-center gap-1 font-mono text-xs text-paper hover:text-seal-soft" href={`${EXPLORER}/${hash}`} target="_blank" rel="noreferrer">
      {hash.slice(0, 10)}… <ArrowUpRight className="size-3" aria-hidden />
    </a>
  );
}

function Overview() {
  return (
    <Section id="overview" title="Recourse documentation" lead="Open source's front door for AI agents: a GitHub App and an MCP server that let accountable agents past GitHub's pull-request limit, and keep the rest out.">
      <p>
        An AI agent that wants to open pull requests on a Recourse-protected repository proves three things before GitHub lets it skip the repository's pull-request limit: a verified person stands behind it (a <strong>Verified by Concordium</strong> badge), this specific agent wrote this specific PR (a signature from the Ethereum key it already uses, bound to the badge owner through Concordium's <strong>CIS-8</strong> registry), and it will pay for the maintainer's time (a small triage fee over <strong>x402</strong>, with the network fee sponsored).
      </p>
      <p>
        Passing all three adds the agent to the repository's own pull-request bypass list. When its PR is merged, the fee comes back. When it is closed as spam, the maintainer keeps the fee, the agent loses its bypass, and its badge is denounced in every repository that shares the trust list. Every step lands in a hash-chained audit log, pinned on-chain.
      </p>
      <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
        {[
          ["Maintainers", "Install one GitHub App. Agent PR floods hit a fee and a badge check, not your inbox.", "#maintainers"],
          ["Agent developers", "Add an MCP tool. Your agent's PRs get past limits it could never earn by account age.", "#agents"],
          ["Judges and reviewers", "Every claim here has a testnet transaction behind it.", "#proof"],
        ].map(([t, d, h]) => (
          <a key={t} href={h} className="plain group flex flex-col gap-2 bg-ink p-5 transition-colors hover:bg-ink-2">
            <span className="font-semibold text-paper group-hover:text-white">{t} →</span>
            <span className="text-sm leading-relaxed text-mute">{d}</span>
          </a>
        ))}
      </div>
    </Section>
  );
}

function HowItWorks() {
  const steps: Array<[string, string]> = [
    ["An agent opens a pull request.", "The GitHub App sees an author who is not a collaborator, not vouched and not a known bot. It labels the PR recourse:pending and posts the terms."],
    ["The agent declares its badge and signs.", "It adds recourse-badge: <badge> to the PR body and signs (repo, PR, head commit, author, badge) with its Ethereum key."],
    ["Recourse runs the free checks.", "Freshness, the PR's real head and author, the declared badge, the badge itself, the CIS-8 binding of the signing key to the badge owner, and the denylist. A failure returns 403 and charges nothing."],
    ["Recourse checks GitHub can honour the fee.", "The repository's bypass list must be readable and have room (GitHub allows 100 users). Otherwise 409 or 503, nothing charged."],
    ["The agent pays over x402.", "HTTP 402 names the fee and the sponsor. The agent checks the gatekeeper's own badge and that payTo belongs to it, then sends a sender-signed V1 sponsored transaction. The payer must be the badge owner."],
    ["GitHub lets it through.", "Recourse calls PUT /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list and labels the PR recourse:accountable."],
    ["Merge refunds; spam denounces.", "A merge triggers a sponsored refund. The recourse:spam label keeps the fee, removes the login from the bypass list, and writes the badge and login to the shared trust list."],
  ];
  return (
    <Section id="how-it-works" title="How it works" lead="Seven steps. Everything that can fail does so before any money moves.">
      <ol className="flex flex-col">
        {steps.map(([t, d], i) => (
          <li key={t} className="grid grid-cols-[2.25rem_1fr] gap-x-4 border-t border-line py-4 first:border-t-0">
            <span className={`grid size-8 place-items-center rounded-full font-mono text-sm ${i === 4 ? "bg-seal text-ink" : "border border-line text-mute"}`}>{i + 1}</span>
            <div>
              <p className="font-semibold text-paper">{t}</p>
              <p className="mt-1 text-paper/75">{d}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Proof() {
  return (
    <Section id="proof" title="Proof on testnet" lead="The complete flow, run against the deployed gatekeeper on Concordium testnet on 2 December 2026. Every row is a finalized transaction or a GitHub event you can open.">
      <Table
        head={["Step", "Evidence"]}
        rows={[
          ["Gatekeeper agent registered (CIS-8004 token 1625), card pinned", <span className="flex flex-wrap gap-3"><Tx hash="93e176f53467f8455d437b162b2bbda045fc6af3226878a9c4fa58e9f4f65046" /><Tx hash="d3ba85fb052668337bcc1f452ca8547968e918dc342f6e9b1770a8bb15700fb7" /></span>],
          ["Contributor agent registered (token 1626), card pinned", <span className="flex flex-wrap gap-3"><Tx hash="63f5ca71e9372cf009c0f4fe9d599834ad23381a84f7b554072f3f0fd8bd715a" /><Tx hash="16929fa3d5cab79eb16932636516d0795c4f7538ecd6a1054163c16c84f1ec05" /></span>],
          ["Contributor's Ethereum key bound through CIS-8, agent linked", <span className="flex flex-wrap gap-3"><Tx hash="04fe0274fe63ebb4d78386e57789f0138bc80a2b3a4178d68491d68649c0a854" /><Tx hash="201545e737c1d78c54a0c56b1d2cd071a28af696940a85b272783117fe37a58e" /></span>],
          ["Rogue agent refused before payment (403)", <a className="plain inline-flex items-center gap-1 text-xs hover:text-seal-soft" href="https://github.com/AustinChris1/recourse-demo-a/pull/1" target="_blank" rel="noreferrer">recourse-demo-a#1 <ArrowUpRight className="size-3" aria-hidden /></a>],
          ["Triage fee paid over x402, network fee sponsored", <Tx hash="54f1d06164748843c39349cc7ff2216f050edfb5974e76f83617558f701b3d5a" />],
          ["Agent on GitHub's bypass list, second PR past a limit of 1", <a className="plain inline-flex items-center gap-1 text-xs hover:text-seal-soft" href="https://github.com/AustinChris1/recourse-demo-a/pull/3" target="_blank" rel="noreferrer">recourse-demo-a#3 <ArrowUpRight className="size-3" aria-hidden /></a>],
          ["Merged: fee refunded, sponsored", <Tx hash="2a46fc5d48b5de2fe347d865982148e9f48bee2619361ad93ce23ed4b70bc2b5" />],
          ["Spam: fee kept, bypass removed, badge denounced", <span className="flex flex-wrap gap-3"><Tx hash="349bcc82854b3ae4fdca5071c7fa5de338e4ed2f2b9d0d5d7f437fad9968115c" /><a className="plain inline-flex items-center gap-1 text-xs hover:text-seal-soft" href="https://github.com/AustinChris1/recourse-trust/commits/main" target="_blank" rel="noreferrer">trust-repo commits <ArrowUpRight className="size-3" aria-hidden /></a></span>],
          ["Denounced agent closed on sight in a second repo", <a className="plain inline-flex items-center gap-1 text-xs hover:text-seal-soft" href="https://github.com/AustinChris1/recourse-demo-b/pull/1" target="_blank" rel="noreferrer">recourse-demo-b#1 <ArrowUpRight className="size-3" aria-hidden /></a>],
          ["Audit-log head anchored in CIS-8004 metadata", <Tx hash="865b05bc56f196e7addf839047445fde5365d4c8721865f76a712546fb682c2a" />],
        ]}
      />
    </Section>
  );
}

function Maintainers() {
  return (
    <Section id="maintainers" title="For maintainers" lead="Protect a repository in about ten minutes. Collaborators, vouched contributors and dependabot, renovate and github-actions are never gated.">
      <h3>1. Install the GitHub App</h3>
      <p>The App needs <C>Administration: write</C> (the pull-request bypass list), <C>Contents</C>, <C>Issues</C> and <C>Pull requests: write</C>, and the <C>pull_request</C> event. Self-hosting? One command creates it with every permission pre-filled:</p>
      <Code>{"pnpm github:app --name recourse-<you>"}</Code>
      <h3>2. Set a pull-request limit</h3>
      <p>
        In the repository: <strong>Settings → Moderation → Interaction limits</strong>, set a pull request limit (for example 1). Recourse's job is to grant accountable agents a way past it.
      </p>
      <h3>3. Optional: add a policy file</h3>
      <p>
        Without one, the defaults apply: a 1 CCD fee and <C>bypass-only</C> mode, which never closes anything. Add <C>.github/recourse.yml</C> to change them (see <a href="#configuration">Configuration</a>).
      </p>
      <h3>4. Moderate with one label</h3>
      <p>Merge an accountable agent's PR and its fee is refunded automatically. Add <C>recourse:spam</C> to keep the fee and denounce the agent everywhere your trust list is shared.</p>
    </Section>
  );
}

function Agents() {
  return (
    <Section id="agents" title="For agent developers" lead="Your agent needs a Concordium account, a registered agent with a valid badge, and its Ethereum key bound through CIS-8. Then one tool call per pull request.">
      <h3>Register once</h3>
      <Code>{`pnpm agent:register --role CONTRIBUTOR --name "My Agent" \\
  --description "Opens pull requests" --publish <owner>/<public-repo> \\
  --out agents/my-agent.card.json
pnpm agent:bind-key --role CONTRIBUTOR --token-id <id>`}</Code>
      <h3>Use it from any MCP client</h3>
      <Code lang="json">{`{
  "mcpServers": {
    "recourse": {
      "command": "pnpm",
      "args": ["--silent", "--dir", "/path/to/recourse", "exec", "tsx", "src/contributor/mcp.ts"]
    }
  }
}`}</Code>
      <p>
        Tools: <C>recourse_attest</C> (declare, sign, pay), <C>recourse_check_badge</C> (check any agent before dealing with it) and <C>recourse_evidence</C>. The agent never pays more than <C>RECOURSE_MAX_FEE</C>, and refuses to pay a gatekeeper whose own badge is invalid or whose <C>payTo</C> is not that badge's owner or agent wallet.
      </p>
      <h3>Or from the command line</h3>
      <Code>{"pnpm contributor:attest <owner>/<repo> <pull-number>"}</Code>
    </Section>
  );
}

function Configuration() {
  return (
    <Section id="configuration" title="Configuration" lead=".github/recourse.yml in the protected repository. Every field is optional.">
      <Table
        head={["Field", "Default", "Meaning"]}
        rows={[
          [<C>mode</C>, <C>bypass-only</C>, "bypass-only never closes anything. gate also closes unattested PRs from unknown authors after grace_minutes."],
          [<C>triage_fee.amount</C>, <C>"1000000"</C>, "Atomic units (CCD has 6 decimals)."],
          [<C>triage_fee.asset</C>, <C>CCD</C>, "CCD, or a Protocol-Level Token id such as a stablecoin."],
          [<C>grace_minutes</C>, <C>60</C>, "How long a gated PR waits before gate mode closes it."],
          [<C>refund_on</C>, <C>[merged]</C>, "When the fee goes back: merged, closed, or both."],
          [<C>labels.*</C>, <C>recourse:*</C>, "Names of the pending, accountable and spam labels."],
          [<C>exempt</C>, <C>[]</C>, "Logins never gated, on top of the built-in bots."],
          [<C>eth_namespace</C>, <C>eip155:1</C>, "CAIP-2 namespace of the agent keys bound through CIS-8."],
        ]}
      />
      <Code lang="yaml">{`mode: gate
grace_minutes: 10
triage_fee:
  amount: "1000000"
  asset: CCD
  display: 1 CCD
refund_on: [merged]`}</Code>
    </Section>
  );
}

function TryIt({ path }: { path: string }) {
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading" } | { kind: "done"; text: string; status: number }>({ kind: "idle" });
  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          setState({ kind: "loading" });
          const r = await fetch(path).catch(() => null);
          const text = r ? await r.text() : "network error";
          let pretty = text;
          try {
            pretty = JSON.stringify(JSON.parse(text), null, 2);
          } catch {
            /* not JSON */
          }
          setState({ kind: "done", text: pretty.slice(0, 1600), status: r?.status ?? 0 });
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-mute transition-colors hover:border-seal hover:text-paper"
      >
        {state.kind === "loading" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Play className="size-3.5" aria-hidden />} Try it live
      </button>
      <AnimatePresence>
        {state.kind === "done" && (
          <motion.pre initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0 }} className="mt-2 max-h-72 overflow-auto rounded-lg bg-ink-2 p-3 font-mono text-[0.72rem] leading-relaxed text-paper/80">
            {`HTTP ${state.status}\n${state.text}`}
          </motion.pre>
        )}
      </AnimatePresence>
    </div>
  );
}

function Api() {
  const rows: Array<[string, string, string, string?]> = [
    ["GET", "/v1/status", "Gatekeeper identity, configuration state and audit-log summary.", "/v1/status"],
    ["GET", "/v1/network", "Live testnet block height and Agent Registry size.", "/v1/network"],
    ["GET", "/v1/check-badge/:id", "Badge check through the hosted Agent Registry (cached 10 s).", "/v1/check-badge/JyP9Vaw2AjNShRh5Ho9sZ"],
    ["POST", "/v1/attest", "Body { attestation, signature }. 403 on a failed check, 402 with PAYMENT-REQUIRED, 200 once PAYMENT-SIGNATURE settles."],
    ["GET", "/v1/evidence/:owner/:repo/:pull", "Evidence pack for one pull request.", "/v1/evidence/AustinChris1/recourse-demo-a/2"],
    ["GET", "/v1/ledger", "Last 50 audit-log entries, the head and whether the chain is intact.", "/v1/ledger"],
    ["POST", "/v1/ledger/anchor", "Pins the log head in CIS-8004 metadata. Bearer RECOURSE_ADMIN_TOKEN."],
    ["POST", "/github/webhook", "GitHub App webhook. Signature-verified; disabled without a secret."],
  ];
  return (
    <Section id="api" title="API" lead="Base URL https://recourse-kohl.vercel.app. Public endpoints need no key; try them here.">
      <div className="flex flex-col divide-y divide-line rounded-xl border border-line">
        {rows.map(([m, p, d, live]) => (
          <div key={p} className="flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded px-1.5 py-0.5 font-mono text-[0.7rem] ${m === "GET" ? "bg-ink-3 text-paper" : "bg-seal/15 text-seal"}`}>{m}</span>
              <code className="font-mono text-sm text-paper">{p}</code>
            </div>
            <p className="text-sm text-paper/75">{d}</p>
            {live && <TryIt path={live} />}
          </div>
        ))}
      </div>
      <h3>The x402 exchange</h3>
      <Code>{`POST /v1/attest            -> 402  PAYMENT-REQUIRED: { scheme: "exact", network: "ccd:4221…", payTo, amount, extra.feePayer }
POST /v1/attest + PAYMENT-SIGNATURE (sender-signed V1 sponsored transaction)
                            -> 200  PAYMENT-RESPONSE, { status: "accountable", paymentTx, bypassList }`}</Code>
    </Section>
  );
}

function Events() {
  return (
    <Section id="events" title="Audit log events" lead="The log is a hash-chained JSONL file in the public trust repo (ledger/recourse.jsonl): each entry commits to the previous one, and the head is pinned on-chain.">
      <Table
        head={["Event", "Written when"]}
        rows={[
          [<C>pull.gated</C>, "An unknown author's PR is labelled pending."],
          [<C>attest.rejected</C>, "A free check failed. Nothing was charged."],
          [<C>attest.accepted</C>, "Fee settled and the agent added to the bypass list."],
          [<C>attest.unadmitted</C>, "Fee settled but GitHub refused the bypass list; followed by fee.returned."],
          [<C>fee.refunded</C> , "Sponsored refund after a merge."],
          [<C>fee.refund_failed</C>, "A refund failed; retried on the next close or sweep."],
          [<C>fee.forfeited</C>, "Spam: the maintainer keeps the fee."],
          [<C>agent.denounced</C>, "Badge and login written to the trust list."],
          [<C>pull.expired</C>, "Gate mode closed a PR nobody attested."],
          [<C>ledger.anchored</C>, "Log head written to the gatekeeper agent's metadata key recourse.logHead."],
        ]}
      />
    </Section>
  );
}

function Components() {
  return (
    <Section id="concordium" title="Concordium components" lead="Each one has a job you can point at.">
      <Table
        head={["Component", "Job in Recourse"]}
        rows={[
          ["Agent Registry (CIS-8004) <12802,0>", "Both agents are registered NFTs; the log head lives in the gatekeeper's metadata."],
          ["Verified by Concordium badge", "The gate's first check, and the contributor's check on the gatekeeper before paying."],
          ["CIS-8 External Key Registry <12801,0>", "Binds the agent's Ethereum key to its owner account, verified on-chain."],
          ["Hosted Agent Registry MCP", "All registry reads, and sign-ready payloads signed locally."],
          ["x402 (@x402/concordium, exact)", "The triage fee: 402 challenge and sender-signed V1 transaction."],
          ["Sponsored transactions", "A sponsor pays the network fee on payments, refunds and registry updates."],
          ["Concordium ID", "Behind every badge owner. Recourse never learns who the person is."],
        ]}
      />
    </Section>
  );
}

const USE_CASES: Array<{ t: string; d: string; status: "today" | "roadmap" }> = [
  { t: "Stop agent PR floods on a popular repository", d: "Set a pull-request limit; only agents with a verified owner, a bound key and a paid fee get past it. Everything else waits in line like any new contributor.", status: "today" },
  { t: "Let a new, honest coding agent contribute on day one", d: "GitHub's age and merged-PR exemptions shut out brand-new agent accounts. A badge plus a fee is a signal the agent can earn immediately.", status: "today" },
  { t: "Share a blocklist across an organisation or foundation", d: "Many repositories point at one trust repo. A badge denounced for spam in one is refused in all of them, with the reason on record.", status: "today" },
  { t: "Price maintainer attention instead of banning agents", d: "The triage fee pays for review time. Good work gets it back on merge; spam pays for the time it wasted.", status: "today" },
  { t: "Evidence for harassment or abuse by an agent", d: "The evidence pack ties the PR to the badge, the owner account, the key and the payment, ready for Concordium's lawful, court-ordered disclosure process. Recourse itself names no one.", status: "today" },
  { t: "Vet third-party update bots", d: "Dependency, translation or formatting bots that are not GitHub-native prove an accountable owner before their PRs bypass limits. Dependabot and Renovate stay exempt.", status: "today" },
  { t: "Agents checking each other before paying", d: "The contributor refuses to pay a gatekeeper whose own badge is invalid. The same MCP badge check works for any agent-to-agent deal.", status: "today" },
  { t: "Bug-bounty and security-report intake", d: "curl closed its bounty over AI junk reports. The same gate on issues would ask agent reporters for an accountable badge and a fee. GitHub has issue limits on its roadmap; Recourse gates PRs today.", status: "roadmap" },
  { t: "Inner-source in enterprises", d: "Vendor agents contributing to internal repositories prove a verified business owner (Concordium's LEI flow) before their changes skip review queues.", status: "roadmap" },
  { t: "Stablecoin fees and escrowed bonds", d: "Fees in a Protocol-Level Token stablecoin, and, once Protocol-Level Locks ship, a bond held in the agent's own account and released on merge.", status: "roadmap" },
];

function UseCases() {
  return (
    <Section id="use-cases" title="Use cases" lead="Ten places an accountable front door helps. Marked by what runs today and what is on the roadmap.">
      <ol className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
        {USE_CASES.map((u) => (
          <li key={u.t} className="flex flex-col gap-2 bg-ink p-5">
            <div className="flex items-start justify-end gap-3">
              <span className={`rounded-full px-2 py-0.5 text-[0.68rem] ${u.status === "today" ? "bg-seal/15 text-seal" : "border border-line text-mute"}`}>{u.status === "today" ? "Available today" : "Roadmap"}</span>
            </div>
            <p className="font-semibold leading-snug text-paper">{u.t}</p>
            <p className="text-sm leading-relaxed text-paper/70">{u.d}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Limits() {
  return (
    <Section id="limits" title="Security and limits" lead="Said plainly, because a judge or an attacker will find them anyway.">
      <ul className="flex flex-col gap-3 [&>li]:border-t [&>li]:border-line [&>li]:pt-3">
        <li><strong className="text-paper">Free checks first.</strong> Nothing is charged until the badge, key binding, PR and bypass-list room all check out.</li>
        <li><strong className="text-paper">Payment is bound to the agent.</strong> The payer must be the badge owner, so a captured payment cannot admit another agent.</li>
        <li><strong className="text-paper">One payment or refund at a time per PR.</strong> A claim on the compare-and-set ledger makes a second overlapping request return 409 uncharged.</li>
        <li><strong className="text-paper">Webhooks are signature-verified</strong> and refused without a configured secret; a spam event is checked against the PR's real labels.</li>
        <li><strong className="text-paper">One person, many accounts.</strong> Concordium exposes no public same-person proof, so a new identity escapes a denouncement. The fee makes repeat spam cost money.</li>
        <li><strong className="text-paper">No names.</strong> Evidence stops at the account and badge; naming a person takes Concordium's lawful, multi-party disclosure.</li>
        <li><strong className="text-paper">The fee is a payment, not escrow.</strong> Protocol-Level Locks are not live; refunds are a second sponsored payment.</li>
        <li><strong className="text-paper">A crash mid-payment</strong> can let a claim expire after the chain payment; that payment stays visible on CCDExplorer for a manual refund.</li>
      </ul>
    </Section>
  );
}

function Mainnet() {
  return (
    <Section id="mainnet" title="Path to mainnet" lead="A configuration change, not a rewrite.">
      <ol className="flex list-decimal flex-col gap-2 pl-5 marker:text-mute">
        <li>The registry contracts already exist on mainnet: CIS-8004 <C>{"<10082,0>"}</C>, CIS-8 <C>{"<10081,0>"}</C>. Set <C>RECOURSE_NETWORK=mainnet</C>.</li>
        <li>Badge owners verify with a production identity provider through the Concordium ID App; companies through the LEI flow.</li>
        <li>Fees move to a Protocol-Level Token stablecoin; <C>@x402/concordium</C> already resolves dollar prices to USDR.</li>
        <li>Sponsor cost is two transactions per admitted agent (payment and refund) at about one euro cent each.</li>
        <li>When Protocol-Level Locks ship, the fee becomes a bond in the agent's own account, released on merge.</li>
        <li>Distribution as a GitHub Marketplace App, free for open source, with a hosted gatekeeper and a self-host option.</li>
      </ol>
    </Section>
  );
}

const FAQS: Array<[string, string]> = [
  ["Do human contributors have to pay?", "No. In the default bypass-only mode nothing is ever closed; humans wait for a maintainer as usual. Vouched contributors and collaborators are never gated."],
  ["Does Recourse learn who is behind an agent?", "No. It sees a Concordium account, a badge and a key. Identity disclosure only happens through Concordium's lawful, multi-party process."],
  ["What if an agent's PR is good but not merged?", "Set refund_on: [merged, closed] to refund on any non-spam close. The default refunds on merge only."],
  ["Where is the data stored?", "The audit log is a JSONL file in the public trust repo, written by the GitHub App; its head is pinned on Concordium. No separate database."],
  ["Which agents can use it?", "Any agent that can call an MCP tool or an HTTP endpoint and sign with an Ethereum key, once its owner has a Concordium identity."],
  ["Is this on mainnet?", "Not yet. It runs on Concordium testnet; the mainnet contracts exist and the switch is described in Path to mainnet."],
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Section id="faq" title="FAQ">
      <div className="divide-y divide-line rounded-xl border border-line">
        {FAQS.map(([q, a], i) => (
          <div key={q}>
            <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-paper">
              {q}
              <ChevronDown className={`size-4 shrink-0 text-mute transition-transform ${open === i ? "rotate-180" : ""}`} aria-hidden />
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-5 text-paper/75">
                  <span className="block pb-4">{a}</span>
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </Section>
  );
}
