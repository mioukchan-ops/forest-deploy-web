import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { backup, backupAll, validateConfig } from '../tools/database-backup.mjs';
import { validateDockerAdapter } from '../tools/database-backup-docker.mjs';
import { reserveOperation } from '../tools/database-operation-gate.mjs';

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-db-backup-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const backupRoot = path.join(root, 'backups');
  const statusRoot = path.join(root, 'status');
  fs.mkdirSync(path.join(backupRoot, 'edu_ai', 'DB'), { recursive: true });
  fs.mkdirSync(statusRoot);
  const binary = path.join(root, 'postgres-tool.exe');
  const pgServiceFile = path.join(root, 'pg_service.conf');
  const pgPassFile = path.join(root, 'pgpass');
  fs.writeFileSync(binary, 'test');
  fs.writeFileSync(pgServiceFile, '[forest_edu_production]\nhost=127.0.0.1\n');
  fs.writeFileSync(pgPassFile, 'test', { mode: 0o600 });
  const raw = { version: 1, scope: 'production', backupRoot, statusRoot, pgDump: binary, pgRestore: binary, pgServiceFile, pgPassFile, projects: [{ id: 'edu_ai', service: 'forest_edu_production' }] };
  return { raw, config: validateConfig(raw, () => {}), backupRoot, statusRoot };
}

function fakeRun(shouldFail = false) {
  return async (_binary, args, env) => {
    assert.ok(env.PGSERVICEFILE && env.PGPASSFILE);
    assert.ok(!args.some((arg) => /postgres:\/\//i.test(arg) || (/password=/i.test(arg))));
    if (shouldFail) throw Error('PROCESS_FAILED');
    const output = args.find((arg) => arg.startsWith('--file='));
    if (output) fs.writeFileSync(output.slice('--file='.length), 'PGDMP test archive');
  };
}

test('data-only backup uses pg_dump --data-only and records scope for selection', async (t) => {
  const { config } = setup(t);
  const calls = [];
  const run = async (binary, args, env) => { calls.push(args); await fakeRun()(binary, args, env); };
  const result = await backup(config, 'edu_ai', { scope: 'data', execute: run, now: () => new Date('2026-10-24T00:00:00Z') });
  assert.equal(result.state, 'success');
  assert.equal(calls[0].includes('--data-only'), true);
  const manifest = JSON.parse(fs.readFileSync(result.archivePath.replace(/\.dump$/, '.manifest.json'), 'utf8'));
  assert.equal(manifest.scope, 'data');
  await assert.rejects(backup(config, 'edu_ai', { scope: 'schema' }), /BACKUP_SCOPE_INVALID/);
});

test('production allowlist rejects development scope and unknown project', async (t) => {
  const { raw, config } = setup(t);
  assert.throws(() => validateConfig({ ...raw, scope: 'development' }, () => {}), /CONFIG_INVALID/);
  await assert.rejects(backup(config, 'other', { execute: fakeRun() }), /PROJECT_NOT_ALLOWED/);
  await assert.rejects(backup({ ...config, scope: 'development' }, 'edu_ai', { execute: fakeRun() }), /PRODUCTION_SCOPE_REQUIRED/);
});

test('invalid operation gate releases the global DB backup lock without running a dump', async (t) => {
  const { config, statusRoot } = setup(t);
  const gate = path.join(path.dirname(statusRoot), 'database-operation-gate');
  fs.mkdirSync(gate);
  fs.writeFileSync(path.join(gate, 'database.active'), '{broken');
  let dumped = false;
  await assert.rejects(backup(config, 'edu_ai', { execute: async () => { dumped = true; } }), /OPERATION_GATE_REVIEW_REQUIRED/);
  assert.equal(dumped, false);
  assert.equal(fs.existsSync(path.join(statusRoot, 'database-backup.lock')), false);
});

test('deployment backup delegates through the private job token and keeps deployment ownership', async (t) => {
  const { config, statusRoot } = setup(t);
  const gate = path.join(path.dirname(statusRoot), 'database-operation-gate');
  const deploy = reserveOperation('deploy', gate, { id: 'job-uuid' });
  const previousId = process.env.FOREST_DEPLOY_OPERATION_ID;
  const previousToken = process.env.FOREST_DEPLOY_OPERATION_TOKEN;
  try {
    process.env.FOREST_DEPLOY_OPERATION_ID = 'job-uuid';
    process.env.FOREST_DEPLOY_OPERATION_TOKEN = '0'.repeat(64);
    const denied = await backup(config, 'edu_ai', { execute: fakeRun(), trigger: 'deployment', releaseId: '20261024-180000' });
    assert.equal(denied.state, 'waiting');
    assert.equal(denied.failureCode, 'DB_OPERATION_BUSY');
    process.env.FOREST_DEPLOY_OPERATION_TOKEN = deploy.token;
    const accepted = await backup(config, 'edu_ai', { execute: fakeRun(), trigger: 'deployment', releaseId: '20261024-180000' });
    assert.equal(accepted.state, 'success');
    assert.equal(fs.existsSync(path.join(gate, 'deploy.active')), true);
    assert.equal(fs.existsSync(path.join(gate, 'backup.active')), false);
  } finally {
    if (previousId === undefined) delete process.env.FOREST_DEPLOY_OPERATION_ID;
    else process.env.FOREST_DEPLOY_OPERATION_ID = previousId;
    if (previousToken === undefined) delete process.env.FOREST_DEPLOY_OPERATION_TOKEN;
    else process.env.FOREST_DEPLOY_OPERATION_TOKEN = previousToken;
    deploy.release();
  }
});

test('verified custom archive writes safe status and deletes only proven copies older than seven KST days', async (t) => {
  const { config, backupRoot, statusRoot } = setup(t);
  const first = await backup(config, 'edu_ai', { execute: fakeRun(), now: () => new Date('2026-10-01T03:00:00Z') });
  assert.equal(first.state, 'success');
  assert.equal(first.sizeBytes, 18);
  assert.match(first.sha256, /^[a-f0-9]{64}$/);
  const oldDay = path.join(backupRoot, 'edu_ai', 'DB', '2026-10-01');
  const unowned = path.join(oldDay, 'keep-me.dump');
  fs.writeFileSync(unowned, 'manual backup');
  const second = await backup(config, 'edu_ai', { execute: fakeRun(), now: () => new Date('2026-10-08T03:00:00Z') });
  assert.equal(second.state, 'success');
  assert.equal(second.retentionWarning, 'RETENTION_REVIEW_REQUIRED');
  assert.deepEqual(fs.readdirSync(oldDay), ['keep-me.dump']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(statusRoot, 'edu_ai.json'), 'utf8')).lastSuccessAt, second.lastSuccessAt);
});

