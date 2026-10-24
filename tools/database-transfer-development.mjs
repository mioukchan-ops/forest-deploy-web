#!/usr/bin/env node
// Development-only database transfer. Input is a fixed UUID directory, never a caller path or command.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { developmentTransferRuntime } from './database-control-development.mjs';

const stagingRoot = 'D:/ForestDeploy/deployed/database-transfers';
const backupRoot = 'D:/개발 백업';
const ids = new Set(['vastForest', 'vastForest-erp', 'dongMng-web', 'edu-ai']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const keys = ['createdAt', 'jobId', 'projectId', 'scope', 'sha256', 'sizeBytes', 'source', 'version'];
const shaPattern = /^[a-f0-9]{64}$/i;
const maxArchiveBytes = 2 * 1024 ** 3;
const demand = (ok, code) => { if (!ok) throw Error(code); };

export function validateTransferManifest(value, jobId) {
  demand(uuid.test(jobId), 'TRANSFER_JOB_INVALID');
  demand(value && typeof value === 'object' && !Array.isArray(value) &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify(keys), 'TRANSFER_MANIFEST_INVALID');
  demand(value.version === 1 && value.jobId === jobId && ids.has(value.projectId) &&
    ['data', 'full'].includes(value.scope) && value.source === 'operating-backup' &&
    typeof value.sha256 === 'string' && shaPattern.test(value.sha256) &&
    Number.isSafeInteger(value.sizeBytes) && value.sizeBytes > 0 && value.sizeBytes <= maxArchiveBytes &&
    typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt)), 'TRANSFER_MANIFEST_INVALID');
  return value;
}

