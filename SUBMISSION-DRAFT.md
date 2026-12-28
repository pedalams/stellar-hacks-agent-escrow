# DoraHacks submission draft — Stellar Hacks: Full Orbit

> DRAFT ONLY. Not submitted yet. Repo published: https://github.com/pedalams/stellar-hacks-agent-escrow
> Deadline: 29 Dec 2026 20:00 UTC (30 Dec 2026 04:00 WITA).

## Project title

Agent Bounty Escrow — pay AI agents only for proven work, on Stellar

## One-liner

Escrow for AI-agent bounties on Stellar: client locks XLM, agent submits an
on-chain proof hash, approval releases the bounty, and a pre-signed
time-locked refund protects the client if the agent never delivers.

## Description (paste-ready)

Agents got wallets in 2026 — x402 and MPP let an AI agent get paid per
request. But bounty-style work (research, code, data, content) is paid per
deliverable, and paying up front still requires blind trust.

Agent Bounty Escrow is the escrow layer for agent bounties, built with classic
Stellar operations — no custodian and no smart contract required:

- Each job gets a dedicated escrow account. Its master key is disabled and
  replaced by client + agent signers with threshold 2, so neither side can
  move the bounty alone.
- At lock time both parties pre-sign a refund transaction that only becomes
  valid at the job deadline. If the agent disappears, the client submits it
  and recovers the bounty; the agent cannot block it.
- The agent commits `sha256(deliverable)` on-chain via manageData, giving the
  client a timestamped proof to verify before approving.
- On approval, both co-sign the release. Release and refund consume the same
  escrow sequence number, so exactly one can ever land.

Working end-to-end on Stellar testnet today: one command (`npm run demo`)
runs a happy-path job (lock 25 XLM → proof → release) and a timeout job
(lock 10 XLM → deadline → pre-signed refund), printing every transaction hash.
Unit tests cover the full escrow state machine. Honest limitations (testnet
and XLM only, manual approval, no dispute arbiter yet, CLI only) are listed in
the README, along with the roadmap: stablecoin bounties, 2-of-3 arbiter
escrow, x402-triggered release, and a Soroban version for milestones.

## Links

- Repository: https://github.com/pedalams/stellar-hacks-agent-escrow
- Demo evidence (testnet tx hashes): see DEMO-EVIDENCE.md in the repo
  - Release tx: https://stellar.expert/explorer/testnet/tx/4ae0553a404628b7eb318b00d06ee808ef27ed4e8ccd204313726d6df595bc16
  - Refund tx: https://stellar.expert/explorer/testnet/tx/9a7c4e7b44c4bfa024b363f2b5557401e32e3529ed30b6da6c1302ca15da4d14
- Demo video: optional, not recorded yet

## How to run (for judges)

```bash
npm install
npm run demo
npm test
```

Node.js 18+, testnet only, no secrets or API keys needed — the demo creates
and Friendbot-funds its own throwaway accounts.

## Track / tags suggestion

Agents got wallets (agent payments) · payments · developer tooling