test('failed new backup keeps previous verified archive and status', async (t) => {
  const { config, backupRoot, statusRoot } = setup(t);
  const prior = await backup(config, 'edu_ai', { execute: fakeRun(), now: () => new Date('2026-10-01T03:00:00Z') });
  const failed = await backup(config, 'edu_ai', { execute: fakeRun(true), now: () => new Date('2026-10-08T03:00:00Z') });
  assert.equal(failed.state, 'failed');
  assert.equal(failed.lastSuccessAt, prior.lastSuccessAt);
  assert.equal(failed.failureCode, 'PROCESS_FAILED');
  assert.equal(fs.readdirSync(path.join(backupRoot, 'edu_ai', 'DB', '2026-10-01')).length, 2);
  assert.equal(JSON.parse(fs.readFileSync(path.join(statusRoot, 'edu_ai.json'), 'utf8')).sha256, prior.sha256);
});

test('service file rejects embedded password', (t) => {
  const { raw } = setup(t);
  fs.writeFileSync(raw.pgServiceFile, '[forest_edu_production]\npassword=secret\n');
  assert.throws(() => validateConfig(raw, () => {}), /PG_SERVICE_FILE_SECRET/);
});

test('password-file ACL failure prevents backup setup', (t) => {
  const { raw } = setup(t);
  assert.throws(() => validateConfig(raw, () => { throw Error('PG_PASS_FILE_PERMISSIONS'); }), /PG_PASS_FILE_PERMISSIONS/);
});

test('all mode runs the explicit production allowlist sequentially', async (t) => {
  const { config } = setup(t);
  const events = [];
  const results = await backupAll(config, { now: () => new Date('2026-10-01T03:00:00Z'), execute: async (binary, args, env) => { events.push(args[0]); await fakeRun()(binary, args, env); } });
  assert.equal(results.length, 1);
  assert.equal(results[0].state, 'success');
  assert.deepEqual(events, ['--format=custom', '--list']);
});

test('scheduled retry skips completed projects without invoking their dump command', async (t) => {
  const { config } = setup(t);
  let commands = 0;
  const results = await backupAll(config, { skipProjectIds: ['edu_ai'], execute: async () => { commands++; } });
  assert.deepEqual(results, []);
  assert.equal(commands, 0);
});

test('all mode continues after a project cannot start', async (t) => {
  const { config, backupRoot } = setup(t);
  fs.mkdirSync(path.join(backupRoot, 'vastForest', 'DB'), { recursive: true });
  config.projects.unshift({ id: 'missing', service: 'missing_production' });
  config.projects.push({ id: 'vastForest', service: 'forest_vast_production' });
  const results = await backupAll(config, { now: () => new Date('2026-10-01T03:00:00Z'), execute: fakeRun() });
  assert.deepEqual(results.map((item) => item.state), ['failed', 'success', 'success']);
  assert.equal(results[0].failureCode, 'BACKUP_DIRECTORY_NOT_READY');
});

