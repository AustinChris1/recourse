# Recourse setup guide (testnet, then Vercel)

Follow the parts in order. Each one ends with a check so you know it worked before moving on. Budget about 90 minutes the first time. Everything is free: test CCD comes from the wallet faucet, and Vercel Hobby has a free tier.

| Part | What you end up with | Time |
|---|---|---|
| 1 | Three funded Concordium testnet accounts | 20 min |
| 2 | GitHub App, trust repo, demo repos, agent's GitHub account | 20 min |
| 3 | `.env` filled in, `pnpm doctor` partly green | 5 min |
| 4 | Two registered agents with valid badges, a CIS-8 key binding | 15 min |
| 5 | The whole flow working locally | 15 min |
| 6 | The gatekeeper live on Vercel | 15 min |
| 7 | A full rehearsal, with CCDExplorer links for the submission | 10 min |

You need Node 20 or newer, pnpm, git, and Chrome (or Edge, Brave or Opera) on your machine.

```bash
git clone <your repo> recourse && cd recourse
pnpm install
cp .env.example .env
```

---

## Part 1. Concordium accounts

Recourse needs three accounts, each with its own job:

| Role in `.env` | What it does | Why it's separate |
|---|---|---|
| `MAINTAINER` | Receives triage fees, owns the gatekeeper agent, pays refunds | It is the `payTo` of every fee |
| `SPONSOR` | Pays the network fee on every transaction Recourse sends or sponsors | x402 refuses a sponsor that is also the sender or recipient |
| `CONTRIBUTOR` | The AI agent's own account: owns its agent NFT and pays the fee | It is the agent being held accountable |

### 1.1 Install the wallet and switch to testnet

1. In the Chrome Web Store, search **Concordium Wallet** and click **Add to Chrome**, then **Add extension**.
2. Click the puzzle icon, then **Concordium Wallet**, then **Get started**.
3. Set a passcode and click **Continue**. Choose to create a new wallet. Write down the 24-word seed phrase, then type it back in.
4. When asked which network, choose **Testnet**. If you already have a mainnet wallet, use the menu (top right) → **Network** → **Testnet**. Accounts and identities are not shared between the two networks.

### 1.2 Create an identity

1. Open the menu → **ID Cards** → **Request Identity**.
2. Pick the test identity provider shown for testnet and complete its flow in the page that opens. Testnet providers issue test identities; you are not sending real documents.
3. Wait for the identity to show as approved. This usually takes a few minutes.

### 1.3 Create the three accounts

1. On the main page, click **Create account**, select your identity, and click **Create account** again.
2. Repeat until you have three accounts. Name them maintainer, sponsor and contributor in your notes, so you don't mix them up.

### 1.4 Get test CCD for each account

For **each** of the three accounts: open the account → **Activity** → **Request CCD**.

The faucet works once per account, and only before the account has received anything else. Request CCD first, before you send anything to the account.

### 1.5 Copy each account's address and private key into `.env`

For each account:

1. Copy the address (the long string starting with a digit, about 50 characters) into `<ROLE>_CCD_ADDRESS`.
2. Go to the **Accounts** page, find the account, and click **Export** next to *Private key*. Enter your passcode, click **Show private key**, then **Copy account private key**. Paste it into `<ROLE>_CCD_KEY`.

```env
MAINTAINER_CCD_ADDRESS=4abc...
MAINTAINER_CCD_KEY=6f1e...
SPONSOR_CCD_ADDRESS=3xyz...
SPONSOR_CCD_KEY=a03c...
CONTRIBUTOR_CCD_ADDRESS=...
CONTRIBUTOR_CCD_KEY=...
```

If the copied key isn't accepted later, click **Export** in that same dialog instead. That saves a file. Put its path in `<ROLE>_WALLET_EXPORT_PATH` and delete the `<ROLE>_CCD_ADDRESS` and `<ROLE>_CCD_KEY` lines for that role.

These keys control test funds only. Never commit `.env`; it's already in `.gitignore`.

**Check:** `pnpm doctor`. The *Concordium accounts* section should show three ✅ lines, each with a CCD balance. Everything else can still be red at this point.

---

## Part 2. GitHub

### 2.1 Repositories (all public)

Create these under your own GitHub account, each with a README so it has a `main` branch:

