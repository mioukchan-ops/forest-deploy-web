import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reserveOperation } from './database-operation-gate.mjs';

const drive = path.win32.parse(process.env.SystemRoot ?? '').root;
if (drive.toUpperCase() !== 'C:\\') throw Error('OPERATING_HOST_REQUIRED');
const root = path.win32.join(drive, 'ForestDeploy');
const state = path.win32.join(root, 'state', 'database-control-jobs');
const queue = path.win32.join(root, 'queue');
const configFile = path.win32.join(root, 'config', 'database-backup.json');
const controlConfigFile = path.win32.join(root, 'config', 'database-control.json');
const wsl = path.win32.join(drive, 'Windows', 'System32', 'wsl.exe');
const profileRoot = path.win32.join(drive, 'ForestServer', 'environments', 'profiles', 'local-production');
const ssh = path.win32.join(drive, 'Program Files', 'OpenSSH', 'ssh.exe');
const devNode = 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const devTool = 'D:/ForestDeploy/deployed/database-control-development.mjs';
const idPattern = /^[0-9a-f-]{36}$/;
function registered(config, id) {
  const row = config?.projects?.find(item => item.id === id);
  if (!row || typeof row.profile !== 'string' || !/^[A-Za-z0-9_-]+$/.test(row.profile) ||
    row.container !== `forest-local-production-${row.profile.toLowerCase().replaceAll('_', '-')}-db`)
    throw Error('DATABASE_ALLOWLIST_MISMATCH');
  return { profile: row.profile, container: row.container };
}

export function validateJob(job, config) {
  if (!job || !idPattern.test(job.id) || !['prod', 'dev'].includes(job.target) || !['start', 'stop', 'restart'].includes(job.action) ||
    !['web', 'ai'].includes(job.requestSource) || job.status !== 'queued') throw Error('JOB_INVALID');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(job.databaseId)) throw Error('DATABASE_ALLOWLIST_MISMATCH');
  if (config?.version !== 1 || config.scope !== 'production' || config.adapter !== 'wsl-docker' || config.distribution !== 'ForestLocalOps' ||
    config.expectedImage !== 'supabase/postgres:17.6.1.136' ||
    !Array.isArray(config.projects))
    throw Error('DATABASE_ALLOWLIST_MISMATCH');
  const known = registered(config, job.databaseId);
  if (job.target === 'dev') return known;
  if (job.databaseId === 'vastForest' && job.action === 'stop' && job.requestSource === 'web') throw Error('AUTH_DATABASE_WEB_STOP_BLOCKED');
  return known;
}

export function developmentFailureReason(output, fallback = 'DEV_CONTROL_FAILED') {
  try {
    const response = JSON.parse(output.trim());
    if (response.status === 'failed' && (response.code === 'RESOURCE_JOB_ALREADY_RUNNING' ||
      /^DEV_[A-Z0-9_]+$/.test(response.code))) return response.code;
  } catch { /* Suppress remote text and malformed responses. */ }
  return fallback;
}

function remote(id, action) {
  return new Promise((resolve, reject) => {
    const child = spawn(ssh, ['forest-development-history', devNode, devTool, id, action], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let output = '', finished = false;
    const end = (error) => { if (finished) return; finished = true; clearTimeout(timer); error ? reject(Error(error)) : resolve(output); };
    const timer = setTimeout(() => { child.kill(); end('DEV_CONTROL_TIMEOUT'); }, 8 * 60 * 1000);
    child.stdout.on('data', chunk => { output += chunk.toString('utf8'); if (output.length > 4096) { child.kill(); end('DEV_CONTROL_OUTPUT_INVALID'); } });
    child.on('error', () => end('DEV_CONTROL_UNAVAILABLE'));
    child.on('close', code => {
      if (code === 0) return end(null);
      end(developmentFailureReason(output));
    });
  });
}

export async function executeDevelopment(job, config, deps = {}) {
  validateJob(job, config);
  const run = deps.remote ?? remote, update = deps.update ?? (() => {});
  if (deps.conflicts?.()) throw Error('DATABASE_OPERATION_BUSY');
  update('validating', 10);
  const before = JSON.parse(await run(job.databaseId, 'status'));
  if (before.status !== 'ok' || !['running', 'stopped'].includes(before.state)) throw Error('DEV_STATUS_UNAVAILABLE');
  if (job.action === 'start' && before.state !== 'stopped' || job.action !== 'start' && before.state !== 'running')
    throw Error('DATABASE_STATE_CONFLICT');
  update('executing', 35);
  const result = JSON.parse(await run(job.databaseId, job.action));
  if (result.status !== 'ok') throw Error('DEV_CONTROL_FAILED');
  update('checking', 75);
  const after = JSON.parse(await run(job.databaseId, 'status'));
  if (after.status !== 'ok' || after.state !== (job.action === 'stop' ? 'stopped' : 'running')) throw Error('DEV_CONTROL_UNVERIFIED');
  update('succeeded', 100);
  return { reason: result.reason === 'DEV_FIRST_DEPLOY_REQUIRED' ? result.reason : undefined };
}

function command(args, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const child = spawn(wsl, ['--distribution', 'ForestLocalOps', '--user', 'root', '--exec', 'docker', ...args],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let output = '', ended = false;
    const finish = (error) => { if (ended) return; ended = true; clearTimeout(timer); error ? reject(Error(error)) : resolve(output.trim()); };
    const timer = setTimeout(() => { child.kill(); finish('DOCKER_TIMEOUT'); }, timeout);
    child.stdout.on('data', chunk => { output += chunk.toString('utf8'); if (output.length > 32768) { child.kill(); finish('DOCKER_OUTPUT_INVALID'); } });
    child.on('error', () => finish('DOCKER_COMMAND_FAILED'));
    child.on('close', code => finish(code === 0 ? null : 'DOCKER_COMMAND_FAILED'));
  });
}

