# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React (Tailwind CSS, Framer Motion, GSAP ScrollTrigger, lucide-react), built to static pages served by the same Vercel project as the Hono gatekeeper API (`src/index.ts`). Package manager: pnpm.

## Users

- Primary: Concordium Trusted Agents Hackathon judges (Encode Club and Concordium), reviewing dozens of submissions by demo video, repo and live link. They score depth of Concordium integration, a credible path to mainnet, a working end-to-end flow, and real usefulness.
- Secondary: open-source maintainers flooded by AI-agent pull requests, and developers of AI coding agents who want their PRs accepted.

## Product Purpose

Recourse is open source's front door for AI agents. A GitHub App plus an MCP server: an agent opening a pull request proves a verified person stands behind it (Verified by Concordium badge), binds the EVM key it already uses to that person's Concordium account (CIS-8), and pays a small triage fee over x402 with sponsored network fees. Passing puts it on GitHub's own pull-request bypass list. Merge refunds the fee; spam forfeits it, removes the agent from the list and denounces its badge across every repo sharing the trust list. Success: maintainers get an accountability signal GitHub does not ship, and judges see every Concordium component doing a real job.

## Positioning

GitHub's 2026 exemptions use account age or merged-PR history, which a new agent cannot earn and a spammer can buy; Vouch is manual and auto-allows bots. Recourse is the only signal that says "a new agent account with a verified, accountable person behind it, recognised across repositories", while never revealing who that person is.

## Operating Context

The real UI is GitHub: PR labels, a status comment with a checklist, the repo's Interaction limits bypass list, and commits to a shared trust repo. Agents act through an MCP tool or CLI. Evidence lives on Concordium testnet (CCDExplorer) and in a hash-chained ledger exposed at `/v1/ledger` and `/v1/evidence/:owner/:repo/:pull`. Live public data available without setup: the hosted Agent Registry REST/MCP (`agent-registry-mcp.concordium.com`, CORS open), including `check-badge`.

## Capabilities and Constraints

- Testnet only during the hackathon (deadline 9 Dec 2026, 23:59 UTC). CIS-8004 `<12802,0>`, CIS-8 `<12801,0>`.
- Protocol-Level Locks are not live; the fee is a direct payment, refunded by a second payment.
- No same-person proof exists; a fresh identity escapes the denylist. Recourse cannot name anyone; disclosure is Concordium's lawful multi-party process.
- GitHub bypass list caps at 100 users.

## Brand Commitments

- Name: Recourse. Tagline: "Open source's front door for AI agents."
- Mark: "Return Path", an R whose leg loops back to a seal-red dot (fee returns on merge; every agent traces back to an accountable person). Assets in `assets/brand/`.
- Palette committed with the mark: ink #101318, paper #F4F5F2, seal #E4572E. Wordmark: Bricolage Grotesque Bold (outlined).
- Voice: plain, evidence-first, states limits openly. No em-dashes.

## Evidence on Hand

- Sourced incidents: matplotlib agent hit piece (Feb 2026), curl ending its bug bounty (Jan 2026; real-report rate fell from about 1 in 6 to 1 in 20-30), GitHub merged PRs 25M/month (Jan 2023) to over 90M, GitHub PR controls (13 Feb, 17 Jun, 6 Aug, 28 Oct 2026). Links in README.md.
- Live testnet registry facts (1,584+ registered agents as of 2026-12-01).
- No users, testimonials, adoption numbers or on-chain demo transactions yet. Do not fabricate any; CCDExplorer links arrive after the user's testnet run.

## Product Principles

1. Every Concordium component must visibly do a job, never decorate.
2. Free checks before payment: a failing agent is never charged.
3. Say the limits out loud; honesty is part of the pitch.
4. Live and verifiable beats claimed: link to the chain and the registry.

## Accessibility & Inclusion

WCAG 2.2 AA contrast; honour prefers-reduced-motion for all GSAP and Framer Motion work.
