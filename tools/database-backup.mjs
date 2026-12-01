import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { validateDockerAdapter, verifyDockerIdentity, dumpDocker, verifyDockerArchive } from './database-backup-docker.mjs';
import { reserveOperation } from './database-operation-gate.mjs';

const ID = /^[A-Za-z0-9_-]+$/;
const SERVICE = /^[A-Za-z0-9_-]+$/;
const STATUS = new Set(['running', 'success', 'failed']);

function fullPath(value, label) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || value.includes('\0')) throw Error(`${label}_INVALID`);
  return path.resolve(value);
}

function existingDirectory(value, label) {
  const target = fullPath(value, label);
  if (!fs.statSync(target).isDirectory() || fs.realpathSync(target).toLowerCase() !== target.toLowerCase()) throw Error(`${label}_INVALID`);
  return target;
}

function existingFile(value, label) {
  const target = fullPath(value, label);
  if (!fs.statSync(target).isFile() || fs.realpathSync(target).toLowerCase() !== target.toLowerCase()) throw Error(`${label}_INVALID`);
  return target;
}

function privatePassFile(file) {
  if (process.platform !== 'win32') {
    if (fs.statSync(file).mode & 0o077) throw Error('PG_PASS_FILE_PERMISSIONS');
    return;
  }
  const quoted = file.replaceAll("'", "''");
  const script = `$a=Get-Acl -LiteralPath '${quoted}' -ErrorAction Stop;foreach($e in $a.Access){if($e.AccessControlType -eq 'Allow'){$s=$e.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value;if($s -in @('S-1-1-0','S-1-5-11','S-1-5-32-545')){exit 9}}};exit 0`;
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, stdio: 'ignore', timeout: 10000 });
  if (result.status !== 0) throw Error('PG_PASS_FILE_PERMISSIONS');
}

export function validateConfig(raw, checkPassFile = privatePassFile) {
  if (!raw || raw.version !== 1 || raw.scope !== 'production' || !Array.isArray(raw.projects)) throw Error('CONFIG_INVALID');
  if (raw.adapter === 'wsl-docker') {
    const keys = ['version', 'scope', 'adapter', 'backupRoot', 'statusRoot', 'wsl', 'distribution', 'expectedImage', 'projects'];
    if (Object.keys(raw).some((key) => !keys.includes(key))) throw Error('CONFIG_FIELD_INVALID');
    const backupRoot = existingDirectory(raw.backupRoot, 'BACKUP_ROOT');
    const statusRoot = existingDirectory(raw.statusRoot, 'STATUS_ROOT');
    if (backupRoot.toLowerCase() === statusRoot.toLowerCase()) throw Error('ROOTS_MUST_DIFFER');
    const wsl = existingFile(raw.wsl, 'WSL');
    validateDockerAdapter(raw);
    return { scope: 'production', adapter: 'wsl-docker', backupRoot, statusRoot, wsl, distribution: raw.distribution, expectedImage: raw.expectedImage, projects: raw.projects };
  }
  const keys = ['version', 'scope', 'backupRoot', 'statusRoot', 'pgDump', 'pgRestore', 'pgServiceFile', 'pgPassFile', 'projects'];
  if (Object.keys(raw).some((key) => !keys.includes(key))) throw Error('CONFIG_FIELD_INVALID');
  const config = {
    scope: 'production',
    backupRoot: existingDirectory(raw.backupRoot, 'BACKUP_ROOT'),
    statusRoot: existingDirectory(raw.statusRoot, 'STATUS_ROOT'),
    pgDump: existingFile(raw.pgDump, 'PG_DUMP'),
    pgRestore: existingFile(raw.pgRestore, 'PG_RESTORE'),
    pgServiceFile: existingFile(raw.pgServiceFile, 'PG_SERVICE_FILE'),
    pgPassFile: existingFile(raw.pgPassFile, 'PG_PASS_FILE'),
    projects: raw.projects,
  };
  if (config.backupRoot.toLowerCase() === config.statusRoot.toLowerCase()) throw Error('ROOTS_MUST_DIFFER');
  if (!raw.projects.length || new Set(raw.projects.map((p) => p.id)).size !== raw.projects.length || raw.projects.some((p) => !p || Object.keys(p).some((key) => !['id', 'service'].includes(key)) || !ID.test(p.id) || !SERVICE.test(p.service))) throw Error('PROJECT_ALLOWLIST_INVALID');
  checkPassFile(config.pgPassFile);
  // No connection URI or password is accepted in config or a child-process argument.
  const serviceText = fs.readFileSync(config.pgServiceFile, 'utf8');
  if (/^\s*(password|passfile)\s*=/im.test(serviceText)) throw Error('PG_SERVICE_FILE_SECRET');
  return config;
}