function requireDirectory(folder, code) {
  const stat = fs.lstatSync(folder);
  demand(stat.isDirectory() && !stat.isSymbolicLink(), code);
}
function requireFile(file, code) {
  const stat = fs.lstatSync(file);
  demand(stat.isFile() && !stat.isSymbolicLink(), code);
  return stat;
}
function ensureFixedDirectory(folder) {
  let current = path.parse(path.resolve(folder)).root;
  for (const part of path.resolve(folder).slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (!fs.existsSync(current)) fs.mkdirSync(current);
    requireDirectory(current, 'TRANSFER_PATH_INVALID');
  }
}
function privateAcl(folder) {
  const who = spawnSync('C:/Windows/System32/whoami.exe', ['/user', '/fo', 'csv', '/nh'],
    { encoding: 'utf8', windowsHide: true, timeout: 5000, maxBuffer: 1024 });
  const sid = /S-1-(?:\d+-)+\d+/.exec(who.stdout ?? '')?.[0];
  demand(!who.error && who.status === 0 && sid, 'TRANSFER_ACL_OWNER_UNAVAILABLE');
  const acl = spawnSync('C:/Windows/System32/icacls.exe', [folder, '/inheritance:r', '/grant:r',
    '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', `*${sid}:(OI)(CI)F`],
  { encoding: 'utf8', windowsHide: true, timeout: 10000, maxBuffer: 2048 });
  demand(!acl.error && acl.status === 0, 'TRANSFER_ACL_FAILED');
}
function kstStamp(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}${parts.minute}${parts.second}` };
}
export function prepareTransfer(jobId, root = stagingRoot) {
  demand(process.env.COMPUTERNAME === 'DESKTOP-67ORG8L' || root !== stagingRoot, 'DEV_HOST_REQUIRED');
  demand(uuid.test(jobId), 'TRANSFER_JOB_INVALID');
  ensureFixedDirectory(root);
  if (root === stagingRoot) privateAcl(root);
  const folder = path.join(root, jobId);
  demand(!fs.existsSync(folder), 'TRANSFER_ALREADY_PREPARED');
  fs.mkdirSync(folder);
  if (root === stagingRoot) privateAcl(folder);
  return { status: 'ok' };
}
async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function readInput(jobId, root) {
  demand(uuid.test(jobId), 'TRANSFER_JOB_INVALID');
  for (const folder of [root, path.join(root, jobId)]) requireDirectory(folder, 'TRANSFER_PATH_INVALID');
  const folder = path.join(root, jobId), manifestFile = path.join(folder, 'manifest.json'), archive = path.join(folder, 'input.dump');
  demand(requireFile(manifestFile, 'TRANSFER_MANIFEST_INVALID').size <= 8192, 'TRANSFER_MANIFEST_INVALID');
  let raw;
  try { raw = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch { throw Error('TRANSFER_MANIFEST_INVALID'); }
  const manifest = validateTransferManifest(raw, jobId);
  const size = requireFile(archive, 'TRANSFER_ARCHIVE_INVALID').size;
  demand(size === manifest.sizeBytes && await hashFile(archive) === manifest.sha256.toLowerCase(), 'TRANSFER_ARCHIVE_HASH_MISMATCH');
  return { manifest, archive, folder };
}
function containerPath(kind, jobId) { return `/tmp/forest-transfer-${kind}-${jobId}`; }
function databaseName(ops) {
  const db = ops.identity();
  demand(db.State?.Running && db.State?.Health?.Status === 'healthy', 'DEV_DATABASE_NOT_READY');
  return { name: db.Name.slice(1), db };
}
function docker(ops, args) { return ops.docker(args); }
function dockerLocal(ops, file) { return ops.localPath ? ops.localPath(file) : file; }
function verifyRestoreRole(ops, dbName, pgDatabase) {
  const query = "SELECT rolsuper FROM pg_roles WHERE rolname='supabase_admin';";
  demand(docker(ops, ['exec', dbName, 'psql', '-X', '-U', 'supabase_admin', '-d', pgDatabase, '-Atq',
    '-v', 'ON_ERROR_STOP=1', '-c', query]).stdout.trim() === 't', 'TRANSFER_RESTORE_ROLE_INVALID');
}
function validateRestoreList(output, scope = 'data') {
  demand(typeof output === 'string' && output.includes('TABLE DATA') && output.length < 16 * 1024 * 1024,
    'TRANSFER_ARCHIVE_INVALID');
  if (scope === 'full') demand(/;\s*\d+\s+\d+\s+(?:TABLE|SCHEMA|TYPE)\s/m.test(output), 'TRANSFER_ARCHIVE_SCOPE_MISMATCH');
}
export function parseRestoreObjects(list) {
  const objects = new Set();
  for (const line of list.split(/\r?\n/)) {
    if (/^\d+;\s+\d+\s+\d+\s+TABLE (?:DATA|ATTACH)\s/.test(line)) continue;
    const type = /^\d+;\s+\d+\s+\d+\s+(MATERIALIZED VIEW|FOREIGN TABLE|TABLE|VIEW|SEQUENCE|FUNCTION|PROCEDURE)\s/.exec(line)?.[1];
    if (!type) continue;
    const match = new RegExp(`^\\d+;\\s+\\d+\\s+\\d+\\s+${type}\\s+([A-Za-z_][\\w]*)\\s+(.+)\\s+\\S+$`).exec(line);
    demand(!!match, 'TRANSFER_FULL_SCHEMA_UNSUPPORTED');
    const name = match[2].trim().replace(/\s*,\s*/g, ',');
    demand(type === 'FUNCTION' || type === 'PROCEDURE' ? /^[A-Za-z_][\w]*\([^)]*\)$/.test(name) : /^[A-Za-z_][\w]*$/.test(name),
      'TRANSFER_FULL_SCHEMA_UNSUPPORTED');
    objects.add(`${type}:${match[1]}.${name}`);
  }
  demand(objects.size > 0, 'TRANSFER_FULL_SCHEMA_UNSUPPORTED');
  return objects;
}
function verifyNoTargetExtras(ops, dbName, pgDatabase, list) {
  const source = parseRestoreObjects(list);
  const query = `SELECT coalesce(json_agg(object),'[]'::json) FROM (` +
    `SELECT json_build_object('type',CASE c.relkind WHEN 'r' THEN 'TABLE' WHEN 'p' THEN 'TABLE' ` +
    `WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'S' THEN 'SEQUENCE' ` +
    `ELSE 'FOREIGN TABLE' END,'schema',n.nspname,'name',c.relname) object ` +
    `FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','v','m','S','f') ` +
    `AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_%' ` +
    `AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e') ` +
    `UNION ALL SELECT json_build_object('type',CASE p.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END,` +
    `'schema',n.nspname,'name',p.proname||'('||pg_get_function_identity_arguments(p.oid)||')') ` +
    `FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.prokind IN ('f','p') ` +
    `AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_%' ` +
    `AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')` +
    `) x;`;
  const actual = JSON.parse(docker(ops, ['exec', dbName, 'psql', '-X', '-U', 'supabase_admin', '-d', pgDatabase, '-Atq',
    '-v', 'ON_ERROR_STOP=1', '-c', query]).stdout.trim());
  demand(Array.isArray(actual) && actual.every(row => row && typeof row.type === 'string' &&
    typeof row.schema === 'string' && typeof row.name === 'string'), 'TRANSFER_FULL_SCHEMA_UNAVAILABLE');
  demand(actual.every(row => source.has(`${row.type}:${row.schema}.${row.name.replace(/\s*,\s*/g, ',')}`)),
    'TRANSFER_FULL_EXTRA_OBJECTS');
}
export function parseCopyTables(lines) {
  const tables = new Map();
  for (const line of lines.split(/\r?\n/)) {
    if (!line.startsWith('COPY ')) continue;
    const match = /^COPY ([A-Za-z_][\w]*)\.([A-Za-z_][\w]*) \(([^)]+)\) FROM stdin;$/.exec(line);
    demand(!!match, 'TRANSFER_SCHEMA_UNSUPPORTED');
    const columns = match[3].split(', ').map(value => value.trim());
    demand(columns.length > 0 && columns.every(value => /^[A-Za-z_][\w]*$/.test(value)), 'TRANSFER_SCHEMA_UNSUPPORTED');
    const key = `${match[1]}.${match[2]}`;
    demand(!tables.has(key), 'TRANSFER_SCHEMA_UNSUPPORTED');
    tables.set(key, columns);
  }
  demand(tables.size > 0, 'TRANSFER_SCHEMA_UNSUPPORTED');
  return tables;
}
function dataSchemaCheck(ops, dbName, sourceSql, pgDatabase) {
  const copies = docker(ops, ['exec', dbName, 'grep', '^COPY ', sourceSql]);
  const tables = parseCopyTables(copies.stdout);
  const values = [...tables].map(([name]) => {
    const [schema, table] = name.split('.');
    return `('${schema}','${table}')`;
  }).join(',');
  const query = `SELECT coalesce(json_agg(json_build_object('schema',x.s,'table',x.t,'columns',` +
    `(SELECT coalesce(json_agg(column_name ORDER BY ordinal_position),'[]'::json) FROM information_schema.columns ` +
    `WHERE table_schema=x.s AND table_name=x.t))), '[]'::json) FROM (VALUES ${values}) x(s,t);`;
  const actual = JSON.parse(docker(ops, ['exec', dbName, 'psql', '-X', '-U', 'supabase_admin', '-d', pgDatabase, '-Atq',
    '-v', 'ON_ERROR_STOP=1', '-c', query]).stdout.trim());
  demand(Array.isArray(actual) && actual.length === tables.size, 'TRANSFER_SCHEMA_MISMATCH');
  for (const row of actual) demand(JSON.stringify(row.columns) === JSON.stringify(tables.get(`${row.schema}.${row.table}`)),
    'TRANSFER_SCHEMA_MISMATCH');
  const unsafeTriggerQuery = `SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid ` +
    `JOIN pg_namespace n ON n.oid=c.relnamespace WHERE t.tgenabled IN ('A','R') ` +
    `AND (n.nspname,c.relname) IN (VALUES ${values});`;
  demand(docker(ops, ['exec', dbName, 'psql', '-X', '-U', 'supabase_admin', '-d', pgDatabase, '-Atq',
    '-v', 'ON_ERROR_STOP=1', '-c', unsafeTriggerQuery]).stdout.trim() === '0', 'TRANSFER_TRIGGER_UNSAFE');
  return [...tables.keys()].map(name => `"${name.split('.')[0]}"."${name.split('.')[1]}"`);
}
function restoreArchive(ops, dbName, scope, jobId, folder, pgDatabase) {
  const remote = containerPath('input', jobId) + '.dump';
  validateRestoreList(docker(ops, ['exec', dbName, 'pg_restore', '--list', remote]).stdout, scope);
  if (scope === 'full') {
    docker(ops, ['exec', '-e', 'PGOPTIONS=-c log_min_error_statement=panic', dbName, 'pg_restore',
      '--clean', '--if-exists', '--single-transaction', '--exit-on-error', '-U', 'supabase_admin', '-d', pgDatabase, remote]);
    return;
  }
  const dataSql = containerPath('data', jobId) + '.sql';
  docker(ops, ['exec', dbName, 'touch', dataSql]);
  docker(ops, ['exec', dbName, 'chmod', '600', dataSql]);
  docker(ops, ['exec', dbName, 'pg_restore', '--data-only', '-f', dataSql, remote]);
  const tables = dataSchemaCheck(ops, dbName, dataSql, pgDatabase);
  const localTruncate = path.join(folder, 'truncate.sql');
  fs.writeFileSync(localTruncate, `SET LOCAL log_min_error_statement = PANIC;\nSET LOCAL session_replication_role = replica;\nTRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY;\n`, { flag: 'wx' });
  const remoteTruncate = containerPath('truncate', jobId) + '.sql';
  docker(ops, ['cp', dockerLocal(ops, localTruncate), `${dbName}:${remoteTruncate}`]);
  docker(ops, ['exec', dbName, 'chmod', '600', remoteTruncate]);
  docker(ops, ['exec', dbName, 'psql', '-X', '-U', 'supabase_admin', '-d', pgDatabase, '-v', 'ON_ERROR_STOP=1',
    '--single-transaction', '-f', remoteTruncate, '-f', dataSql]);
}

