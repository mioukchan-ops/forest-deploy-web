import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploymentStatusLabel, isActiveDeployment, listDeployJobs } from '../src/lib/deploy-job-list.ts';

const names = { dong: '동관리', forest: 'Forest' };
const labels = { queued: '접수됨', failed: '실패', deployed: '배포 완료' };
const statusLabel = status => labels[status] ?? status;
const progress = job => job.status === 'deployed' ? 100 : Math.max(0, Math.min(99, job.progressPercent ?? 0));
const list = (jobs, target = 'all', selected = []) => listDeployJobs(jobs, target, selected, names, statusLabel, progress);
const ids = jobs => jobs.map(job => job.id);
const job = (id, createdAt, extra = {}) => ({ id, createdAt, status: 'queued', projectId: 'dong', target: 'prod', progressPercent: 0, ...extra });

test('Git synchronization is displayed as an active deployment', () => {
  assert.equal(isActiveDeployment('syncing'), true);
  assert.equal(deploymentStatusLabel('syncing'), 'Git 및 운영 소스 동기화 중');
});

test('KST date boundary and same-day time use separate visible keys', () => {
  const jobs = [job('b', '2026-10-24T14:59:59Z'), job('a', '2026-10-24T15:00:00Z'), job('c', '2026-10-24T15:01:00Z')];
  assert.deepEqual(ids(list(jobs, 'all', ['date_asc'])), ['b', 'c', 'a']);
  assert.deepEqual(ids(list(jobs, 'all', ['date_asc', 'time_asc'])), ['b', 'a', 'c']);
});

test('target filter and multi-sort chain preserve original jobs', () => {
  const jobs = [job('a', '2026-10-24T10:00:00Z', { target: 'dev', status: 'failed', progressPercent: 40 }),
    job('b', '2026-10-24T11:00:00Z', { target: 'prod', status: 'failed', progressPercent: 0 }),
    job('c', '2026-10-24T12:00:00Z', { target: 'dev', status: 'failed', progressPercent: 0 })];
  const original = ids(jobs);
  assert.deepEqual(ids(list(jobs, 'dev', ['status_asc', 'progress_asc'])), ['c', 'a']);
  assert.deepEqual(ids(list(jobs, 'prod')), ['b']);
  assert.deepEqual(ids(jobs), original);
});

test('missing or invalid dates stay last in either direction', () => {
  const jobs = [job('missing', undefined), job('old', '2026-10-24T10:00:00Z'),
    job('invalid', 'not-a-date'), job('new', '2026-10-25T11:00:00Z')];
  assert.deepEqual(ids(list(jobs, 'all', ['date_asc'])), ['old', 'new', 'invalid', 'missing']);
  assert.deepEqual(ids(list(jobs, 'all', ['date_desc'])), ['new', 'old', 'invalid', 'missing']);
});

test('status, project display name, request source and zero progress use card values', () => {
  const jobs = [job('a', '2026-10-24T10:00:00Z', { status: 'queued', projectId: 'dong', requestSource: 'web', progressPercent: 60 }),
    job('b', '2026-10-24T11:00:00Z', { status: 'failed', projectId: 'forest', requestSource: 'ai', progressPercent: 0 }),
    job('c', '2026-10-24T12:00:00Z', { status: 'deployed', projectId: 'unknown', requestSource: 'web', progressPercent: 0 })];
  assert.deepEqual(ids(list(jobs, 'all', ['status_asc'])), ['c', 'b', 'a']);
  assert.deepEqual(ids(list(jobs, 'all', ['project_asc'])), ['a', 'b', 'c']);
  assert.deepEqual(ids(list(jobs, 'all', ['source_asc'])), ['c', 'a', 'b']);
  assert.deepEqual(ids(list(jobs, 'all', ['progress_asc'])), ['b', 'a', 'c']);
});

test('default newest-first and id tie-breaker are deterministic', () => {
  const jobs = [job('z', '2026-10-24T10:00:00Z'), job('b', '2026-10-24T11:00:00Z'), job('a', '2026-10-24T11:00:00Z')];
  assert.deepEqual(ids(list(jobs)), ['a', 'b', 'z']);
  assert.deepEqual(ids(list(jobs, 'all', ['time_desc'])), ['a', 'b', 'z']);
});
