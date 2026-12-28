'use strict';
/**
 * One-command end-to-end demo on Stellar TESTNET.
 *
 *   npm run demo
 *
 * Creates fresh client + agent testnet accounts (Friendbot-funded), then runs:
 *   Job A (happy path): lock 25 XLM -> agent submits proof hash -> client
 *                       approves -> bounty released to the agent.
 *   Job B (timeout):    lock 10 XLM with a short deadline -> agent never
 *                       delivers -> pre-signed refund is submitted after the
 *                       deadline and the client gets the bounty back.
 *
 * Writes DEMO-EVIDENCE.md + evidence.json (public keys and tx hashes only).
 * Secret keys go to .secrets.json (mode 600, gitignored) and are never printed.
 */
const fs = require('node:fs');
const path = require('node:path');
const { Horizon, Keypair } = require('@stellar/stellar-sdk');
const {
  sha256Hex, fundWithFriendbot, lockEscrow, submitProof,
  releaseEscrow, submitRefund, xlmBalance,
} = require('./escrow');

const EXPLORER = 'https://stellar.expert/explorer/testnet';
const txLink = (hash) => `${EXPLORER}/tx/${hash}`;
const acctLink = (pub) => `${EXPLORER}/account/${pub}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = new Horizon.Server('https://horizon-testnet.stellar.org');
  const client = Keypair.random();
  const agent = Keypair.random();
  const evidence = {
    network: 'Stellar testnet',
    generatedAt: new Date().toISOString(),
    client: client.publicKey(),
    agent: agent.publicKey(),
    jobs: [],
  };
  const secrets = { client: client.secret(), agent: agent.secret(), escrows: {} };
  const root = path.join(__dirname, '..');
  const saveSecrets = () => fs.writeFileSync(
    path.join(root, '.secrets.json'), JSON.stringify(secrets, null, 2) + '\n', { mode: 0o600 });
  saveSecrets(); // persist early so a failed run stays recoverable

  console.log('Funding client + agent via Friendbot (testnet)...');
  await fundWithFriendbot(client.publicKey());
  await fundWithFriendbot(agent.publicKey());
  console.log(`  client ${client.publicKey()}`);
  console.log(`  agent  ${agent.publicKey()}`);

  // ---- Job A: happy path -------------------------------------------------
  console.log('\nJob A: lock 25 XLM bounty...');
  const a = await lockEscrow(server, {
    clientKeypair: client, agentKeypair: agent,
    jobId: 'job-a-research-brief', bountyXlm: '25', timeoutSeconds: 3600,
  });
  secrets.escrows[a.job.jobId] = a.escrowKeypair.secret(); saveSecrets();
  console.log(`  escrow ${a.job.escrow}`);
  console.log(`  lock tx ${a.lockTxHash}`);

  const deliverable = 'Research brief: agent payment rails on Stellar (demo deliverable)';
  const proofHash = sha256Hex(deliverable);
  console.log('Job A: agent submits proof hash on-chain...');
  const proofTxHash = await submitProof(server, {
    agentKeypair: agent, job: a.job, proofHashHex: proofHash,
  });
  console.log(`  proof sha256 ${proofHash}`);
  console.log(`  proof tx ${proofTxHash}`);

  console.log('Job A: client verifies proof and approves release...');
  const releaseTxHash = await releaseEscrow(server, {
    job: a.job, clientKeypair: client, agentKeypair: agent,
  });
  console.log(`  release tx ${releaseTxHash}`);
  evidence.jobs.push({
    jobId: a.job.jobId, bountyXlm: '25', escrow: a.job.escrow,
    lockTx: a.lockTxHash, proofHash, proofTx: proofTxHash,
    releaseTx: releaseTxHash, finalState: a.job.state,
  });

  // ---- Job B: timeout / refund path --------------------------------------
  const timeoutSeconds = 45;
  console.log(`\nJob B: lock 10 XLM with ${timeoutSeconds}s deadline (agent will not deliver)...`);
  const b = await lockEscrow(server, {
    clientKeypair: client, agentKeypair: agent,
    jobId: 'job-b-timeout', bountyXlm: '10', timeoutSeconds,
  });
  secrets.escrows[b.job.jobId] = b.escrowKeypair.secret(); saveSecrets();
  console.log(`  escrow ${b.job.escrow}`);
  console.log(`  lock tx ${b.lockTxHash}`);
  console.log(`  deadline ${new Date(b.job.deadlineUnix * 1000).toISOString()}`);

  const waitMs = b.job.deadlineUnix * 1000 - Date.now() + 3000;
  if (waitMs > 0) {
    console.log(`  waiting ${Math.ceil(waitMs / 1000)}s for the deadline...`);
    await sleep(waitMs);
  }
  console.log('Job B: submitting pre-signed refund...');
  const refundTxHash = await submitRefund(server, { job: b.job, refundTx: b.refundTx });
  console.log(`  refund tx ${refundTxHash}`);
  evidence.jobs.push({
    jobId: b.job.jobId, bountyXlm: '10', escrow: b.job.escrow,
    lockTx: b.lockTxHash, refundTx: refundTxHash, finalState: b.job.state,
  });

  evidence.balancesAfter = {
    clientXlm: await xlmBalance(server, client.publicKey()),
    agentXlm: await xlmBalance(server, agent.publicKey()),
  };
  console.log(`\nBalances after: client ${evidence.balancesAfter.clientXlm} XLM, agent ${evidence.balancesAfter.agentXlm} XLM (testnet)`);

  fs.writeFileSync(path.join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');

  const md = `# Demo evidence — Stellar testnet

Generated ${evidence.generatedAt} by \`npm run demo\`. All accounts are
throwaway testnet accounts funded by Friendbot; no real funds involved.

- Client: [${evidence.client}](${acctLink(evidence.client)})
- Agent: [${evidence.agent}](${acctLink(evidence.agent)})

## Job A — happy path (lock → proof → release), 25 XLM

- Escrow account: [${evidence.jobs[0].escrow}](${acctLink(evidence.jobs[0].escrow)})
- Lock tx: [${evidence.jobs[0].lockTx}](${txLink(evidence.jobs[0].lockTx)})
- Proof sha256: \`${evidence.jobs[0].proofHash}\`
- Proof submission tx: [${evidence.jobs[0].proofTx}](${txLink(evidence.jobs[0].proofTx)})
- Release tx: [${evidence.jobs[0].releaseTx}](${txLink(evidence.jobs[0].releaseTx)})
- Final state: ${evidence.jobs[0].finalState}

## Job B — timeout path (lock → deadline → pre-signed refund), 10 XLM

- Escrow account: [${evidence.jobs[1].escrow}](${acctLink(evidence.jobs[1].escrow)})
- Lock tx: [${evidence.jobs[1].lockTx}](${txLink(evidence.jobs[1].lockTx)})
- Refund tx: [${evidence.jobs[1].refundTx}](${txLink(evidence.jobs[1].refundTx)})
- Final state: ${evidence.jobs[1].finalState}

## Balances after demo (testnet XLM)

- Client: ${evidence.balancesAfter.clientXlm}
- Agent: ${evidence.balancesAfter.agentXlm}
`;
  fs.writeFileSync(path.join(root, 'DEMO-EVIDENCE.md'), md);
  console.log('\nWrote DEMO-EVIDENCE.md and evidence.json');
}

main().catch((err) => {
  console.error('Demo failed:', err.response?.data?.extras?.result_codes || err.message);
  process.exit(1);
});
