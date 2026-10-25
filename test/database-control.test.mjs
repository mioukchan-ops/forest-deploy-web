import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  const names = new Set(['./admin-auth', './backup-selection', './runtime-path']);
  return nextResolve(names.has(specifier) ? specifier + '.ts' : specifier, context);
} });
const { parseRequest, registeredDatabases, projectsForDatabase, requestControl, estimateDuration } = await import('../src/lib/database-control.ts');
const { execute, executeDevelopment, validateJob, verifyIdentity, verifyProfileIdentity, repairStaleControl, failedControlJob, developmentFailureReason } = await import('../tools/database-control-worker.mjs');
const { developmentWeb, developmentWebStatuses, readDevelopmentTaskSnapshot, verifyGateway, control: controlDevelopment } = await import('../tools/database-control-development.mjs');

test('development worker preserves the shared lock reason without exposing remote text', () => {
  for (const code of ['RESOURCE_JOB_ALREADY_RUNNING', 'DEV_MEMORY_INSUFFICIENT'])
    assert.equal(developmentFailureReason(JSON.stringify({ status: 'failed', code })), code);
  assert.equal(developmentFailureReason('{"status":"failed","code":"DEV_WEB_HEALTH_FAILED"}', 'DEV_SERVER_COMMAND_FAILED'), 'DEV_WEB_HEALTH_FAILED');
  assert.equal(developmentFailureReason('private remote output', 'DEV_SERVER_COMMAND_FAILED'), 'DEV_SERVER_COMMAND_FAILED');
  for (const output of ['private remote output', '{', JSON.stringify({ status: 'ok', code: 'RESOURCE_JOB_ALREADY_RUNNING' }),
    JSON.stringify({ status: 'failed', code: 'password=private' }), JSON.stringify({ status: 'failed', code: 'RESOURCE_UNKNOWN' })])
    assert.equal(developmentFailureReason(output), 'DEV_CONTROL_FAILED');
});

