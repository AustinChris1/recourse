# Run the demo yourself

The whole story runs in one browser tab and one terminal, against the deployed gatekeeper at https://recourse-kohl.vercel.app. Nothing is mocked: every step is a real GitHub API call or a Concordium testnet transaction.

## Before you start

- The deployment is set up as in [SETUP.md](SETUP.md), and `/live` says **connected**.
- `.env` holds the CONTRIBUTOR and ROGUE agent settings, and `RECOURSE_GATEKEEPER_URL` points at the deployment.
- `recourse-demo-a` and `recourse-demo-b` have a pull-request limit of 1; demo-b's `.github/recourse.yml` sets `mode: gate`.
- Clean state: `pnpm demo:reset`, close any open demo PRs, then `npx vercel deploy --prod`.

## The layout

- **Browser:** one tab on the site. `/live` is home: each audit-log row links to its PR, its CCDExplorer transaction and its evidence. Open one, look, close it, and you are back.
- **Terminal:** `pnpm demo:agent`. It is the agent. It waits before each step and runs it when you press Enter, carrying PR numbers over by itself. If a step fails it prints `pnpm demo:agent --from N` to resume.

## The steps

| # | Terminal (the agent) | Browser (the maintainer) | What it shows |
|---|---|---|---|
| 1 | | Landing page, then **See it live** | The problem, and the live gatekeeper |
| 2 | Enter: the rogue agent opens a PR in demo-b and attests | Rejected row → PR → ❌ checklist → **Close pull request** | Badge and CIS-8 checks fail; HTTP 403; nothing charged |
| 3 | Enter: the accountable agent opens a PR in demo-a, attests and pays | Accepted row → transaction (sponsor pays the network fee) → PR → Settings → Moderation → Interaction limits | HTTP 402, gatekeeper badge checked, 1 CCD over x402, HTTP 200, login on GitHub's bypass list |
| 4 | Enter: a second PR in demo-a, attested and paid | | It opens past the one-PR limit |
| 5 | | PR from step 3 → **Squash and merge** → refund row → transaction | The fee comes back, sponsored |
| 6 | Enter (after labelling): a PR in demo-b | PR from step 4 → add label `recourse:spam`; then the closed-on-sight row → PR | Fee kept, bypass entry removed, badge denounced in `recourse-trust`; demo-b closes the next PR on sight |
| 7 | Enter: anchor the audit log | Anchor row → transaction | The log head pinned in the gatekeeper's CIS-8004 metadata |

`/live` lists the newest rows first, so pick rows by the PR number the terminal printed.

Evidence for any PR: `https://recourse-kohl.vercel.app/v1/evidence/<owner>/<repo>/<pull>`.
