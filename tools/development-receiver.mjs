#!/usr/bin/env node
// Development-PC receiver. Never touches source workspaces or production services.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = 'D:/ForestDeploy/deployed';
const backupRoot = 'D:/개발 백업';
const nodeExe = 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const selector = 'D:/ForestDeploy/environments/select-environment.mjs';
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const shaPattern = /^[a-f0-9]{64}$/i;
const projects = Object.freeze({
  vastForest: { profile: 'vastForest', port: 4700, origin: 'https://dev-vast.vast-forest.com' },
  'vastForest-erp': { profile: 'vastForest_ERP', port: 4710, origin: 'https://dev-erp.vast-forest.com' },
  'dongMng-web': { profile: 'dongMng', port: 4720, origin: 'https://dev-dong.vast-forest.com' },
  'edu-ai-admin-web': { profile: 'edu_ai', port: 4730, origin: 'https://dev-edu-admin.vast-forest.com' },
  'edu-ai-student-web': { profile: 'edu_ai', port: 4731, origin: 'https://dev-edu-student.vast-forest.com' },
  'edu-ai-academy-web': { profile: 'edu_ai', port: 4732, origin: 'https://dev-edu-academy.vast-forest.com' },
  'edu-ai-parent-web': { profile: 'edu_ai', port: 4733, origin: 'https://dev-edu-parent.vast-forest.com' },
});
const publicNames = new Set([
  'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'ADMIN_APP_URL',
  'STUDENT_APP_URL', 'ACADEMY_APP_URL', 'PARENT_APP_URL', 'APP_ORIGIN',
  'FOREST_ENVIRONMENT', 'FOREST_EXPECTED_SUPABASE_URL',
]);