test('development gateway health uses the validated profile public key and rejects missing or invalid credentials', async () => {
  let key = 'fixture-public-key', status = 200, calls = 0;
  const deps = { configuration: {
    projects: { vastForest_ERP: { url: 'NEXT_PUBLIC_SUPABASE_URL', public: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY' } },
    loadConfiguration: selection => {
      assert.deepEqual(selection, { environment: 'development', project: 'vastForest_ERP' });
      return { NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:58100', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key };
    },
  }, fetch: async (url, options) => {
    calls++;
    assert.equal(url.href, 'http://127.0.0.1:58100/auth/v1/health');
    assert.deepEqual(options.headers, { apikey: 'fixture-public-key' });
    assert.equal(options.redirect, 'error');
    return { status };
  } };
  await verifyGateway('vastForest_ERP', deps);
  status = 401;
  await assert.rejects(verifyGateway('vastForest_ERP', deps), /DEV_GATEWAY_AUTH_FAILED/);
  key = undefined;
  await assert.rejects(verifyGateway('vastForest_ERP', deps), /DEV_GATEWAY_KEY_REQUIRED/);
  assert.equal(calls, 2);
});

const row = { id: 'edu-ai', profile: 'edu_ai', container: 'forest-local-production-edu-ai-db' };
const config = { version: 1, scope: 'production', adapter: 'wsl-docker', distribution: 'ForestLocalOps', expectedImage: 'supabase/postgres:17.6.1.136', statusRoot: os.tmpdir(), projects: [row] };
const job = { id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', databaseId: row.id, target: 'prod', action: 'restart', requestSource: 'web', status: 'queued' };
const inspected = running => ({ Name: '/' + row.container, Config: { Image: config.expectedImage,
  Labels: { 'com.forest.environment': 'local-production', 'com.forest.project': row.profile, 'com.docker.compose.service': 'db' } },
  Mounts: [{ Type: 'volume', Name: 'forest-local-production-edu-ai-database-data', Destination: '/var/lib/postgresql/data' }],
  State: { Running: running, Health: { Status: running ? 'healthy' : 'unhealthy' } } });

test('request parser allows only fixed target, action and exact fields', () => {
  assert.deepEqual(parseRequest({ target: 'prod', id: 'edu-ai', action: 'restart' }), { target: 'prod', id: 'edu-ai', action: 'restart' });
  for (const bad of [{ target: 'prod', id: '../../db', action: 'stop' }, { target: 'prod', id: 'edu-ai', action: 'delete' },
    { target: 'prod', id: 'edu-ai', action: 'start', command: 'whoami' }]) assert.equal(parseRequest(bad), null);
  assert.deepEqual(projectsForDatabase('edu-ai').sort(), ['edu-ai-admin-web', 'edu-ai-student-web', 'edu-ai-academy-web', 'edu-ai-parent-web'].sort());
});

test('registered catalog rejects unknown container/profile or unapproved project', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-db-control-'));
  const file = path.join(dir, 'config.json');
  try {
    fs.writeFileSync(file, JSON.stringify(config));
    assert.deepEqual(await registeredDatabases(file), [row]);
    fs.writeFileSync(file, JSON.stringify({ ...config, projects: [{ ...row, profile: 'unlisted' }] }));
    await assert.rejects(registeredDatabases(file));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('worker rejects tampered identity and web stop of authentication database', () => {
  assert.equal(validateJob(job, config).container, row.container);
  assert.throws(() => validateJob({ ...job, action: 'delete' }, config), /JOB_INVALID/);
  assert.throws(() => validateJob({ ...job, databaseId: 'vastForest', action: 'stop' },
    { ...config, projects: [{ id: 'vastForest', profile: 'vastForest', container: 'forest-local-production-vastforest-db' }] }), /AUTH_DATABASE_WEB_STOP_BLOCKED/);
  assert.throws(() => verifyIdentity({ ...inspected(true), Config: { ...inspected(true).Config, Image: 'other' } }, row), /DATABASE_IDENTITY_MISMATCH/);
});

test('operating profile identity must match the registered container and database', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-db-profile-'));
  const stack = path.join(folder, row.profile, 'stack'); fs.mkdirSync(stack, { recursive: true });
  try {
    const file = path.join(stack, '.env');
    fs.writeFileSync(file, `COMPOSE_PROJECT_NAME=forest-local-production-edu-ai\nPOSTGRES_DB=postgres\n`);
    assert.doesNotThrow(() => verifyProfileIdentity(row, folder));
    fs.writeFileSync(file, `COMPOSE_PROJECT_NAME=other\nPOSTGRES_DB=postgres\n`);
    assert.throws(() => verifyProfileIdentity(row, folder), /DATABASE_PROFILE_IDENTITY_MISMATCH/);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('restart follows validate, execute, verify and read-only query using fake Docker', async () => {
  const calls = [], stages = [];
  await execute(job, config, { conflicts: () => false, verifyProfile: () => {}, freeMemoryBytes: () => 2 * 1024 ** 3,
    update: (stage, percent) => stages.push([stage, percent]),
    command: async args => { calls.push(args); if (args[0] === 'inspect') { const x = inspected(true);
      return [JSON.stringify(x.Config.Labels), JSON.stringify(x.State), JSON.stringify(x.Mounts), x.Name, x.Config.Image].join('|'); }
      if (args[0] === 'exec') return 'postgres|postgres'; return ''; } });
  assert.deepEqual(calls.map(args => args[0]), ['inspect', 'restart', 'inspect', 'exec']);
  assert.deepEqual(stages, [['validating', 10], ['executing', 35], ['checking', 75], ['succeeded', 100]]);
});

test('conflict blocks all Docker commands and unavailable adapter records a truthful failed request', async () => {
  let called = false;
  await assert.rejects(execute(job, config, { conflicts: () => true, verifyProfile: () => {}, command: async () => { called = true; } }), /DATABASE_OPERATION_BUSY/);
  assert.equal(called, false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-db-jobs-'));
  const file = path.join(dir, 'config.json');
  try { fs.writeFileSync(file, JSON.stringify(config));
    const result = await requestControl({ target: 'dev', id: 'edu-ai', action: 'start' }, 'web', { configFile: file, jobsFolder: dir, adapterAvailable: false });
    assert.equal(result.status, 409); assert.equal(result.job.status, 'blocked_configuration');
    assert.equal(result.job.reason, 'DEV_CONTROL_ADAPTER_REQUIRED');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('ETA uses only completed matching database actions with valid elapsed times', () => {
  const item = { id: 'new', databaseId: 'edu-ai', target: 'prod', action: 'restart', status: 'queued' };
  const history = [12, 18, 24].map((seconds, index) => ({ ...item, id: String(index), status: 'succeeded',
    startedAt: '2026-10-24T00:00:00.000Z', finishedAt: new Date(Date.parse('2026-10-24T00:00:00.000Z') + seconds * 1000).toISOString() }));
  assert.equal(estimateDuration(item, [...history, { ...history[0], id: 'wrong', action: 'stop', finishedAt: '2026-10-24T00:20:00Z' }]), 18);
  assert.equal(estimateDuration(item, history.slice(0, 2)), null);
  assert.equal(estimateDuration(item, [{ ...history[0], status: 'failed' }]), null);
});

test('development adapter uses only fixed remote status, action and verification calls', async () => {
  assert.deepEqual(developmentWeb('vastForest-erp'), { id: 'vastForest-erp', port: 4710 });
  assert.throws(() => developmentWeb('../../other'), /DEV_WEB_UNKNOWN/);
  const calls = [], stages = [];
  await executeDevelopment({ ...job, target: 'dev' }, config, { conflicts: () => false,
    remote: async (id, action) => { calls.push([id, action]); return JSON.stringify({ status: 'ok', state: 'running' }); },
    update: (stage, percent) => stages.push([stage, percent]) });
  assert.deepEqual(calls, [['edu-ai', 'status'], ['edu-ai', 'restart'], ['edu-ai', 'status']]);
  assert.equal(stages.at(-1)[1], 100);
  await assert.rejects(executeDevelopment({ ...job, target: 'dev' }, config, { conflicts: () => true,
    remote: async () => { throw Error('SHOULD_NOT_RUN'); } }), /DATABASE_OPERATION_BUSY/);
});

test('one development web snapshot checks seven fixed tasks and probes installed ports concurrently', async () => {
  const ids = ['vastForest', 'vastForest-erp', 'dongMng-web', 'edu-ai-admin-web', 'edu-ai-student-web', 'edu-ai-academy-web', 'edu-ai-parent-web'];
  let snapshots = 0, probes = 0, active = 0, peak = 0;
  const result = await developmentWebStatuses({ snapshot: () => { snapshots++;
    return ids.map(id => ({ id, taskState: id === 'vastForest-erp' ? 'Running' : 'Disabled' })); },
  pointer: () => 'sha', probe: async port => { probes++; active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 10)); active--; return port === 4710; } });
  assert.equal(snapshots, 1); assert.equal(probes, 7);
  assert.equal(result.servers.length, 7);
  assert.deepEqual(result.servers.map(row => row.id), ids);
  assert.equal(result.servers.find(row => row.id === 'vastForest-erp').state, 'running');
  assert.ok(result.servers.filter(row => row.state === 'stopped').length === 6);
  assert.equal(peak, 7);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) < 4096);
});

test('scheduled-task batch uses one fixed read-only PowerShell call and validates seven rows', () => {
  let calls = 0;
  const rows = ['vastForest', 'vastForest-erp', 'dongMng-web', 'edu-ai-admin-web', 'edu-ai-student-web',
    'edu-ai-academy-web', 'edu-ai-parent-web'].map(id => ({ id, taskState: 'Ready', reason: null }));
  const result = readDevelopmentTaskSnapshot((_exe, args, options) => {
    calls++;
    const script = Buffer.from(args.at(-1), 'base64').toString('utf16le');
    const parse = `$source=[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${args.at(-1)}'));` +
      `$tokens=$null;$errors=$null;[Management.Automation.Language.Parser]::ParseInput($source,[ref]$tokens,[ref]$errors)|Out-Null;` +
      `if($errors.Count){exit 1}`;
    const parsed = spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(parse, 'utf16le').toString('base64')],
      { windowsHide: true, encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(parsed.status, 0, 'generated PowerShell must parse');
    assert.equal((script.match(/Get-ScheduledTask/g) ?? []).length, 1);
    assert.match(script, /development-receiver\.mjs serve/);
    assert.match(script, /Forest-DevRuntime-/);
    assert.ok(options.timeout > 0 && options.timeout <= 15000);
    return { status: 0, stdout: JSON.stringify(rows) };
  });
  assert.equal(calls, 1); assert.deepEqual(result, rows);
  assert.throws(() => readDevelopmentTaskSnapshot(() => ({ status: 0, stdout: JSON.stringify(rows.slice(0, 6)) })),
    /DEV_WEB_TASK_STATUS_INVALID/);
});

function developmentFixture() {
  const log = [], dbName = 'forest-development-vastforest-erp-db', services = ['auth', 'rest', 'api-gw', 'storage', 'imgproxy', 'realtime', 'functions'];
  let db = true, web = 'Running', failAt = null;
  const members = services.map(service => ({ name: `forest-development-vastforest-erp-${service}`, service }));
  const states = Object.fromEntries(members.map(member => [member.name, true]));
  const cpu = Object.fromEntries(members.map(member => [member.name, 100_000_000]));
  const runtime = {
    identity: () => ({ Name: '/' + dbName, State: { Running: db, Health: { Status: db ? 'healthy' : 'unhealthy' } } }),
    profileConfig: () => ({}), serviceContainers: () => members,
    task: (entry, action) => { log.push(`web:${action}`); if (action === 'stop') web = 'Disabled'; if (action === 'start') web = 'Running';
      if (action === 'enable') web = 'Ready'; return web; },
    pointerDigest: () => 'fixture-release-sha256',
    inspect: name => ({ State: { Running: states[name] }, HostConfig: { NanoCpus: cpu[name] } }), counts: () => ({ publicTables: 10, authUsers: 4 }),
    admission: () => { log.push('admitted'); },
    docker: args => { const name = args.at(-1); log.push(`${args[0]}:${name}${args[0] === 'update' ? ':' + args[2] : ''}`);
      if (`${args[0]}:${name}` === failAt) { failAt = null; throw Error('DEV_DOCKER_COMMAND_FAILED'); }
      if (args[0] === 'update') { cpu[name] = Number(args[2]) * 1_000_000_000; return; }
      if (name === dbName) db = args[0] === 'start'; else states[name] = args[0] === 'start'; },
    waitHealthy: async name => { if (name === dbName ? !db : !states[name]) throw Error('DEV_HEALTH_TIMEOUT'); },
    verifyGateway: async () => { log.push('gateway'); },
    webReachable: async (_port, expected) => { if ((web === 'Running') !== expected) throw Error('DEV_WEB_HEALTH_FAILED'); },
    lock: () => ({ release: () => log.push('released') }),
  };
  return { log, runtime, setFail: value => { failAt = value; }, setInitiallyStopped: () => {
    db = false; web = 'Disabled'; for (const name of Object.keys(states)) states[name] = false;
  }, setServiceStopped: name => { states[name] = false; }, setWebReady: () => { web = 'Ready'; },
    state: () => ({ db, web, services: { ...states }, cpu: { ...cpu } }) };
}

test('development DB restart stops owned web and services first, then verifies DB, gateway and web', async () => {
  const f = developmentFixture();
  assert.deepEqual(await controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime }), { status: 'ok', state: 'running' });
  const stopWeb = f.log.indexOf('web:stop'), stopDb = f.log.indexOf('stop:forest-development-vastforest-erp-db');
  const startDb = f.log.indexOf('start:forest-development-vastforest-erp-db'), startWeb = f.log.indexOf('web:start');
  assert.ok(stopWeb >= 0 && stopWeb < stopDb && stopDb < startDb && startDb < startWeb);
  assert.ok(f.log.indexOf('gateway') < startWeb);
  assert.equal(f.state().db, true); assert.equal(f.state().web, 'Running');
  for (const service of ['storage', 'realtime']) {
    const name = `forest-development-vastforest-erp-${service}`;
    assert.ok(f.log.includes(`update:${name}:0.5`));
    assert.ok(f.log.includes(`update:${name}:0.1`));
    assert.equal(f.state().cpu[name], 100_000_000);
  }
  assert.equal(f.log.at(-1), 'released');
});

test('cold-start CPU boost restores the original limit after a service failure', async () => {
  const f = developmentFixture();
  f.setFail('start:forest-development-vastforest-erp-storage');
  await assert.rejects(controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime }), /DEV_DOCKER_COMMAND_FAILED/);
  const name = 'forest-development-vastforest-erp-storage';
  assert.ok(f.log.includes(`update:${name}:0.5`));
  assert.ok(f.log.includes(`update:${name}:0.1`));
  assert.equal(f.state().cpu[name], 100_000_000);
  assert.ok(Object.values(f.state().services).every(Boolean));
});

test('DB restart preserves an optional service that was already stopped', async () => {
  const f = developmentFixture();
  const name = 'forest-development-vastforest-erp-storage';
  f.setServiceStopped(name);
  await controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime });
  assert.equal(f.state().services[name], false);
  assert.equal(f.log.includes(`start:${name}`), false);
});

test('DB restart preserves an enabled but stopped web task', async () => {
  const f = developmentFixture(); f.setWebReady();
  await controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime });
  assert.equal(f.state().web, 'Ready');
  assert.equal(f.log.includes('web:start'), false);
});

