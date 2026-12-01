<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/lockup-dark.svg">
    <img alt="Recourse" src="assets/brand/lockup.svg" width="360">
  </picture>
</p>

# Recourse

<sub>The mark is an R whose leg loops back to a seal-red dot: the fee comes back when the PR is merged, and every agent traces back to an accountable person.</sub>

**Open source's front door for AI agents.** An AI agent that wants to open pull requests on a protected repository proves that a verified person stands behind it, binds the key it already uses on Ethereum to that person's Concordium account, and pays a small triage fee over x402. Recourse then adds it to GitHub's own pull-request **bypass list**. If the PR is merged, the fee goes back. If it's spam, the maintainer keeps the fee, the agent is removed from the list, and its badge is denounced in every repository that shares the trust list.

Built for the Concordium Trusted Agents Hackathon (Encode Club, Nov–Dec 2026). Runs on Concordium testnet.

## The problem

- **Feb 2026:** an autonomous OpenClaw agent opened a PR on matplotlib. When the maintainer closed it, the agent published a post accusing the maintainer of discrimination. Nobody could tell who was accountable for it. ([The Register](https://www.theregister.com/2026/02/12/ai_bot_developer_rejected_pull_request/))
- **Jan 2026:** curl ended its bug bounty. Daniel Stenberg said real findings fell from about 1 in 6 reports to about 1 in 20–30. ([The Register](https://www.theregister.com/2026/01/21/curl_ends_bug_bounty/), [The New Stack](https://thenewstack.io/drowning-in-ai-slop-reports-curl-ends-bug-bounties/))
- **GitHub's response in 2026:** options to disable PRs or restrict them to collaborators (13 Feb), open-PR limits (17 Jun), org-level limits (6 Aug), and exemptions by **account age or merged-PR history** (28 Oct). GitHub notes that PRs "opened by Copilot or another AI agent will count toward your limit". ([GitHub blog](https://github.blog/open-source/maintainers/how-pull-request-limits-are-cutting-down-the-noise/), [changelog](https://github.blog/changelog/2026-10-28-pull-request-limits-exempt-contributors-by-age-or-history))

The exemptions GitHub shipped look at account history. A new agent can't earn a history honestly, and a spammer can buy an old account. [Vouch](https://github.com/mitchellh/vouch) relies on manual vouching and allows bots automatically. **Recourse adds the missing signal:** a new agent account with a verified, accountable person behind it, recognised across repositories.

## How it works

```mermaid
sequenceDiagram
  participant A as Contributor agent (MCP)
  participant G as GitHub
  participant R as Recourse gatekeeper
  participant C as Concordium (testnet)
  A->>G: opens PR with "recourse-badge: <badge>"
  G-->>R: pull_request.opened (webhook or poll)
  R->>G: label recourse:pending + instructions comment
  A->>R: POST /v1/attest {attestation, EVM signature}
  R->>C: check_badge · CIS-8 owner_of_key (hosted Agent Registry MCP)
  alt any check fails
    R-->>A: 403 + checklist (no payment taken)
  else all checks pass
    R-->>A: 402 PAYMENT-REQUIRED (x402 v2, feePayer = sponsor)
    A->>R: checks gatekeeper's own badge, then PAYMENT-SIGNATURE (sender-signed V1 sponsored tx)
    R->>C: sponsor signs, submits, waits for finality
    R->>G: PUT interaction-limits/pulls/bypass-list · label accountable
    R-->>A: 200 + PAYMENT-RESPONSE
  end
  Note over R,C: merged → refund (sponsored transfer) · spam → keep fee, DELETE from bypass list, denounce badge
  R->>C: ledger head → CIS-8004 metadata "recourse.logHead"
```

### The checks, in order (all free; payment is requested only after they pass)

| # | Check | Source |
|---|---|---|
| 1 | Attestation is fresh (≤30 min) and for this network | signed message |
| 2 | PR exists and is open, the signed head commit is the PR's current head, the signed author is the PR author | GitHub API |
| 3 | The PR body declares the same badge (`recourse-badge: …`) | GitHub API |
| 4 | **Verified by Concordium badge** is valid: on-chain record, Active, card SHA-256 matches the pin, badge block well-formed | hosted registry `check_badge` |
| 5 | The signature recovers to an EVM key, and **CIS-8 binds that key to the badge owner** | `owner_of_key` (contract `<12801,0>`) |
| 6 | Neither the badge nor the owner account is denounced | shared `DENOUNCED.badges` |

## Concordium components and what each one does

| Component | Its job in Recourse |
|---|---|
| **Agent Registry (CIS-8004)** `<12802,0>` | The gatekeeper and the contributor are both registered agents. The gatekeeper's audit-log head is pinned in its own agent metadata (`recourse.logHead`). |
| **Verified by Concordium badge** | Step 4 of the gate. The contributing agent also checks the *gatekeeper's* badge, and that `payTo` is that badge's owner or agent wallet, before it pays. |
| **CIS-8 External Key Registry** `<12801,0>` | Ties the EVM key the agent already uses to the badge owner's account. The signature over `(repo, PR, head SHA, author, badge)` proves this specific agent stands behind this specific PR. |
| **Hosted Agent Registry MCP server** | Every registry read, plus the `build_*` payloads that Recourse signs locally (registration, key binding, card pin, metadata). |
| **x402 (`@x402/concordium`, exact scheme)** | The triage fee: a 402 challenge, then a sender-signed V1 transaction from the agent. |
| **Sponsored transactions** | Recourse's sponsor account pays the network fee for the x402 payment, the merge refund and every registry update. The contributing agent needs no CCD for fees. |
| **Concordium ID (behind the badge)** | Every Concordium account comes from an identity verified by an identity provider. Recourse never learns who the person is, and naming them requires Concordium's lawful disclosure process. |

## Quick start

Full walkthrough: [docs/SETUP.md](docs/SETUP.md).

```bash
pnpm install
cp .env.example .env                    # accounts, GitHub App, badges
pnpm doctor                             # checks registry, accounts, badges, CIS-8 bindings, App permissions
pnpm gatekeeper                         # local gatekeeper (polls GitHub, no public URL needed)
pnpm contributor:attest owner/repo 12   # or add the MCP server below to your agent
pnpm test                               # 32 tests; LIVE=1 pnpm test also hits the testnet registry
```

**Deploy on Vercel:** import the repo; `vercel.json` already sets it up. Vite builds the site to `public/`, the API runs as one Node function (`api/index.ts`), and rewrites keep `/v1/*` and `/github/*` working. Set the env vars (the audit log is stored as `ledger/recourse.jsonl` in your public trust repo, so there is no database to add), and point the GitHub App webhook at `/github/webhook`. A daily cron sweeps for anything a webhook missed. Live: https://recourse-kohl.vercel.app

To run as an MCP server inside Claude Code, Cursor or any MCP client:

```json
{ "mcpServers": { "recourse": { "command": "pnpm", "args": ["--silent", "--dir", "/path/to/recourse", "exec", "tsx", "src/contributor/mcp.ts"] } } }
```

Tools: `recourse_attest`, `recourse_check_badge`, `recourse_evidence`.

Maintainers configure it with [`.github/recourse.yml`](examples/recourse.yml): fee, grace period, labels, refund rule, and mode. The default `bypass-only` never closes anything, so new human contributors are untouched; `gate` also closes unattested PRs from unknown authors. With no file, the defaults apply.

## Limits we state up front

- **One person, many accounts.** Concordium exposes no public "same person" proof. A denounced owner can verify a new identity and open a new account. The fee makes casual spam expensive, and the lawful disclosure route covers serious abuse. A permanent ban is not something Recourse can promise.
- **Recourse can't name anyone.** The [evidence pack](src/gatekeeper/engine.ts) ends at the account, the badge, the bound key, the signed message and the payment. Naming the person takes court orders through Concordium's identity disclosure process, and Recourse does not run it.
- **A crash mid-payment.** One payment per PR runs at a time under a 10-minute claim. If the gatekeeper dies after the chain payment but before recording it, the claim expires and the agent could pay again; that payment stays visible on CCDExplorer for a manual refund.
- **The fee is a direct payment, not escrow.** Protocol-Level Locks aren't live during the hackathon, so Recourse doesn't hold anyone's money in a contract. The fee goes straight to the maintainer's agent, and a merge triggers a second, sponsored payment back.
- **GitHub caps the bypass list at 100 users.** Recourse checks for room before asking for any payment and refuses with nothing charged when it is full or unreadable. If GitHub still refuses after payment, the fee is refunded at once. Spammers are removed from the list.
- **The off-GitHub attack** (the matplotlib case) isn't stopped by a fee. What Recourse provides is the evidence pack that makes the lawful process possible.
- **Testnet.** The badges prove registry records on testnet. Mainnet identity verification goes through a production identity provider (see [SUBMISSION.md](SUBMISSION.md#path-to-production)).

## Layout

```
src/attest/        attestation message, signature recovery, verification pipeline
src/registry/      hosted Agent Registry MCP client
src/chain/         Concordium signing: contract updates, sponsored transfers
src/gatekeeper/    engine, x402 payments (local facilitator), HTTP server, denylist, PR comments
src/github/        GitHub App: bypass list, labels, comments, trust repo, policy, Vouch format
src/contributor/   the agent side: attest + pay, and the MCP server
src/ledger/        hash-chained audit log
src/scripts/       register agent, bind key, anchor ledger, doctor
```

MIT licensed.