async function backupBefore(ops, dbName, manifest, jobId, root = backupRoot, now = new Date(), pgDatabase = 'postgres') {
  const { date, time } = kstStamp(now);
  const parent = path.join(root, manifest.projectId, 'DB', date);
  ensureFixedDirectory(parent);
  if (root === backupRoot) {
    privateAcl(path.join(root, manifest.projectId, 'DB'));
    privateAcl(parent);
  }
  const folder = path.join(parent, `${time}-${jobId}`);
  demand(!fs.existsSync(folder), 'TRANSFER_BACKUP_ALREADY_EXISTS');
  fs.mkdirSync(folder);
  if (root === backupRoot) privateAcl(folder);
  const remote = containerPath('before', jobId) + '.dump';
  const archive = path.join(folder, 'database-before.dump');
  docker(ops, ['exec', dbName, 'touch', remote]);
  docker(ops, ['exec', dbName, 'chmod', '600', remote]);
  docker(ops, ['exec', dbName, 'pg_dump', '-Fc', '-U', 'supabase_admin', '-d', pgDatabase, '-f', remote]);
  validateRestoreList(docker(ops, ['exec', dbName, 'pg_restore', '--list', remote]).stdout);
  docker(ops, ['cp', `${dbName}:${remote}`, dockerLocal(ops, archive)]);
  const size = requireFile(archive, 'TRANSFER_BACKUP_INVALID').size;
  demand(size > 0, 'TRANSFER_BACKUP_INVALID');
  const sha256 = await hashFile(archive);
  demand(docker(ops, ['exec', dbName, 'sha256sum', remote]).stdout.trim().split(/\s+/)[0]?.toLowerCase() === sha256,
    'TRANSFER_BACKUP_HASH_MISMATCH');
  const receipt = { tool: 'forest-deploy-development-before-transfer', version: 1, projectId: manifest.projectId,
    jobId, createdAt: now.toISOString(), archive: 'database-before.dump', sizeBytes: size, sha256 };
  fs.writeFileSync(path.join(folder, 'database-before.receipt.json'), JSON.stringify(receipt), { flag: 'wx' });
  demand((await hashFile(archive)) === sha256, 'TRANSFER_BACKUP_HASH_MISMATCH');
  return { archive, remote, receipt };
}

