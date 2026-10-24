#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { backupOperatingFiles, sha256 } from './file-backup.mjs';
import { backup, validateConfig } from './database-backup.mjs';
import { reserveOperation } from './database-operation-gate.mjs';

const root = 'C:/ForestDeploy';
const jobsRoot = path.join(root, 'state', 'manual-backup-jobs');
const gateRoot = path.join(root, 'state', 'database-operation-gate');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const webIds = new Set(['vastForest', 'vastForest-erp', 'dongMng-web', 'edu-ai-admin-web', 'edu-ai-student-web',
  'edu-ai-academy-web', 'edu-ai-parent-web', 'forest-deploy-web']);
function demand(ok, code) { if (!ok) throw Error(code); }
function kstRelease(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(v => [v.type, v.value]));
  return `${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`;
}
export function nextBackupId(id, now = new Date(), exists = fs.existsSync) {
  demand(webIds.has(id), 'BACKUP_PROJECT_UNKNOWN');
  for (let offset = 0; offset < 60; offset++) {
    const value = kstRelease(new Date(now.getTime() + offset * 1000));
    if (!exists(path.join(root, 'backups', value, `${id}.tgz`)) &&
      !exists(path.join('D:/운영 백업', id, '소스', `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`, `${value}.tgz`))) return value;
  }
  throw Error('BACKUP_ALREADY_EXISTS');
}
function operatingSource(id) {
  demand(webIds.has(id), 'BACKUP_PROJECT_UNKNOWN');
  const registry = path.join('C:/ForestServer', 'config', 'projects.json');
  const rows = JSON.parse(fs.readFileSync(registry, 'utf8').replace(/^\uFEFF/, ''));
  demand(Array.isArray(rows), 'BACKUP_REGISTRY_INVALID');
  const row = rows.find(item => item.id === id);
  const match = /^releases\/(\d{8}-\d{6})\/projects\/[A-Za-z0-9_/-]+$/.exec(row?.directory ?? '');
  demand(match && row.directory.endsWith('/' + id), 'BACKUP_SOURCE_UNAVAILABLE');
  return { projectId: id, directory: row.directory, release: match[1], registryHash: sha256(registry),
    backupId: nextBackupId(id) };
}
function developmentSource(id, jobId) {
  demand(webIds.has(id) && id !== 'forest-deploy-web' && uuid.test(jobId), 'DEV_PROJECT_UNSUPPORTED');
  const result = spawnSync('C:/Program Files/OpenSSH/ssh.exe', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8',
    'forest-development-history', 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe',
    'D:/ForestDeploy/deployed/tools/development-receiver.mjs', 'source-backup', id, jobId],
  { encoding: 'utf8', windowsHide: true, timeout: 10 * 60_000, maxBuffer: 8192 });
  let response;
  try { response = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1)); } catch { /* Safe generic failure below. */ }
  if (result.error || result.status !== 0) throw Error(/^DEV_[A-Z0-9_]+$/.test(response?.code) ? response.code : 'DEV_SOURCE_BACKUP_UNAVAILABLE');
  demand(response?.status === 'ok' && response.projectId === id && uuid.test(response.release) &&
    /^[a-f0-9]{64}$/i.test(response.sha256) && Number.isSafeInteger(response.bytes) && response.bytes > 0,
  'DEV_SOURCE_BACKUP_INVALID');
  return response;
}
async function operatingDatabase(id, requestSource) {
  const file = path.join(root, 'config', 'database-backup.json');
  const config = validateConfig(JSON.parse(fs.readFileSync(file, 'utf8')));
  demand(config.projects.some(item => item.id === id), 'BACKUP_PROJECT_UNKNOWN');
  const result = await backup(config, id, { trigger: 'manual', requestSource, waitForLockMs: 0 });
  demand(result.state === 'success' && result.sha256 && result.archivePath &&
    fs.statSync(result.archivePath).size === result.sizeBytes && sha256(result.archivePath) === result.sha256,
  result.failureCode ?? 'DATABASE_BACKUP_FAILED');
  return result;
}
export async function performManualBackup(job, { reserve = reserveOperation, source = operatingSource,
  operating = backupOperatingFiles, development = developmentSource, database = operatingDatabase,
  progress = () => {} } = {}) {
  demand(uuid.test(job?.id) && ['web', 'ai'].includes(job.requestSource), 'BACKUP_JOB_INVALID');
  if (job.kind === 'database') {
    demand(job.target === 'prod', 'BACKUP_REQUEST_INVALID');
    progress('executing', 35);
    const result = await database(job.projectId, job.requestSource);
    progress('checking', 75);
    return result;
  }
  demand(job.kind === 'source' && ['dev', 'prod'].includes(job.target) && webIds.has(job.projectId), 'BACKUP_REQUEST_INVALID');
  const reservation = reserve('backup', gateRoot, { id: job.id });
  demand(!!reservation, 'BACKUP_OPERATION_BUSY');
  try {
    progress('executing', 35);
    const result = job.target === 'dev' ? development(job.projectId, job.id) : operating(source(job.projectId));
    progress('checking', 75);
    if (job.target === 'prod') demand(result.operatingBackup?.sha256 === result.sha256 &&
      result.operatingBackup?.bytes === result.bytes, 'BACKUP_RECEIPT_INVALID');
    return result;
  } finally { reservation.release(); }
}
function readJob(id) {
  demand(uuid.test(id), 'BACKUP_JOB_INVALID');
  const file = path.join(jobsRoot, `${id}.json`);
  const job = JSON.parse(fs.readFileSync(file, 'utf8'));
  demand(job.id === id && job.status === 'queued' && ['web', 'ai'].includes(job.requestSource) &&
    (job.kind === 'source' ? webIds.has(job.projectId) && ['dev', 'prod'].includes(job.target) :
      job.kind === 'database' && job.target === 'prod' && /^[A-Za-z0-9_-]{1,80}$/.test(job.projectId)), 'BACKUP_JOB_INVALID');
  return job;
}
function writeJob(job) {
  const file = path.join(jobsRoot, `${job.id}.json`), temporary = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(job), { flag: 'wx' });
  fs.renameSync(temporary, file);
}
export async function runManualBackup(id) {
  let job = readJob(id);
  const update = (status, progressPercent, extra = {}) => {
    job = { ...job, status, progressPercent, progressStage: status, ...extra };
    writeJob(job);
  };
  try {
    update('validating', 10, { startedAt: new Date().toISOString(), workerPid: process.pid });
    await performManualBackup(job, { progress: update });
    update('succeeded', 100, { finishedAt: new Date().toISOString() });
    return job;
  } catch (error) {
    const reason = /^[A-Z][A-Z0-9_]{1,79}$/.test(error?.message ?? '') ? error.message : 'BACKUP_FAILED';
    job = { ...job, status: 'failed', reason, finishedAt: new Date().toISOString() };
    writeJob(job);
    return job;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const id = process.argv[2];
  if (process.argv.length !== 3 || !uuid.test(id)) process.exitCode = 1;
  else { const result = await runManualBackup(id); if (result.status !== 'succeeded') process.exitCode = 1; }
}
