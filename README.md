# Agent Bounty Escrow — pay AI agents only for proven work, on Stellar

**Stellar Hacks: Full Orbit submission.** Agents got wallets in 2026 — x402 and
MPP payments let an AI agent get paid. But paying an agent *up front* for a
bounty job still requires blind trust: the client pays, the agent may never
deliver. This project is the missing escrow layer for agent bounties:

> Client locks XLM in escrow → agent submits a hash of its deliverable
> on-chain → client verifies and approves → bounty releases to the agent.
> If the agent never delivers, a pre-signed, time-locked refund returns the
> bounty to the client after the deadline. No custodian, no smart contract,
> just classic Stellar operations.

![Agent Bounty Escrow flow: lock, proof, release or refund](assets/demo-flow.svg)

**See it in 30 seconds:** open the static demo page in
[`docs/index.html`](docs/index.html) (flow, evidence links, and comparison in
one page), or run `npm run demo` for the live testnet run.

## Verified on Stellar testnet (evidence up front)

A full demo run on 2026-12-26 landed both paths on-chain
(full details in [DEMO-EVIDENCE.md](DEMO-EVIDENCE.md)):

| Step | Transaction |
| --- | --- |
| Job A lock (25 XLM) | [`28d838b2…a4f94d`](https://stellar.expert/explorer/testnet/tx/28d838b24b1871b795371668670bb506bb7cf250e8dbb40ac4c5d6e1d7a4f94d) |
| Job A proof submission | [`7e599ca5…df5b3c`](https://stellar.expert/explorer/testnet/tx/7e599ca572dd79662e0a5255365b48ee5c3d118f23d018f530ef0639b9df5b3c) |
| Job A release to agent | [`4ae0553a…95bc16`](https://stellar.expert/explorer/testnet/tx/4ae0553a404628b7eb318b00d06ee808ef27ed4e8ccd204313726d6df595bc16) |
| Job B lock (10 XLM, 45s deadline) | [`c43fbdc1…d786`](https://stellar.expert/explorer/testnet/tx/c43fbdc1416bf3f16401d8fcc6005242af0178b848c93f3211521e3d8ad8d786) |
| Job B pre-signed refund | [`9a7c4e7b…d4d14`](https://stellar.expert/explorer/testnet/tx/9a7c4e7b44c4bfa024b363f2b5557401e32e3529ed30b6da6c1302ca15da4d14) |

## Flow

```mermaid
flowchart LR
    A[Client locks XLM<br/>2-of-2 escrow account] --> B[Agent submits<br/>sha256 deliverable on-chain]
    B --> C{Client verifies<br/>proof hash}
    C -->|approve| D[Co-signed release<br/>to agent]
    A -.->|deadline passes,<br/>no delivery| E[Pre-signed refund<br/>to client]
    D -. same sequence number:<br/>exactly one can land .- E
```

## Why not a plain claimable balance?

|  | Claimable balance | Agent Bounty Escrow |
| --- | --- | --- |
| Proof of delivery | None — time-based claim only | On-chain `sha256(deliverable)` commitment, verified before release |
| Client protection | Reclaim after a time predicate | Pre-signed refund the agent cannot block |
| Double-spend safety | Predicate logic | Release/refund share one sequence number — mutually exclusive by construction |
| Agent guarantee | Funds visible | Funds locked 2-of-2; client cannot pull them back early |

## How it works

Each job gets a dedicated **escrow account** on Stellar:

1. **Lock.** The client funds a fresh escrow account with the bounty plus a
   small reserve. In the same transaction the escrow's master key is disabled
   (weight 0) and replaced by two signers — client and agent, weight 1 each —
   with medium threshold **2**. Moving the bounty always needs both signatures,
   so neither side can take the money unilaterally.
2. **Pre-signed refund.** At lock time both parties sign a refund transaction
   (escrow → client) whose timebounds only start at the job deadline. The
   client keeps it. If the agent disappears, the client submits it after the
   deadline and gets the bounty back — the agent cannot block it.
3. **Proof submission.** The agent writes `sha256(deliverable)` into its
   account data (`manageData`, key `proof:<jobId>`). That is an on-chain,
   timestamped commitment to exactly what was delivered; the client recomputes
   the hash from the received deliverable before approving.
4. **Release.** On approval, client and agent co-sign a payment of the bounty
   from escrow to the agent.
5. **Mutual exclusion for free.** The release and the pre-signed refund consume
   the *same* escrow sequence number, so exactly one of them can ever land.
   Double-spending the escrow is impossible by construction.

A small state machine (`LOCKED → PROOF_SUBMITTED → RELEASED`, or
`→ REFUNDED` after the deadline) guards every transition locally and is covered
by unit tests.

## Why this fits agent payments

x402/MPP solve "agent charges per request". Bounty-style work — research
briefs, code, data extraction, content — is paid per *deliverable*, and the
buyer needs proof before payment while the agent needs a guarantee the money
exists. Escrow with an on-chain proof hash gives both sides that guarantee with
settlement in seconds and fees of fractions of a cent. The same flow works for
human freelancers, but it is designed for agents that hold their own Stellar
keys and can sign programmatically.

## How to run

Requirements: Node.js 18+ and internet access to Stellar testnet
(Horizon + Friendbot). No secrets, no API keys, no mainnet funds — the demo
creates throwaway testnet accounts and funds them with Friendbot.

```bash
npm install
npm run demo   # end-to-end demo on Stellar testnet (~1-2 minutes)
npm test       # unit tests for the escrow state machine
```

`npm run demo` runs two jobs back to back:

- **Job A (happy path):** lock 25 XLM → agent submits proof hash → client
  approves → 25 XLM released to the agent.
- **Job B (timeout path):** lock 10 XLM with a 45-second deadline → agent never
  delivers → after the deadline the pre-signed refund returns 10 XLM to the
  client.

It prints every transaction hash and writes `DEMO-EVIDENCE.md` +
`evidence.json` (public keys and tx hashes only). Generated secret keys are
stored in `.secrets.json` (mode 600, gitignored) and never printed.

Escrow accounts from that run:
[Job A](https://stellar.expert/explorer/testnet/account/GDRKRKQZLD7ZRKUWZU5QP45AQL3JQE7VAR6DMO55KIS5KFYUHEBQ37MG) ·
[Job B](https://stellar.expert/explorer/testnet/account/GDJ5YQQNZ6KSGLBOG4KGLUYBTAWPXNOT7MEB5UEWX3HNYHKKU2XNHX5P)

## Architecture

```
src/escrow.js   EscrowJob state machine + Stellar operations
                (lockEscrow, submitProof, releaseEscrow, submitRefund)
src/demo.js     One-command testnet demo (Job A + Job B), writes evidence
test/           node:test unit tests for every state transition and guard
docs/index.html Static 30-second demo/explainer page (no wallet, no backend)
assets/         Animated flow diagram used above
```

Built with the official `@stellar/stellar-sdk` against Horizon testnet.
Submission code retries transient network failures and, before resubmitting,
checks by transaction hash whether the transaction already landed, so a lost
response never causes a blind double-submit.

## Honest limitations (what is NOT done)

- **Testnet only, XLM only.** No mainnet deployment, no USDC/stablecoin
  bounties yet (the same pattern works with any Stellar asset + trustlines).
- **No x402/MPP integration yet.** This is the escrow complement to agent
  payment rails, not an implementation of them; wiring an x402 paywall to
  release funds is future work.
- **Demo holds both keypairs.** In production the agent signs from its own
  wallet/service; the protocol only requires collecting both signatures at
  lock time (for the refund) and at release time.
- **Approval is manual.** The client verifies the deliverable off-chain
  against the on-chain proof hash. Automated verification (tests, oracle,
  verifier agent as a third signer) is a natural extension.
- **No dispute path.** If proof is submitted but the client refuses to approve,
  the refund still fires at the deadline. A 2-of-3 variant with an arbiter
  signer would fix this.
- **CLI/library only.** No interactive web UI yet (`docs/index.html` is a
  static explainer page); the library API in `src/escrow.js` is the
  integration surface.
- Escrow accounts keep a ~3 XLM reserve (minimum balance for the extra
  signers); reclaiming it via account merge after settlement is future work.

## Roadmap

1. Stablecoin bounties (USDC) + mainnet hardening and fee-bump support.
2. 2-of-3 escrow with an arbiter/verifier signer for disputes and automated
   proof checking.
3. x402 endpoint: agent discovers a funded bounty, delivers, and triggers
   release programmatically.
4. Soroban contract version for programmable conditions (milestones,
   partial release).

## License

MIT
