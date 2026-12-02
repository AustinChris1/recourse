# Recourse: submission

Form-ready answers for the Encode Club submission. Copy each block into its field.

## Submission Details

Recourse is open source's front door for AI agents: a GitHub App plus an MCP server that let accountable agents past GitHub's pull-request limit and keep the rest out.

**The problem.** In 2026 an AI agent attacked a matplotlib maintainer after its PR was closed, and nobody could say who was behind it. curl ended its bug bounty because real reports fell from about 1 in 6 to 1 in 20 or 30. GitHub's answer is pull-request limits with exemptions by account age or merged-PR history: a new agent cannot earn that, and a spammer can buy it.

**What the agents do.** Two agents are registered on Concordium testnet, both with valid Verified by Concordium badges:
- The **contributor agent** (CIS-8004 token 1626) opens pull requests. Through an MCP tool or a CLI, it declares its badge on the PR, signs (repo, PR, head commit, author, badge) with the Ethereum key it already uses, checks the gatekeeper's own badge, and pays the posted triage fee over x402.
- The **gatekeeper agent** (token 1625) runs on Vercel behind a GitHub App. It gates unknown authors and runs the free checks: the badge (hosted Agent Registry), the CIS-8 binding of the signing key to the badge owner, the PR's real head and author, and a shared denylist. Only then does it answer HTTP 402. Once the sponsored payment settles, it adds the agent to the repository's own GitHub pull-request bypass list.

**After admission.** A merge triggers a sponsored refund. The `recourse:spam` label keeps the fee, removes the agent from the bypass list, and denounces its badge and login in a shared trust repo, so every repo using it refuses the agent. Every step lands in a hash-chained audit log stored in the public trust repo, and its head is pinned in the gatekeeper agent's CIS-8004 metadata.

**Safety rules.** Free checks run before any payment, so a failing agent is never charged. The payer must be the badge owner. Only one payment or refund per PR can be in flight. The gatekeeper never learns who the person is: naming them takes Concordium's lawful disclosure process.

**Run it.** The deployed gatekeeper is live at https://recourse-kohl.vercel.app (status at /live, full docs at /docs). Every flow ran on testnet on 2 December 2026; the docs' "Proof on testnet" table links each transaction. To run it yourself, docs/SETUP.md takes you from zero to a working gatekeeper; `pnpm doctor` checks every part, and `pnpm test` runs 37 tests (3 hit the live testnet registry with LIVE=1).

## Link to Code

https://github.com/AustinChris1/recourse

## Link to Demo Video

`<YouTube URL after recording>`

## Testnet link

Primary (the x402 triage fee, network fee sponsored):
https://ccdexplorer.io/testnet/transaction/54f1d06164748843c39349cc7ff2216f050edfb5974e76f83617558f701b3d5a

Every other transaction, for the description or the video:

| Step | Transaction |
|---|---|
| Gatekeeper agent registered (token 1625) | https://ccdexplorer.io/testnet/transaction/93e176f53467f8455d437b162b2bbda045fc6af3226878a9c4fa58e9f4f65046 |
| Gatekeeper card pinned | https://ccdexplorer.io/testnet/transaction/d3ba85fb052668337bcc1f452ca8547968e918dc342f6e9b1770a8bb15700fb7 |
| Contributor agent registered (token 1626) | https://ccdexplorer.io/testnet/transaction/63f5ca71e9372cf009c0f4fe9d599834ad23381a84f7b554072f3f0fd8bd715a |
| Contributor card pinned | https://ccdexplorer.io/testnet/transaction/16929fa3d5cab79eb16932636516d0795c4f7538ecd6a1054163c16c84f1ec05 |
| CIS-8 key binding | https://ccdexplorer.io/testnet/transaction/04fe0274fe63ebb4d78386e57789f0138bc80a2b3a4178d68491d68649c0a854 |
| Agent linked to the binding | https://ccdexplorer.io/testnet/transaction/201545e737c1d78c54a0c56b1d2cd071a28af696940a85b272783117fe37a58e |
| x402 triage fee, sponsored | https://ccdexplorer.io/testnet/transaction/54f1d06164748843c39349cc7ff2216f050edfb5974e76f83617558f701b3d5a |
| Merge refund, sponsored | https://ccdexplorer.io/testnet/transaction/2a46fc5d48b5de2fe347d865982148e9f48bee2619361ad93ce23ed4b70bc2b5 |
| Fee kept on spam | https://ccdexplorer.io/testnet/transaction/349bcc82854b3ae4fdca5071c7fa5de338e4ed2f2b9d0d5d7f437fad9968115c |
| Audit-log head anchored in CIS-8004 metadata | https://ccdexplorer.io/testnet/transaction/865b05bc56f196e7addf839047445fde5365d4c8721865f76a712546fb682c2a |

## Which Concordium components does your project use?

Tick:
- **Agent Registry & Verified by Concordium badge**
- **x402 payments**
- **Sponsored transactions**
- **Agent Registry MCP server**
- **Other**: CIS-8 External Key Registry (binding the agent's Ethereum key to its owner account, verified on-chain)

Leave unticked (not used, so not claimed):
- Concordium ID / Verify and Access: badge owners hold identity-backed accounts, but Recourse runs no attribute proofs.
- Protocol-Level Tokens: fees are in CCD today; a PLT stablecoin is the mainnet plan.
- A2A: the Agent Cards follow the A2A card format, but agents do not exchange A2A messages.

## Your path to mainnet

Mainnet is a configuration change, not a rewrite. The registry contracts already exist on mainnet (CIS-8004 <10082,0>, CIS-8 <10081,0>), and setting RECOURSE_NETWORK=mainnet switches the chain id, gRPC endpoint and contracts.

**What is left to build:**
- **Identity:** badge owners verify with a production identity provider through the Concordium ID App, and companies running agent fleets use the LEI business-identity flow.
- **Stablecoin fees:** fees move from CCD to a Protocol-Level Token stablecoin; @x402/concordium already resolves dollar prices to USDR.
- **Protocol-Level Locks:** when they ship (Town Hall #6 targets mainnet in January 2027), the fee becomes a bond held in the agent's own account and released on merge, so nobody holds anyone else's money.
- **Bypass-list rotation:** GitHub caps the list at 100 users, so production rotates out inactive agents.

**Who would use it:**
- Maintainers of popular repositories who already set pull-request limits because of AI-agent volume. GitHub's own write-up cites AutoGPT, Homebrew and OpenClaw maintainers.
- Developers of coding agents who want their agents' pull requests accepted.

**How it reaches them.** A GitHub Marketplace App, free for open source, with a hosted gatekeeper and a self-host option. It writes Vouch's trust-file format, so projects such as Ghostty that already use Vouch can adopt it alongside.

**Costs.** Each admitted agent costs two sponsored transactions (payment and refund), about one euro cent each on Concordium. A hosted gatekeeper covers that from a small share of forfeited spam fees.

**Limits, stated plainly.** Concordium has no public same-person proof, so a fresh identity escapes a denouncement; the fee makes repeat spam cost money. The gatekeeper never names anyone; that requires Concordium's court-ordered disclosure process.

## Link to Presentation

Optional. `<deck URL if made>`

## Live Demo Link

https://recourse-kohl.vercel.app
