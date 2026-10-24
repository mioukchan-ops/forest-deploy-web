import test from 'node:test';
import assert from 'node:assert/strict';
import { readStatusSnapshot, invalidateStatusReads } from '../src/lib/status-read-repository.ts';
const keys = ['overview', 'databases:dev', 'databases:prod', 'files:dev'];
const valid = value => value.available;

test('overlapping readers share one probe; targets stay separate and three-second expiry rechecks', async t => {
  invalidateStatusReads(...keys);
  t.mock.timers.enable({ apis: ['Date'] });
  let calls = 0, release;
  const load = async () => { calls++; await new Promise(resolve => { release = resolve; }); return { available: true, version: calls }; };
  const dashboard = readStatusSnapshot('databases:dev', load, valid);
  const management = readStatusSnapshot('databases:dev', load, valid);
  await Promise.resolve();
  assert.equal(calls, 1); release();
  assert.deepEqual(await dashboard, await management);
  assert.equal((await readStatusSnapshot('databases:dev', load, valid)).version, 1);
  const production = readStatusSnapshot('databases:prod', async () => ({ available: true, version: 9 }), valid);
  assert.equal((await production).version, 9);
  t.mock.timers.tick(3001);
  const next = readStatusSnapshot('databases:dev', load, valid);
  await Promise.resolve(); assert.equal(calls, 2); release(); await next;
  invalidateStatusReads(...keys);
});

test('unavailable and rejected reads are retried instead of retaining stale success', async () => {
  invalidateStatusReads(...keys);
  let calls = 0;
  const unavailable = async () => ({ available: false, version: ++calls });
  await readStatusSnapshot('files:dev', unavailable, valid);
  await readStatusSnapshot('files:dev', unavailable, valid);
  assert.equal(calls, 2);
  await assert.rejects(readStatusSnapshot('files:dev', async () => { throw Error('OFFLINE'); }, valid), /OFFLINE/);
  assert.equal((await readStatusSnapshot('files:dev', async () => ({ available: true }), valid)).available, true);
  invalidateStatusReads(...keys);
});

test('accepted action invalidation prevents an older in-flight read from replacing the new snapshot', async () => {
  invalidateStatusReads(...keys);
  let release;
  const old = readStatusSnapshot('databases:dev', async () => { await new Promise(resolve => { release = resolve; }); return { available: true, version: 1 }; }, valid);
  await Promise.resolve();
  invalidateStatusReads('databases:dev', 'overview');
  await readStatusSnapshot('databases:dev', async () => ({ available: true, version: 2 }), valid);
  release(); await old;
  const current = await readStatusSnapshot('databases:dev', async () => { throw Error('UNEXPECTED_PROBE'); }, valid);
  assert.equal(current.version, 2);
  invalidateStatusReads(...keys);
});
