import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, ArrowUpRight, BadgeCheck, Coins, DoorOpen, GitPullRequest, KeyRound, Play, Radio, Undo2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { DEMO_VIDEO, REPO_URL, useLive, type Network, type Status } from "../shared/api";
import { BadgeChecker } from "../shared/BadgeChecker";
import { num, short } from "../shared/format";
import { dotX, dotY, Logo, Mark, MARK_SIZE, Wordmark } from "../shared/Mark";
import { Journey, type Station } from "./Journey";

const ease = [0.16, 1, 0.3, 1] as const;

export function Landing() {
  const status = useLive<Status>("/v1/status", 30_000);
  const network = useLive<Network>("/v1/network", 12_000);
  const s = status.data;
  const counts = s?.ledger?.counts ?? {};

  const stations: Station[] = [
    {
      icon: GitPullRequest,
      title: "An agent opens a pull request",
      body: "The Recourse GitHub App sees an author it doesn't know, labels the PR recourse:pending, and posts the terms: show a badge, sign with your key, pay the posted fee.",
      code: "pull_request.opened → label + status comment",
    },
    {
      icon: BadgeCheck,
      title: "It shows a Verified by Concordium badge",
      body: "A real person verified once with an identity provider. The badge proves someone accountable stands behind the agent, and never says who.",
      code: `check_badge · CIS-8004 <${s?.contracts.cis8004 ?? 12802},0>`,
      live: network.data ? (
        <LiveChip>{num(network.data.agentsRegistered)} agents in the testnet registry right now</LiveChip>
      ) : null,
    },
    {
      icon: KeyRound,
      title: "It signs with the key it already uses",
      body: "The agent signs this exact repo, PR, commit and badge with its Ethereum key. Concordium's CIS-8 registry proves that key belongs to the badge owner.",
      code: `owner_of_key · CIS-8 <${s?.contracts.cis8 ?? 12801},0>`,
    },
    {
      icon: Coins,
      title: "Only then is it asked to pay",
      body: "Every check above is free, so a failing agent is never charged. Passing earns an HTTP 402 with a small triage fee, paid over x402. A sponsor covers the network fee.",
      code: "402 PAYMENT-REQUIRED → PAYMENT-SIGNATURE",
      live: s?.sponsor ? <LiveChip>fees sponsored by {short(s.sponsor, 6, 6)}</LiveChip> : null,
    },
    {
      icon: DoorOpen,
      title: "GitHub lets it through",
      body: "Recourse adds the agent to the repository's own pull-request bypass list: the exemption GitHub's account-age and history rules can't give a brand-new agent.",
      code: "PUT /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list",
      live: counts["attest.accepted"] ? <LiveChip>{counts["attest.accepted"]} agents admitted so far</LiveChip> : null,
    },
    {
      icon: Undo2,
      title: "Merged, the fee comes home. Spam, the badge is denounced.",
      body: "A merge triggers a sponsored refund. Spam keeps the fee, removes the agent from the list and denounces its badge in every repo that shares the trust list. Each step lands in a hash-chained log pinned on-chain.",
      code: "fee.refunded · agent.denounced · recourse.logHead",
      live:
        s?.ledger && s.ledger.size > 0 ? (
          <LiveChip>
            {counts["fee.refunded"] ?? 0} refunded · {counts["agent.denounced"] ?? 0} denounced · {s.ledger.size} log entries
          </LiveChip>
        ) : null,
    },
  ];

  return (
    <div className="overflow-x-clip">
      <Nav />
      <Hero status={status.data} network={network.data} networkError={network.error} />
      <section id="how" aria-labelledby="how-h" className="relative pb-28">
        <h2 id="how-h" className="sr-only">
          How the gate works
        </h2>
        <Journey stations={stations} />
      </section>
      <WhyNow />
      <Components />
      <TryIt status={status.data} />
      <Limits />
      <Close />
    </div>
  );
}

function LiveChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-seal/10 px-3 py-1 text-xs font-medium text-seal-soft">
      <span className="relative flex size-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-seal opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-seal" />
      </span>
      {children}
    </span>
  );
}