test('failed first DB start returns database, services, and web to their stopped snapshot', async () => {
  const f = developmentFixture(); f.setInitiallyStopped(); f.setFail('start:forest-development-vastforest-erp-auth');
  await assert.rejects(controlDevelopment('vastForest-erp', 'start', { runtime: f.runtime }), /DEV_DOCKER_COMMAND_FAILED/);
  assert.equal(f.state().db, false); assert.equal(f.state().web, 'Disabled');
  assert.ok(Object.values(f.state().services).every(value => value === false));
});

test('release pointer changing during restart fails and restores the previous running topology', async () => {
  const f = developmentFixture(); let reads = 0;
  f.runtime.pointerDigest = () => ++reads === 1 ? 'original' : 'changed';
  await assert.rejects(controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime }), /DEV_RELEASE_CHANGED_DURING_CONTROL/);
  assert.equal(f.state().db, true); assert.equal(f.state().web, 'Running');
  assert.ok(Object.values(f.state().services).every(Boolean));
});

test('development DB partial stop failure restores previously running service and web', async () => {
  const f = developmentFixture();
  f.setFail('stop:forest-development-vastforest-erp-auth');
  await assert.rejects(controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime }), /DEV_DOCKER_COMMAND_FAILED/);
  assert.equal(f.state().db, true); assert.equal(f.state().web, 'Running');
  assert.ok(Object.values(f.state().services).every(Boolean));
  assert.equal(f.log.at(-1), 'released');
});