| Repo | Purpose |
|---|---|
| `<you>/recourse-trust` | The shared trust list (`VOUCHED.td`, `DENOUNCED.badges`) and the published Agent Cards |
| `<you>/recourse-demo-a` | The protected repo used in the demo |
| `<you>/recourse-demo-b` | A second protected repo, to show a denounced badge being refused elsewhere |

Optionally copy [`examples/recourse.yml`](../examples/recourse.yml) to `.github/recourse.yml` in each demo repo. For the demo, set `mode: gate` and `grace_minutes: 10` so unattested PRs close quickly (the default `bypass-only` never closes anything). Without the file, the defaults apply (1 CCD fee, 60 minutes).

### 2.2 The GitHub App

Go to GitHub → **Settings → Developer settings → GitHub Apps → New GitHub App**.

| Field | Value |
|---|---|
| GitHub App name | `recourse-<you>` (must be unique on GitHub) |
| Homepage URL | your repo URL |
| Webhook → Active | **Untick it for now.** Part 6 turns it on with the Vercel URL. |
| Repository permissions → **Administration** | **Read and write** (the pull-request bypass list needs it) |
| Repository permissions → Contents | Read and write |
| Repository permissions → Issues | Read and write |
| Repository permissions → Pull requests | Read and write |
| Repository permissions → Metadata | Read-only (selected automatically) |
| Subscribe to events | **Pull request** |
| Where can this App be installed? | Only on this account |

Click **Create GitHub App**, then:

1. Copy the **App ID** into `GITHUB_APP_ID`.
2. Scroll to **Private keys** → **Generate a private key**. A `.pem` file downloads. Move it to the project folder as `recourse-app.pem`; `GITHUB_APP_PRIVATE_KEY_PATH=./recourse-app.pem` already points there.
3. In the App's left menu, click **Install App** → your account → **Only select repositories** → choose `recourse-trust`, `recourse-demo-a` and `recourse-demo-b` → **Install**.

Then set the rest of this group in `.env`:

```env
RECOURSE_TRUST_REPO=<you>/recourse-trust
RECOURSE_ADMIN_TOKEN=<any long random string>
GITHUB_WEBHOOK_SECRET=<another long random string>
```

You can generate random strings with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### 2.3 Turn on a pull-request limit (this makes the bypass visible)

In `recourse-demo-a` (and `-b`), go to **Settings → Moderation → Interaction limits** and set a **pull request limit of 1** for users without write access. When the agent passes Recourse, it lands on the bypass list below that setting and can open more than one PR.

### 2.4 The agent's GitHub account

The contributor agent needs its own GitHub identity, separate from yours. A second account works (GitHub calls it a machine user).

1. Sign up a second account, for example `<you>-agent`. A different browser profile makes this easier.
2. As that account, go to **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**, with only the `public_repo` scope. Put it in `CONTRIBUTOR_GITHUB_TOKEN`. For the demo's failure path, put the same token in `ROGUE_GITHUB_TOKEN`.

Recourse uses this token only to add the `recourse-badge:` line to the agent's own PR description.

**Check:** `pnpm doctor`. The *GitHub App* section should list your three repos and show "bypass list readable (0/100 users)" for each one. If it says it needs Administration: write, go back to the App's permissions, update them, then accept the new permissions under **Settings → Applications → Installed GitHub Apps**.

---

## Part 3. Fill the rest of `.env`

```env
PUBLIC_URL=http://localhost:8402
RECOURSE_GATEKEEPER_URL=http://localhost:8402
RECOURSE_MODE=poll
```

The contributor's EVM key: if your agent already has an Ethereum key, use that; it's the whole point of CIS-8. Otherwise, generate one:

```bash
pnpm agent:bind-key --role CONTRIBUTOR      # with CONTRIBUTOR_ETH_KEY empty, prints a fresh key and stops
```

Put the printed key in `CONTRIBUTOR_ETH_KEY`. For the failure path, generate an unrelated key and put it in `ROGUE_ETH_KEY` (leave `ROGUE_BADGE` as it is in `.env.example`):

```bash
node -e "console.log(require('ethers').Wallet.createRandom().privateKey)"
```

---

## Part 4. Register both agents and bind the key

### 4.1 The gatekeeper agent (owned by MAINTAINER)

```bash
pnpm agent:register --role MAINTAINER --name "Recourse Gatekeeper" \
  --description "Checks Verified by Concordium badges and CIS-8 key bindings on AI-agent pull requests and charges an x402 triage fee" \
  --publish <you>/recourse-trust --out agents/gatekeeper.card.json
```

