// Harness logic with stub compilers: no engine. Real targets are covered by scripts/phase10.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {largeScore, percentile, profiles, runSuite, scenarios} from '../../scripts/phase10/suite.mjs';

const source = readFileSync(new URL('../../scripts/phase10/suite.mjs', import.meta.url), 'utf8');
const fixtures = {
  corpus: [{id: 'monody', entry: 'main.ly', files: ['main.ly'], formats: ['svg'], expect: 'success'}],
  files: {'monody/main.ly': Buffer.from('{ c }').toString('base64')},
  resources: [],
};

test('suite can be injected as a standalone module', () => {
  assert.doesNotMatch(source, /^import\s/m);
});

test('nearest-rank percentiles', () => {
  assert.equal(percentile([3, 1, 2, 4], 50), 2);
  assert.equal(percentile([3, 1, 2, 4], 95), 4);
  assert.equal(percentile([], 50), null);
});

test('profiles only grow and large scores scale with bars', () => {
  assert.ok(profiles.smoke.warm < profiles.quick.warm && profiles.quick.warm < profiles.full.warm);
  assert.match(largeScore(7), /unfold 7 /);
  assert.equal(largeScore(1).match(/\\new Staff \{/g).length, 10);
  assert.ok(scenarios.includes('recovery') && scenarios.includes('session'));
});

test('a failing scenario is recorded and later scenarios still run', async () => {
  const records = [];
  let disposed = 0;
  const createCompiler = () => ({
    preload: async () => {},
    compile: async () => ({status: 'failed', logs: ['error: stub'], artifacts: [], elapsedMs: 1}),
    reset() {},
    dispose: () => disposed++,
  });
  await runSuite({createCompiler, createScheduler: () => { throw Error('no scheduler'); }, fixtures, compilerConfig: {}, profile: 'smoke', only: ['editing', 'corpus'], emit: r => records.push(r)});
  assert.ok(records.some(r => r.scenario === 'editing' && r.case === 'scenario-exception' && !r.ok));
  assert.ok(records.some(r => r.scenario === 'corpus' && r.case === 'monody/svg' && !r.ok && /stub/.test(r.logs)));
  assert.equal(disposed, 1);
});

test('unknown profile is refused', async () => {
  await assert.rejects(runSuite({fixtures, profile: 'nope', emit() {}}), /Unknown profile/);
});
