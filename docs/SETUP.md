# Setting up Recourse on testnet

Allow about 45 minutes. Everything is free: test CCD comes from the wallet faucet.

## 1. Concordium accounts (Concordium Wallet for Web, Testnet)

You need three accounts. One test identity can hold several accounts.

| Role | Purpose | Needs test CCD |
|---|---|---|
| `MAINTAINER` | Receives triage fees, owns the gatekeeper agent, pays refunds | yes (for refunds) |
| `SPONSOR` | Pays every network fee (x402 payments, refunds, registry updates) | yes |
| `CONTRIBUTOR` | The AI agent's account: owns its agent, pays the triage fee | yes (the fee itself) |

1. Install Concordium Wallet for Web, switch to **Testnet**, and create an identity with the test identity provider.
2. Create the three accounts. On each one, open **Activity → Request CCD**. The faucet works once per account, and only before the account has received anything else.
3. Export each account's private key and put it in `.env`. Use either the wallet export file (`MAINTAINER_WALLET_EXPORT_PATH=./maintainer.export`) or the address plus the hex sign key (`MAINTAINER_CCD_ADDRESS` / `MAINTAINER_CCD_KEY`).

`SPONSOR` must be a different account from `MAINTAINER`: the x402 facilitator refuses to sponsor a payment that it also sends or receives.

## 2. GitHub

1. Create a public **trust repo** (`you/recourse-trust`) and one or two **demo repos** (`you/recourse-demo-a`, `you/recourse-demo-b`), each with a README.
2. Create a **GitHub App** (Settings → Developer settings → GitHub Apps → New):
   - Repository permissions:
     - **Administration: Read & write** (needed for the pull-request bypass list)
     - Contents: Read & write
     - Issues: Read & write
     - Pull requests: Read & write
     - Metadata: Read
   - Subscribe to events: **Pull request**
   - Webhook: untick *Active* if you use poll mode (the default). For webhook mode, point it at `PUBLIC_URL/github/webhook` and set a secret.
   - Generate a private key and save it as `recourse-app.pem`. Put the App ID in `.env`.
3. Install the App on the trust repo and the demo repos.
4. On each demo repo, go to **Settings → Moderation → Interaction limits** and set a **pull request limit** (for example 1). This makes the bypass visible in the demo.
5. For the contributing agent, create a second GitHub account (a machine user, for example `yourname-agent`) and a classic token with `public_repo` scope. Put the token in `CONTRIBUTOR_GITHUB_TOKEN`.

## 3. Register both agents and earn their badges

```bash
pnpm install
cp .env.example .env    # fill in steps 1 and 2

# Gatekeeper agent (owned by MAINTAINER). The card is committed to the trust repo.
pnpm agent:register --role MAINTAINER --name "Recourse Gatekeeper" \
  --description "Checks Verified by Concordium badges and CIS-8 key bindings on AI-agent pull requests and charges an x402 triage fee" \
  --publish you/recourse-trust --out agents/gatekeeper.card.json

# Contributor agent (owned by CONTRIBUTOR)
pnpm agent:register --role CONTRIBUTOR --name "Helper Agent" \
  --description "Coding agent that opens pull requests on open-source repositories" \
  --publish you/recourse-trust --out agents/contributor.card.json
```

Each command prints the lines to add to `.env` (`GATEKEEPER_BADGE`, `GATEKEEPER_TOKEN_ID`, `CONTRIBUTOR_BADGE`, `CONTRIBUTOR_TOKEN_ID`). GitHub caches raw files for a few minutes, so the badge can show "hash mismatch" until the cache refreshes. `pnpm doctor` shows the current state.

## 4. Bind the contributor's EVM key (CIS-8)

```bash
pnpm agent:bind-key --role CONTRIBUTOR          # prints a fresh key if CONTRIBUTOR_ETH_KEY is empty
pnpm agent:bind-key --role CONTRIBUTOR --token-id <CONTRIBUTOR_TOKEN_ID>
```

The first run without a key prints one; add it to `.env` and run again. In practice you'd use the EVM key the agent already uses. The CIS-8 contract checks the signature on-chain.

## 5. Check everything

```bash
pnpm doctor
```

Every line should be ✅. Fix anything marked ❌ before recording.

## 6. Run

```bash
pnpm gatekeeper                                         # terminal 1
pnpm contributor:attest you/recourse-demo-a 1        # terminal 2, after the agent opens PR #1
```

Or add the MCP server to the agent (see README). For the failure path, set `ROGUE_BADGE=JyP9TtQC3HCNrTYR3sc2T` (a real testnet agent whose card returns 404) and any `ROGUE_ETH_KEY`, then run `pnpm contributor:attest you/recourse-demo-a 2 --role ROGUE`. It's rejected before payment, so ROGUE needs no Concordium account.

## 7. Anchor the audit log

```bash
pnpm ledger:anchor     # writes the ledger head to the gatekeeper agent's metadata key recourse.logHead
```