test('tampered old manifest is preserved and raises retention review', async (t) => {
  const { config, backupRoot } = setup(t);
  await backup(config, 'edu_ai', { execute: fakeRun(), now: () => new Date('2026-10-01T03:00:00Z') });
  const oldDay = path.join(backupRoot, 'edu_ai', 'DB', '2026-10-01');
  const manifest = fs.readdirSync(oldDay).find((name) => name.endsWith('.manifest.json'));
  fs.writeFileSync(path.join(oldDay, manifest), '{}');
  const next = await backup(config, 'edu_ai', { execute: fakeRun(), now: () => new Date('2026-10-08T03:00:00Z') });
  assert.equal(next.state, 'success');
  assert.equal(next.retentionWarning, 'RETENTION_REVIEW_REQUIRED');
  assert.equal(fs.readdirSync(oldDay).length, 2);
});

test('deployment trigger ties the backup to a release and same-second names do not collide', async (t) => {
  const { config, backupRoot } = setup(t);
  const now = () => new Date('2026-10-23T06:00:00.123Z');
  const first = await backup(config, 'edu_ai', { execute: fakeRun(), now, trigger: 'deployment', releaseId: 'release-20261023-150000' });
  const second = await backup(config, 'edu_ai', { execute: fakeRun(), now, trigger: 'deployment', releaseId: 'release-20261023-150000' });
  assert.equal(first.state, 'success');
  assert.equal(second.state, 'success');
  assert.equal(second.trigger, 'deployment');
  assert.equal(second.releaseId, 'release-20261023-150000');
  assert.equal(fs.readdirSync(path.join(backupRoot, 'edu_ai', 'DB', '2026-10-23')).length, 4);
  await assert.rejects(backup(config, 'edu_ai', { trigger: 'deployment', releaseId: '../bad' }), /BACKUP_TRIGGER_INVALID/);
});

test('manual backup records the web or AI request source without changing scheduled backup validation', async (t) => {
  const { config, statusRoot } = setup(t);
  const result = await backup(config, 'edu_ai', { execute: fakeRun(), trigger: 'manual', requestSource: 'ai' });
  assert.equal(result.state, 'success');
  assert.equal(result.requestSource, 'ai');
  assert.equal(JSON.parse(fs.readFileSync(path.join(statusRoot, 'edu_ai.json'), 'utf8')).requestSource, 'ai');
  await assert.rejects(backup(config, 'edu_ai', { trigger: 'scheduled', requestSource: 'web' }), /BACKUP_SOURCE_INVALID/);
});

test('global lock prevents different DB projects from dumping at once', async (t) => {
  const { config, backupRoot } = setup(t);
  fs.mkdirSync(path.join(backupRoot, 'vastForest', 'DB'), { recursive: true });
  config.projects.push({ id: 'vastForest', service: 'forest_vast_production' });
  let begin;
  let release;
  const started = new Promise((resolve) => { begin = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  const first = backup(config, 'edu_ai', { now: () => new Date('2026-10-23T06:00:00Z'), execute: async (binary, args, env) => { if (args.some((arg) => arg.startsWith('--file='))) { begin(); await held; } await fakeRun()(binary, args, env); } });
  await started;
  const second = await backup(config, 'vastForest', { waitForLockMs: 0, execute: fakeRun() });
  assert.deepEqual([second.state, second.failureCode], ['waiting', 'DB_BACKUP_BUSY']);
  release();
  assert.equal((await first).state, 'success');
});

test('Docker adapter checks fixed local-production profile identity and supports the same backup flow', async (t) => {
  const { config, backupRoot } = setup(t);
  const profileRoot = path.join(path.dirname(backupRoot), 'profiles');
  const projects = [
    { id: 'dongMng-web', profile: 'dongMng', container: 'forest-local-production-dongmng-db' },
    { id: 'edu-ai', profile: 'edu_ai', container: 'forest-local-production-edu-ai-db' },
    { id: 'vastForest', profile: 'vastForest', container: 'forest-local-production-vastforest-db' },
    { id: 'vastForest-erp', profile: 'vastForest_ERP', container: 'forest-local-production-vastforest-erp-db' },
  ];
  for (const project of projects) {
    const folder = path.join(profileRoot, project.profile, 'stack');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, '.env'), `COMPOSE_PROJECT_NAME=${project.container.slice(0, -3)}\nPOSTGRES_DB=postgres\nPOSTGRES_PASSWORD=redacted\n`);
  }
  const raw = { adapter: 'wsl-docker', distribution: 'ForestLocalOps', expectedImage: 'supabase/postgres:17.6.1.136', projects };
  assert.equal(validateDockerAdapter(raw, profileRoot).length, 4);
  assert.throws(() => validateDockerAdapter({ ...raw, distribution: 'Other' }, profileRoot), /DOCKER_CONFIG_INVALID/);
  config.adapter = 'wsl-docker';
  config.projects = [{ id: 'edu_ai', profile: 'edu_ai', container: 'forest-local-production-edu-ai-db' }];
  const result = await backup(config, 'edu_ai', { scope: 'data', verifyIdentity: () => {},
    dump: async (_c, _p, archive, options) => { assert.equal(options.scope, 'data'); fs.writeFileSync(archive, 'PGDMP test archive'); },
    verifyArchive: async () => {}, now: () => new Date('2026-10-23T06:00:00Z') });
  assert.equal(result.state, 'success');
});