async function restoreTopology(ops, snapshot) {
  for (const [index, member] of snapshot.members.entries()) {
    if (!snapshot.running[index]) continue;
    if (!ops.inspect(member.name).State.Running) docker(ops, ['start', member.name]);
    await ops.waitHealthy(member.name);
  }
  if (snapshot.running.some(Boolean)) await ops.verifyGateway();
  for (const [index, web] of snapshot.webs.entries()) {
    const state = snapshot.webStates[index];
    if (state === 'Running') { if (ops.task(web, 'check') !== 'Running') ops.task(web, 'start'); await ops.webReachable(web.port, true); }
    else if (state === 'Ready') ops.task(web, 'enable');
  }
  demand(ops.identity().State?.Running && ops.identity().State?.Health?.Status === 'healthy', 'DEV_DATABASE_NOT_READY');
  demand(snapshot.webs.every((web, index) => ops.pointerDigest(web.id) === snapshot.pointers[index]),
    'DEV_RELEASE_CHANGED_DURING_TRANSFER');
}

export async function executeTransfer(jobId, deps = {}) {
  demand(deps.runtime || process.env.COMPUTERNAME === 'DESKTOP-67ORG8L', 'DEV_HOST_REQUIRED');
  const pgDatabase = deps.runtime && typeof deps.databaseName === 'string' && /^forest_transfer_fixture_[a-f0-9]{8,32}$/.test(deps.databaseName)
    ? deps.databaseName : 'postgres';
  const { manifest, archive, folder } = await readInput(jobId, deps.stagingRoot ?? stagingRoot);
  const ops = deps.runtime ?? await developmentTransferRuntime(manifest.projectId);
  const lock = ops.lock();
  let backup, changed = false, databaseChanged = false, verified = false, snapshot, dbName;
  const progress = deps.progress ?? (value => console.log(JSON.stringify(value)));
  try {
    const db = databaseName(ops); dbName = db.name;
    verifyRestoreRole(ops, dbName, pgDatabase);
    const config = ops.profileConfig();
    const members = ops.serviceContainers(config);
    ops.admission(members);
    const webs = ops.webs;
    const webStates = webs.map(web => ops.task(web, 'check'));
    demand(webStates.every(state => ['Ready', 'Running', 'Disabled'].includes(state)), 'DEV_WEB_TASK_STATUS_INVALID');
    const pointers = webs.map(web => ops.pointerDigest(web.id));
    demand(webStates.every((state, index) => state !== 'Running' || pointers[index]), 'DEV_RELEASE_POINTER_INVALID');
    snapshot = { members, running: members.map(member => !!ops.inspect(member.name).State.Running), webs, webStates, pointers,
      sequences: null };
    const remoteInput = containerPath('input', jobId) + '.dump';
    demand(await hashFile(archive) === manifest.sha256.toLowerCase(), 'TRANSFER_ARCHIVE_HASH_MISMATCH');
    docker(ops, ['cp', dockerLocal(ops, archive), `${dbName}:${remoteInput}`]);
    docker(ops, ['exec', dbName, 'chmod', '600', remoteInput]);
    demand(docker(ops, ['exec', dbName, 'sha256sum', remoteInput]).stdout.trim().split(/\s+/)[0]?.toLowerCase() === manifest.sha256.toLowerCase(),
      'TRANSFER_ARCHIVE_HASH_MISMATCH');
    const inputList = docker(ops, ['exec', dbName, 'pg_restore', '--list', remoteInput]).stdout;
    validateRestoreList(inputList, manifest.scope);
    if (manifest.scope === 'full') verifyNoTargetExtras(ops, dbName, pgDatabase, inputList);
    changed = true;
    for (const [index, web] of webs.entries()) if (webStates[index] === 'Running') {
      ops.task(web, 'stop'); await ops.webReachable(web.port, false);
    }
    for (const [index, member] of [...members.entries()].reverse()) if (snapshot.running[index])
      docker(ops, ['stop', '-t', '30', member.name]);
    snapshot.sequences = ops.sequenceSnapshot ? ops.sequenceSnapshot(pgDatabase) : null;
    progress({ stage: 'protecting', progressPercent: 45 });
    backup = await backupBefore(ops, dbName, manifest, jobId, deps.backupRoot ?? backupRoot, deps.now?.() ?? new Date(), pgDatabase);
    progress({ stage: 'restoring', progressPercent: 65 });
    databaseChanged = true;
    restoreArchive(ops, dbName, manifest.scope, jobId, folder, pgDatabase);
    progress({ stage: 'checking', progressPercent: 85 });
    await restoreTopology(ops, snapshot);
    if (ops.verifyDataQuery) ops.verifyDataQuery(pgDatabase);
    verified = true;
    docker(ops, ['exec', dbName, 'rm', '-f', remoteInput, backup.remote,
      containerPath('data', jobId) + '.sql', containerPath('truncate', jobId) + '.sql']);
    for (const name of ['input.dump', 'manifest.json', 'truncate.sql']) {
      const file = path.join(folder, name);
      if (fs.existsSync(file)) { requireFile(file, 'TRANSFER_PATH_INVALID'); fs.unlinkSync(file); }
    }
    return { status: 'ok', state: 'running', projectId: manifest.projectId, jobId };
  } catch (error) {
    if (verified) throw Error('TRANSFER_CLEANUP_REQUIRES_OPERATOR');
    if (changed) {
      try {
        if (databaseChanged && backup) docker(ops, ['exec', '-e', 'PGOPTIONS=-c log_min_error_statement=panic', dbName,
          'pg_restore', '--clean', '--if-exists', '--single-transaction', '--exit-on-error',
          '-U', 'supabase_admin', '-d', pgDatabase, backup.remote]);
        await restoreTopology(ops, snapshot);
        if (snapshot.sequences !== null && JSON.stringify(ops.sequenceSnapshot(pgDatabase)) !== JSON.stringify(snapshot.sequences))
          throw Error('TRANSFER_SEQUENCE_RECOVERY_UNVERIFIED');
      } catch { throw Error('TRANSFER_RECOVERY_REQUIRES_OPERATOR'); }
    }
    throw error;
  } finally {
    try { lock.release(); } catch { throw Error('TRANSFER_LOCK_RELEASE_REQUIRES_OPERATOR'); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const work = args.length === 2 && args[0] === 'prepare' ? Promise.resolve(prepareTransfer(args[1])) :
    args.length === 1 ? executeTransfer(args[0]) : Promise.reject(Error('TRANSFER_ARGUMENT_INVALID'));
  work.then(value => console.log(JSON.stringify(value)), error => {
    const code = /^[A-Z0-9_]{1,80}$/.test(error?.message ?? '') ? error.message : 'TRANSFER_FAILED';
    console.log(JSON.stringify({ status: 'failed', code })); process.exitCode = 1;
  });
}