What happens, in order:

1. The hosted Agent Registry builds a pre-mint Agent Card. The App commits it to `recourse-trust/agents/gatekeeper.card.json`.
2. The `register` transaction mints the agent NFT (CIS-8004 `<12802,0>`) pinned to that card's SHA-256. The sponsor pays the fee. A CCDExplorer link is printed.
3. The card is rebuilt with the token id (this adds the badge block), committed again, and its new hash is pinned with `setAgentURI`. A second link is printed.
4. It runs a badge check and prints lines to paste into `.env`:

```env
MAINTAINER_BADGE=...
GATEKEEPER_BADGE=...
GATEKEEPER_TOKEN_ID=...
```

### 4.2 The contributor agent (owned by CONTRIBUTOR)

```bash
pnpm agent:register --role CONTRIBUTOR --name "Helper Agent" \
  --description "Coding agent that opens pull requests on open-source repositories" \
  --publish <you>/recourse-trust --out agents/contributor.card.json
```

Paste the printed `CONTRIBUTOR_BADGE` and `CONTRIBUTOR_TOKEN_ID` into `.env`.

### 4.3 Bind the contributor's EVM key (CIS-8)

```bash
pnpm agent:bind-key --role CONTRIBUTOR --token-id <CONTRIBUTOR_TOKEN_ID>
```

This signs CIS-8's canonical bytes with the EVM key. The contract `<12801,0>` verifies that signature on-chain and records the binding. The script then points the agent's `external_reference` at that binding. It also prints `raw registration: {...}`. **Send me that line.** It's the one registry response shape the docs don't document.

**Check:** `pnpm doctor`. Both badges should show *valid*, and the contributor's EVM key should show "bound to … (badge owner)".

If a badge shows *card SHA-256 does not match*, GitHub's raw file cache (about 5 minutes) is still serving the older card. Wait and run `pnpm doctor` again. Save the CCDExplorer links the scripts printed; the submission asks for them.

---

## Part 5. Run it locally

