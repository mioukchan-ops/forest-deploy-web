// Send an approved operating-PC build to the fixed development receiver.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { sha256 } from './file-backup.mjs';

const ssh = 'C:/Program Files/OpenSSH/ssh.exe';
const scp = 'C:/Program Files/OpenSSH/scp.exe';
const host = 'forest-development-history';
const remoteNode = 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const receiver = 'D:/ForestDeploy/deployed/tools/development-receiver.mjs';
const incoming = 'D:/ForestDeploy/deployed/incoming';
const approved = new Set(['vastForest', 'vastForest-erp', 'dongMng-web', 'edu-ai-admin-web',
  'edu-ai-student-web', 'edu-ai-academy-web', 'edu-ai-parent-web']);
const publicNames = new Set(['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'FOREST_ENVIRONMENT',
  'FOREST_EXPECTED_SUPABASE_URL', 'ADMIN_APP_URL', 'STUDENT_APP_URL', 'ACADEMY_APP_URL',
  'PARENT_APP_URL', 'APP_ORIGIN']);
const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const receiverCodes = new Set(['DEV_PROJECT_UNSUPPORTED', 'DEV_HOST_REQUIRED', 'DEV_DATABASE_NOT_READY',
  'DEV_PROFILE_REQUIRED', 'DEV_HEALTH_FAILED', 'DEV_RELEASE_INVALID', 'DEV_ARCHIVE_INVALID',
  'DEV_ARCHIVE_PATH_REJECTED', 'DEV_ARCHIVE_LINK_REJECTED', 'DEV_RECEIVER_FAILED',
  'DEV_RECOVERY_REQUIRES_OPERATOR', 'DEV_ARCHIVE_HASH_MISMATCH', 'DEV_BUILD_ID_MISMATCH',
  'DEV_MANIFEST_INVALID', 'DEV_RELEASE_EXISTS', 'DEV_CURRENT_INVALID', 'DEV_PREVIOUS_INVALID',
  'DEV_PORT_STILL_OWNED', 'DEV_COMMAND_FAILED', 'DEV_TASK_ACTION_INVALID',
  'DEV_SOURCE_BACKUP_INVALID', 'DEV_SOURCE_BACKUP_EXISTS']);
