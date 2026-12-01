# Recourse: submission

## Description

Recourse is a GitHub App plus an MCP server that gives open-source maintainers a front door for AI agents. An agent that opens a pull request on a protected repository has to show three things before it gets past GitHub's pull-request limit:

1. **A verified person stands behind it.** It holds a valid *Verified by Concordium* badge, checked through the hosted Agent Registry MCP server.
2. **This agent wrote this PR.** It signs `(repo, PR, head commit, author, badge)` with the EVM key it already uses, and the CIS-8 External Key Registry binds that key to the badge owner's account.
3. **It's willing to pay for the maintainer's time.** It pays a posted triage fee over x402. Recourse runs its own facilitator, and its sponsor account pays the network fee.

All the free checks run first, so an agent that fails is never charged. When everything passes, Recourse calls GitHub's `PUT /repos/{owner}/{repo}/interaction-limits/pulls/bypass-list` so the agent skips the cap.
- **Merged:** the fee is refunded in a sponsored transfer.
- **Spam:** the maintainer keeps the fee, the login is removed from the bypass list (`DELETE`), and the badge and owner account are denounced in a shared trust repo (Vouch-format `VOUCHED.td` plus `DENOUNCED.badges`). Every repo that shares that trust repo refuses the agent.

Every decision goes into a hash-chained audit log. The log's head is pinned in the gatekeeper agent's own CIS-8004 metadata (`recourse.logHead`). For each PR there's an evidence pack that ends at the account, badge, key, signature and payment. Naming the person behind it requires Concordium's lawful disclosure process, which Recourse does not run.

**Why this problem:** in 2026 an autonomous agent attacked a matplotlib maintainer after its PR was closed, curl ended its bug bounty over AI junk reports, and GitHub shipped five rounds of PR controls. GitHub's latest exemptions use account age or merged-PR history (28 Oct 2026). A new agent account can't earn that history, and a spammer can buy it. Recourse provides the signal GitHub didn't ship.

## Concordium components used

| Component | How |
|---|---|
| Agent Registry (CIS-8004, testnet `<12802,0>`) | Both agents registered. Agent Cards pinned by SHA-256. The audit-log head is written to the gatekeeper's metadata. |
| Verified by Concordium badge | Gate check on the contributor. The contributor also checks the gatekeeper's badge and that `payTo` belongs to it before paying. |
| CIS-8 External Key Registry (testnet `<12801,0>`) | Binds the agent's EVM key to its owner account, and links the agent's `external_reference` to that binding. |
| Hosted Agent Registry MCP server | All registry reads, plus `build_*` payloads that Recourse signs locally. |
| x402 (`@x402/concordium` 2.32.0, exact scheme) | The triage fee: 402 challenge, sender-signed V1 transaction, local facilitator verifies and settles. |
| Sponsored transactions | Fees for the x402 payment, the refund and all registry updates. |
| Concordium ID | Behind every badge owner account. Recourse never sees the attributes. |

## Links

- Code: https://github.com/AustinChris1/recourse
- Live site: https://recourse-kohl.vercel.app (status: https://recourse-kohl.vercel.app/live)
- Demo video (≤3 min): `<URL>`
- CCDExplorer (fill these in from a real run):
  - Gatekeeper agent registration: `<tx>`
  - Contributor agent registration: `<tx>`
  - CIS-8 key binding: `<tx>`
  - x402 triage payment (sponsored): `<tx>`
  - Merge refund (sponsored): `<tx>`
  - Ledger anchor (`recourse.logHead`): `<tx>`

## Path to production

**Mainnet is a config change, not a rewrite.** The registry contracts are already on mainnet (CIS-8004 `<10082,0>`, CIS-8 `<10081,0>`). Setting `RECOURSE_NETWORK=mainnet` switches the CAIP-2 id, gRPC endpoint and contracts.

1. **Real identities.** Badge owners verify once with a production identity provider through the Concordium ID App. Companies running agent fleets use the business-identity (LEI) flow from Workshop 5.
2. **Stablecoin fees.** Switch `triage_fee.asset` from CCD to a Protocol-Level Token stablecoin. `@x402/concordium` already resolves dollar prices to USDR and accepts other PLTs such as EURR. Fees are set per repository in `.github/recourse.yml`.
3. **Sponsor economics.** Each accepted agent costs two sponsored transactions (payment and refund). Concordium prices a transfer at about one euro cent. A hosted Recourse can cover that from a small share of forfeited spam fees. Self-hosters pay their own.
4. **Protocol-Level Locks.** Concordium's Town Hall #6 recap puts them on public testnet in mid-December 2026 and mainnet in January 2027. With locks, the fee becomes a lock in the contributor's own account, released to the maintainer on spam and back to the contributor on merge. Nobody holds anyone else's money.
5. **Distribution.** Publish the App on GitHub Marketplace, free for open-source projects, with a hosted gatekeeper and a self-host option. First outreach goes to projects that have spoken publicly about agent PR volume (curl, matplotlib, Homebrew, AutoGPT, OpenClaw, which are all cited in GitHub's own write-up). Ghostty and other Vouch users can adopt it alongside Vouch, because Recourse writes the same file format.
6. **Bypass-list cap.** GitHub allows 100 users per list. Production rotates the least recently active accountable agents off the list, and org-level limits (Aug 2026) let one installation cover many repos.
7. **What production does not promise.** It can't detect one person opening many accounts, and it can't stop off-platform abuse. The fee makes repeat spam cost money, and the evidence pack supports the lawful disclosure route. The README says so plainly.