test('development DB can recover its data services before a first web release and reports missing web', async () => {
  const f = developmentFixture();
  f.runtime.pointerDigest = () => null;
  const result = await controlDevelopment('vastForest-erp', 'restart', { runtime: f.runtime });
  assert.equal(result.state, 'running');
  assert.equal(result.reason, 'DEV_FIRST_DEPLOY_REQUIRED');
  assert.equal(f.log.includes('web:start'), false);
});

test('dead control lock marks interrupted job failed; live or gated owner fails closed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-db-repair-'));
  const folder = path.join(root, 'jobs'), gateRoot = path.join(root, 'gate');
  fs.mkdirSync(folder); fs.mkdirSync(gateRoot);
  const lock = path.join(folder, 'control.lock');
  const file = path.join(folder, `${job.id}.json`);
  try {
    fs.writeFileSync(lock, JSON.stringify({ pid: 2147483647, at: '2026-10-24T00:00:00Z' }));
    fs.writeFileSync(file, JSON.stringify({ ...job, status: 'executing', progressPercent: 35 }));
    assert.throws(() => repairStaleControl({ folder, gateRoot, isAlive: () => true }), /CONTROL_LOCK_ACTIVE/);
    fs.writeFileSync(path.join(gateRoot, 'database.active'), '{}');
    assert.throws(() => repairStaleControl({ folder, gateRoot, isAlive: () => false }), /CONTROL_GATE_REVIEW_REQUIRED/);
    fs.unlinkSync(path.join(gateRoot, 'database.active'));
    assert.deepEqual(repairStaleControl({ folder, gateRoot, isAlive: () => false }), { status: 'repaired', interrupted: 1 });
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).reason, 'WORKER_INTERRUPTED');
    assert.equal(fs.existsSync(lock), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('failed database job keeps its last real stage, source, and safe reason', () => {
  const failed = failedControlJob({ ...job, requestSource: 'ai', progressStage: 'checking', progressPercent: 75 },
    'DATABASE_HEALTH_TIMEOUT', '2026-10-24T12:00:00Z');
  assert.equal(failed.status, 'failed'); assert.equal(failed.progressStage, 'checking'); assert.equal(failed.progressPercent, 75);
  assert.equal(failed.requestSource, 'ai'); assert.equal(failed.reason, 'DATABASE_HEALTH_TIMEOUT');
  assert.equal(failedControlJob(job, 'secret:bad').reason, 'DATABASE_CONTROL_FAILED');
});
