'use strict';
/**
 * Agent Bounty Escrow on Stellar (testnet demo, classic operations).
 *
 * Design (no smart contract needed — classic Stellar escrow pattern):
 *  - Each job gets a dedicated escrow account funded by the client.
 *  - The escrow account's master key is disabled (weight 0) and replaced by
 *    two signers — client and agent, weight 1 each — with medium threshold 2.
 *    Moving the bounty therefore always needs BOTH signatures.
 *  - At lock time both parties pre-sign a refund transaction (escrow -> client)
 *    whose timebounds start at the job deadline. The client keeps it and can
 *    submit it after the deadline if the agent never delivers.
 *  - The release transaction (escrow -> agent) and the pre-signed refund use
 *    the SAME escrow sequence number, so exactly one of them can ever land.
 *  - The agent submits proof by writing sha256(deliverable) into its account
 *    data (manageData), an on-chain commitment the client can verify before
 *    co-signing the release.
 */
const crypto = require('node:crypto');
const {
  Keypair,
  TransactionBuilder,
  Operation,
  Asset,
  Networks,
} = require('@stellar/stellar-sdk');

const NETWORK_PASSPHRASE = Networks.TESTNET;
const FEE = '1000'; // stroops per operation; generous for testnet
// Escrow account keeps a small reserve so it stays alive after payout.
const ESCROW_RESERVE_XLM = '3';

const States = Object.freeze({
  LOCKED: 'LOCKED',
  PROOF_SUBMITTED: 'PROOF_SUBMITTED',
  RELEASED: 'RELEASED',
  REFUNDED: 'REFUNDED',
});

/** Pure escrow state machine. Throws on illegal transitions. */
class EscrowJob {
  constructor({ jobId, bountyXlm, deadlineUnix, client, agent, escrow }) {
    if (!jobId || typeof jobId !== 'string') throw new Error('jobId required');
    if (!(Number(bountyXlm) > 0)) throw new Error('bounty must be positive');
    if (!(deadlineUnix > 0)) throw new Error('deadline required');
    Object.assign(this, {
      jobId, bountyXlm: String(bountyXlm), deadlineUnix, client, agent, escrow,
      state: States.LOCKED, proofHash: null,
    });
  }

  submitProof(proofHashHex, nowUnix = Math.floor(Date.now() / 1000)) {
    if (this.state !== States.LOCKED) {
      throw new Error(`cannot submit proof from state ${this.state}`);
    }
    if (!/^[0-9a-f]{64}$/.test(proofHashHex)) {
      throw new Error('proof must be a sha256 hex digest');
    }
    if (nowUnix >= this.deadlineUnix) throw new Error('deadline already passed');
    this.proofHash = proofHashHex;
    this.state = States.PROOF_SUBMITTED;
    return this;
  }

  approveRelease() {
    if (this.state !== States.PROOF_SUBMITTED) {
      throw new Error(`cannot release from state ${this.state}; proof required first`);
    }
    this.state = States.RELEASED;
    return this;
  }

  refund(nowUnix = Math.floor(Date.now() / 1000)) {
    if (this.state === States.RELEASED || this.state === States.REFUNDED) {
      throw new Error(`cannot refund from state ${this.state}`);
    }
    if (nowUnix < this.deadlineUnix) throw new Error('refund locked until deadline');
    this.state = States.REFUNDED;
    return this;
  }
}

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Retry transient network failures (fetch failed / 5xx) with backoff. */
async function withRetry(label, fn, attempts = 8) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try { return await fn(); } catch (err) {
      lastErr = err;
      const status = err.response?.status;
      const transient = !status || status >= 500 || status === 429;
      if (!transient || i === attempts) throw err;
      await sleep(Math.min(1500 * i, 8000));
    }
  }
  throw lastErr;
}

