# DoraHacks submission draft — Stellar Hacks: Full Orbit

> Submitted: https://dorahacks.io/build/57190 · Repo: https://github.com/pedalams/stellar-hacks-agent-escrow
> Deadline extended: 1 Jan 2027 17:00 UTC (2 Jan 2027 01:00 WITA). Polished 31 Dec 2026: flow diagram + evidence up front in README, static demo page docs/index.html, animated assets/demo-flow.svg.

## Project title

Agent Bounty Escrow — pay AI agents only for proven work, on Stellar

## One-liner

Escrow for AI-agent bounties on Stellar: client locks XLM, agent submits an
on-chain proof hash, approval releases the bounty, and a pre-signed
time-locked refund protects the client if the agent never delivers.

## Description (paste-ready, final polished)

Agents got wallets in 2026 — x402 and MPP let an AI agent get paid per request. But bounty-style work (research, code, data, content) is paid per deliverable, and paying up front still requires blind trust: the client pays, the agent may never deliver; or the agent delivers first and hopes the client pays.

Agent Bounty Escrow is the missing escrow layer for agent bounties, built with classic Stellar operations — no custodian and no smart contract required:

- Each job gets a dedicated escrow account. Its master key is disabled and replaced by client + agent signers with threshold 2, so neither side can move the bounty alone, and the client cannot pull the funds back early.
- At lock time both parties pre-sign a refund transaction that only becomes valid at the job deadline. If the agent disappears, the client submits it and recovers the bounty; the agent cannot block it.
- The agent commits sha256(deliverable) on-chain via manageData, giving the client a timestamped proof to verify before approving.
- On approval, both co-sign the release. Release and refund consume the same escrow sequence number, so exactly one can ever land — double-spending the escrow is impossible by construction.

Why not a plain claimable balance? A claimable balance has no proof of delivery (time-based claim only) and relies on predicate logic. Here the proof hash is committed on-chain before release, the refund is pre-signed and unblockable, and mutual exclusion comes from the sequence number itself.

Working end-to-end on Stellar testnet today: one command (npm run demo) runs a happy-path job (lock 25 XLM → proof → release) and a timeout job (lock 10 XLM → deadline → pre-signed refund), printing every transaction hash. Verified evidence from 2026-12-26: release tx https://stellar.expert/explorer/testnet/tx/4ae0553a404628b7eb318b00d06ee808ef27ed4e8ccd204313726d6df595bc16 and refund tx https://stellar.expert/explorer/testnet/tx/9a7c4e7b44c4bfa024b363f2b5557401e32e3529ed30b6da6c1302ca15da4d14 (full table in DEMO-EVIDENCE.md). A static 30-second demo page (docs/index.html in the repo) shows the flow and evidence links. Unit tests cover the full escrow state machine.

Honest limitations (testnet and XLM only, manual approval, no dispute arbiter yet, CLI/library only — this complements x402/MPP rather than implementing them) are listed in the README, along with the roadmap: stablecoin bounties, 2-of-3 arbiter escrow, x402-triggered release, and a Soroban version for milestones.

Repository: https://github.com/pedalams/stellar-hacks-agent-escrow

## Links

- Repository: https://github.com/pedalams/stellar-hacks-agent-escrow
- Demo evidence (testnet tx hashes): see DEMO-EVIDENCE.md in the repo
  - Release tx: https://stellar.expert/explorer/testnet/tx/4ae0553a404628b7eb318b00d06ee808ef27ed4e8ccd204313726d6df595bc16
  - Refund tx: https://stellar.expert/explorer/testnet/tx/9a7c4e7b44c4bfa024b363f2b5557401e32e3529ed30b6da6c1302ca15da4d14
- Static demo page: docs/index.html in the repo
- Animated flow diagram: assets/demo-flow.svg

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
