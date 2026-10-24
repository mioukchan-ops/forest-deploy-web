import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { prepareTransfer, validateTransferManifest, parseCopyTables, executeTransfer } from '../tools/database-transfer-development.mjs';

const jobId = '57eb676d-8f4c-48f7-9b06-040343144027';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const list = '12; 1259 1 TABLE public sample postgres\n13; 0 1 TABLE DATA public sample postgres\n';

function fixture(scope = 'full') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-'));
  const stage = path.join(root, 'stage'), backups = path.join(root, 'backups');
  fs.mkdirSync(stage); fs.mkdirSync(backups);
  prepareTransfer(jobId, stage);
  const archive = Buffer.from('custom-archive-fixture');
  fs.writeFileSync(path.join(stage, jobId, 'input.dump'), archive);
  const manifest = { version: 1, jobId, projectId: 'vastForest-erp', scope, sha256: sha(archive), sizeBytes: archive.length,
    source: 'operating-backup', createdAt: '2026-10-24T08:00:00Z' };
  fs.writeFileSync(path.join(stage, jobId, 'manifest.json'), JSON.stringify(manifest));
  let serviceRunning = true, webState = 'Running', restoreFailed = false, backupFailed = false, unsafeTrigger = false,
    targetExtra = false, rollback = false;
  const commands = [], progress = [];
  let truncateSql = '';
  const runtime = {
    webs: [{ id: 'vastForest-erp', port: 4710 }], identity: () => ({ Name: '/forest-development-vastforest-erp-db', State: { Running: true, Health: { Status: 'healthy' } } }),
    profileConfig: () => ({}), serviceContainers: () => [{ name: 'forest-development-vastforest-erp-auth', service: 'auth' }],
    admission: () => {}, lock: () => ({ release() { commands.push('release'); } }), pointerDigest: () => 'same-pointer',
    inspect: () => ({ State: { Running: serviceRunning } }), task: (_web, action) => {
      if (action === 'stop') webState = 'Disabled'; else if (action === 'start') webState = 'Running';
      return webState;
    }, webReachable: async () => {}, waitHealthy: async () => {}, verifyGateway: async () => {}, sequenceSnapshot: () => [{ last: 1 }],
    docker(args) {
      commands.push(args);
      if (args.includes('pg_dump') && backupFailed) throw Error('DEV_BACKUP_FAILED');
      if (args[0] === 'cp' && String(args[1]).includes('before-')) fs.writeFileSync(args[2], 'verified-before-backup');
      if (args[0] === 'cp' && String(args[1]).endsWith('truncate.sql')) truncateSql = fs.readFileSync(args[1], 'utf8');
      if (args.includes('sha256sum')) return { stdout: `${sha(String(args.at(-1)).includes('before-') ? 'verified-before-backup' : 'custom-archive-fixture')}  file` };
      if (args[0] === 'stop') serviceRunning = false;
      if (args[0] === 'start') serviceRunning = true;
      if (args.includes('pg_restore') && args.includes('--list')) return { stdout: list };
      if (args.includes('pg_restore') && args.includes('--single-transaction')) {
        if (String(args.at(-1)).includes('before-')) rollback = true;
        else if (restoreFailed) { restoreFailed = false; throw Error('DEV_RESTORE_FAILED'); }
      }
      if (args.includes('grep')) return { stdout: 'COPY public.sample (id, name) FROM stdin;\n' };
      if (args.includes('psql') && args.includes('-c')) {
        const sql = args.at(-1);
        if (sql.includes("rolname='supabase_admin'")) return { stdout: 't' };
        if (sql.includes('pg_trigger')) return { stdout: unsafeTrigger ? '1' : '0' };
        if (sql.includes('FROM pg_class c')) return { stdout: JSON.stringify([
          { type: 'TABLE', schema: 'public', name: 'sample' },
          ...(targetExtra ? [{ type: 'TABLE', schema: 'public', name: 'target_only' }] : []),
        ]) };
        return { stdout: '[{"schema":"public","table":"sample","columns":["id","name"]}]' };
      }
      return { stdout: '' };
    },
  };
  return { root, stage, backups, manifest, runtime, commands, progress,
    failRestore() { restoreFailed = true; }, failBackup() { backupFailed = true; }, unsafeTrigger() { unsafeTrigger = true; },
    targetExtra() { targetExtra = true; },
    wasRolledBack() { return rollback; },
    state() { return { serviceRunning, webState }; }, truncateSql() { return truncateSql; },
    cleanup() { fs.rmSync(root, { recursive: true, force: true }); } };
}

test('fixed UUID and exact manifest fields reject cross-project or arbitrary path requests', () => {
  const f = fixture();
  try {
    assert.deepEqual(validateTransferManifest(f.manifest, jobId), f.manifest);
    assert.throws(() => prepareTransfer('../escape', f.stage), /TRANSFER_JOB_INVALID/);
    assert.throws(() => prepareTransfer(jobId, f.stage), /TRANSFER_ALREADY_PREPARED/);
    assert.throws(() => validateTransferManifest({ ...f.manifest, command: 'rm' }, jobId), /TRANSFER_MANIFEST_INVALID/);
    assert.throws(() => validateTransferManifest({ ...f.manifest, projectId: 'other' }, jobId), /TRANSFER_MANIFEST_INVALID/);
    assert.throws(() => validateTransferManifest({ ...f.manifest, sizeBytes: 2 * 1024 ** 3 + 1 }, jobId), /TRANSFER_MANIFEST_INVALID/);
  } finally { f.cleanup(); }
});