function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line/60 bg-ink/90 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-6" aria-label="Main">
        <a href="/" className="flex items-center gap-2.5 text-paper" aria-label="Recourse home">
          <Mark size={30} />
          <Wordmark className="text-xl" />
        </a>
        <div className="flex items-center gap-1 text-sm sm:gap-2">
          <a href="#how" className="hidden rounded-lg px-3 py-2 text-mute transition-colors hover:text-paper sm:block">
            How it works
          </a>
          <a href="#try" className="hidden rounded-lg px-3 py-2 text-mute transition-colors hover:text-paper sm:block">
            Try it
          </a>
          <a href="/docs" className="rounded-lg px-3 py-2 text-mute transition-colors hover:text-paper">
            Docs
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-mute transition-colors hover:text-paper">
            <Logo name="github" label="GitHub" className="size-4" />
            <span className="hidden sm:inline">GitHub</span>
          </a>
          <a href="/live" className="ml-1 inline-flex items-center gap-2 rounded-lg bg-paper px-3.5 py-2 font-medium text-ink transition-colors hover:bg-white">
            <Radio className="size-4 text-seal" aria-hidden /> Live
          </a>
        </div>
      </nav>
    </header>
  );
}

function Hero({ status, network, networkError }: { status?: Status; network?: Network; networkError?: string }) {
  const ref = useRef<HTMLElement>(null);
  const markWrap = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const lineScale = useTransform(scrollYProgress, [0, 0.45], [0, 1]);
  const [line, setLine] = useState<{ top: number; x: number }>();

  // The seal line starts at the mark's dot; measure where the dot actually sits at this breakpoint.
  useLayoutEffect(() => {
    const measure = () => {
      const sec = ref.current?.getBoundingClientRect();
      const mk = markWrap.current?.getBoundingClientRect();
      if (!sec || !mk) return;
      const size = window.matchMedia("(min-width: 768px)").matches ? MARK_SIZE.desktop : MARK_SIZE.mobile;
      setLine({ top: mk.top - sec.top + dotY(size) + 12, x: dotX(size) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  return (
    <section ref={ref} className="relative min-h-[min(100svh,1040px)] pt-16">
      {line && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto max-w-[1240px] px-6" style={{ top: line.top }} aria-hidden>
          <motion.span
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.7, duration: 0.4 }}
            className="absolute bottom-0 top-0 block w-[3px] origin-top rounded-full bg-seal"
            style={{ left: `calc(1.5rem + ${line.x - 1.5}px)`, scaleY: reduce ? 1 : lineScale }}
          />
        </div>
      )}
      <div className="mx-auto grid max-w-[1240px] items-start gap-12 px-6 pb-36 pt-10 lg:grid-cols-[1.1fr_1fr] lg:pt-14">
        <div className="flex flex-col gap-6">
          <div ref={markWrap} className="w-fit text-paper">
            <Mark size={MARK_SIZE.mobile} draw title="Recourse" className="md:hidden" />
            <Mark size={MARK_SIZE.desktop} draw title="Recourse" className="hidden md:block" />
          </div>
          <div className="flex flex-col gap-7 pl-14 md:pl-28">
            <motion.h1
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.4, duration: 0.9, ease }}
              className="max-w-[12ch] text-[clamp(2.4rem,6.2vw,5.5rem)] font-bold leading-[0.93] tracking-[-0.035em] text-balance"
            >
              Open source's front door for AI agents.
            </motion.h1>
            <motion.p
              initial={reduce ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.6, duration: 0.9, ease }}
              className="max-w-[44ch] text-lg leading-relaxed text-mute"
            >
              Proof of a verified person, a bound key, and a fee that comes home when the work is merged.
            </motion.p>
            <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.75, duration: 0.8, ease }} className="flex flex-wrap gap-3">
              <a href="/live" className="group inline-flex items-center gap-2 rounded-xl bg-seal px-6 py-3.5 font-semibold text-ink shadow-[0_10px_30px_-10px_rgba(228,87,46,0.7)] transition-[transform,background-color] duration-200 ease-out-expo hover:bg-seal-soft active:scale-[0.97]">
                See it live <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </a>
              <a href={DEMO_VIDEO} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-6 py-3.5 font-medium text-paper transition-colors hover:border-paper/60">
                <Play className="size-4 text-seal" aria-hidden /> Watch the demo
              </a>
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-6 py-3.5 font-medium text-paper transition-colors hover:border-paper/60">
                <Logo name="github" label="" className="size-4" /> Read the code
              </a>
            </motion.div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-mute">
              <span>Built on</span>
              <Logo name="concordium" label="Concordium" className="h-[13px] w-[104px] text-paper/80" />
              <span>for the Trusted Agents Hackathon</span>
            </p>
          </div>
        </div>

        <motion.aside
          initial={reduce ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.6, duration: 1, ease }}
          aria-label="Live from Concordium testnet"
          className="relative ml-14 flex flex-col gap-5 rounded-3xl border border-line bg-ink-2 p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] sm:p-6 md:ml-28 lg:ml-0 lg:mt-24"
        >
          <div className="flex items-center justify-between gap-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-seal opacity-60" />
                <span className="relative inline-flex size-2.5 rounded-full bg-seal" />
              </span>
              Live from Concordium testnet
            </p>
            <a href="https://ccdexplorer.io/testnet" target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-mute hover:text-paper">
              Explorer <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          </div>
          <dl className="grid grid-cols-1 divide-y divide-line border-y border-line min-[440px]:grid-cols-2 min-[440px]:divide-x min-[440px]:divide-y-0">
            <div className="py-3 min-[440px]:pr-4">
              <dt className="text-xs text-mute">Latest block</dt>
              <dd className="tnum mt-1 font-mono text-xl text-paper">{networkError ? "unreachable" : network ? `#${num(network.blockHeight)}` : "…"}</dd>
            </div>
            <div className="py-3 min-[440px]:pl-4">
              <dt className="text-xs text-mute">Agents registered</dt>
              <dd className="tnum mt-1 font-mono text-xl text-paper">{network ? num(network.agentsRegistered) : "…"}</dd>
            </div>
          </dl>
          <div>
            <p className="mb-3 text-sm text-mute">{status?.gatekeeperBadge ? "Checking this gatekeeper's own badge, right now:" : "Run a real badge through the gate:"}</p>
            <BadgeChecker gatekeeperBadge={status ? status.gatekeeperBadge : undefined} explorer={status?.explorer} autoRun compact embedded />
          </div>
        </motion.aside>
      </div>
    </section>
  );
}

