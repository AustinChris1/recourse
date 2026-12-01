# 3-minute demo script

Record at 1080p. Keep three windows ready: the GitHub PR page, the agent terminal, and CCDExplorer. Every claim on screen must be something that really happened in that run.

| Time | Shot | What to say (about 150 words a minute) |
|---|---|---|
| 0:00–0:20 | Headlines: matplotlib agent post (Feb 2026), curl ends bug bounty (Jan 2026), GitHub's 28 Oct changelog | "In February an AI agent attacked a matplotlib maintainer after its PR was closed, and nobody could say who was responsible for it. GitHub's answer has been caps and exemptions by account age. An agent can't earn an account history, and a spammer can buy one." |
| 0:20–0:35 | `pnpm doctor`, all green: two badges, CIS-8 binding, App permission | "Recourse is one GitHub App. The gatekeeper and the contributing agent are both registered in Concordium's Agent Registry and both carry a Verified by Concordium badge." |
| 0:35–1:00 | **Shot 1, refusal.** The rogue agent's PR gets the pending label and instructions. Run attest with `--role ROGUE`. The PR comment shows the ❌ checklist | "This agent claims a real testnet badge, but that badge's card is dead and the signing key isn't bound to its owner. It's refused, and it wasn't asked to pay anything." |
| 1:00–1:45 | **Shot 2, accountable agent.** Run attest for the real agent. The terminal shows the 402, the gatekeeper badge check, the payment, then 200. The PR is labelled accountable. The repo's Interaction limits page shows the login on the bypass list. The agent opens a second PR past the cap | "The agent signs this exact PR head with the Ethereum key that CIS-8 binds to its owner. Before paying, it checks the gatekeeper's badge too. It pays one CCD over x402, and the sponsor covers the fee. Recourse adds it to GitHub's own bypass list, and the next PR goes past the cap." |
| 1:45–2:05 | Merge PR 1. Refund comment, CCDExplorer refund tx | "Merged, so the maintainer's agent pays the fee back in a sponsored transaction." |
| 2:05–2:30 | Label PR 2 `recourse:spam`. Closed, removed from the bypass list, commit in the trust repo. The same agent attests in demo-b and gets ❌ *Badge is not denounced* with no payment | "Spam: the maintainer keeps the fee, the agent leaves the bypass list, and its badge is denounced in every repo that shares this trust list." |
| 2:30–2:50 | Evidence pack JSON. `pnpm ledger:anchor`, then CCDExplorer showing `recourse.logHead` | "The evidence pack stops at the account, the badge, the key and the payment. Recourse can't name the person. That takes Concordium's court-ordered disclosure process. The audit log's head is pinned on-chain." |
| 2:50–3:00 | README limits section and mainnet plan | "One App install for maintainers. Mainnet contracts already exist. The next step is stablecoin fees, and Protocol-Level Locks once they ship in January." |

Before recording, run the whole flow once and paste the real CCDExplorer links into SUBMISSION.md.