async function fundWithFriendbot(publicKey) {
  return withRetry('friendbot', async () => {
    const res = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`);
    if (!res.ok) throw new Error(`friendbot failed for ${publicKey}: HTTP ${res.status}`);
    return res.json();
  });
}

async function load(server, publicKey) {
  return withRetry('loadAccount', () => server.loadAccount(publicKey));
}

async function submit(server, tx) {
  const hash = tx.hash().toString('hex');
  let lastErr;
  for (let i = 1; i <= 8; i++) {
    try {
      const result = await server.submitTransaction(tx);
      return result.hash;
    } catch (err) {
      lastErr = err;
      const status = err.response?.status;
      if (status && status < 500 && status !== 429) throw err;
      // The tx may have landed even though the response was lost: check by
      // hash before resubmitting so we never double-submit blindly.
      try {
        const found = await server.transactions().transaction(hash).call();
        if (found && found.successful) return hash;
      } catch { /* not found yet; retry submission */ }
      await sleep(Math.min(2000 * i, 10000));
    }
  }
  throw lastErr;
}

/**
 * Lock `bountyXlm` for a job. Returns { job, escrowKeypair, lockTxHash,
 * refundTxXdr } — the pre-signed, time-locked refund the client keeps.
 */
async function lockEscrow(server, { clientKeypair, agentKeypair, jobId, bountyXlm, timeoutSeconds }) {
  const agentPublicKey = agentKeypair.publicKey();
  const escrowKeypair = Keypair.random();
  const deadlineUnix = Math.floor(Date.now() / 1000) + timeoutSeconds;
  const startingBalance = (Number(bountyXlm) + Number(ESCROW_RESERVE_XLM)).toFixed(7);

  const clientAccount = await load(server, clientKeypair.publicKey());
  const lockTx = new TransactionBuilder(clientAccount, {
    fee: FEE, networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.createAccount({
      destination: escrowKeypair.publicKey(),
      startingBalance,
    }))
    .addOperation(Operation.setOptions({
      source: escrowKeypair.publicKey(),
      masterWeight: 0,
      lowThreshold: 2,
      medThreshold: 2,
      highThreshold: 2,
      signer: { ed25519PublicKey: clientKeypair.publicKey(), weight: 1 },
    }))
    .addOperation(Operation.setOptions({
      source: escrowKeypair.publicKey(),
      signer: { ed25519PublicKey: agentPublicKey, weight: 1 },
    }))
    .setTimeout(600)
    .build();
  lockTx.sign(clientKeypair, escrowKeypair);
  const lockTxHash = await submit(server, lockTx);

  // Pre-signed refund: valid only from the deadline onwards. It consumes the
  // escrow account's next sequence number — the same one a release would use.
  const escrowAccount = await load(server, escrowKeypair.publicKey());
  const refundTx = new TransactionBuilder(escrowAccount, {
    fee: FEE, networkPassphrase: NETWORK_PASSPHRASE,
    timebounds: { minTime: deadlineUnix, maxTime: 0 },
  })
    .addOperation(Operation.payment({
      destination: clientKeypair.publicKey(),
      asset: Asset.native(),
      amount: String(bountyXlm),
    }))
    .build();
  // Both signatures are collected now, while both parties agree on the terms.
  // (In production the agent signs via its wallet; here the demo holds both
  // testnet keypairs, so the caller passes the agent keypair in.)
  refundTx.sign(clientKeypair, agentKeypair);
  const job = new EscrowJob({
    jobId, bountyXlm, deadlineUnix,
    client: clientKeypair.publicKey(), agent: agentPublicKey,
    escrow: escrowKeypair.publicKey(),
  });
  return { job, escrowKeypair, lockTxHash, refundTx };
}

/** Agent commits sha256(deliverable) on-chain via manageData. */
async function submitProof(server, { agentKeypair, job, proofHashHex }) {
  job.submitProof(proofHashHex);
  const account = await load(server, agentKeypair.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: FEE, networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.manageData({
      name: `proof:${job.jobId}`.slice(0, 64),
      value: Buffer.from(proofHashHex, 'hex'),
    }))
    .setTimeout(600)
    .build();
  tx.sign(agentKeypair);
  return submit(server, tx);
}

/** Client approves: co-sign release of the bounty to the agent. */
async function releaseEscrow(server, { job, clientKeypair, agentKeypair }) {
  job.approveRelease();
  const escrowAccount = await load(server, job.escrow);
  const tx = new TransactionBuilder(escrowAccount, {
    fee: FEE, networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.payment({
      destination: job.agent,
      asset: Asset.native(),
      amount: job.bountyXlm,
    }))
    .setTimeout(600)
    .build();
  tx.sign(clientKeypair, agentKeypair);
  return submit(server, tx);
}

/** After the deadline, anyone holding the pre-signed refund can submit it. */
async function submitRefund(server, { job, refundTx }) {
  job.refund();
  return submit(server, refundTx);
}

async function xlmBalance(server, publicKey) {
  const account = await load(server, publicKey);
  const native = account.balances.find((b) => b.asset_type === 'native');
  return native ? native.balance : '0';
}

module.exports = {
  States, EscrowJob, sha256Hex, fundWithFriendbot,
  lockEscrow, submitProof, releaseEscrow, submitRefund, xlmBalance,
  NETWORK_PASSPHRASE,
};