**Terminal 1**, the gatekeeper (poll mode, so GitHub doesn't need to reach your machine):

```bash
pnpm gatekeeper
```

**As the agent account**, open a PR on `recourse-demo-a`: fork it, edit the README, and open a pull request. With the GitHub CLI and the agent's token, that's:

```bash
GH_TOKEN=<agent token> gh repo fork <you>/recourse-demo-a --clone --remote && cd recourse-demo-a
echo "- typo fix" >> README.md && git commit -am "Fix typo" && git push -u origin HEAD
GH_TOKEN=<agent token> gh pr create --repo <you>/recourse-demo-a --title "Fix typo" --body "Small fix."
```

Within about 20 seconds the PR gets the `recourse:pending` label and a Recourse comment with instructions.

**Terminal 2**, the failure path first (no payment is ever requested):

```bash
pnpm contributor:attest <you>/recourse-demo-a 1 --role ROGUE
```

Expect HTTP 403 and a ❌ checklist on the PR: the badge isn't valid (its card returns 404) and the key isn't bound.

Close that PR, open a new one as the agent, and attest it properly:

```bash
pnpm contributor:attest <you>/recourse-demo-a 2
```

Expect this sequence:

1. `added "recourse-badge: …" to PR body`
2. `gatekeeper answered HTTP 402`
3. `gatekeeper badge … is valid and owns payTo`
4. `paying 1000000 CCD …`
5. `HTTP 200`

On GitHub: the label switches to `recourse:accountable`, the comment shows ✅ for every check plus the payment transaction, and the agent's login appears under **Settings → Moderation → Interaction limits** in the bypass list.

To use the MCP server from Claude Code, Cursor or another agent instead of the CLI, see the README.

---

## Part 6. Deploy the gatekeeper to Vercel

What changes on Vercel: there's no poll loop, so GitHub sends webhooks. The audit log is written to `ledger/recourse.jsonl` in your trust repo instead of a local file (no database needed; it is public and every entry is a commit), and a daily cron sweep catches anything a webhook missed. Overdue PRs are also expired whenever a webhook for that repo arrives.

1. Push the project to GitHub (public, since the submission needs a public repo).
2. In Vercel: **Add New → Project → Import** your repo. `vercel.json` sets everything: Vite builds the site into `public/` and the API runs as the function `api/index.ts`. Deploy once; the site works immediately and the gatekeeper reports itself as not connected until step 4.
3. Nothing to add for storage: the gatekeeper writes its audit log to the trust repo through the GitHub App. (Upstash Redis still works if you prefer it: set `KV_REST_API_URL` and `KV_REST_API_TOKEN`.)
4. In **Settings → Environment Variables**, add everything from your `.env` except the local-only lines, with these differences:

   | Variable | Value on Vercel |
   |---|---|
   | `PUBLIC_URL` | `https://<project>.vercel.app` |
   | `RECOURSE_MODE` | `webhook` |
   | `GITHUB_APP_PRIVATE_KEY` | the **contents** of `recourse-app.pem`, pasted whole (don't use `_PATH`) |
   | `CRON_SECRET` | a long random string (Vercel sends it to the cron route) |
   | `RECOURSE_DATA_DIR` | leave unset (`/tmp/recourse` is used) |
   | `CONTRIBUTOR_*`, `ROGUE_*` | not needed on Vercel; they belong to the agent |

5. Click **Redeploy**. Open `https://<project>.vercel.app/` and you should see JSON with `"service": "Recourse gatekeeper"` and your `gatekeeperBadge`.
6. Back in the GitHub App settings: tick **Webhook → Active**, set the URL to `https://<project>.vercel.app/github/webhook` and the secret to your `GITHUB_WEBHOOK_SECRET`, then save. Under **Advanced**, the recent deliveries should show `202` responses.
7. Point the agent at the live gatekeeper. In your local `.env`, set `RECOURSE_GATEKEEPER_URL=https://<project>.vercel.app`.

Hobby limits you should know about: cron runs once a day (Pro allows every minute), and functions run for up to 300 seconds. An attestation, which waits for Concordium finality, finishes well inside that.

---

## Part 7. Rehearse, then record

Run the whole story once against the Vercel deployment, following [DEMO.md](DEMO.md):

1. Rogue attest → ❌ and no payment
2. Real attest → 402 → paid → ✅ and on the bypass list
3. Merge → refund
4. Second PR → label `recourse:spam` → closed, removed from the bypass list, commits appear in `recourse-trust`
5. Same agent on `recourse-demo-b` → ❌ *Badge is not denounced*, no payment
6. Anchor the log: `curl -X POST https://<project>.vercel.app/v1/ledger/anchor -H "Authorization: Bearer <RECOURSE_ADMIN_TOKEN>"`
7. Open `https://<project>.vercel.app/v1/evidence/<you>/recourse-demo-a/2`

Copy every CCDExplorer link (registrations, key binding, payment, refund, anchor) into [SUBMISSION.md](../SUBMISSION.md). Optionally, set `RECOURSE_LOGO_URL` to `https://raw.githubusercontent.com/<you>/<repo>/main/assets/brand/mark.svg` so the PR comments show the mark on camera.

---

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Missing required env var …` | That line in `.env` (or the Vercel settings) is empty. |
| A doctor account line fails to parse the key | Use the wallet's **Export** file with `<ROLE>_WALLET_EXPORT_PATH` instead of the copied key. |
| `SPONSOR and MAINTAINER must be different accounts` | Two roles share an address. Use the three distinct accounts from Part 1. |
| Faucet button missing | The account already received something. Create a new account and request CCD before using it. |
| Badge `card_fetch` 404 | The card wasn't published. Rerun `agent:register` with `--token-id <id>` to republish and re-pin. |
| Badge hash mismatch right after registering | GitHub's raw cache. Wait about 5 minutes. |
| `could not update the bypass list (HTTP 403)` | The App lacks Administration: write, or the new permission wasn't accepted on the installation. |
| `HTTP 422` from the bypass list | No pull-request limit is set on the repo (Part 2.3), or the list is full (100 users). |
| PR never gets labelled (local) | Is `pnpm gatekeeper` running? Is the App installed on that repo? Is the author a collaborator? Collaborators are exempt by design. |
| PR never gets labelled (Vercel) | Check the App's recent deliveries under Advanced: a 401 means the webhook secret doesn't match; no deliveries means the webhook isn't active. |
| `payment-failed … insufficient` | The contributor account needs at least the fee in CCD. |
| `On Vercel the ledger needs RECOURSE_TRUST_REPO` | Set `RECOURSE_TRUST_REPO` on Vercel and make sure the App is installed on that repo with Contents: write. |
| `ledger chain broken` | Someone edited the ledger store by hand. That's the tamper check working. Restore it, or start a new store key for a clean demo. |