function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0.001, y: 28, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-12% 0px" }}
      transition={{ duration: 0.9, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

const INCIDENTS = [
  {
    when: "Jan 2026",
    what: "curl ends its bug bounty.",
    detail: "Daniel Stenberg: real security reports fell from about 1 in 6 to about 1 in 20 or 30, buried under AI-generated submissions.",
    src: "https://www.theregister.com/2026/01/21/curl_ends_bug_bounty/",
    srcLabel: "The Register",
  },
  {
    when: "Feb 2026",
    what: "An agent attacks the maintainer who closed its PR.",
    detail: "An OpenClaw agent published a post accusing a matplotlib maintainer of discrimination. Nobody could say who was accountable for it.",
    src: "https://www.theregister.com/2026/02/12/ai_bot_developer_rejected_pull_request/",
    srcLabel: "The Register",
  },
  {
    when: "Oct 2026",
    what: "GitHub exempts contributors by account age or history.",
    detail: "A new agent can't earn either. A spammer can buy both. GitHub's own write-up notes PRs from Copilot or another AI agent count toward the limit.",
    src: "https://github.blog/changelog/2026-10-28-pull-request-limits-exempt-contributors-by-age-or-history",
    srcLabel: "GitHub changelog",
  },
];

function WhyNow() {
  return (
    <section aria-labelledby="why-h" className="bg-paper text-ink">
      <div className="mx-auto grid max-w-[1240px] gap-14 px-6 py-28 lg:grid-cols-[1fr_0.9fr] lg:py-36">
        <div className="flex flex-col gap-12">
          <Reveal>
            <h2 id="why-h" className="max-w-[18ch] text-[clamp(2.1rem,4.4vw,3.8rem)] font-bold leading-[0.98] tracking-[-0.03em] text-balance">
              Agents already open pull requests. Nobody can say who answers for them.
            </h2>
          </Reveal>
          <ol className="flex flex-col">
            {INCIDENTS.map((it, i) => (
              <Reveal key={it.when} delay={i * 0.08}>
                <li className="grid gap-x-8 gap-y-2 border-t border-ink/15 py-7 sm:grid-cols-[7rem_1fr]">
                  <span className="font-mono text-sm text-mute-ink">{it.when}</span>
                  <div className="flex flex-col gap-2">
                    <p className="text-xl font-semibold leading-snug tracking-[-0.01em]">{it.what}</p>
                    <p className="max-w-[60ch] leading-relaxed text-mute-ink">{it.detail}</p>
                    <a href={it.src} target="_blank" rel="noreferrer" className="w-fit text-sm text-ink underline decoration-ink/30 hover:decoration-seal">
                      {it.srcLabel} <ArrowUpRight className="inline size-3.5" aria-hidden />
                    </a>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
          <Reveal>
            <p className="max-w-[30ch] text-[clamp(1.5rem,2.6vw,2.2rem)] font-semibold leading-tight tracking-[-0.02em]">
              Merged pull requests on GitHub went from <span className="font-extrabold">25 million a month</span> in January 2023 to <span className="font-extrabold">over 90 million</span>.
            </p>
            <a href="https://github.blog/open-source/maintainers/how-pull-request-limits-are-cutting-down-the-noise/" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm underline decoration-ink/30 hover:decoration-seal">
              GitHub blog <ArrowUpRight className="inline size-3.5" aria-hidden />
            </a>
          </Reveal>
        </div>
        <Reveal className="lg:sticky lg:top-24 lg:self-start" delay={0.15}>
          <figure className="overflow-hidden rounded-3xl bg-ink shadow-[0_40px_80px_-40px_rgba(16,19,24,0.6)]">
            <img src="/img/flood.webp" width={1024} height={1280} alt="A maintainer's desk buried under identical pull-request slips; one slip carries a red seal." className="aspect-[4/5] w-full object-cover" loading="lazy" />
            <figcaption className="px-5 py-4 text-sm text-mute">Illustration generated for Recourse.</figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}

const COMPONENTS: Array<{ name: string; job: string; ref: string; href: string }> = [
  { name: "Agent Registry (CIS-8004)", job: "Both agents are registered NFTs. The gatekeeper pins its audit-log head in its own metadata.", ref: "<12802,0> testnet", href: "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/cis-8004.html" },
  { name: "Verified by Concordium badge", job: "The gate's first check. The agent also checks the gatekeeper's badge before it pays.", ref: "check_badge", href: "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html" },
  { name: "CIS-8 External Key Registry", job: "Ties the agent's existing Ethereum key to the badge owner's account, verified on-chain.", ref: "<12801,0> testnet", href: "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/cis-8.html" },
  { name: "Hosted Agent Registry MCP", job: "Every registry read, plus sign-ready payloads Recourse signs locally.", ref: "agent-registry-mcp", href: "https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html" },
  { name: "x402 on Concordium", job: "The triage fee: a 402 challenge answered with a sender-signed V1 transaction.", ref: "@x402/concordium", href: "https://www.concordium.com/article/concordium-x402-foundation" },
  { name: "Sponsored transactions", job: "A sponsor pays the network fee on the payment, the refund and every registry update.", ref: "Protocol 10", href: "https://www.concordium.com/article/sponsored-transactions-who-pays-the-fee" },
  { name: "Concordium ID", job: "Behind every badge owner. Recourse never sees the person; naming them needs a lawful, multi-party process.", ref: "identity layer", href: "https://www.concordium.com/solution/id-verification" },
];

function Components() {
  return (
    <section aria-labelledby="comp-h" className="relative border-y border-line bg-ink-2">
      <div className="mx-auto grid max-w-[1240px] gap-14 px-6 py-28 lg:grid-cols-[0.85fr_1.15fr] lg:py-32">
        <div className="flex flex-col gap-8">
          <Reveal>
            <h2 id="comp-h" className="max-w-[14ch] text-[clamp(2.1rem,4.2vw,3.6rem)] font-bold leading-[0.98] tracking-[-0.03em] text-balance">
              Every Concordium piece does one job.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <figure className="overflow-hidden rounded-3xl border border-line">
              <img src="/img/gate.webp" width={1280} height={960} alt="An open doorway at night; an agent waits at the threshold holding a document with a red wax seal." className="aspect-[4/3] w-full object-cover" loading="lazy" />
              <figcaption className="px-5 py-3 text-sm text-mute">Illustration generated for Recourse.</figcaption>
            </figure>
          </Reveal>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 text-paper/70">
            <Logo name="concordium" label="Concordium" className="h-4 w-32" />
            <Logo name="x402" label="x402" className="h-6 w-16" />
            <Logo name="github" label="GitHub" className="size-6" />
          </div>
        </div>
        <ul className="flex flex-col">
          {COMPONENTS.map((c, i) => (
            <Reveal key={c.name} delay={i * 0.05}>
              <li>
                <a href={c.href} target="_blank" rel="noreferrer" className="group grid gap-x-6 gap-y-1 border-t border-line py-6 transition-colors hover:bg-ink-3/40 sm:grid-cols-[1fr_auto] sm:px-3">
                  <span className="text-lg font-semibold tracking-[-0.01em] group-hover:text-white">{c.name}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-mute sm:justify-end">{c.ref} <ArrowUpRight className="size-3.5" aria-hidden /></span>
                  <span className="max-w-[56ch] leading-relaxed text-mute sm:col-span-2">{c.job}</span>
                </a>
              </li>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function TryIt({ status }: { status?: Status }) {
  return (
    <section id="try" aria-labelledby="try-h" className="mx-auto max-w-[1240px] scroll-mt-20 px-6 py-28 lg:py-36">
      <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal>
          <h2 id="try-h" className="max-w-[12ch] text-[clamp(2.1rem,4.2vw,3.6rem)] font-bold leading-[0.98] tracking-[-0.03em]">
            Put any agent through the gate.
          </h2>
          <p className="mt-5 max-w-[44ch] leading-relaxed text-mute">
            Paste a badge or a Concordium account. The check runs live against the testnet Agent Registry: the on-chain record, the Agent Card and its SHA-256 pin. Nothing here is a sample.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <BadgeChecker gatekeeperBadge={status?.gatekeeperBadge ?? null} explorer={status?.explorer} />
        </Reveal>
      </div>
    </section>
  );
}

const LIMITS = [
  ["One person can open many accounts.", "Concordium has no public same-person proof. The fee makes repeat spam cost money; a permanent ban is not something Recourse can promise."],
  ["Recourse can't name anyone.", "Evidence ends at the account, the badge, the key and the payment. Naming the person takes Concordium's court-ordered disclosure process."],
  ["The fee is a payment, not escrow.", "Protocol-Level Locks aren't live yet, so nobody's money sits in a contract. A merge triggers a second payment back."],
  ["GitHub's bypass list holds 100 users.", "Spammers are removed from it. When it is full, the PR stays open and the comment says so."],
];

function Limits() {
  return (
    <section aria-labelledby="lim-h" className="bg-paper text-ink">
      <div className="mx-auto max-w-[1240px] px-6 py-24 lg:py-32">
        <Reveal>
          <h2 id="lim-h" className="max-w-[20ch] text-[clamp(2rem,3.8vw,3.2rem)] font-bold leading-[1] tracking-[-0.03em]">
            What it can't do, said out loud.
          </h2>
        </Reveal>
        <dl className="mt-14 grid gap-x-12 sm:grid-cols-2">
          {LIMITS.map(([t, d], i) => (
            <Reveal key={t} delay={i * 0.06}>
              <div className="border-t border-ink/15 py-7">
                <dt className="text-xl font-semibold tracking-[-0.01em]">{t}</dt>
                <dd className="mt-2 max-w-[52ch] leading-relaxed text-mute-ink">{d}</dd>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Close() {
  return (
    <footer className="relative overflow-hidden">
      <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-10 px-6 py-28 lg:py-36">
        <Reveal>
          <Mark size={96} className="text-paper" />
        </Reveal>
        <Reveal delay={0.05}>
          <p className="max-w-[16ch] text-[clamp(2.4rem,5.6vw,4.8rem)] font-bold leading-[0.95] tracking-[-0.035em]">Watch the gate work, live.</p>
        </Reveal>
        <Reveal delay={0.1} className="flex flex-wrap gap-3">
          <a href="/live" className="group inline-flex items-center gap-2 rounded-xl bg-seal px-6 py-3.5 font-semibold text-ink transition-[transform,background-color] duration-200 ease-out-expo hover:bg-seal-soft active:scale-[0.97]">
            Open the live status <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </a>
          <a href={DEMO_VIDEO} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-6 py-3.5 font-medium transition-colors hover:border-paper/60">
            <Play className="size-4 text-seal" aria-hidden /> Watch the 3-minute demo
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-6 py-3.5 font-medium transition-colors hover:border-paper/60">
            Source on GitHub <ArrowUpRight className="size-4" aria-hidden />
          </a>
        </Reveal>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-6 py-8 text-sm text-mute sm:flex-row sm:items-center sm:justify-between">
          <p>Recourse · Concordium Trusted Agents Hackathon 2026 · MIT</p>
          <div className="flex flex-wrap items-center gap-6 text-paper/60">
            <Logo name="concordium" label="Concordium" className="h-3 w-24" />
            <Logo name="x402" label="x402" className="h-5 w-12" />
            <Logo name="github" label="GitHub" className="size-5" />
            <Logo name="vercel" label="Vercel" className="size-4" />
            <Logo name="upstash" label="Upstash" className="size-5" />
          </div>
        </div>
      </div>
    </footer>
  );
}
