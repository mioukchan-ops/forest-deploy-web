import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === './runtime-path' ? './runtime-path.ts' : specifier, context);
} });
const { acquireScheduleLock, defaultSchedule, dueSchedule, nextSchedule, parseSchedule, readSchedule, readScheduleRun, saveSchedule } = await import('../src/lib/backup-schedule.ts');
const { tick } = await import('../tools/database-backup-scheduler.mjs');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-schedule-'));
  return { root, file: path.join(root, 'schedule.json'), status: path.join(root, 'schedule-run.json'),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
const date = value => new Date(value);

test('default, exact validation, atomic revision and stale-write conflict', () => {
  const f = fixture();
  try {
    assert.equal(readSchedule({ file: f.file, now: date('2026-10-24T00:00:00Z') }).revision, 'initial');
    assert.deepEqual(readSchedule({ file: f.file }).schedule, defaultSchedule);
    assert.equal(parseSchedule({ ...defaultSchedule, extra: true }), null);
    assert.equal(parseSchedule({ ...defaultSchedule, time: '25:00' }), null);
    assert.equal(parseSchedule({ ...defaultSchedule, weekday: 7 }), null);
    assert.equal(parseSchedule({ ...defaultSchedule, dayOfMonth: 0 }), null);
    const saved = saveSchedule(defaultSchedule, 'initial', { file: f.file, now: date('2026-10-24T00:00:00Z') });
    assert.equal(saved.nextRunAt, '2026-10-24T18:00:00.000Z');
    assert.equal(readSchedule({ file: f.file }).revision, saved.revision);
    assert.throws(() => saveSchedule(defaultSchedule, 'initial', { file: f.file }), error => error.status === 409);
    assert.throws(() => saveSchedule({ ...defaultSchedule, enabled: 'yes' }, saved.revision, { file: f.file }), error => error.status === 400);
  } finally { f.cleanup(); }
});

test('KST daily, weekly, month-end and same-day catch-up respect edits and disabled state', () => {
  const daily = defaultSchedule;
  assert.equal(dueSchedule(daily, '2026-10-23T00:00:00Z', null, date('2026-10-23T18:01:00Z')), '2026-10-23T18:00:00.000Z');
  assert.equal(dueSchedule(daily, '2026-10-23T18:01:00Z', null, date('2026-10-23T18:02:00Z')), null);
  assert.equal(dueSchedule(daily, '2026-10-23T00:00:00Z', '2026-10-23T18:00:00Z', date('2026-10-23T18:02:00Z')), null);
  const weekly = { ...daily, frequency: 'weekly', weekday: 0 };
  assert.equal(nextSchedule(weekly, date('2026-10-24T00:00:00Z')), '2026-10-24T18:00:00.000Z');
  assert.equal(dueSchedule(weekly, '2026-10-23T00:00:00Z', null, date('2026-10-24T18:01:00Z')), '2026-10-24T18:00:00.000Z');
  const monthly = { ...daily, frequency: 'monthly', dayOfMonth: 31 };
  assert.equal(nextSchedule(monthly, date('2027-02-27T17:59:00Z')), '2027-02-27T18:00:00.000Z');
  assert.equal(dueSchedule(monthly, '2027-02-01T00:00:00Z', null, date('2027-02-27T18:01:00Z')), '2027-02-27T18:00:00.000Z');
  assert.equal(nextSchedule({ ...daily, enabled: false }), null);
  assert.equal(dueSchedule({ ...daily, enabled: false }, '2026-10-23T00:00:00Z', null, date('2026-10-23T18:01:00Z')), null);
});

test('preview never dumps; tick runs once, records failure, and retries only next day', async () => {
  const f = fixture();
  let calls = 0;
  const loadConfig = () => ({});
  const runBackupAll = async () => { calls++; return [{ projectId: 'edu-ai', state: calls === 1 ? 'failed' : 'success', failureCode: calls === 1 ? 'FIXTURE_FAILURE' : null }]; };
  try {
    saveSchedule(defaultSchedule, 'initial', { file: f.file, now: date('2026-10-23T00:00:00Z') });
    const options = { schedulePath: f.file, statusPath: f.status, loadConfig, runBackupAll };
    const preview = await tick({ ...options, now: date('2026-10-23T18:01:00Z'), preview: true });
    assert.equal(preview.dueAt, '2026-10-23T18:00:00.000Z');
    assert.equal(calls, 0); assert.equal(fs.existsSync(f.status), false);
    const failed = await tick({ ...options, now: date('2026-10-23T18:01:00Z') });
    assert.equal(failed.state, 'failed'); assert.equal(calls, 1);
    assert.equal((await tick({ ...options, now: date('2026-10-23T18:02:00Z') })).state, 'not_due');
    assert.equal(calls, 1);
    assert.equal((await tick({ ...options, now: date('2026-10-24T18:01:00Z') })).state, 'success');
    assert.equal(calls, 2);
    assert.equal(JSON.parse(fs.readFileSync(f.status, 'utf8')).state, 'success');
  } finally { f.cleanup(); }
});

test('initial tick waits for next occurrence; disable and changed time apply immediately', async () => {
  const f = fixture();
  let calls = 0;
  const options = { schedulePath: f.file, statusPath: f.status, loadConfig: () => ({}),
    runBackupAll: async () => { calls++; return [{ projectId: 'edu-ai', state: 'success' }]; } };
  try {
    assert.equal((await tick({ ...options, now: date('2026-10-23T19:00:00Z') })).state, 'not_due');
    assert.equal(calls, 0);
    let current = readSchedule({ file: f.file });
    current = saveSchedule({ ...current.schedule, enabled: false }, current.revision, { file: f.file, now: date('2026-10-24T00:00:00Z') });
    assert.equal((await tick({ ...options, now: date('2026-10-24T19:00:00Z') })).state, 'disabled');
    current = saveSchedule({ ...current.schedule, enabled: true, time: '05:00' }, current.revision,
      { file: f.file, now: date('2026-10-25T00:00:00Z') });
    assert.equal((await tick({ ...options, now: date('2026-10-25T20:01:00Z') })).state, 'success');
    assert.equal(calls, 1);
  } finally { f.cleanup(); }
});

test('dead lock owner recovers; live owner refuses concurrent store and tick', async () => {
  const f = fixture();
  const now = date('2026-10-23T18:01:00Z');
  try {
    fs.writeFileSync(`${f.file}.lock`, JSON.stringify({ pid: 2147483647, startedAt: now.toISOString(), nonce: 'old' }));
    const saved = saveSchedule(defaultSchedule, 'initial', { file: f.file, now: date('2026-10-23T00:00:00Z') });
    assert.ok(saved.revision);
    const live = acquireScheduleLock(`${f.file}.lock`);
    assert.throws(() => saveSchedule(defaultSchedule, saved.revision, { file: f.file, now }), error => error.status === 409);
    live.release();
    fs.writeFileSync(`${f.status}.lock`, JSON.stringify({ pid: 2147483647, startedAt: now.toISOString(), nonce: 'old' }));
    const result = await tick({ schedulePath: f.file, statusPath: f.status, now, loadConfig: () => ({}),
      runBackupAll: async () => [{ projectId: 'edu-ai', state: 'success' }] });
    assert.equal(result.state, 'success');
    assert.equal(fs.existsSync(`${f.status}.lock`), false);
    const active = acquireScheduleLock(`${f.status}.lock`);
    assert.equal((await tick({ schedulePath: f.file, statusPath: f.status, now: date('2026-10-24T18:01:00Z') })).state, 'busy');
    active.release();
  } finally { f.cleanup(); }
});

test('interrupted run is recorded as failed without replaying its occurrence', async () => {
  const f = fixture();
  const now = date('2026-10-23T18:01:00Z');
  let calls = 0;
  try {
    saveSchedule(defaultSchedule, 'initial', { file: f.file, now: date('2026-10-23T00:00:00Z') });
    fs.writeFileSync(f.status, JSON.stringify({ version: 1, state: 'running', scheduledAt: '2026-10-23T18:00:00Z',
      startedAt: '2026-10-23T18:00:00Z', finishedAt: null, failureCode: null }));
    fs.writeFileSync(`${f.status}.lock`, JSON.stringify({ pid: 2147483647, startedAt: now.toISOString(), nonce: 'old' }));
    const options = { schedulePath: f.file, statusPath: f.status, loadConfig: () => ({}),
      runBackupAll: async () => { calls++; return [{ projectId: 'edu-ai', state: 'success' }]; } };
    assert.equal((await tick({ ...options, now })).state, 'not_due');
    assert.equal(readScheduleRun({ file: f.status }).failureCode, 'SCHEDULE_INTERRUPTED');
    assert.equal(calls, 0);
    assert.equal((await tick({ ...options, now: date('2026-10-24T18:01:00Z') })).state, 'success');
    assert.equal(calls, 1);
  } finally { f.cleanup(); }
});

test('busy scheduled round retries only pending projects, retains successes, and respects disable or edited schedules', async () => {
  const f = fixture();
  const calls = [];
  try {
    const saved = saveSchedule(defaultSchedule, 'initial', { file: f.file, now: date('2026-10-23T00:00:00Z') });
    const options = { schedulePath: f.file, statusPath: f.status, loadConfig: () => ({}),
      runBackupAll: async (_config, deps) => {
        calls.push(deps.skipProjectIds);
        return calls.length === 1 ? [{ projectId: 'vastForest', state: 'success' }, { projectId: 'edu-ai', state: 'waiting', failureCode: 'DB_OPERATION_BUSY' }]
          : [{ projectId: 'edu-ai', state: 'success' }];
      } };
    const waiting = await tick({ ...options, now: date('2026-10-23T18:01:00Z') });
    assert.equal(waiting.state, 'waiting'); assert.equal(waiting.finishedAt, null);
    assert.equal(readScheduleRun({ file: f.status }).projects.length, 2);
    assert.equal((await tick({ ...options, now: date('2026-10-23T18:02:00Z'), preview: true })).dueAt, waiting.scheduledAt);
    const done = await tick({ ...options, now: date('2026-10-23T18:02:00Z') });
    assert.deepEqual(calls, [[], ['vastForest']]);
    assert.equal(done.state, 'success'); assert.equal(done.scheduledAt, waiting.scheduledAt);
    assert.equal(done.projects.length, 2);
    assert.equal((await tick({ ...options, now: date('2026-10-23T18:03:00Z') })).state, 'not_due');
    fs.writeFileSync(f.status, JSON.stringify(waiting));
    const disabled = saveSchedule({ ...defaultSchedule, enabled: false }, saved.revision, { file: f.file, now: date('2026-10-23T18:03:00Z') });
    assert.equal((await tick({ ...options, now: date('2026-10-23T18:04:00Z') })).state, 'disabled');
    saveSchedule({ ...defaultSchedule, time: '05:00' }, disabled.revision, { file: f.file, now: date('2026-10-23T18:04:00Z') });
    assert.equal((await tick({ ...options, now: date('2026-10-23T18:05:00Z') })).state, 'not_due');
    assert.equal(calls.length, 2);
  } finally { f.cleanup(); }
});
