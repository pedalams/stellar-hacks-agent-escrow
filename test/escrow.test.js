'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EscrowJob, States, sha256Hex } = require('../src/escrow');

const NOW = 1_800_000_000;
function makeJob(overrides = {}) {
  return new EscrowJob({
    jobId: 'job-1', bountyXlm: '25', deadlineUnix: NOW + 3600,
    client: 'GCLIENT', agent: 'GAGENT', escrow: 'GESCROW', ...overrides,
  });
}

test('happy path: lock -> proof -> release', () => {
  const job = makeJob();
  assert.equal(job.state, States.LOCKED);
  job.submitProof(sha256Hex('deliverable'), NOW);
  assert.equal(job.state, States.PROOF_SUBMITTED);
  job.approveRelease();
  assert.equal(job.state, States.RELEASED);
});

test('release before proof is rejected', () => {
  assert.throws(() => makeJob().approveRelease(), /proof required/);
});

test('proof must be a sha256 hex digest', () => {
  assert.throws(() => makeJob().submitProof('not-a-hash', NOW), /sha256/);
});

test('proof after deadline is rejected', () => {
  assert.throws(
    () => makeJob().submitProof(sha256Hex('late'), NOW + 3600),
    /deadline/,
  );
});

test('double proof submission is rejected', () => {
  const job = makeJob();
  job.submitProof(sha256Hex('v1'), NOW);
  assert.throws(() => job.submitProof(sha256Hex('v2'), NOW), /cannot submit proof/);
});

test('refund before deadline is rejected', () => {
  assert.throws(() => makeJob().refund(NOW), /locked until deadline/);
});

test('refund after deadline works from LOCKED and PROOF_SUBMITTED', () => {
  const a = makeJob();
  a.refund(NOW + 3601);
  assert.equal(a.state, States.REFUNDED);

  const b = makeJob();
  b.submitProof(sha256Hex('done but unapproved'), NOW);
  b.refund(NOW + 3601);
  assert.equal(b.state, States.REFUNDED);
});

test('terminal states reject further transitions', () => {
  const released = makeJob();
  released.submitProof(sha256Hex('x'), NOW);
  released.approveRelease();
  assert.throws(() => released.refund(NOW + 7200), /cannot refund/);
  assert.throws(() => released.approveRelease(), /cannot release/);

  const refunded = makeJob();
  refunded.refund(NOW + 3601);
  assert.throws(() => refunded.submitProof(sha256Hex('x'), NOW), /cannot submit proof/);
  assert.throws(() => refunded.refund(NOW + 7200), /cannot refund/);
});

test('invalid job parameters are rejected', () => {
  assert.throws(() => makeJob({ bountyXlm: '0' }), /positive/);
  assert.throws(() => makeJob({ bountyXlm: '-5' }), /positive/);
  assert.throws(() => makeJob({ jobId: '' }), /jobId/);
  assert.throws(() => makeJob({ deadlineUnix: 0 }), /deadline/);
});

test('sha256Hex is deterministic', () => {
  assert.equal(sha256Hex('abc'), sha256Hex('abc'));
  assert.match(sha256Hex('abc'), /^[0-9a-f]{64}$/);
});
