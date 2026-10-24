import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { backupCurrentRelease, checkedArchive, digestPublicEnv, listSourceBackups, localOriginalSourceRoot, manualSourceBackup, publicEnvironment, sourceBackupAvailability, validateArchiveEntries, validateManifest } from '../tools/development-receiver.mjs';

test('manual source resolves only the exact registered local D share', () => {
  const id = 'vastForest';
  assert.equal(path.win32.normalize(localOriginalSourceRoot(id, () => ({ Name: 'ForestSource-vastForest', Path: 'D:/vastForest' }))).toLowerCase(), 'd:\\vastforest');
  for (const share of [
    { Name: 'ForestSource-other', Path: 'D:/vastForest' },
    { Name: 'ForestSource-vastForest', Path: 'C:/vastForest' },
    { Name: 'ForestSource-vastForest', Path: 'D:/../outside' },
    { Name: 'ForestSource-vastForest', Path: 'D:/' },
  ]) assert.throws(() => localOriginalSourceRoot(id, () => share), /DEV_SOURCE_SHARE_INVALID|PATH_OUTSIDE_DEV_ROOT/);
  assert.throws(() => localOriginalSourceRoot('../other', () => ({})), /DEV_PROJECT_UNSUPPORTED/);
});

test('manual original source backup works without a deployed current release and excludes secrets and build caches', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-manual-dev-backup-'));
  const sourceRoot = path.join(temp, 'source'), storeRoot = path.join(temp, 'backups'), snapshotRoot = path.join(temp, 'snapshots');
  const projectId = 'vastForest-erp', jobId = '22222222-2222-4222-8222-222222222222';
  const now = new Date('2026-10-24T06:00:00Z');
  let released = 0;
  const acquire = () => ({ release() { released++; } });
  try {
    assert.equal(sourceBackupAvailability({ rootFor: () => sourceRoot }).availability.find(row => row.projectId === projectId).reason,
      'DEV_SOURCE_UNAVAILABLE');
    await assert.rejects(manualSourceBackup(projectId, '11111111-1111-4111-8111-111111111111',
      { storeRoot, snapshotRoot, acquire, rootFor: () => sourceRoot, minFreeBytes: 0 }), /DEV_SOURCE_UNAVAILABLE/);
    assert.equal(released, 1);
    fs.mkdirSync(path.join(sourceRoot, 'src', 'secrets'), { recursive: true });
    for (const dir of ['.git', 'node_modules', '.next', '.next-admin-fixture', '.test-build', 'artifacts', '.local',
      'playwright-report', 'test-results', 'supabase/.temp', 'supabase/.branches']) fs.mkdirSync(path.join(sourceRoot, dir), { recursive: true });
    fs.writeFileSync(path.join(sourceRoot, 'package.json'), '{"name":"fixture"}');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'page.tsx'), 'export default function Page() {}');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'secret-manager.ts'), 'export function load() {}');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'credential-utils.ts'), 'export function check() {}');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'secrets', 'secret-manager.ts'), 'export function safe() {}');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'secrets', 'credentials.json'), 'PRIVATE=fixture');
    fs.writeFileSync(path.join(sourceRoot, '.env.example'), 'EXAMPLE=1');
    fs.writeFileSync(path.join(sourceRoot, '.env.production'), 'PRIVATE=fixture');
    fs.writeFileSync(path.join(sourceRoot, 'credentials.json'), 'PRIVATE=fixture');
    for (const dir of ['.git', 'node_modules', '.next', '.next-admin-fixture', '.test-build', 'artifacts', '.local',
      'playwright-report', 'test-results', 'supabase/.temp', 'supabase/.branches']) fs.writeFileSync(path.join(sourceRoot, dir, 'ignored.txt'), 'cache');
    for (const name of ['next-env.d.ts', 'build.tsbuildinfo', 'compile.log']) fs.writeFileSync(path.join(sourceRoot, name), 'cache');
    assert.equal(sourceBackupAvailability({ rootFor: () => sourceRoot }).availability.find(row => row.projectId === projectId).available, true);
    const result = await manualSourceBackup(projectId, jobId,
      { sourceRoot, storeRoot, snapshotRoot, acquire, minFreeBytes: 0, now });
    assert.equal(result.status, 'ok');
    assert.equal(result.release, jobId);
    assert.equal(released, 2);
    const archive = (await listSourceBackups({ storeRoot })).backups.find(row => row.projectId === projectId).archives[0];
    assert.equal(archive.archiveKind, 'original-source');
    const category = fs.readdirSync(path.join(storeRoot, projectId))[0];
    const backup = path.join(storeRoot, projectId, category, archive.date);
    const folder = path.join(backup, fs.readdirSync(backup)[0]);
    const listed = spawnSync('tar.exe', ['-tzf', path.join(folder, 'source.tgz')], { encoding: 'utf8' }).stdout;
    assert.match(listed, /package\.json/);
    assert.match(listed, /\.env\.example/);
    assert.match(listed, /secret-manager\.ts/);
    assert.match(listed, /credential-utils\.ts/);
    for (const secret of ['.env.production', 'credentials.json', 'node_modules', '.next-admin-fixture', '.next', '.git', '.test-build',
      'artifacts', '.local', 'playwright-report', 'test-results', 'supabase/.temp', 'supabase/.branches',
      'next-env.d.ts', 'build.tsbuildinfo', 'compile.log']) assert.equal(listed.includes(secret), false);
    assert.equal(fs.existsSync(path.join(snapshotRoot, jobId)), false);
    const verifiedBytes = fs.readFileSync(path.join(folder, 'source.tgz'));
    await assert.rejects(manualSourceBackup(projectId, jobId,
      { sourceRoot, storeRoot, snapshotRoot, acquire, minFreeBytes: 0, now }), /DEV_SOURCE_BACKUP_EXISTS/);
    assert.deepEqual(fs.readFileSync(path.join(folder, 'source.tgz')), verifiedBytes);
    const collisionId = '55555555-5555-4555-8555-555555555555';
    fs.mkdirSync(path.join(snapshotRoot, collisionId));
    fs.writeFileSync(path.join(snapshotRoot, collisionId, 'keep.txt'), 'keep');
    await assert.rejects(manualSourceBackup(projectId, collisionId,
      { sourceRoot, storeRoot, snapshotRoot, acquire, minFreeBytes: 0, now }), /DEV_SOURCE_SNAPSHOT_EXISTS/);
    assert.equal(fs.readFileSync(path.join(snapshotRoot, collisionId, 'keep.txt'), 'utf8'), 'keep');
    assert.equal((await listSourceBackups({ storeRoot })).backups.find(row => row.projectId === projectId).archives.length, 1);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
