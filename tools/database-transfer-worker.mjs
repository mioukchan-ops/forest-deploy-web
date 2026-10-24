#!/usr/bin/env node
// Operating-host transfer of a verified production backup to the fixed development receiver.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { backup, validateConfig } from './database-backup.mjs';
import { reserveOperation } from './database-operation-gate.mjs';

const drive = path.win32.parse(process.env.SystemRoot ?? '').root;
const root = path.win32.join(drive, 'ForestDeploy');
const folder = path.win32.join(root, 'state', 'database-transfer-jobs');
const configFile = path.win32.join(root, 'config', 'database-backup.json');
const gateRoot = path.win32.join(root, 'state', 'database-operation-gate');
const ssh = path.win32.join(drive, 'Program Files', 'OpenSSH', 'ssh.exe');
const scp = path.win32.join(drive, 'Program Files', 'OpenSSH', 'scp.exe');
const host = 'forest-development-history';
const remoteNode = 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const remoteTool = 'D:/ForestDeploy/deployed/database-transfer-development.mjs';
const remoteRoot = 'D:/ForestDeploy/deployed/database-transfers';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const backupId = /^(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2}-\d{6}-\d{3}-[a-f0-9]{8})$/;
function demand(ok, code) { if (!ok) throw Error(code); }
async function sha(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
function atomic(file, value) {
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(value), { flag: 'wx' });
  fs.renameSync(temp, file);
}
function safeReason(error) { return /^[A-Z][A-Z0-9_]+$/.test(error?.message ?? '') ? error.message : 'TRANSFER_FAILED'; }
export function validateTransferJob(job, config) {
  demand(job && uuid.test(job.id) && ['latest', 'backup'].includes(job.mode) && job.scope === 'data' &&
    (job.mode === 'latest' ? job.backupId === null : backupId.test(job.backupId ?? '')) &&
    job.confirmation === job.projectId && ['web', 'ai'].includes(job.requestSource) && job.status === 'queued' &&
    config.scope === 'production' && config.adapter === 'wsl-docker' &&
    config.projects.some(item => item.id === job.projectId), 'TRANSFER_JOB_INVALID');
  return config.projects.find(item => item.id === job.projectId);
}
export function resolveBackup(config, projectId, id) {
  const match = typeof id === 'string' ? id.match(backupId) : null;
  demand(match && config.projects.some(item => item.id === projectId), 'TRANSFER_BACKUP_INVALID');
  const dir = path.join(config.backupRoot, projectId, 'DB', match[1]);
  const archive = path.join(dir, match[2] + '.dump');
  const metadata = path.join(dir, match[2] + '.manifest.json');
  for (const file of [dir, archive, metadata]) {
    demand(fs.existsSync(file) && fs.realpathSync.native(file).toLowerCase() === path.resolve(file).toLowerCase(), 'TRANSFER_BACKUP_INVALID');
  }
  const record = JSON.parse(fs.readFileSync(metadata, 'utf8'));
  demand(record.tool === 'forest-deploy-database-backup-v1' && record.projectId === projectId &&
    record.day === match[1] && record.archive === path.basename(archive) &&
    Number.isSafeInteger(record.sizeBytes) && record.sizeBytes > 0 && /^[a-f0-9]{64}$/.test(record.sha256) &&
    fs.statSync(archive).isFile() && fs.statSync(archive).size === record.sizeBytes &&
    [undefined, 'data', 'full'].includes(record.scope), 'TRANSFER_BACKUP_INVALID');
  return { archive, record };
}
function command(exe, args, code, timeout = 20 * 60_000) {
  const result = spawnSync(exe, args, { windowsHide: true, encoding: 'utf8', maxBuffer: 4096, timeout });
  demand(!result.error && result.status === 0, code);
  return result.stdout.trim();
}
export function privateStage(directory) {
  const literal = directory.replaceAll("'", "''");
  const script = `$p='${literal}';$a=Get-Acl -LiteralPath $p -ErrorAction Stop;$a.SetAccessRuleProtection($true,$false);
$rights=[System.Security.AccessControl.FileSystemRights]::FullControl;
$inherit=[System.Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit';
foreach($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User,[Security.Principal.SecurityIdentifier]'S-1-5-18',[Security.Principal.SecurityIdentifier]'S-1-5-32-544')){
$rule=[System.Security.AccessControl.FileSystemAccessRule]::new($sid,$rights,$inherit,[System.Security.AccessControl.PropagationFlags]::None,[System.Security.AccessControl.AccessControlType]::Allow);$a.AddAccessRule($rule)};
Set-Acl -LiteralPath $p -AclObject $a -ErrorAction Stop;
$v=Get-Acl -LiteralPath $p -ErrorAction Stop;if(-not $v.AreAccessRulesProtected){throw 'ACL_NOT_PRIVATE'}`;
  command('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], 'TRANSFER_STAGE_ACL_INVALID', 20_000);
}
function jobFile(id, workingFolder = folder) { demand(uuid.test(id), 'TRANSFER_JOB_INVALID'); return path.join(workingFolder, id + '.json'); }
function update(file, job, status, percent, stage, reason) {
  const next = { ...job, status, progressPercent: percent, progressStage: stage,
    ...(status === 'running' && !job.startedAt ? { startedAt: new Date().toISOString() } : {}),
    ...(['succeeded', 'failed'].includes(status) ? { finishedAt: new Date().toISOString() } : {}),
    ...(reason ? { reason } : {}) };
  atomic(file, next); return next;
}
export function parseRemoteLine(line) {
  let value;
  try { value = JSON.parse(line); } catch { throw Error('TRANSFER_REMOTE_OUTPUT_INVALID'); }
  if (value?.status === 'ok' && value.state === 'running') return { status: 'ok' };
  if (value?.status === 'failed' && typeof value.code === 'string' && /^[A-Z][A-Z0-9_]{1,79}$/.test(value.code))
    return { status: 'failed', code: value.code };
  if (['protecting', 'restoring', 'checking'].includes(value?.stage) &&
    value.progressPercent === { protecting: 45, restoring: 65, checking: 85 }[value.stage])
    return { stage: value.stage, progressPercent: value.progressPercent };
  throw Error('TRANSFER_REMOTE_OUTPUT_INVALID');
}
async function remoteRestore(id, progress) {
  return new Promise((resolve, reject) => {
    const child = spawn(ssh, ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', host, remoteNode, remoteTool, id],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let pending = '', finished = false, final = null, bytes = 0;
    const timer = setTimeout(() => { if (!finished) { finished = true; child.kill(); reject(Error('TRANSFER_REMOTE_TIMEOUT')); } }, 6 * 60 * 60 * 1000);
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > 8192) { child.kill(); reject(Error('TRANSFER_REMOTE_OUTPUT_INVALID')); return; }
      pending += chunk.toString('utf8');
      for (;;) {
        const at = pending.indexOf('\n'); if (at < 0) break;
        const line = pending.slice(0, at).trim(); pending = pending.slice(at + 1);
        if (!line) continue;
        try { const value = parseRemoteLine(line);
          if ('stage' in value) progress(value.stage, value.progressPercent);
          else final = value;
        } catch (error) { child.kill(); reject(error); return; }
      }
    });
    child.once('error', () => { if (!finished) { finished = true; clearTimeout(timer); reject(Error('TRANSFER_REMOTE_UNCERTAIN')); } });
    child.once('close', code => { if (finished) return; finished = true;
      clearTimeout(timer);
      if (code === 0 && final?.status === 'ok') resolve();
      else if (final?.status === 'failed') reject(Error(final.code));
      else reject(Error('TRANSFER_REMOTE_UNCERTAIN'));
    });
  });
}
export async function runTransfer(id, deps = {}) {
  demand(drive.toUpperCase() === 'C:\\' && os.hostname().toUpperCase() !== 'DESKTOP-67ORG8L', 'OPERATING_HOST_REQUIRED');
  const workingFolder = deps.folder ?? folder;
  const file = jobFile(id, workingFolder);
  let job = JSON.parse(fs.readFileSync(file, 'utf8'));
  const lockFile = path.join(workingFolder, 'transfer.lock');
  let lock;
  const transferToken = randomBytes(32).toString('hex');
  let gate, remoteStarted = false, certain = false;
  try {
    const config = deps.config ?? validateConfig(JSON.parse(fs.readFileSync(configFile, 'utf8')));
    validateTransferJob(job, config);
    job = { ...job, workerPid: process.pid };
    atomic(file, job);
    job = update(file, job, 'running', 5, 'validating');
    let selected;
    if (job.mode === 'latest') {
      job = update(file, job, 'running', 10, 'backing_up');
      const made = await (deps.backup ?? backup)(config, job.projectId, { trigger: 'manual', waitForLockMs: 0, scope: job.scope });
      demand(made.state === 'success' && made.archivePath, made.failureCode ?? 'TRANSFER_BACKUP_FAILED');
      const relative = path.relative(path.join(config.backupRoot, job.projectId, 'DB'), made.archivePath);
      const parts = relative.split(path.sep);
      demand(parts.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0]) && parts[1].endsWith('.dump'), 'TRANSFER_BACKUP_INVALID');
      selected = resolveBackup(config, job.projectId, `${parts[0]}/${parts[1].slice(0, -5)}`);
    } else selected = resolveBackup(config, job.projectId, job.backupId);
    demand(!selected.record.scope || selected.record.scope === 'full' || job.scope === 'data', 'TRANSFER_SCOPE_INVALID');
    demand(await sha(selected.archive) === selected.record.sha256, 'TRANSFER_BACKUP_HASH_MISMATCH');
    try { lock = fs.openSync(lockFile, 'wx'); } catch { throw Error('TRANSFER_BUSY'); }
    fs.writeSync(lock, JSON.stringify({ id, pid: process.pid, token: transferToken, startedAt: new Date().toISOString() }));
    gate = reserveOperation('database', deps.gateRoot ?? gateRoot, { id, transferToken });
    demand(gate, 'DATABASE_OPERATION_BUSY');
    job = update(file, job, 'running', 20, 'transferring');
    const stage = path.join(workingFolder, 'staging', id);
    fs.mkdirSync(path.dirname(stage), { recursive: true });
    fs.mkdirSync(stage, { recursive: false });
    (deps.secureStage ?? privateStage)(stage);
    const copied = path.join(stage, 'input.dump');
    fs.copyFileSync(selected.archive, copied, fs.constants.COPYFILE_EXCL);
    demand(fs.statSync(copied).size === selected.record.sizeBytes && await sha(copied) === selected.record.sha256 &&
      await sha(selected.archive) === selected.record.sha256, 'TRANSFER_COPY_MISMATCH');
    const manifest = { version: 1, jobId: id, projectId: job.projectId, scope: job.scope,
      sha256: selected.record.sha256, sizeBytes: selected.record.sizeBytes, source: 'operating-backup', createdAt: new Date().toISOString() };
    const manifestFile = path.join(stage, 'manifest.json');
    fs.writeFileSync(manifestFile, JSON.stringify(manifest), { flag: 'wx' });
    const prepare = (deps.command ?? command)(ssh, ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', host,
      remoteNode, remoteTool, 'prepare', id], 'TRANSFER_REMOTE_PREPARE_FAILED');
    demand(JSON.parse(prepare).status === 'ok', 'TRANSFER_REMOTE_PREPARE_FAILED');
    (deps.command ?? command)(scp, ['-B', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', copied,
      `${host}:${remoteRoot}/${id}/input.dump`], 'TRANSFER_COPY_FAILED');
    (deps.command ?? command)(scp, ['-B', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', manifestFile,
      `${host}:${remoteRoot}/${id}/manifest.json`], 'TRANSFER_COPY_FAILED');
    job = update(file, job, 'running', 35, 'transferring');
    remoteStarted = true;
    await (deps.restore ?? remoteRestore)(id, (stageName, percent) => { job = update(file, job, 'running', percent, stageName); });
    job = update(file, job, 'succeeded', 100, 'complete');
    certain = true;
    try { fs.unlinkSync(copied); fs.unlinkSync(manifestFile); fs.rmdirSync(stage); }
    catch { /* Verified result remains successful; operator may remove local staging later. */ }
    return job;
  } catch (error) {
    const remoteReason = safeReason(error);
    const code = remoteStarted && !certain ? 'TRANSFER_NEEDS_OPERATOR' : remoteReason;
    try {
      job = update(file, job, 'failed', job.progressPercent, job.progressStage, code);
      if (remoteStarted && !certain) { job = { ...job, remoteReason }; atomic(file, job); }
    } catch { /* A failed durable write must never release an uncertain transfer lock. */ }
    if (remoteStarted && !certain) throw Error(code);
    return job;
  } finally {
    if (gate) gate.release();
    if (lock !== undefined) {
      fs.closeSync(lock);
      if (!remoteStarted || certain) fs.unlinkSync(lockFile);
    }
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await runTransfer(process.argv[2]); }
  catch (error) { process.stdout.write(JSON.stringify({ status: 'failed', code: safeReason(error) }) + '\n'); process.exitCode = 1; }
}
