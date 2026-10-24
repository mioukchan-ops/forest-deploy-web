import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  const names = new Set(['./admin-auth', './backup-selection', './database-control', './runtime-path']);
  return nextResolve(names.has(specifier) ? specifier + '.ts' : specifier, context);
} });
const { parseManualBackup, requestManualBackup, listManualJobs, listManualJobsForStatus,
  readManualJobForStatus } = await import('../src/lib/manual-backup.ts');
const { nextBackupId, performManualBackup } = await import('../tools/manual-backup-worker.mjs');

const id = '11111111-1111-4111-8111-111111111111';
const base = { id, kind: 'source', target: 'prod', projectId: 'vastForest-erp', requestSource: 'web' };
test('request accepts only registered fixed targets, records actor, and refuses simultaneous jobs', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-manual-backup-'));
  try {
    assert.equal(parseManualBackup({ kind: 'source', target: 'prod', projectId: 'vastForest-erp', path: 'C:/other' }), null);
    assert.equal((await requestManualBackup({ kind: 'database', target: 'dev', projectId: 'vastForest' }, 'ai', { folder })).status, 400);
    assert.equal((await requestManualBackup({ kind: 'source', target: 'dev', projectId: 'forest-deploy-web' }, 'ai', { folder })).status, 404);
    assert.equal((await requestManualBackup({ kind: 'database', target: 'prod', projectId: 'unknown' }, 'ai',
      { folder, databaseIds: ['vastForest'] })).status, 404);
    const first = await requestManualBackup({ kind: 'source', target: 'prod', projectId: 'vastForest-erp' }, 'web', { folder });
    assert.equal(first.status, 202);
    assert.equal(first.job.requestSource, 'web');
    assert.equal((await requestManualBackup({ kind: 'database', target: 'prod', projectId: 'vastForest' }, 'ai',
      { folder, databaseIds: ['vastForest'] })).status, 409);
    assert.equal((await listManualJobs(folder)).length, 1);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
test('source backup gate, success proof and failure release are shared by prod and dev', async () => {
  let releases = 0, operatingCalls = 0, developmentCalls = 0;
  const reserve = () => ({ release: () => { releases++; } });
  const result = await performManualBackup(base, { reserve, source: () => ({ projectId: base.projectId }),
    operating: () => { operatingCalls++; return { sha256: 'a', bytes: 1, operatingBackup: { sha256: 'a', bytes: 1 } }; } });
  assert.equal(result.sha256, 'a');
  assert.equal(releases, 1);
  assert.equal(operatingCalls, 1);
  await assert.rejects(performManualBackup({ ...base, target: 'dev' }, { reserve, development: () => {
    developmentCalls++; throw Error('DEV_CURRENT_RELEASE_MISSING'); } }), /DEV_CURRENT_RELEASE_MISSING/);
  assert.equal(developmentCalls, 1);
  assert.equal(releases, 2);
  await assert.rejects(performManualBackup(base, { reserve: () => null, operating: () => { operatingCalls++; } }), /BACKUP_OPERATION_BUSY/);
  assert.equal(operatingCalls, 1);
});
test('a crashed manual worker is recorded as interrupted before the next request', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-manual-stale-'));
  try {
    const prior = { ...base, status: 'executing', progressPercent: 35, progressStage: 'executing',
      workerPid: 2147483000, createdAt: '2026-10-24T00:00:00Z', startedAt: '2026-10-24T00:00:01Z',
      estimatedDurationSeconds: null };
    fs.writeFileSync(path.join(folder, `${id}.json`), JSON.stringify(prior));
    const next = await requestManualBackup({ kind: 'source', target: 'prod', projectId: 'vastForest-erp' }, 'ai', { folder });
    assert.equal(next.status, 202);
    const interrupted = JSON.parse(fs.readFileSync(path.join(folder, `${id}.json`), 'utf8'));
    assert.equal(interrupted.status, 'failed');
    assert.equal(interrupted.progressStage, 'executing');
    assert.equal(interrupted.reason, 'BACKUP_INTERRUPTED');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
test('authenticated status reads recover only dead workers and old queued jobs under the request mutex', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-manual-status-'));
  const deadId = '22222222-2222-4222-8222-222222222222';
  const liveId = '33333333-3333-4333-8333-333333333333';
  const recentId = '44444444-4444-4444-8444-444444444444';
  const oldId = '55555555-5555-4555-8555-555555555555';
  const now = new Date().toISOString();
  const record = (id, status, workerPid, createdAt) => fs.writeFileSync(path.join(folder, `${id}.json`),
    JSON.stringify({ ...base, id, status, workerPid, createdAt, startedAt: createdAt,
      progressPercent: status === 'queued' ? 0 : 35, progressStage: status === 'queued' ? 'queued' : 'executing',
      estimatedDurationSeconds: null }));
  try {
    record(deadId, 'executing', 2147483000, '2026-10-24T00:00:00Z');
    record(liveId, 'executing', process.pid, now);
    record(recentId, 'queued', undefined, now);
    record(oldId, 'queued', undefined, '2026-10-24T00:00:00Z');
    fs.writeFileSync(path.join(folder, 'request.lock'), 'held');
    assert.equal((await readManualJobForStatus(deadId, folder)).status, 'executing');
    fs.unlinkSync(path.join(folder, 'request.lock'));
    assert.equal((await readManualJobForStatus(deadId, folder)).status, 'failed');
    const jobs = await listManualJobsForStatus(folder);
    const byId = Object.fromEntries(jobs.map(job => [job.id, job]));
    assert.equal(byId[deadId].status, 'failed');
    assert.equal(byId[deadId].reason, 'BACKUP_INTERRUPTED');
    assert.equal(byId[deadId].progressStage, 'executing');
    assert.equal(byId[oldId].status, 'failed');
    assert.equal(byId[liveId].status, 'executing');
    assert.equal(byId[recentId].status, 'queued');
    assert.equal((await readManualJobForStatus(deadId, folder)).status, 'failed');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
test('database calls only selected project and rejects failed backup; source names never overwrite existing second', async () => {
  let called = 0, project = '';
  await performManualBackup({ ...base, kind: 'database', projectId: 'vastForest' }, { database: async (id, actor) => {
    called++; project = `${id}:${actor}`; return { state: 'success' }; } });
  assert.equal(called, 1);
  assert.equal(project, 'vastForest:web');
  await assert.rejects(performManualBackup({ ...base, kind: 'database', projectId: 'vastForest' },
    { database: async () => { throw Error('DB_BACKUP_BUSY'); } }), /DB_BACKUP_BUSY/);
  const now = new Date('2026-10-24T00:00:00Z');
  let checks = 0;
  const selected = nextBackupId('vastForest-erp', now, () => ++checks === 1);
  assert.equal(selected, '20261024-090001');
  assert.throws(() => nextBackupId('../../bad', now, () => false), /BACKUP_PROJECT_UNKNOWN/);
});
