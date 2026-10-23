// Local operating release adapter. HTTP input never supplies paths or commands.
// Keep this worker outside the web release so self deployment can finish after restart.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha256, backupOperatingFiles, copyToOperatingBackup } from './file-backup.mjs';
import { backup, validateConfig } from './database-backup.mjs';

const server = 'C:/ForestServer';
const configRoot = 'C:/ForestDeploy/config';
const backupRoot = 'D:/운영 백업';
const mapping = { vastForest: 'vastForest', 'vastForest-erp': 'vastForest-erp', 'dongMng-web': 'dongMng-web',
  'edu-ai-admin-web': 'edu-ai', 'edu-ai-student-web': 'edu-ai', 'edu-ai-academy-web': 'edu-ai', 'edu-ai-parent-web': 'edu-ai',
  'forest-deploy-web': null };
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const validRelease = value => /^\d{8}-\d{6}$/.test(value ?? '');
function requireThat(value, code) { if (!value) throw Error(code); }
function command(exe, args, cwd, log) {
  const fd = log ? fs.openSync(log, 'a') : null;
  try {
    const result = spawnSync(exe, args, { cwd, windowsHide: true, timeout: 20 * 60_000,
      encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, ...(fd === null ? {} : { stdio: ['ignore', fd, fd] }) });
    requireThat(!result.error && result.status === 0, 'RELEASE_COMMAND_FAILED');
    return result.stdout;
  } finally { if (fd !== null) fs.closeSync(fd); }
}
function ownedFile(file, root) {
  requireThat(typeof file === 'string', 'BACKUP_PATH_INVALID');
  const relative = path.relative(path.resolve(root), path.resolve(file));
  requireThat(relative && !relative.startsWith('..') && !path.isAbsolute(relative), 'BACKUP_PATH_INVALID');
  let current = path.resolve(root);
  requireThat(!fs.lstatSync(current).isSymbolicLink(), 'BACKUP_LINK_REJECTED');
  for (const part of relative.split(path.sep)) {
    current = path.join(current, part);
    requireThat(!fs.lstatSync(current).isSymbolicLink(), 'BACKUP_LINK_REJECTED');
  }
  requireThat(fs.statSync(current).isFile(), 'BACKUP_FILE_MISSING');
  return current;
}
export function verifyOperatingProof(item, project, registryHash, { root = backupRoot, now = Date.now() } = {}) {
  requireThat(Object.hasOwn(mapping, item?.project) && project?.id === item.project && validRelease(item.release), 'OPERATING_PROJECT_INVALID');
  requireThat(item.previousRegistryHash?.toLowerCase() === registryHash.toLowerCase(), 'BUILD_REGISTRY_CHANGED');
  const proof = item.operatingProof;
  requireThat(proof?.version === 1 && proof.release === item.release, 'OPERATING_PROOF_REQUIRED');
  const age = now - Date.parse(proof.createdAt);
  requireThat(Number.isFinite(age) && age >= -60_000 && age <= 2 * 3600_000, 'BACKUP_PROOF_EXPIRED');
  const files = proof.source;
  requireThat(files?.project === item.project && files.release === item.release &&
    files.registryHash?.toLowerCase() === registryHash.toLowerCase() && files.directory === project.directory, 'PREVIOUS_RUNTIME_BACKUP_MISMATCH');
  requireThat(files.initialInstall === true ? item.project === 'forest-deploy-web' && project.directory === 'projects/forest-deploy-web' :
    /^releases\/\d{8}-\d{6}\/projects\//.test(project.directory), 'INITIAL_INSTALL_NOT_ALLOWED');
  const archive = ownedFile(files.operatingBackup?.path, path.join(root, item.project, '소스'));
  requireThat(/^[a-f0-9]{64}$/i.test(files.sha256 ?? '') && sha256(archive) === files.sha256.toLowerCase() &&
    fs.statSync(archive).size === files.bytes && files.bytes > 0, 'SOURCE_BACKUP_HASH_MISMATCH');
  const receipt = read(ownedFile(files.operatingBackup?.receipt, path.join(root, item.project, '소스')));
  requireThat(receipt.tool === 'forest-deploy-file-backup' && receipt.project === item.project && receipt.release === item.release &&
    receipt.sha256 === files.sha256 && receipt.bytes === files.bytes, 'SOURCE_BACKUP_RECEIPT_MISMATCH');
  if (mapping[item.project] === null) requireThat(proof.database === null, 'UNEXPECTED_DATABASE_PROOF');
  else {
    const db = proof.database;
    requireThat(db?.projectId === mapping[item.project] && db.state === 'success' && db.trigger === 'deployment' &&
      db.releaseId === item.release, 'DATABASE_BACKUP_REQUIRED');
    const dbFile = ownedFile(db.archivePath, path.join(root, mapping[item.project], 'DB'));
    requireThat(sha256(dbFile) === db.sha256 && fs.statSync(dbFile).size === db.sizeBytes && db.sizeBytes > 0, 'DATABASE_BACKUP_HASH_MISMATCH');
  }
  return true;
}

export async function prepareOperatingRelease(job, runtime, release, { onProgress = () => {} } = {}) {
  requireThat(validRelease(release) && Object.hasOwn(mapping, job.projectId) && job.target === 'prod', 'OPERATING_TARGET_INVALID');
  const expected = path.resolve('D:/ForestFiles/ForestDeploy/builds', job.id, 'runtime');
  requireThat(runtime === expected && /^[0-9a-f-]{36}$/.test(job.id) && /^[a-f0-9]{40}$/.test(job.revision), 'BUILD_OUTPUT_INVALID');
  const registryFile = path.join(server, 'config/projects.json');
  const registryHash = sha256(registryFile);
  const project = read(registryFile).find(item => item.id === job.projectId);
  requireThat(project, 'PROJECT_NOT_REGISTERED');
  const folder = path.join(server, 'packages', release);
  requireThat(!fs.existsSync(folder), 'PACKAGE_ALREADY_EXISTS');
  fs.mkdirSync(folder);
  const archive = path.join(folder, `${job.projectId}.tgz`);
  // The existing package validator accepts regular files only, without directory entries.
  const inventory = [];
  function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      requireThat(!entry.isSymbolicLink(), 'RUNTIME_LINK_REJECTED');
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else { requireThat(entry.isFile(), 'RUNTIME_ENTRY_INVALID'); inventory.push(path.relative(runtime, file).replaceAll('\\', '/')); }
    }
  }
  visit(runtime);
  requireThat(inventory.every(file => !/[\r\n]/.test(file) && !file.startsWith('-')), 'RUNTIME_NAME_INVALID');
  const list = path.join(folder, 'files.txt');
  fs.writeFileSync(list, inventory.join('\n') + '\n');
  command('tar.exe', ['-czf', archive, '-C', runtime, '-T', list], runtime);
  command(process.execPath, [path.join(server, 'scripts/verify-package.mjs'), archive, job.projectId, 'next-standalone-v1']);
  const item = { project: job.projectId, revision: job.revision, release, kind: 'next-standalone-v1',
    archive: `${job.projectId}.tgz`, sha256: sha256(archive), buildId: fs.readFileSync(path.join(runtime, '.next/BUILD_ID'), 'utf8').trim(), previousRegistryHash: registryHash };
  onProgress('backing_up');
  let database = null;
  if (mapping[job.projectId]) {
    const config = validateConfig(read(path.join(configRoot, 'database-backup.json')));
    database = await backup(config, mapping[job.projectId], { trigger: 'deployment', releaseId: release });
    requireThat(database.state === 'success', database.state === 'waiting' ? 'DB_BACKUP_BUSY' : 'DATABASE_BACKUP_FAILED');
  }
  let source;
  if (job.projectId === 'forest-deploy-web' && project.directory === 'projects/forest-deploy-web') {
    requireThat(!fs.existsSync(path.join(server, project.directory)), 'INITIAL_RUNTIME_ALREADY_EXISTS');
    source = { project: job.projectId, release, directory: project.directory, registryHash, initialInstall: true,
      sha256: item.sha256, bytes: fs.statSync(archive).size,
      operatingBackup: copyToOperatingBackup(archive, job.projectId, release, item.sha256) };
  } else source = backupOperatingFiles({ projectId: job.projectId, release, directory: project.directory, registryHash });
  item.previousBackup = source;
  item.operatingProof = { version: 1, release, createdAt: new Date().toISOString(), source, database };
  verifyOperatingProof(item, project, sha256(registryFile));
  fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify([item]), { flag: 'wx' });
  return item;
}