test('changed original source fails without a verified archive', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-dev-source-changed-'));
  const sourceRoot = path.join(temp, 'source'), storeRoot = path.join(temp, 'backups'), snapshotRoot = path.join(temp, 'snapshots');
  const id = 'vastForest-erp', jobId = '33333333-3333-4333-8333-333333333333';
  let released = false;
  try {
    fs.mkdirSync(sourceRoot);
    fs.writeFileSync(path.join(sourceRoot, 'package.json'), '{"name":"before"}');
    await assert.rejects(manualSourceBackup(id, jobId, { sourceRoot, storeRoot, snapshotRoot, minFreeBytes: 0,
      acquire: () => ({ release() { released = true; } }),
      run: (exe, args) => {
        const result = spawnSync(exe, args, { encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        fs.writeFileSync(path.join(sourceRoot, 'package.json'), '{"name":"after"}');
        return result.stdout;
      } }), /DEV_SOURCE_CHANGED/);
    assert.equal(released, true);
    assert.equal(fs.existsSync(path.join(snapshotRoot, jobId)), false);
    assert.equal((await listSourceBackups({ storeRoot })).backups.find(row => row.projectId === id).archives.length, 0);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('public environment uses the development loopback DB and scoped app origin', () => {
  const selected = {
    FOREST_ENVIRONMENT: 'development',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:58100',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public-fixture',
    FOREST_EXPECTED_SUPABASE_URL: 'http://127.0.0.1:58100',
    APP_ORIGIN: 'http://127.0.0.1:4610',
    SUPABASE_SERVICE_ROLE_KEY: 'private-fixture',
  };
  const result = publicEnvironment('vastForest-erp', selected);
  assert.equal(result.publicEnv.APP_ORIGIN, 'https://dev-erp.vast-forest.com');
  assert.equal(result.publicEnv.NEXT_PUBLIC_SUPABASE_URL, 'http://127.0.0.1:58100');
  assert.equal(result.publicEnv.SUPABASE_SERVICE_ROLE_KEY, undefined);
  assert.match(result.digest, /^[a-f0-9]{64}$/);
  assert.equal(result.digest, digestPublicEnv(Object.fromEntries(Object.entries(result.publicEnv).reverse())));
  assert.throws(() => publicEnvironment('forest-deploy-web', selected), /DEV_PROJECT_UNSUPPORTED/);
  assert.throws(() => publicEnvironment('vastForest-erp', { ...selected, FOREST_ENVIRONMENT: 'local-production' }), /DEV_PROFILE_REQUIRED/);
});

test('all development apps use their fixed HTTPS origins without changing DB settings or exposing secrets', () => {
  const origins = {
    vastForest: 'https://dev-vast.vast-forest.com',
    'vastForest-erp': 'https://dev-erp.vast-forest.com',
    'dongMng-web': 'https://dev-dong.vast-forest.com',
    'edu-ai-admin-web': 'https://dev-edu-admin.vast-forest.com',
    'edu-ai-student-web': 'https://dev-edu-student.vast-forest.com',
    'edu-ai-academy-web': 'https://dev-edu-academy.vast-forest.com',
    'edu-ai-parent-web': 'https://dev-edu-parent.vast-forest.com',
  };
  const selected = {
    FOREST_ENVIRONMENT: 'development',
    APP_ORIGIN: 'https://production.example.invalid',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:58100',
    SUPABASE_URL: 'http://127.0.0.1:58100',
    FOREST_EXPECTED_SUPABASE_URL: 'http://127.0.0.1:58100',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public-fixture',
    SUPABASE_ANON_KEY: 'public-anon-fixture',
    SUPABASE_SERVICE_ROLE_KEY: 'private-fixture',
    DATABASE_URL: 'private-database-fixture',
  };
  for (const [id, origin] of Object.entries(origins)) {
    const result = publicEnvironment(id, selected);
    assert.equal(result.publicEnv.APP_ORIGIN, origin, id);
    for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL', 'FOREST_EXPECTED_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY']) {
      assert.equal(result.publicEnv[name], selected[name], `${id}: ${name}`);
    }
    assert.equal(result.publicEnv.SUPABASE_SERVICE_ROLE_KEY, undefined, id);
    assert.equal(result.publicEnv.DATABASE_URL, undefined, id);
    assert.equal(result.digest, digestPublicEnv(result.publicEnv), id);
    assert.notEqual(result.digest, digestPublicEnv({ ...result.publicEnv, APP_ORIGIN: selected.APP_ORIGIN }), id);
    for (const environment of ['production', 'local-production']) {
      assert.throws(() => publicEnvironment(id, { ...selected, FOREST_ENVIRONMENT: environment }), /DEV_PROFILE_REQUIRED/, id);
    }
    if (id.startsWith('edu-ai-')) {
      for (const role of ['admin', 'student', 'academy', 'parent']) {
        assert.equal(result.publicEnv[`${role.toUpperCase()}_APP_URL`], origins[`edu-ai-${role}-web`], `${id}: ${role}`);
      }
    }
  }
});

test('dongMng legacy profile maps only the public URL and anon key required by its Next web', () => {
  const selected = { FOREST_ENVIRONMENT: 'development', SUPABASE_URL: 'http://127.0.0.1:58200',
    SUPABASE_ANON_KEY: 'public-anon-fixture', SUPABASE_SERVICE_ROLE_KEY: 'private-fixture' };
  const result = publicEnvironment('dongMng-web', selected);
  assert.equal(result.publicEnv.NEXT_PUBLIC_SUPABASE_URL, selected.SUPABASE_URL);
  assert.equal(result.publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, selected.SUPABASE_ANON_KEY);
  assert.equal(result.publicEnv.SUPABASE_SERVICE_ROLE_KEY, undefined);
  assert.equal(result.digest, digestPublicEnv(result.publicEnv));
  assert.throws(() => publicEnvironment('dongMng-web', { ...selected, SUPABASE_ANON_KEY: undefined }), /DEV_PROFILE_REQUIRED/);
  assert.throws(() => publicEnvironment('dongMng-web', { ...selected, SUPABASE_ANON_KEY: 'sb_secret_private' }), /DEV_PROFILE_REQUIRED/);
});

test('manifest and archive reject mismatched identity, paths, links, and dotenv files', () => {
  const id = 'vastForest-erp';
  const release = 'e45fd213-74ac-4b4d-91fd-63b9ecf26b4e';
  const digest = 'a'.repeat(64);
  const base = { projectId: id, revision: 'b'.repeat(40), buildId: 'build-1', sha256: 'c'.repeat(64), publicEnvDigest: digest,
    backupSelection: { source: true, database: false } };
  assert.equal(validateManifest(base, id, release, digest), base);
  assert.throws(() => validateManifest({ ...base, publicEnvDigest: 'd'.repeat(64) }, id, release, digest), /DEV_MANIFEST_INVALID/);
  assert.throws(() => validateManifest(base, id, '../bad', digest), /DEV_RELEASE_INVALID/);
  assert.throws(() => validateManifest({ ...base, backupSelection: { source: true, database: true } }, id, release, digest), /DEV_MANIFEST_INVALID/);
  assert.throws(() => validateManifest({ ...base, backupSelection: undefined }, id, release, digest), /DEV_MANIFEST_INVALID/);
  validateArchiveEntries(['server.js', '.next/BUILD_ID'], ['-rw-r--r-- server.js', '-rw-r--r-- .next/BUILD_ID']);
  assert.throws(() => validateArchiveEntries(['../escape'], ['-rw-r--r-- ../escape']), /DEV_ARCHIVE_PATH_REJECTED/);
  assert.throws(() => validateArchiveEntries(['.env.local'], ['-rw-r--r-- .env.local']), /DEV_ARCHIVE_PATH_REJECTED/);
  assert.throws(() => validateArchiveEntries(['public/link'], ['lrwxrwxrwx public/link']), /DEV_ARCHIVE_LINK_REJECTED/);
  for (const name of ['public/file:stream', 'CON.txt', 'images/aux', 'folder./file', 'folder/file ', 'C:/file']) {
    assert.throws(() => validateArchiveEntries([name], ['-rw-r--r-- ' + name]), /DEV_ARCHIVE_PATH_REJECTED/, name);
  }
  validateArchiveEntries(['./', './server.js'], ['drwxr-xr-x ./', '-rw-r--r-- ./server.js']);
});

test('verified current runtime backup is listed and only expired verified copies are pruned', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-dev-source-backup-'));
  const sourceRoot = path.join(temp, 'deployed'), storeRoot = path.join(temp, 'backup');
  const projectId = 'vastForest-erp', release = 'e45fd213-74ac-4b4d-91fd-63b9ecf26b4e';
  const prior = { projectId, release, buildId: 'prior-build' };
  const runtime = path.join(sourceRoot, 'releases', projectId, release);
  const old = new Date('2026-10-10T00:00:00Z'), recent = new Date('2026-10-24T00:00:00Z');
  try {
    fs.mkdirSync(path.join(runtime, '.next'), { recursive: true });
    fs.writeFileSync(path.join(runtime, 'server.js'), 'fixture previous runtime');
    fs.writeFileSync(path.join(runtime, '.next', 'BUILD_ID'), prior.buildId);
    const first = await backupCurrentRelease(projectId, prior, '11111111-1111-4111-8111-111111111111', { sourceRoot, storeRoot, now: old });
    assert.match(first.sha256, /^[a-f0-9]{64}$/);
    const second = await backupCurrentRelease(projectId, prior, '22222222-2222-4222-8222-222222222222', { sourceRoot, storeRoot, now: recent });
    await backupCurrentRelease(projectId, prior, '44444444-4444-4444-8444-444444444444', { sourceRoot, storeRoot, now: recent });
    await backupCurrentRelease(projectId, prior, '33333333-3333-4333-8333-333333333333', { sourceRoot, storeRoot, now: old });
    const altered = path.join(storeRoot, projectId, '소스', '2026-10-10', '090000-33333333-3333-4333-8333-333333333333', 'source.tgz');
    fs.appendFileSync(altered, 'tampered');
    assert.notEqual(first.sha256, undefined);
    const list = await listSourceBackups({ storeRoot });
    assert.equal(list.backups.find(item => item.projectId === projectId).archives.length, 3);
    assert.equal(new Set(list.backups.find(item => item.projectId === projectId).archives.map(item => item.backupId)).size, 3);
    assert.equal(list.backups.find(item => item.projectId === projectId).archives[0].release, release);
    assert.ok(['22222222-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444'].includes(list.backups.find(item => item.projectId === projectId).archives[0].backupId));
    assert.equal(list.backups.find(item => item.projectId === projectId).archives[0].sha256, second.sha256);
    const after = await listSourceBackups({ storeRoot, now: recent, prune: true });
    assert.equal(after.backups.find(item => item.projectId === projectId).archives.length, 2);
    assert.equal(fs.existsSync(path.join(storeRoot, projectId, '소스', '2026-10-10', '090000-11111111-1111-4111-8111-111111111111')), false);
    assert.equal(fs.existsSync(altered), true, 'unverified old copy must be preserved for review');
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('failed source backup leaves no archive and never creates a verified record', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-dev-source-backup-fail-'));
  const sourceRoot = path.join(temp, 'deployed'), storeRoot = path.join(temp, 'backup');
  const projectId = 'vastForest-erp', release = 'e45fd213-74ac-4b4d-91fd-63b9ecf26b4e';
  const runtime = path.join(sourceRoot, 'releases', projectId, release);
  try {
    fs.mkdirSync(path.join(runtime, '.next'), { recursive: true });
    fs.writeFileSync(path.join(runtime, 'server.js'), 'fixture');
    fs.writeFileSync(path.join(runtime, '.next', 'BUILD_ID'), 'prior-build');
    await assert.rejects(backupCurrentRelease(projectId, { projectId, release, buildId: 'prior-build' },
      '44444444-4444-4444-8444-444444444444', { sourceRoot, storeRoot, now: new Date('2026-10-24T00:00:00Z'),
        run: () => { throw Error('DEV_COMMAND_FAILED'); } }), /DEV_COMMAND_FAILED/);
    assert.deepEqual((await listSourceBackups({ storeRoot })).backups.find(item => item.projectId === projectId).archives, []);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('real tar archive accepts a standalone build and rejects dotenv', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-dev-receiver-'));
  try {
    const source = path.join(temporary, 'source');
    fs.mkdirSync(path.join(source, '.next'), { recursive: true });
    fs.writeFileSync(path.join(source, 'server.js'), 'console.log("fixture")');
    fs.writeFileSync(path.join(source, '.next', 'BUILD_ID'), 'fixture-build');
    const valid = path.join(temporary, 'valid.tgz');
    const created = spawnSync('tar.exe', ['-czf', valid, '-C', source, '.'], { encoding: 'utf8' });
    assert.equal(created.status, 0, created.stderr);
    assert.doesNotThrow(() => checkedArchive(valid));
    fs.writeFileSync(path.join(source, '.env.local'), 'fixture=private');
    const invalid = path.join(temporary, 'invalid.tgz');
    const createdInvalid = spawnSync('tar.exe', ['-czf', invalid, '-C', source, '.'], { encoding: 'utf8' });
    assert.equal(createdInvalid.status, 0, createdInvalid.stderr);
    assert.throws(() => checkedArchive(invalid), /DEV_ARCHIVE_PATH_REJECTED/);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});