export function verifyIdentity(container, row) {
  const data = Array.isArray(container) ? container[0] : container;
  const prefix = row.container.slice(0, -3);
  if (data?.Name !== '/' + row.container || data.Config?.Image !== 'supabase/postgres:17.6.1.136' ||
    data.Config?.Labels?.['com.forest.environment'] !== 'local-production' ||
    data.Config?.Labels?.['com.forest.project'] !== row.profile ||
    data.Config?.Labels?.['com.docker.compose.service'] !== 'db' ||
    !data.Mounts?.some(m => m.Type === 'volume' && m.Name === prefix + '-database-data' && m.Destination === '/var/lib/postgresql/data'))
    throw Error('DATABASE_IDENTITY_MISMATCH');
  return data;
}
export function verifyProfileIdentity(row, folder = profileRoot) {
  if (!/^[A-Za-z0-9_-]+$/.test(row.profile)) throw Error('DATABASE_PROFILE_IDENTITY_MISMATCH');
  const file = path.win32.join(folder, row.profile, 'stack', '.env');
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { throw Error('DATABASE_PROFILE_IDENTITY_MISMATCH'); }
  const values = Object.fromEntries(text.split(/\r?\n/).filter(line => /^(COMPOSE_PROJECT_NAME|POSTGRES_DB)=/.test(line)).map(line => {
    const equal = line.indexOf('='); return [line.slice(0, equal), line.slice(equal + 1)];
  }));
  if (values.COMPOSE_PROJECT_NAME !== row.container.slice(0, -3) || values.POSTGRES_DB !== 'postgres')
    throw Error('DATABASE_PROFILE_IDENTITY_MISMATCH');
}