function requireThat(value, code) { if (!value) throw Error(code); }
export function safeReceiverFailure(stdout) {
  try {
    const result = JSON.parse(stdout);
    return result?.status === 'failed' && receiverCodes.has(result.code) ? result.code : null;
  } catch { return null; }
}
function command(exe, args, cwd) {
  const result = spawnSync(exe, args, { cwd, windowsHide: true, timeout: 20 * 60_000,
    encoding: 'utf8', maxBuffer: 128 * 1024 });
  if (result.error || result.status !== 0) throw Error(safeReceiverFailure(result.stdout) ?? 'DEVELOPMENT_TRANSFER_FAILED');
  return result.stdout.trim();
}
function remoteArgs(action, projectId, release) {
  requireThat(approved.has(projectId) && (action === 'public-env' || action === 'activate') &&
    (release === undefined || jobIdPattern.test(release)), 'DEVELOPMENT_TARGET_INVALID');
  return ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10',
    host, remoteNode, receiver, action, projectId, ...(release ? [release] : [])];
}
function parseRemote(stdout, code) {
  try { return JSON.parse(stdout); }
  catch { throw Error(code); }
}
export function publicEnvDigest(publicEnv) {
  return createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(publicEnv)
    .sort(([a], [b]) => a.localeCompare(b))))).digest('hex');
}
export function validateDevelopmentPublicEnv(raw, projectId) {
  requireThat(approved.has(projectId) && raw?.projectId === projectId &&
    raw.publicEnv && typeof raw.publicEnv === 'object' && !Array.isArray(raw.publicEnv) &&
    Object.entries(raw.publicEnv).every(([key, value]) => publicNames.has(key) && typeof value === 'string' &&
      value.length <= 4096 && !/[\r\n\0]/.test(value)) &&
    /^[a-f0-9]{64}$/i.test(raw.digest ?? '') && raw.digest.toLowerCase() === publicEnvDigest(raw.publicEnv),
  'DEVELOPMENT_PUBLIC_ENV_INVALID');
  return { publicEnv: raw.publicEnv, digest: raw.digest.toLowerCase() };
}
export function fetchDevelopmentPublicEnv(projectId, { run = command } = {}) {
  requireThat(approved.has(projectId), 'DEVELOPMENT_TARGET_INVALID');
  let stdout;
  try { stdout = run(ssh, remoteArgs('public-env', projectId)); }
  catch (error) { throw Error(receiverCodes.has(error?.message) ? error.message : 'DEVELOPMENT_ENV_UNAVAILABLE'); }
  return validateDevelopmentPublicEnv(parseRemote(stdout, 'DEVELOPMENT_ENV_UNAVAILABLE'), projectId);
}
export function reuseVerifiedDevelopmentBuild(job, previous, publicEnvHash, runtime, {
  buildsRoot = 'D:/ForestFiles/ForestDeploy/builds', run = command,
} = {}) {
  if (!previous || !jobIdPattern.test(job?.retryOf ?? '') || previous.id !== job.retryOf ||
    previous.status !== 'failed' || !['DEV_HEALTH_FAILED', 'DEV_PORT_STILL_OWNED'].includes(previous.reasonCode) ||
    previous.projectId !== job.projectId || previous.target !== 'dev' || job.target !== 'dev' ||
    previous.revision !== job.revision || previous.source !== job.source) return null;
  requireThat(approved.has(job.projectId) && jobIdPattern.test(job.id ?? '') && /^[a-f0-9]{64}$/i.test(publicEnvHash ?? ''),
    'DEVELOPMENT_REUSE_INVALID');
  const oldRoot = path.resolve(buildsRoot, previous.id);
  const oldRuntime = path.resolve(oldRoot, 'runtime');
  requireThat(previous.buildPath === oldRuntime && previous.release === previous.id &&
    path.resolve(runtime) === path.resolve(buildsRoot, job.id, 'runtime') &&
    /^[A-Za-z0-9_-]{1,128}$/.test(previous.buildId ?? ''), 'DEVELOPMENT_REUSE_INVALID');
  const oldPackage = path.join(oldRoot, 'development-release');
  const archive = path.join(oldPackage, `${previous.id}.tgz`);
  const manifestFile = path.join(oldPackage, `${previous.id}.json`);
  for (const file of [archive, manifestFile]) {
    try {
      requireThat(fs.lstatSync(file).isFile() && !fs.lstatSync(file).isSymbolicLink() &&
        fs.realpathSync.native(file).toLowerCase() === path.resolve(file).toLowerCase(), 'DEVELOPMENT_REUSE_INVALID');
    } catch { throw Error('DEVELOPMENT_REUSE_INVALID'); }
  }
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); }
  catch { throw Error('DEVELOPMENT_REUSE_INVALID'); }
  if (manifest.publicEnvDigest !== publicEnvHash.toLowerCase()) return null;
  requireThat(manifest.projectId === job.projectId && manifest.revision === job.revision &&
    manifest.buildId === previous.buildId && /^[a-f0-9]{64}$/i.test(manifest.sha256 ?? '') &&
    sha256(archive) === manifest.sha256.toLowerCase(), 'DEVELOPMENT_REUSE_INVALID');
  try { run(process.execPath, ['C:/ForestServer/scripts/verify-package.mjs', archive, job.projectId, 'next-standalone-v1']); }
  catch { throw Error('DEVELOPMENT_REUSE_INVALID'); }
  fs.mkdirSync(runtime);
  try { run('tar.exe', ['-xzf', archive, '-C', runtime]); }
  catch { throw Error('DEVELOPMENT_REUSE_INVALID'); }
  try { requireThat(fs.readFileSync(path.join(runtime, '.next', 'BUILD_ID'), 'utf8').trim() === previous.buildId,
    'DEVELOPMENT_REUSE_INVALID'); }
  catch { throw Error('DEVELOPMENT_REUSE_INVALID'); }
  return { buildId: previous.buildId };
}
function archiveRuntime(runtime, archive, projectId, run) {
  const files = [];
  function visit(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      requireThat(!entry.isSymbolicLink(), 'RUNTIME_LINK_REJECTED');
      const current = path.join(folder, entry.name);
      if (entry.isDirectory()) visit(current);
      else { requireThat(entry.isFile(), 'RUNTIME_ENTRY_INVALID'); files.push(path.relative(runtime, current).replaceAll('\\', '/')); }
    }
  }
  visit(runtime);
  requireThat(files.length > 0 && files.every(file => !/[\r\n]/.test(file) && !file.startsWith('-')), 'RUNTIME_NAME_INVALID');
  const list = path.join(path.dirname(archive), 'files.txt');
  fs.writeFileSync(list, files.join('\n') + '\n', { flag: 'wx' });
  run('tar.exe', ['-czf', archive, '-C', runtime, '-T', list], runtime);
  run(process.execPath, ['C:/ForestServer/scripts/verify-package.mjs', archive, projectId, 'next-standalone-v1']);
}
export function prepareDevelopmentRelease(job, runtime, buildId, publicEnvHash, {
  buildsRoot = 'D:/ForestFiles/ForestDeploy/builds', run = command, packageRuntime = archiveRuntime,
  onProgress = () => {},
} = {}) {
  requireThat(approved.has(job?.projectId) && job.target === 'dev' && jobIdPattern.test(job.id ?? '') &&
    /^[a-f0-9]{40}$/i.test(job.revision ?? '') && /^[a-f0-9]{64}$/i.test(publicEnvHash ?? '') &&
    job.backupSelection && typeof job.backupSelection.source === 'boolean' && job.backupSelection.database === false &&
    typeof buildId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(buildId), 'DEVELOPMENT_INPUT_INVALID');
  requireThat(path.resolve(runtime) === path.resolve(buildsRoot, job.id, 'runtime') && fs.statSync(runtime).isDirectory(), 'BUILD_OUTPUT_INVALID');
  const local = path.join(buildsRoot, job.id, 'development-release');
  fs.mkdirSync(local, { recursive: false });
  const archive = path.join(local, `${job.id}.tgz`);
  packageRuntime(runtime, archive, job.projectId, run);
  requireThat(fs.statSync(archive).isFile() && fs.statSync(archive).size > 0, 'DEVELOPMENT_PACKAGE_INVALID');
  const manifest = { projectId: job.projectId, revision: job.revision, buildId,
    sha256: sha256(archive), publicEnvDigest: publicEnvHash.toLowerCase(),
    backupSelection: { source: job.backupSelection.source, database: false } };
  const manifestFile = path.join(local, `${job.id}.json`);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest), { flag: 'wx' });
  onProgress('staging');
  const options = ['-B', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10'];
  try {
    run(scp, [...options, archive, `${host}:${incoming}/${job.id}.tgz`], local);
    run(scp, [...options, manifestFile, `${host}:${incoming}/${job.id}.json`], local);
  } catch { throw Error('DEVELOPMENT_TRANSFER_FAILED'); }
  onProgress('activating');
  let result;
  try { result = parseRemote(run(ssh, remoteArgs('activate', job.projectId, job.id), local), 'DEVELOPMENT_ACTIVATION_FAILED'); }
  catch (error) { throw Error(receiverCodes.has(error?.message) ? error.message : 'DEVELOPMENT_ACTIVATION_FAILED'); }
  requireThat(result?.status === 'deployed' && result.projectId === job.projectId && result.release === job.id,
    'DEVELOPMENT_ACTIVATION_FAILED');
  return { release: job.id, manifest };
}