function demand(ok, code) { if (!ok) throw Error(code); }
function project(id) { demand(Object.hasOwn(projects, id), 'DEV_PROJECT_UNSUPPORTED'); return projects[id]; }
function own(file, base = root) {
  const resolved = path.resolve(file);
  const relative = path.relative(path.resolve(base), resolved);
  demand(relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative), 'PATH_OUTSIDE_DEV_ROOT');
  let current = path.parse(resolved).root;
  for (const part of resolved.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (fs.existsSync(current)) demand(!fs.lstatSync(current).isSymbolicLink(), 'DEV_REPARSE_REJECTED');
  }
  return resolved;
}
async function sha(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
export function digestPublicEnv(value) {
  demand(value && typeof value === 'object' && !Array.isArray(value), 'PUBLIC_ENV_INVALID');
  for (const [name, text] of Object.entries(value))
    demand(publicNames.has(name) && typeof text === 'string' && !/[\r\n\0]/.test(text), 'PUBLIC_ENV_INVALID');
  return createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))))).digest('hex');
}
export function publicEnvironment(id, selected) {
  const spec = project(id);
  demand(selected?.FOREST_ENVIRONMENT === 'development', 'DEV_PROFILE_REQUIRED');
  const result = {};
  for (const name of publicNames) if (typeof selected[name] === 'string' && selected[name]) {
    result[name] = selected[name];
  }
  if (id === 'dongMng-web') {
    demand(typeof selected.SUPABASE_URL === 'string' && selected.SUPABASE_URL &&
      typeof selected.SUPABASE_ANON_KEY === 'string' && selected.SUPABASE_ANON_KEY &&
      !selected.SUPABASE_ANON_KEY.startsWith('sb_secret_'), 'DEV_PROFILE_REQUIRED');
    result.NEXT_PUBLIC_SUPABASE_URL = selected.SUPABASE_URL;
    result.NEXT_PUBLIC_SUPABASE_ANON_KEY = selected.SUPABASE_ANON_KEY;
  }
  result.APP_ORIGIN = spec.origin;
  if (spec.profile === 'edu_ai') {
    for (const [name, role] of Object.entries({ ADMIN_APP_URL: 'admin', STUDENT_APP_URL: 'student', ACADEMY_APP_URL: 'academy', PARENT_APP_URL: 'parent' }))
      result[name] = projects[`edu-ai-${role}-web`].origin;
  }
  return { projectId: id, publicEnv: result, digest: digestPublicEnv(result) };
}
async function selectedProfile(id) {
  const spec = project(id);
  const { loadConfiguration } = await import(pathToFileURL(selector).href);
  return loadConfiguration({ environment: 'development', project: spec.profile });
}
async function assertDatabaseReady(selected) {
  const value = selected.SUPABASE_URL || selected.NEXT_PUBLIC_SUPABASE_URL;
  const url = new URL(value);
  demand(url.protocol === 'http:' && url.hostname === '127.0.0.1' &&
    Number.isInteger(Number(url.port)) && await portOpen(Number(url.port)), 'DEV_DATABASE_NOT_READY');
}
export function validateManifest(value, id, release, digest) {
  demand(value && typeof value === 'object' && !Array.isArray(value), 'DEV_MANIFEST_INVALID');
  demand(value.projectId === id && value.publicEnvDigest === digest &&
    typeof value.revision === 'string' && /^[a-f0-9]{40}$/i.test(value.revision) &&
    typeof value.buildId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value.buildId) &&
    typeof value.sha256 === 'string' && shaPattern.test(value.sha256) &&
    value.backupSelection && typeof value.backupSelection === 'object' && !Array.isArray(value.backupSelection) &&
    Object.keys(value.backupSelection).sort().join(',') === 'database,source' &&
    typeof value.backupSelection.source === 'boolean' && value.backupSelection.database === false, 'DEV_MANIFEST_INVALID');
  demand(idPattern.test(release), 'DEV_RELEASE_INVALID');
  return value;
}
export function validateArchiveEntries(names, verbose, { allowEnvExample = false } = {}) {
  demand(names.length > 0 && names.length === verbose.length, 'DEV_ARCHIVE_INVALID');
  for (let index = 0; index < names.length; index++) {
    const name = names[index].replace(/\\/g, '/');
    if ((name === '.' || name === './') && verbose[index]?.[0] === 'd') continue;
    const parts = name.split('/').filter(part => part && part !== '.');
    demand(name && !name.startsWith('/') && parts.length && !name.includes(':') &&
      !parts.includes('..') && !parts.some(part => (/^\.env(?:\.|$)/i.test(part) && !(allowEnvExample && part.toLowerCase() === '.env.example')) ||
        /[. ]$/.test(part) || /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i.test(part)) &&
      !name.includes('\0') && !/[\r\n]/.test(name), 'DEV_ARCHIVE_PATH_REJECTED');
    demand(['-', 'd'].includes(verbose[index]?.[0]), 'DEV_ARCHIVE_LINK_REJECTED');
  }
}
function command(exe, args, options = {}) {
  const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 60_000, maxBuffer: 8 * 1024 * 1024, ...options });
  demand(!result.error && result.status === 0, 'DEV_COMMAND_FAILED');
  return result.stdout.trim();
}
export function checkedArchive(archive, options = {}) {
  const names = command('tar.exe', ['-tzf', archive], { timeout: 5 * 60_000 }).split(/\r?\n/).filter(Boolean);
  const verbose = command('tar.exe', ['-tvzf', archive], { timeout: 5 * 60_000 }).split(/\r?\n/).filter(Boolean);
  validateArchiveEntries(names, verbose, options);
  return { names, verbose };
}
function atomicJson(file, value) {
  const temporary = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(value));
  fs.renameSync(temporary, file);
}
function taskName(id) { return 'Forest-DevRuntime-' + id; }
function task(action, id) {
  const name = taskName(id);
  const script = `$t=Get-ScheduledTask -TaskName '${name}' -ErrorAction Stop;
if($t.Actions.Count -ne 1 -or $t.Actions[0].Execute -ine '${nodeExe.replaceAll('/', '\\')}' -or
  $t.Actions[0].Arguments -ine 'D:\\ForestDeploy\\deployed\\tools\\development-receiver.mjs serve ${id}' -or
  $t.Actions[0].WorkingDirectory -ine 'D:\\ForestDeploy\\deployed'){throw 'DEV_TASK_ACTION_INVALID'}
${action === 'verify' ? '' : action === 'stop' ? `Stop-ScheduledTask -TaskName '${name}' -ErrorAction Stop` : `Start-ScheduledTask -TaskName '${name}' -ErrorAction Stop`}`;
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  command('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded]);
}
function portOpen(port) {
  return new Promise(resolve => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.setTimeout(500);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => { socket.destroy(); resolve(false); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
  });
}
export async function awaitStopped(port, { isOpen = portOpen, now = Date.now,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  // Windows 작업 종료 뒤 자식 서버의 포트 해제를 최대 60초 확인한다.
  const deadline = now() + 60_000;
  while (now() < deadline) {
    if (!await isOpen(port)) return;
    await sleep(Math.max(0, Math.min(250, deadline - now())));
  }
  throw Error('DEV_PORT_STILL_OWNED');
}
export async function health(port, timeoutMs = 10 * 60_000) {
  // Windows ACL checks and cold module reads can exceed two minutes under memory pressure.
  // Keep a bounded wait and require an actual HTTP response before activating a release.
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual', signal: AbortSignal.timeout(Math.max(1, Math.min(30_000, deadline - Date.now()))) });
      await response.body?.cancel();
      if (response.status >= 200 && response.status < 400) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw Error('DEV_HEALTH_FAILED');
}
function pointer(id) { return own(path.join(root, 'current', id + '.json')); }
function runtime(id, release) { return own(path.join(root, 'releases', id, release)); }
function backupParts(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(part => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, clock: `${parts.hour}${parts.minute}${parts.second}` };
}
function backupFolder(id, day, name, storeRoot = backupRoot) { return own(path.join(storeRoot, id, '소스', day, name), storeRoot); }
function checkedBackupMetadata(id, day, name, storeRoot = backupRoot) {
  if (!Object.hasOwn(projects, id) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{6}-[0-9a-f-]{36}$/i.test(name)) return null;
  const folder = backupFolder(id, day, name, storeRoot);
  const archive = own(path.join(folder, 'source.tgz'), storeRoot);
  const metadata = own(path.join(folder, 'metadata.json'), storeRoot);
  try {
    if (fs.readdirSync(folder).sort().join(',') !== 'metadata.json,source.tgz') return null;
    const value = JSON.parse(fs.readFileSync(metadata, 'utf8'));
    if (value.projectId !== id || value.date !== day || !idPattern.test(value.release) || !idPattern.test(value.backupJobId) ||
      ![undefined, 'deployed-runtime', 'original-source'].includes(value.archiveKind) ||
      (value.archiveKind === 'original-source' && value.release !== value.backupJobId) ||
      name !== `${backupParts(new Date(value.createdAt)).clock}-${value.backupJobId}` ||
      day !== backupParts(new Date(value.createdAt)).day ||
      !Number.isFinite(Date.parse(value.createdAt)) || !Number.isSafeInteger(value.bytes) || value.bytes <= 0 ||
      !shaPattern.test(value.sha256) || !fs.statSync(archive).isFile() || fs.statSync(archive).size !== value.bytes) return null;
    return { folder, archive, metadata, value };
  } catch { return null; }
}
export async function listSourceBackups({ prune = false, now = new Date(), storeRoot = backupRoot } = {}) {
  const backups = [];
  for (const id of Object.keys(projects)) {
    const archives = [], projectRoot = own(path.join(storeRoot, id, '소스'), storeRoot);
    if (fs.existsSync(projectRoot)) for (const day of fs.readdirSync(projectRoot)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      const dayRoot = own(path.join(projectRoot, day), storeRoot);
      if (!fs.statSync(dayRoot).isDirectory()) continue;
      for (const name of fs.readdirSync(dayRoot)) {
        const item = checkedBackupMetadata(id, day, name, storeRoot);
        if (!item) continue;
        if (prune && Date.parse(item.value.createdAt) < now.getTime() - 7 * 24 * 60 * 60 * 1000) {
          if (await sha(item.archive) !== item.value.sha256.toLowerCase()) continue;
          // Only the checked two-file folder can be removed; never delete a project or day directory.
          fs.unlinkSync(item.archive); fs.unlinkSync(item.metadata); fs.rmdirSync(item.folder);
          continue;
        }
        archives.push({ backupId: item.value.backupJobId, release: item.value.release,
          archiveKind: item.value.archiveKind ?? 'deployed-runtime', date: day, bytes: item.value.bytes,
          sha256: item.value.sha256, createdAt: item.value.createdAt });
      }
    }
    backups.push({ projectId: id, archives: archives.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100) });
  }
  return { status: 'ok', backups };
}
export async function backupCurrentRelease(id, prior, jobId, { sourceRoot = root, storeRoot = backupRoot, run = command, now = new Date() } = {}) {
  project(id);
  demand(idPattern.test(jobId) && prior?.projectId === id && idPattern.test(prior.release) &&
    /^[A-Za-z0-9_-]{1,128}$/.test(prior.buildId ?? ''), 'DEV_PREVIOUS_INVALID');
  const previousRuntime = own(path.join(sourceRoot, 'releases', id, prior.release), sourceRoot);
  demand(fs.readFileSync(path.join(previousRuntime, '.next', 'BUILD_ID'), 'utf8').trim() === prior.buildId,
    'DEV_PREVIOUS_INVALID');
  const { day, clock } = backupParts(now);
  const folder = backupFolder(id, day, `${clock}-${jobId}`, storeRoot);
  demand(!fs.existsSync(folder), 'DEV_SOURCE_BACKUP_EXISTS');
  fs.mkdirSync(folder, { recursive: true });
  const archive = own(path.join(folder, 'source.tgz'), storeRoot);
  try {
    run('tar.exe', ['-czf', archive, '-C', previousRuntime, '.'], { timeout: 5 * 60_000 });
    checkedArchive(archive);
    const bytes = fs.statSync(archive).size;
    demand(bytes > 0, 'DEV_SOURCE_BACKUP_INVALID');
    const metadata = { projectId: id, release: prior.release, archiveKind: 'deployed-runtime', backupJobId: jobId, date: day,
      createdAt: now.toISOString(), bytes, sha256: await sha(archive) };
    atomicJson(own(path.join(folder, 'metadata.json'), storeRoot), metadata);
    return metadata;
  } catch (error) {
    // A failed attempt has no verified record and must not leave a misleading archive.
    for (const name of ['source.tgz', 'metadata.json', `metadata.json.${process.pid}.tmp`]) {
      const file = own(path.join(folder, name), storeRoot);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(folder);
    throw error;
  }
}
const excludedDirectories = new Set(['.git', '.svn', 'node_modules', '.next', 'build', 'dist', 'out', 'coverage',
  '.cache', '.turbo', '.parcel-cache', '.dart_tool', '.vercel', '.nuxt', '.angular', '.aws', '.ssh', '.secrets',
  '.test-build', 'artifacts', '.local', 'playwright-report', 'test-results']);
function originalSourceRoot(id) { project(id); return `\\\\192.168.0.2\\ForestSource-${id}`; }
function sourceShare(id) {
  const name = `ForestSource-${id}`;
  const script = `$s=Get-SmbShare -Name '${name}' -ErrorAction Stop; if(@($s).Count -ne 1){throw 'DEV_SOURCE_SHARE_INVALID'}; @{Name=$s.Name;Path=$s.Path}|ConvertTo-Json -Compress`;
  return JSON.parse(command('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]));
}
export function localOriginalSourceRoot(id, lookup = sourceShare) {
  project(id);
  const share = lookup(id), expected = `ForestSource-${id}`;
  demand(share?.Name === expected && typeof share.Path === 'string' &&
    /^D:[\\/]/i.test(share.Path) && !share.Path.split(/[\\/]/).some(part => part === '.' || part === '..'), 'DEV_SOURCE_SHARE_INVALID');
  return own(share.Path, 'D:/');
}
function includeSource(name, directory, parent = '') {
  const lower = name.toLowerCase();
  if (directory) return !excludedDirectories.has(lower) && !lower.startsWith('.next-') &&
    !(parent === 'supabase' && (lower === '.temp' || lower === '.branches'));
  if (lower === '.env.example') return true;
  return !(/^(?:next-env\.d\.ts|.*\.tsbuildinfo|.*\.log)$/.test(lower) ||
    /^\.env(?:\.|$)/.test(lower) || /^(?:\.npmrc|\.netrc|\.pgpass|id_rsa|id_ed25519)$/.test(lower) ||
    /^(?:credential|credentials|secret|secrets|service-account|service-account-key|serviceaccount|serviceaccountkey|token|tokens)\.(?:json|ya?ml|toml|ini|txt)$/.test(lower) ||
    /^firebase-adminsdk.*\.json$/.test(lower) || /\.local\.(?:json|ya?ml|toml|ini)$/.test(lower) ||
    /\.(?:pem|key|p12|pfx|kdbx)$/i.test(lower));
}
function sourceReady(id, rootFor = originalSourceRoot) {
  const source = rootFor(id);
  try {
    const stat = fs.lstatSync(source), pkg = fs.lstatSync(path.join(source, 'package.json'));
    demand(stat.isDirectory() && !stat.isSymbolicLink() && pkg.isFile() && !pkg.isSymbolicLink(), 'DEV_SOURCE_INVALID');
    return source;
  } catch (error) { throw Error(error?.message === 'DEV_SOURCE_INVALID' ? 'DEV_SOURCE_INVALID' : 'DEV_SOURCE_UNAVAILABLE'); }
}
async function sourceManifest(directory) {
  const entries = [];
  async function walk(current, relative = '') {
    for (const name of fs.readdirSync(current).sort()) {
      const file = path.join(current, name), stat = fs.lstatSync(file);
      if (!includeSource(name, stat.isDirectory(), relative)) continue;
      demand(!stat.isSymbolicLink() && (stat.isFile() || stat.isDirectory()), 'DEV_SOURCE_SPECIAL_ENTRY');
      const item = relative ? `${relative}/${name}` : name;
      if (stat.isDirectory()) await walk(file, item);
      else {
        const digest = await sha(file), after = fs.lstatSync(file);
        demand(after.isFile() && after.size === stat.size && after.mtimeMs === stat.mtimeMs, 'DEV_SOURCE_CHANGED');
        entries.push({ name: item, bytes: stat.size, sha256: digest, modifiedAt: stat.mtimeMs });
        demand(entries.length <= 100000, 'DEV_SOURCE_TOO_LARGE');
      }
    }
  }
  await walk(directory);
  entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  demand(entries.some(item => item.name === 'package.json') &&
    entries.reduce((sum, item) => sum + item.bytes, 0) <= 2 * 1024 ** 3, 'DEV_SOURCE_TOO_LARGE');
  return entries;
}
const sourceContent = rows => JSON.stringify(rows.map(({ name, bytes, sha256 }) => ({ name, bytes, sha256 })));
export async function manualSourceBackup(id, jobId, { sourceRoot, storeRoot = backupRoot, snapshotRoot = path.join(root, 'source-snapshots'),
  acquire, rootFor = localOriginalSourceRoot, run = command, now = new Date(), minFreeBytes = 1024 ** 3 } = {}) {
  const spec = project(id);
  demand(idPattern.test(jobId), 'DEV_BACKUP_JOB_INVALID');
  const lock = await (acquire ?? (() => developmentLock(spec.profile)))();
  let folder, snapshot, createdFolder = false, createdSnapshot = false;
  try {
    const source = sourceRoot ?? sourceReady(id, rootFor);
    demand(fs.lstatSync(source).isDirectory() && !fs.lstatSync(source).isSymbolicLink(), 'DEV_SOURCE_INVALID');
    const before = await sourceManifest(source);
    const { day, clock } = backupParts(now);
    folder = backupFolder(id, day, `${clock}-${jobId}`, storeRoot);
    demand(!fs.existsSync(folder), 'DEV_SOURCE_BACKUP_EXISTS');
    fs.mkdirSync(path.dirname(folder), { recursive: true });
    fs.mkdirSync(folder);
    createdFolder = true;
    fs.mkdirSync(snapshotRoot, { recursive: true });
    snapshot = own(path.join(snapshotRoot, jobId), snapshotRoot);
    demand(!fs.existsSync(snapshot), 'DEV_SOURCE_SNAPSHOT_EXISTS');
    fs.mkdirSync(snapshot);
    createdSnapshot = true;
    const available = fs.statfsSync(snapshotRoot);
    demand(available.bavail * available.bsize >= 2 * before.reduce((sum, item) => sum + item.bytes, 0) + minFreeBytes,
      'DEV_SOURCE_DISK_INSUFFICIENT');
    fs.cpSync(source, snapshot, { recursive: true, filter: file => {
      if (path.resolve(file) === path.resolve(source)) return true;
      const stat = fs.lstatSync(file), name = path.basename(file);
      if (!includeSource(name, stat.isDirectory(), path.relative(source, path.dirname(file)).replaceAll('\\', '/'))) return false;
      demand(!stat.isSymbolicLink() && (stat.isFile() || stat.isDirectory()), 'DEV_SOURCE_SPECIAL_ENTRY');
      return true;
    } });
    const copied = await sourceManifest(snapshot), after = await sourceManifest(source);
    demand(sourceContent(before) === sourceContent(copied) && JSON.stringify(before) === JSON.stringify(after), 'DEV_SOURCE_CHANGED');
    const archive = own(path.join(folder, 'source.tgz'), storeRoot);
    run('tar.exe', ['-czf', archive, '-C', snapshot, '.'], { timeout: 10 * 60_000 });
    const { names, verbose } = checkedArchive(archive, { allowEnvExample: true });
    const archivedFiles = names.filter((_, index) => verbose[index]?.[0] === '-').map(name => name.replace(/^\.\//, '')).sort();
    demand(JSON.stringify(archivedFiles) === JSON.stringify(before.map(item => item.name).sort()), 'DEV_SOURCE_ARCHIVE_INCOMPLETE');
    demand(JSON.stringify(before) === JSON.stringify(await sourceManifest(source)), 'DEV_SOURCE_CHANGED');
    const bytes = fs.statSync(archive).size;
    demand(bytes > 0 && bytes <= 2 * 1024 ** 3, 'DEV_SOURCE_BACKUP_INVALID');
    const metadata = { projectId: id, release: jobId, archiveKind: 'original-source', backupJobId: jobId,
      date: day, createdAt: now.toISOString(), bytes, sha256: await sha(archive),
      sourceFingerprint: createHash('sha256').update(sourceContent(before)).digest('hex') };
    atomicJson(own(path.join(folder, 'metadata.json'), storeRoot), metadata);
    await listSourceBackups({ prune: true, storeRoot });
    return { status: 'ok', projectId: id, release: jobId, sha256: metadata.sha256, bytes };
  } catch (error) {
    if (createdFolder && folder && fs.existsSync(folder)) {
      for (const name of ['source.tgz', 'metadata.json', `metadata.json.${process.pid}.tmp`]) {
        const file = own(path.join(folder, name), storeRoot);
        if (fs.existsSync(file)) fs.unlinkSync(file);
      }
      fs.rmdirSync(folder);
    }
    throw error;
  } finally {
    try { if (createdSnapshot && snapshot && fs.existsSync(snapshot)) { own(snapshot, snapshotRoot); fs.rmSync(snapshot, { recursive: true, force: true }); } }
    finally { lock.release(); }
  }
}
async function developmentLock(profile) {
  demand(os.hostname().toUpperCase() === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
  const { acquireWorkLock } = await import('file:///D:/ForestDeploy/environments/resource-admission.mjs');
  return acquireWorkLock({ environment: 'development', project: profile, mode: 'restore' });
}
export function sourceBackupAvailability({ rootFor = originalSourceRoot } = {}) {
  return { status: 'ok', availability: Object.keys(projects).map(projectId => {
    try { sourceReady(projectId, rootFor);
      return { projectId, available: true };
    } catch (error) { return { projectId, available: false,
      reason: error?.message === 'DEV_SOURCE_INVALID' ? 'DEV_SOURCE_INVALID' : 'DEV_SOURCE_UNAVAILABLE' }; }
  }) };
}
async function activate(id, release) {
  const spec = project(id);
  demand(os.hostname().toUpperCase() === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
  demand(idPattern.test(release), 'DEV_RELEASE_INVALID');
  task('verify', id);
  const incoming = own(path.join(root, 'incoming', release + '.tgz'));
  const manifestFile = own(path.join(root, 'incoming', release + '.json'));
  const selected = await selectedProfile(id);
  await assertDatabaseReady(selected);
  const publicEnv = publicEnvironment(id, selected);
  const manifest = validateManifest(JSON.parse(fs.readFileSync(manifestFile, 'utf8')), id, release, publicEnv.digest);
  demand(fs.statSync(incoming).size > 0 && fs.statSync(incoming).size <= 2 * 1024 ** 3 &&
    await sha(incoming) === manifest.sha256.toLowerCase(), 'DEV_ARCHIVE_HASH_MISMATCH');
  checkedArchive(incoming);
  const destination = runtime(id, release);
  demand(!fs.existsSync(destination), 'DEV_RELEASE_EXISTS');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.mkdirSync(destination);
  command('tar.exe', ['-xzf', incoming, '-C', destination], { timeout: 5 * 60_000 });
  demand(fs.existsSync(path.join(destination, 'server.js')) &&
    fs.readFileSync(path.join(destination, '.next', 'BUILD_ID'), 'utf8').trim() === manifest.buildId, 'DEV_BUILD_ID_MISMATCH');
  const currentFile = pointer(id);
  fs.mkdirSync(path.dirname(currentFile), { recursive: true });
  const prior = fs.existsSync(currentFile) ? JSON.parse(fs.readFileSync(currentFile, 'utf8')) : null;
  if (prior) demand(prior.projectId === id && idPattern.test(prior.release) &&
    fs.existsSync(path.join(runtime(id, prior.release), 'server.js')), 'DEV_PREVIOUS_INVALID');
  const next = { projectId: id, release, revision: manifest.revision, buildId: manifest.buildId };
  if (prior && manifest.backupSelection.source) {
    await backupCurrentRelease(id, prior, release);
    await listSourceBackups({ prune: true });
  }
  try {
    if (prior) task('stop', id);
    await awaitStopped(spec.port);
    atomicJson(currentFile, next);
    task('start', id);
    await health(spec.port);
    demand(fs.readFileSync(path.join(destination, '.next', 'BUILD_ID'), 'utf8').trim() === manifest.buildId, 'DEV_BUILD_ID_MISMATCH');
    if (prior) {
      fs.mkdirSync(own(path.join(root, 'previous')), { recursive: true });
      atomicJson(own(path.join(root, 'previous', id + '.json')), prior);
    }
    return { status: 'deployed', projectId: id, release };
  } catch (error) {
    try {
      task('stop', id);
      await awaitStopped(spec.port);
      if (prior) { atomicJson(currentFile, prior); task('start', id); await health(spec.port); }
      else fs.unlinkSync(currentFile);
    } catch { throw Error('DEV_RECOVERY_REQUIRES_OPERATOR'); }
    throw error;
  }
}
async function serve(id) {
  const spec = project(id);
  demand(os.hostname().toUpperCase() === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
  // An installed task can run at boot before this project has a first release.
  if (!fs.existsSync(pointer(id))) return;
  const current = JSON.parse(fs.readFileSync(pointer(id), 'utf8'));
  demand(current.projectId === id && idPattern.test(current.release), 'DEV_CURRENT_INVALID');
  const directory = runtime(id, current.release);
  demand(fs.readFileSync(path.join(directory, '.next', 'BUILD_ID'), 'utf8').trim() === current.buildId, 'DEV_BUILD_ID_MISMATCH');
  const selected = await selectedProfile(id);
  await assertDatabaseReady(selected);
  demand(selected.FOREST_ENVIRONMENT === 'development', 'DEV_PROFILE_REQUIRED');
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMFILES|PROGRAMDATA|HOMEDRIVE|HOMEPATH|COMPUTERNAME)$/i.test(name)));
  Object.assign(env, selected, publicEnvironment(id, selected).publicEnv,
    // 운영 PC의 터널과 로컬 상태 검사 모두 접근한다. 설치기의 방화벽은 운영 PC만 허용한다.
    { NODE_ENV: 'production', HOSTNAME: '0.0.0.0', PORT: String(spec.port), FOREST_ENVIRONMENT: 'development' });
  const logs = own(path.join(root, 'logs'));
  fs.mkdirSync(logs, { recursive: true });
  const out = fs.openSync(own(path.join(logs, id + '.stdout.log')), 'a');
  const err = fs.openSync(own(path.join(logs, id + '.error.log')), 'a');
  const child = spawn(nodeExe, ['server.js'], { cwd: directory, env, stdio: ['ignore', out, err], windowsHide: true });
  process.on('SIGTERM', () => child.kill());
  process.on('SIGINT', () => child.kill());
  try {
    await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', code => { process.exitCode = code ?? 1; resolve(); }); });
  } finally { fs.closeSync(out); fs.closeSync(err); }
}
export async function main(args = process.argv.slice(2)) {
  const [action, id, release] = args;
  if (action === 'source-backups' && args.length === 1) {
    demand(os.hostname().toUpperCase() === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
    console.log(JSON.stringify(await listSourceBackups()));
    return;
  }
  if (action === 'source-backup-availability' && args.length === 1) {
    demand(os.hostname().toUpperCase() === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
    console.log(JSON.stringify(sourceBackupAvailability()));
    return;
  }
  demand(args.length === (['activate', 'source-backup'].includes(action) ? 3 : 2), 'DEV_ARGUMENTS_INVALID');
  demand(os.hostname().toUpperCase() === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
  project(id);
  if (action === 'public-env') {
    const selected = await selectedProfile(id);
    await assertDatabaseReady(selected);
    const result = publicEnvironment(id, selected);
    console.log(JSON.stringify(result));
  } else if (action === 'activate') {
    const lock = await developmentLock(project(id).profile);
    try { console.log(JSON.stringify(await activate(id, release))); }
    finally { lock.release(); }
  } else if (action === 'source-backup') {
    console.log(JSON.stringify(await manualSourceBackup(id, release)));
  } else if (action === 'serve') {
    await serve(id);
  } else throw Error('DEV_ACTION_INVALID');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); }
  catch (error) {
    const code = /^[A-Z][A-Z0-9_]+$/.test(error?.message ?? '') ? error.message : 'DEV_RECEIVER_FAILED';
    const [action, id] = process.argv.slice(2);
    if (['activate', 'serve'].includes(action) && Object.hasOwn(projects, id)) {
      try {
        const stateDir = own(path.join(root, 'state'));
        fs.mkdirSync(stateDir, { recursive: true });
        atomicJson(own(path.join(stateDir, id + '.json')), { status: 'failed', code, at: new Date().toISOString() });
      } catch { /* Preserve the original failure code. */ }
    }
    console.log(JSON.stringify({ status: 'failed', code }));
    process.exitCode = 1;
  }
}
