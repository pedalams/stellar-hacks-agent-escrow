# Agent Bounty Escrow — run instructions

Node.js 18+. Testnet only; no secrets or API keys required.

```bash
npm install
npm run demo   # end-to-end Stellar testnet demo, writes DEMO-EVIDENCE.md
npm test       # state-machine unit tests
```

The demo creates throwaway testnet accounts, funds them via Friendbot, runs a
happy-path escrow job (lock -> proof hash -> release) and a timeout job
(lock -> deadline -> pre-signed refund), and prints all transaction hashes.
Secret keys are written to `.secrets.json` (mode 600, gitignored), never printed.