async function inspect(row, run) {
  const format = '{{json .Config.Labels}}|{{json .State}}|{{json .Mounts}}|{{.Name}}|{{.Config.Image}}';
  const fields = (await run(['inspect', '--format', format, row.container])).split('|');
  if (fields.length !== 5) throw Error('DATABASE_IDENTITY_MISMATCH');
  let value;
  try { value = { Config: { Labels: JSON.parse(fields[0]), Image: fields[4] }, State: JSON.parse(fields[1]),
    Mounts: JSON.parse(fields[2]), Name: fields[3] }; }
  catch { throw Error('DATABASE_IDENTITY_MISMATCH'); }
  return verifyIdentity(value, row);
}
async function healthy(row, run) {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    const value = await inspect(row, run);
    if (value.State.Running && value.State.Health?.Status === 'healthy') {
      const result = await run(['exec', '--user', 'postgres', row.container, 'psql', '-X', '-At', '-d', 'postgres', '-c', 'BEGIN READ ONLY; SELECT current_user,current_database(); COMMIT;']);
      if (result.includes('postgres|postgres')) return;
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  throw Error('DATABASE_HEALTH_TIMEOUT');
}

export async function execute(job, config, deps = {}) {
  if (job.target === 'dev') return executeDevelopment(job, config, deps);
  const row = validateJob(job, config);
  (deps.verifyProfile ?? verifyProfileIdentity)(row);
  const run = deps.command ?? command;
  const update = deps.update ?? (() => {});
  // One control job at a time and no overlap with deployment or backup.
  if (deps.conflicts?.() || fs.existsSync(path.win32.join(config.statusRoot, 'database-backup.lock')))
    throw Error('DATABASE_OPERATION_BUSY');
  update('validating', 10);
  const before = await inspect(row, run);
  const wasRunning = before.State.Running;
  if (job.action === 'stop' && !wasRunning || job.action === 'start' && wasRunning) throw Error('DATABASE_STATE_CONFLICT');
  const available = deps.freeMemoryBytes?.() ?? os.freemem();
  if (job.action !== 'stop' && available < 1024 * 1024 * 1024) throw Error('HOST_MEMORY_LOW');
  update('executing', 35);
  try {
    await run([job.action, row.container], 180000);
    update('checking', 75);
    if (job.action === 'stop') {
      if ((await inspect(row, run)).State.Running) throw Error('DATABASE_STOP_UNVERIFIED');
    } else await healthy(row, run);
  } catch (error) {
    if (job.action === 'restart' && wasRunning) {
      try { await run(['start', row.container], 180000); await healthy(row, run); } catch { throw Error('DATABASE_RECOVERY_REQUIRES_OPERATOR'); }
    }
    throw error;
  }
  update('succeeded', 100);
}

export function failedControlJob(job, reason, finishedAt = new Date().toISOString()) {
  return { ...job, status: 'failed', finishedAt,
    reason: /^[A-Z0-9_]+$/.test(reason) ? reason : 'DATABASE_CONTROL_FAILED' };
}

export async function runJob(id, deps = {}) {
  if (!idPattern.test(id)) throw Error('JOB_ID_INVALID');
  const file = path.win32.join(state, `${id}.json`), lock = path.win32.join(state, 'control.lock');
  fs.mkdirSync(state, { recursive: true });
  let fd;
  try { fd = fs.openSync(lock, 'wx'); fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); }
  catch {
    const file = path.win32.join(state, `${id}.json`);
    try { const pending = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (pending.id === id && pending.status === 'queued') fs.writeFileSync(file, JSON.stringify(failedControlJob(pending, 'DATABASE_CONTROL_BUSY'))); }
    catch { /* A missing job is an operator-visible queue error. */ }
    throw Error('DATABASE_CONTROL_BUSY');
  }
  let job;
  let reservation;
  const save = () => { fs.writeFileSync(file + '.tmp', JSON.stringify(job)); fs.renameSync(file + '.tmp', file); };
  try {
    job = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (job.id !== id) throw Error('JOB_ID_MISMATCH');
    const backupConfig = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    const catalog = fs.existsSync(controlConfigFile) ? JSON.parse(fs.readFileSync(controlConfigFile, 'utf8')) : backupConfig;
    const config = { ...catalog, statusRoot: backupConfig.statusRoot };
    reservation = reserveOperation('database', path.win32.join(root, 'state', 'database-operation-gate'), { id });
    if (!reservation) throw Error('DATABASE_OPERATION_BUSY');
    job.startedAt = new Date().toISOString();
    job.status = 'validating'; job.progressStage = 'validating'; job.progressPercent = 10; save();
    const outcome = await execute({ ...job, status: 'queued' }, config, { ...deps, update(stage, percent) {
      job.status = stage; job.progressStage = stage; job.progressPercent = percent; save();
    } });
    if (outcome?.reason) job.reason = outcome.reason;
    job.finishedAt = new Date().toISOString(); save();
  } catch (error) {
    if (job) {
      job = failedControlJob(job, error?.message ?? 'DATABASE_CONTROL_FAILED'); save();
    }
    throw error;
  } finally { reservation?.release(); fs.closeSync(fd); fs.unlinkSync(lock); }
}

export function repairStaleControl({ folder = state, gateRoot = path.win32.join(root, 'state', 'database-operation-gate'),
  isAlive = pid => { try { process.kill(pid, 0); return true; } catch (error) { if (error?.code === 'ESRCH') return false; throw error; } } } = {}) {
  const lock = path.join(folder, 'control.lock');
  if (!fs.existsSync(lock)) return { status: 'ready', interrupted: 0 };
  const original = fs.readFileSync(lock, 'utf8');
  let owner;
  try { owner = JSON.parse(original); } catch { throw Error('CONTROL_LOCK_REVIEW_REQUIRED'); }
  if (!Number.isInteger(owner.pid) || owner.pid <= 0 || typeof owner.at !== 'string') throw Error('CONTROL_LOCK_REVIEW_REQUIRED');
  if (isAlive(owner.pid)) throw Error('CONTROL_LOCK_ACTIVE');
  if (fs.existsSync(path.join(gateRoot, 'database.active'))) throw Error('CONTROL_GATE_REVIEW_REQUIRED');
  let interrupted = 0;
  for (const name of fs.readdirSync(folder).filter(name => idPattern.test(name.slice(0, -5)) && name.endsWith('.json'))) {
    const file = path.join(folder, name);
    let job;
    try { job = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
    if (!['validating', 'executing', 'checking'].includes(job.status)) continue;
    fs.writeFileSync(file + '.tmp', JSON.stringify({ ...job, status: 'failed', finishedAt: new Date().toISOString(),
      reason: 'WORKER_INTERRUPTED' }));
    fs.renameSync(file + '.tmp', file); interrupted++;
  }
  if (fs.readFileSync(lock, 'utf8') !== original) throw Error('CONTROL_LOCK_REVIEW_REQUIRED');
  fs.unlinkSync(lock);
  return { status: 'repaired', interrupted };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  if (process.argv[2] === '--repair-stale' && process.argv.length === 3) {
    try { console.log(JSON.stringify(repairStaleControl())); }
    catch (error) { console.log(JSON.stringify({ status: 'failed', code: /^[A-Z0-9_]+$/.test(error?.message ?? '') ? error.message : 'REPAIR_FAILED' })); process.exitCode = 1; }
  } else if (process.argv.length === 3) runJob(process.argv[2]).catch(() => { process.exitCode = 1; });
  else process.exitCode = 2;
}
