import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(['./deploy-runner', './deploy-plan', './backup-selection', './deploy-progress', './runtime-path', './deploy-job-list'].includes(specifier) ? specifier + '.ts' : specifier, context);
} });
const { mergeReleaseHistory, readReleaseHistory } = await import('../src/lib/operations-overview.ts');
const { isActiveDeployment, isFinishedDeployment, deploymentStatusLabel, automaticCommitSummary } = await import('../src/lib/deploy-job-list.ts');

const job = (status, extra = {}) => ({ id: randomUUID(), projectId: 'sample', target: 'dev', revision: 'a'.repeat(40),
  source: 'private-source-path', requestSource: 'web', status, createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:01Z', ...extra });
const legacy = release => ({ id: `release:${release}`, jobId: null, release, products: ['sample'], target: 'prod',
  requestSource: null, backupSelection: null, status: 'active', created: '2026-09-01T00:00:00Z', started: null, finished: null,
  revision: null, reasonCode: null, message: null, progressStage: null });

test('active requests and finished history are disjoint, with all current phases and readable results', () => {
  for (const status of ['queued', 'waiting_memory', 'committing', 'building', 'packaging', 'backing_up', 'staging', 'activating', 'checking']) {
    assert.equal(isActiveDeployment(status), true); assert.equal(isFinishedDeployment(status), false);
  }
  for (const status of ['built', 'deployed', 'rolled_back', 'failed', 'blocked_configuration', 'cancelled']) {
    assert.equal(isActiveDeployment(status), false); assert.equal(isFinishedDeployment(status), true);
    assert.ok(/[가-힣]/.test(deploymentStatusLabel(status)));
  }
  assert.equal(isActiveDeployment('unknown'), false);
  assert.equal(deploymentStatusLabel('recovery-failed'), '복구 실패 · 확인 필요');
  assert.equal(automaticCommitSummary({ autoCommit: true, committedFileCount: 3, excludedFileCount: 2 }), '자동 커밋 3개 파일 · 보호 파일 2개 제외');
  assert.equal(automaticCommitSummary({ autoCommit: true, committedFileCount: 0 }), '커밋할 변경 없음 · 기존 버전 사용');
  assert.equal(automaticCommitSummary({ autoCommit: true }), null);
});

test('history retains failed/cancelled development jobs and distinct rollback requests without duplicating legacy releases', () => {
  const release = '20261026-010000';
  const jobs = [job('deployed', { target: 'prod', release }), job('failed', { message: '빌드 오류를 확인해 주세요.', reasonCode: 'BUILD_FAILED', progressStage: 'building' }),
    job('cancelled'), job('blocked_configuration'), job('built'), job('rolled_back', { operation: 'rollback', target: 'prod', release }),
    job('committing', { release: '20261026-020000' })];
  const entries = mergeReleaseHistory(jobs, [legacy(release), legacy('20261026-020000'), legacy('20260901-010000'), legacy('20260901-010000')]);
  assert.equal(entries.length, 7);
  assert.equal(entries.filter(entry => entry.release === release).length, 2);
  assert.equal(entries.filter(entry => entry.id === 'release:20260901-010000').length, 1);
  assert.ok(!entries.some(entry => entry.release === '20261026-020000'));
  assert.equal(entries.find(entry => entry.status === 'failed').message, '빌드 오류를 확인해 주세요.');
  assert.ok(entries.every(entry => !('source' in entry)));
});

test('file-backed history reads more than 100 jobs and retains them when legacy state is unavailable', async () => {
  const base = path.resolve('C:/ForestDeploy/verification');
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(path.join(base, 'history-test-'));
  const previous = process.env.FOREST_DEPLOY_QUEUE_ROOT;
  process.env.FOREST_DEPLOY_QUEUE_ROOT = root;
  try {
    await mkdir(path.join(root, 'jobs'));
    await mkdir(path.join(root, 'releases'));
    const records = Array.from({ length: 103 }, (_, index) => job(index % 2 ? 'failed' : 'deployed', { createdAt: new Date(Date.UTC(2026, 9, 26, 0, index)).toISOString() }));
    records[0].target = 'prod'; records[0].release = '20261026-000000';
    await Promise.all(records.map(record => writeFile(path.join(root, 'jobs', `${record.id}.json`), JSON.stringify(record))));
    await writeFile(path.join(root, 'releases', 'release-20261026-000000.json'), JSON.stringify({ release: '20261026-000000', status: 'active', products: [{ id: 'sample' }] }));
    const history = await readReleaseHistory(path.join(root, 'releases'));
    assert.equal(history.available, true); assert.equal(history.entries.length, 103); assert.equal(history.warning, null);
    assert.equal(history.entries[0].id, records.at(-1).id);
    const unavailable = await readReleaseHistory(path.join(root, 'missing-releases'));
    assert.equal(unavailable.available, true); assert.equal(unavailable.entries.length, 103); assert.ok(unavailable.warning);
  } finally {
    if (previous === undefined) delete process.env.FOREST_DEPLOY_QUEUE_ROOT; else process.env.FOREST_DEPLOY_QUEUE_ROOT = previous;
    assert.ok(path.resolve(root).startsWith(base + path.sep) && path.basename(root).startsWith('history-test-'));
    await rm(root, { recursive: true, force: true });
  }
});