export function executeRelease(action, release, log) {
  requireThat(['Stage', 'Activate', 'Rollback'].includes(action) && validRelease(release), 'RELEASE_ACTION_INVALID');
  try {
    command('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
      path.join(server, 'scripts/deploy-release.ps1'), '-Action', action, '-Release', release], server, log);
  } catch {
    const stateFile = path.join(server, 'state', `release-${release}.json`);
    const state = fs.existsSync(stateFile) ? read(stateFile).status : null;
    throw Error(state === 'rolled-back' ? 'ACTIVATION_FAILED_RESTORED' : state === 'recovery-failed' ? 'RECOVERY_REQUIRES_OPERATOR' : 'RELEASE_COMMAND_FAILED');
  }
  const status = read(path.join(server, 'state', `release-${release}.json`)).status;
  requireThat(status === ({ Stage: 'ready', Activate: 'active', Rollback: 'rolled-back' })[action], 'RELEASE_STATE_UNEXPECTED');
  return status;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireThat(process.argv[2] === 'verify' && validRelease(process.argv[3]) && process.argv.length === 4, 'ARGUMENT_INVALID');
    const release = process.argv[3], registryFile = path.join(server, 'config/projects.json');
    const registry = read(registryFile), items = read(path.join(server, 'packages', release, 'manifest.json'));
    requireThat(Array.isArray(items) && items.length === 1 && items[0].release === release, 'OPERATING_MANIFEST_INVALID');
    verifyOperatingProof(items[0], registry.find(project => project.id === items[0].project), sha256(registryFile));
    console.log('OPERATING_BACKUPS_VERIFIED');
  } catch (error) { console.log(/^[A-Z_]+$/.test(error.message) ? error.message : 'OPERATING_PROOF_FAILED'); process.exitCode = 1; }
}