function childEnv(config) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(PGPASSWORD|PGHOST|PGPORT|PGUSER|PGDATABASE|PGSERVICE|DATABASE_URL)$/i.test(key)) delete env[key];
  env.PGSERVICEFILE = config.pgServiceFile;
  env.PGPASSFILE = config.pgPassFile;
  return env;
}

function execute(binary, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { env, windowsHide: true, stdio: 'ignore' });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 6 * 60 * 60 * 1000);
    child.once('error', () => { clearTimeout(timer); reject(Error('PROCESS_START_FAILED')); });
    child.once('exit', (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(Error(timedOut ? 'PROCESS_TIMEOUT' : 'PROCESS_FAILED')); });
  });
}

async function sha256(file) {
  const digest = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}

function writeStatus(file, status) {
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(status, null, 2)}\n`, { flag: 'wx' });
  fs.renameSync(temp, file);
}

function previousStatus(file, projectId) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw.projectId === projectId && STATUS.has(raw.state)) return raw;
  } catch { /* First backup has no prior status. */ }
  return {};
}

function stamp(date) {
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date);
  return { day: parts.slice(0, 10), file: `${parts.replace(' ', '-').replaceAll(':', '')}-${String(date.getUTCMilliseconds()).padStart(3, '0')}-${randomUUID().slice(0, 8)}` };
}

async function acquireGlobalLock(file, waitMs) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    try { return fs.openSync(file, 'wx'); }
    catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) return null;
      await new Promise((resolve) => setTimeout(resolve, Math.min(2000, deadline - Date.now())));
    }
  }
}

async function retainSevenDays(dbRoot, projectId, today) {
  let reviewRequired = false;
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 6);
  const oldest = cutoff.toISOString().slice(0, 10);
  for (const entry of fs.readdirSync(dbRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.name) || entry.name >= oldest) continue;
    const dayDir = path.join(dbRoot, entry.name);
    if (fs.realpathSync(dayDir).toLowerCase() !== dayDir.toLowerCase()) { reviewRequired = true; continue; }
    for (const file of fs.readdirSync(dayDir, { withFileTypes: true })) {
      if (!file.isFile() || !/^\d{4}-\d{2}-\d{2}-\d{6}-\d{3}-[a-f0-9]{8}\.manifest\.json$/.test(file.name)) continue;
      const manifestPath = path.join(dayDir, file.name);
      if (fs.realpathSync(manifestPath).toLowerCase() !== manifestPath.toLowerCase()) { reviewRequired = true; continue; }
      let manifest;
      try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { reviewRequired = true; continue; }
      const archiveName = file.name.replace('.manifest.json', '.dump');
      if (manifest?.tool !== 'forest-deploy-database-backup-v1' || manifest.projectId !== projectId || manifest.day !== entry.name || manifest.archive !== archiveName || !/^[a-f0-9]{64}$/.test(manifest.sha256) || !Number.isSafeInteger(manifest.sizeBytes) || manifest.sizeBytes <= 0 || ![undefined, 'data', 'full'].includes(manifest.scope)) { reviewRequired = true; continue; }
      const archive = path.join(dayDir, archiveName);
      try {
        if (!fs.statSync(archive).isFile() || fs.realpathSync(archive).toLowerCase() !== archive.toLowerCase() || fs.statSync(archive).size !== manifest.sizeBytes || await sha256(archive) !== manifest.sha256) { reviewRequired = true; continue; }
        fs.unlinkSync(archive);
        fs.unlinkSync(manifestPath);
      } catch { reviewRequired = true; /* Keep older data when ownership or integrity cannot be proven. */ }
    }
    if (fs.readdirSync(dayDir).length === 0) fs.rmdirSync(dayDir);
    else reviewRequired = true;
  }
  return reviewRequired;
}

export async function backup(config, projectId, deps = {}) {
  if (config?.scope !== 'production') throw Error('PRODUCTION_SCOPE_REQUIRED');
  if (!ID.test(projectId)) throw Error('PROJECT_INVALID');
  const scope = deps.scope ?? 'full';
  if (!['data', 'full'].includes(scope)) throw Error('BACKUP_SCOPE_INVALID');
  const trigger = deps.trigger ?? 'scheduled';
  if (!['scheduled', 'deployment', 'manual'].includes(trigger) || (trigger === 'deployment' && (typeof deps.releaseId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(deps.releaseId))) || (trigger !== 'deployment' && deps.releaseId !== undefined)) throw Error('BACKUP_TRIGGER_INVALID');
  if (deps.requestSource !== undefined && (trigger !== 'manual' || !['web', 'ai'].includes(deps.requestSource))) throw Error('BACKUP_SOURCE_INVALID');
  const releaseId = deps.releaseId ?? null;
  const project = config.projects.find((item) => item.id === projectId);
  if (!project) throw Error('PROJECT_NOT_ALLOWED');
  const directory = path.join(config.backupRoot, projectId, 'DB');
  const statusFile = path.join(config.statusRoot, `${projectId}.json`);
  const globalLockFile = path.join(config.statusRoot, 'database-backup.lock');
  const globalLock = await acquireGlobalLock(globalLockFile, deps.waitForLockMs ?? 30 * 60 * 1000);
  if (globalLock === null) return { version: 1, projectId, trigger, releaseId, state: 'waiting', failureCode: 'DB_BACKUP_BUSY' };
  let operation;
  try {
    operation = reserveOperation('backup', path.join(path.dirname(config.statusRoot), 'database-operation-gate'),
      { deploymentId: trigger === 'deployment' ? process.env.FOREST_DEPLOY_OPERATION_ID ?? null : null,
        deploymentToken: trigger === 'deployment' ? process.env.FOREST_DEPLOY_OPERATION_TOKEN ?? null : null });
  } catch (error) {
    fs.closeSync(globalLock); fs.rmSync(globalLockFile, { force: true });
    throw error;
  }
  if (!operation) {
    fs.closeSync(globalLock); fs.rmSync(globalLockFile, { force: true });
    return { version: 1, projectId, trigger, releaseId, state: 'waiting', failureCode: 'DB_OPERATION_BUSY' };
  }
  const lockFile = path.join(config.statusRoot, `${projectId}.lock`);
  let lock;
  let archive;
  let manifestPath;
  let archiveOwned = false;
  let manifestOwned = false;
  const run = deps.execute ?? execute;
  const now = deps.now ?? (() => new Date());
  try {
    lock = fs.openSync(lockFile, 'wx');
    const prior = previousStatus(statusFile, projectId);
    const startedAt = now().toISOString();
    const base = { version: 1, projectId, trigger, releaseId, requestSource: deps.requestSource ?? (trigger === 'scheduled' ? 'scheduler' : null),
      lastSuccessAt: prior.lastSuccessAt ?? null, sizeBytes: prior.sizeBytes ?? null, sha256: prior.sha256 ?? null };
    writeStatus(statusFile, { ...base, state: 'running', startedAt, finishedAt: null, lastFailureAt: prior.lastFailureAt ?? null, failureCode: prior.failureCode ?? null });
    try {
      if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory() || fs.realpathSync(directory).toLowerCase() !== directory.toLowerCase()) throw Error('BACKUP_DIRECTORY_NOT_READY');
      const release = stamp(now());
      const dayDir = path.join(directory, release.day);
      if (!fs.existsSync(dayDir)) fs.mkdirSync(dayDir);
      if (!fs.statSync(dayDir).isDirectory() || fs.realpathSync(dayDir).toLowerCase() !== dayDir.toLowerCase()) throw Error('BACKUP_DATE_DIRECTORY_INVALID');
      archive = path.join(dayDir, `${release.file}.dump`);
      manifestPath = path.join(dayDir, `${release.file}.manifest.json`);
      if (fs.existsSync(archive) || fs.existsSync(manifestPath)) throw Error('BACKUP_ALREADY_EXISTS');
      archiveOwned = true;
      if (config.adapter === 'wsl-docker') {
        (deps.verifyIdentity ?? verifyDockerIdentity)(config, project);
        await (deps.dump ?? dumpDocker)(config, project, archive, { scope });
      } else {
        await run(config.pgDump, ['--format=custom', ...(scope === 'data' ? ['--data-only'] : []), '--no-password', `--dbname=service=${project.service}`, `--file=${archive}`], childEnv(config));
      }
      if (!fs.statSync(archive).isFile() || fs.statSync(archive).size === 0) throw Error('BACKUP_EMPTY');
      if (config.adapter === 'wsl-docker') await (deps.verifyArchive ?? verifyDockerArchive)(config, project, archive);
      else await run(config.pgRestore, ['--list', archive], childEnv(config));
      const sizeBytes = fs.statSync(archive).size;
      const digest = await sha256(archive);
      fs.writeFileSync(manifestPath, `${JSON.stringify({ tool: 'forest-deploy-database-backup-v1', version: 1, projectId, day: release.day, archive: path.basename(archive), sizeBytes, sha256: digest, scope })}\n`, { flag: 'wx' });
      manifestOwned = true;
      const finishedAt = now().toISOString();
      const status = { version: 1, projectId, trigger, releaseId, requestSource: base.requestSource,
        state: 'success', startedAt, finishedAt, lastSuccessAt: finishedAt, sizeBytes, sha256: digest,
        lastFailureAt: prior.lastFailureAt ?? null, failureCode: null, retentionWarning: null };
      writeStatus(statusFile, status);
      try { if (await retainSevenDays(directory, projectId, release.day)) status.retentionWarning = 'RETENTION_REVIEW_REQUIRED'; }
      catch { status.retentionWarning = 'RETENTION_REVIEW_REQUIRED'; }
      if (status.retentionWarning) writeStatus(statusFile, status);
      return { ...status, archivePath: archive };
    } catch (error) {
      if (archiveOwned && archive && fs.existsSync(archive)) fs.rmSync(archive, { force: true });
      if (manifestOwned && manifestPath && fs.existsSync(manifestPath)) fs.rmSync(manifestPath, { force: true });
      const failureCode = /^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'BACKUP_FAILED';
      const finishedAt = now().toISOString();
      const status = { ...base, state: 'failed', startedAt, finishedAt, lastFailureAt: finishedAt, failureCode };
      writeStatus(statusFile, status);
      return status;
    }
  } finally {
    if (lock !== undefined) { fs.closeSync(lock); fs.rmSync(lockFile, { force: true }); }
    fs.closeSync(globalLock);
    fs.rmSync(globalLockFile, { force: true });
    operation.release();
  }
}

export async function backupAll(config, deps = {}) {
  const results = [];
  for (const project of config.projects) {
    if (deps.skipProjectIds?.includes(project.id)) continue;
    try { results.push(await backup(config, project.id, deps)); }
    catch (error) { results.push({ version: 1, projectId: project.id, state: 'failed', failureCode: /^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'BACKUP_NOT_STARTED' }); }
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args[0] !== '--config' || !args[1]) throw Error('ARGUMENT_INVALID');
    const config = validateConfig(JSON.parse(fs.readFileSync(args[1], 'utf8')));
    if (args.length === 3 && args[2] === '--validate') {
      process.stdout.write(`${JSON.stringify({ valid: true, scope: 'production', projects: config.projects.map((item) => item.id) })}\n`);
      process.exit(0);
    }
    const all = args[2] === '--all' && args.length === 5 && args[3] === '--trigger';
    const single = args[2] === '--project' && args.length === 6 && args[4] === '--trigger';
    if ((!all && !single) || !['manual', 'scheduled'].includes(args[all ? 4 : 5])) throw Error('ARGUMENT_INVALID');
    const deps = { trigger: args[all ? 4 : 5] };
    const result = all ? await backupAll(config, deps) : await backup(config, args[3], deps);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if ((Array.isArray(result) ? result.some((item) => item.state !== 'success') : result.state !== 'success')) process.exitCode = 1;
  } catch (error) {
    const code = /^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'BACKUP_NOT_STARTED';
    process.stdout.write(`${JSON.stringify({ state: 'failed', failureCode: code })}\n`);
    process.exitCode = 1;
  }
}