test('data-only COPY parser accepts fixed identifiers and rejects SQL fragments', () => {
  assert.deepEqual([...parseCopyTables('COPY public.sample (id, name) FROM stdin;\n')], [['public.sample', ['id', 'name']]]);
  assert.throws(() => parseCopyTables('COPY public.sample;DROP (id) FROM stdin;'), /TRANSFER_SCHEMA_UNSUPPORTED/);
  assert.throws(() => parseCopyTables(''), /TRANSFER_SCHEMA_UNSUPPORTED/);
});

test('full transfer makes verified before-backup, then stops only owned services and restores topology', async () => {
  const f = fixture();
  try {
    const result = await executeTransfer(jobId, { runtime: f.runtime, stagingRoot: f.stage, backupRoot: f.backups,
      progress: stage => f.progress.push(stage), now: () => new Date('2026-10-24T08:00:00Z') });
    assert.equal(result.status, 'ok'); assert.equal(result.state, 'running');
    assert.deepEqual(f.progress.map(row => row.progressPercent), [45, 65, 85]);
    assert.deepEqual(f.state(), { serviceRunning: true, webState: 'Running' });
    assert.ok(f.commands.findIndex(row => Array.isArray(row) && row[0] === 'stop') < f.commands.findIndex(row => Array.isArray(row) && row.includes('pg_dump')));
    assert.ok(f.commands.findIndex(row => Array.isArray(row) && row.includes('pg_dump')) < f.commands.findIndex(row => Array.isArray(row) && row.includes('--single-transaction')));
    const restored = f.commands.find(row => Array.isArray(row) && row.includes('pg_restore') && row.includes('--single-transaction'));
    assert.equal(restored.includes('--no-owner'), false); assert.equal(restored.includes('--no-privileges'), false);
    assert.ok(restored.includes('supabase_admin'));
    const receipt = path.join(f.backups, 'vastForest-erp', 'DB', '2026-10-24', `170000-${jobId}`, 'database-before.receipt.json');
    assert.equal(JSON.parse(fs.readFileSync(receipt, 'utf8')).sha256, sha('verified-before-backup'));
  } finally { f.cleanup(); }
});

test('data-only transfer checks matching COPY columns and uses one transaction without CASCADE', async () => {
  const f = fixture('data');
  try {
    const result = await executeTransfer(jobId, { runtime: f.runtime, stagingRoot: f.stage, backupRoot: f.backups,
      progress: () => {}, now: () => new Date('2026-10-24T08:00:00Z') });
    assert.equal(result.status, 'ok');
    assert.ok(f.commands.some(row => Array.isArray(row) && row.includes('psql') && row.includes('--single-transaction')));
    const truncate = f.truncateSql();
    assert.match(truncate, /SET LOCAL session_replication_role = replica;\nTRUNCATE TABLE "public"\."sample" RESTART IDENTITY;\n$/);
    assert.doesNotMatch(truncate, /CASCADE/);
  } finally { f.cleanup(); }
});

test('restore failure uses before-backup and preserves operator-visible failure', async () => {
  const f = fixture(); f.failRestore();
  try {
    await assert.rejects(executeTransfer(jobId, { runtime: f.runtime, stagingRoot: f.stage, backupRoot: f.backups,
      progress: () => {}, now: () => new Date('2026-10-24T08:00:00Z') }), /DEV_RESTORE_FAILED/);
    assert.equal(f.wasRolledBack(), true);
    assert.deepEqual(f.state(), { serviceRunning: true, webState: 'Running' });
  } finally { f.cleanup(); }
});

test('failed mandatory development backup prevents restore and recovers stopped services', async () => {
  const f = fixture(); f.failBackup();
  try {
    await assert.rejects(executeTransfer(jobId, { runtime: f.runtime, stagingRoot: f.stage, backupRoot: f.backups,
      progress: () => {}, now: () => new Date('2026-10-24T08:00:00Z') }), /DEV_BACKUP_FAILED/);
    assert.equal(f.commands.some(row => Array.isArray(row) && row[0] === 'stop'), true);
    assert.equal(f.commands.some(row => Array.isArray(row) && row.includes('--single-transaction')), false);
    assert.deepEqual(f.state(), { serviceRunning: true, webState: 'Running' });
  } finally { f.cleanup(); }
});

test('data-only rejects ALWAYS or REPLICA triggers and restores the protected snapshot', async () => {
  const f = fixture('data'); f.unsafeTrigger();
  try {
    await assert.rejects(executeTransfer(jobId, { runtime: f.runtime, stagingRoot: f.stage, backupRoot: f.backups,
      progress: () => {}, now: () => new Date('2026-10-24T08:00:00Z') }), /TRANSFER_TRIGGER_UNSAFE/);
    assert.equal(f.wasRolledBack(), true);
    assert.deepEqual(f.state(), { serviceRunning: true, webState: 'Running' });
  } finally { f.cleanup(); }
});

test('full transfer refuses target-only objects before backup or stopping services', async () => {
  const f = fixture(); f.targetExtra();
  try {
    await assert.rejects(executeTransfer(jobId, { runtime: f.runtime, stagingRoot: f.stage, backupRoot: f.backups,
      progress: () => {} }), /TRANSFER_FULL_EXTRA_OBJECTS/);
    assert.equal(f.commands.some(row => Array.isArray(row) && row.includes('pg_dump')), false);
    assert.equal(f.commands.some(row => Array.isArray(row) && row[0] === 'stop'), false);
  } finally { f.cleanup(); }
});
