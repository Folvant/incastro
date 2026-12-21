# Incastro 1.1.2

Local-first coding workspace with human approvals and native-ETH milestone agreements. Official configured website: https://incastro.site. This is a complete source distribution; production accounts, on-chain deployment, and hosting need operator configuration. No sample task, wallet balance, or payment is shipped as live data.

## Requirements

Node.js 22.13+, npm and Git. Use one supported agent: Claude Code, Codex CLI, Gemini CLI or Ollama. These are external tools, not included model accounts. GitHub PRs use `gh` and your login. Linear/Jira use your local credentials.

## Local workspace

```bash
npm ci
npm run build
npm link
cd /absolute/path/to/your/repository
incastro init
incastro gate on plan
incastro gate on push
incastro board
```

Open http://127.0.0.1:41863/app. Register a repository through the board or CLI, set a real test command, then queue a goal or ticket. Commands and working state are saved under `~/.incastro`. Plan and push approvals are enabled by default. CLI `incastro help` lists task, tracker, job and objective commands.

Downloaded CLI package: `npm install -g ./incastro-cli-1.1.2.tgz`, then use the same `incastro` commands. The TGZ includes source and required browser assets. npm installs the ethers dependency normally.

## Public website

```bash
cp .env.example .env
npm start
```

Default public website listener is 127.0.0.1:3159. Keep the local workspace separate: it has access to your filesystem, coding agents and tracker credentials. Never reverse-proxy port 41863 to the internet. Use an SSH tunnel for private access to another computer if needed.

Public navigation: Workspace, Workflow, Payments, Proof, Developers, Updates, Open app. `/app` explains how to open the local workspace; it does not pretend to run agents on a visitor's computer. FAQ is on the homepage.

## Work and payments

Create a work agreement with customer/payee addresses, future deadline, ETH amounts and acceptance criteria. Up to 24 sequential milestones. Export the agreement JSON to share with the counterparty; import it in their local workspace. Exported delivery evidence includes commit/test/review references, not source code. Check exported data before sharing.

Deploy the release escrow from Settings with an EVM wallet, or configure an existing matching deployment. The board checks chain ID and exact deployed bytecode. Production chain defaults to Robinhood Chain, ID 4663. The public RPC is rate limited; configure a dedicated endpoint before operating at scale. Set RPC_URL, CHAIN_ID, ESCROW_ADDRESS and CHAIN_CONFIRMATIONS in your local environment, or use Settings when those variables are unset. Environment overrides local settings.

The customer funds the exact sum. The payee attaches a completed, tested and reviewed task and submits its receipt fingerprint with their wallet. The customer checks the delivery and accepts in their wallet. Acceptance credits the payee's claimable balance. Use Withdraw to receive ETH. A server cannot sign, spend or approve for either wallet. No payment private key is required.

The contract has no owner, fees, upgrade, automatic quality judgment, or arbitrator. The customer may reject a delivery. Both parties may agree to cancel. An overdue current milestone that is not submitted allows refund of the remaining budget; already accepted payments are unaffected. A submitted milestone can remain locked until a customer decision or mutual cancellation. There is no automatic timeout payment. Read `docs/PAYMENTS.md` before funding. No external audit is claimed.

## Check and build

```bash
npm run build
npm run check
```

Checks cover routes, links, status and versions, real local Git task lifecycle (test-only agent/remote-service fixtures), approval/checkpoint behavior, agreements and escrow transactions on a local EVM. These checks are not proof of production model calls, live ticket authentication, or mainnet payments. Test-only fixtures are not used by the runtime. `/proof` and `content/verification.json` record exact verification limits. `content/status.json` is the production feature source of truth; mark a feature Live only after production verification and supporting evidence.

The homepage's canvas particle surface is animated procedurally; it reacts subtly to pointer movement, pauses offscreen and honors reduced-motion settings. It does not use a prerecorded Pinterest video.

## Deployment

See `docs/VPS.md`. Project root `/project/incastro`; app `/project/incastro/incastro-mvp`; process `incastro`; public port 3159; updater `/project/incastro/update-incastro.sh`. Secrets and preserved data live in `/project/incastro/shared`. The updater is supplied separately for first installation and reused for future ZIPs. It validates source identity, backs up, builds/checks, restarts the same PM2 process, checks `/api/build`, and rolls back on failure.

## Attribution

Workspace derived from MIRMO's MIT code; original LICENSE retained. See `docs/UPSTREAM.md`. Factor is a conceptual reference for work agreements, not a deployed integration, token dependency or partnership. No Incastro token address or official X URL has been supplied. The package does not fabricate either.
