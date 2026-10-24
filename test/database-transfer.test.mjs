import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { parseTransferInput, registeredTransferProjects, requestTransfer } from '../src/lib/database-transfer.ts';
import { parseRemoteLine, privateStage, resolveBackup, runTransfer, validateTransferJob } from '../tools/database-transfer-worker.mjs';
import { reserveOperation } from '../tools/database-operation-gate.mjs';

const ids = ['dongMng-web', 'edu-ai', 'vastForest', 'vastForest-erp'];
const input = { projectId: 'vastForest-erp', mode: 'latest', backupId: null, scope: 'data', confirmation: 'vastForest-erp' };
const config = backupRoot => ({ version: 1, scope: 'production', adapter: 'wsl-docker', backupRoot,
  projects: ids.map(id => ({ id, profile: id })) });

test('strict request, allowlist and durable queued-job dedupe', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-api-'));
  try {
    const file = path.join(temp, 'config.json'), folder = path.join(temp, 'jobs');
    fs.writeFileSync(file, JSON.stringify(config('D:/운영 백업')));
    assert.equal(registeredTransferProjects(file).length, 4);
    assert.deepEqual(parseTransferInput(input), input);
    assert.deepEqual(parseTransferInput({ ...input, scope: 'full' }), { ...input, scope: 'full' });
    for (const invalid of [{ ...input, confirmation: 'wrong' }, { ...input, scope: 'schema' },
      { ...input, backupId: '../other' }, { ...input, mode: 'backup', backupId: '../other' },
      { ...input, extra: true }]) assert.equal(parseTransferInput(invalid), null);
    let launched = 0;
    const blockedFull = await requestTransfer({ ...input, scope: 'full' }, 'web',
      { configFile: file, folder, available: true, launch: () => launched++ });
    assert.deepEqual(blockedFull, { error: 'TRANSFER_FULL_REPLACEMENT_UNAVAILABLE', status: 409 });
    assert.equal(launched, 0);
    assert.equal(fs.existsSync(folder), false);
    const result = await requestTransfer(input, 'web', { configFile: file, folder, available: true, launch: () => launched++ });
    assert.equal(result.status, 202);
    assert.equal(launched, 1);
    assert.equal((await requestTransfer(input, 'ai', { configFile: file, folder, available: true })).error, 'TRANSFER_BUSY');
    assert.equal(fs.existsSync(path.join(folder, 'request.lock')), false);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('stale queued work is marked failed only before any durable remote lock', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-stale-'));
  try {
    const file = path.join(temp, 'config.json'), folder = path.join(temp, 'database-transfer-jobs');
    fs.mkdirSync(folder);
    fs.writeFileSync(file, JSON.stringify(config('D:/운영 백업')));
    const oldId = randomUUID();
    fs.writeFileSync(path.join(folder, oldId + '.json'), JSON.stringify({ ...input, id: oldId, status: 'queued',
      requestSource: 'web', progressPercent: 0, progressStage: 'queued', createdAt: new Date(Date.now() - 3 * 60_000).toISOString() }));
    const next = await requestTransfer(input, 'ai', { configFile: file, folder, available: true });
    assert.equal(next.status, 202);
    assert.equal(JSON.parse(fs.readFileSync(path.join(folder, oldId + '.json'), 'utf8')).reason, 'TRANSFER_WORKER_INTERRUPTED');
    const durable = { id: next.job.id, pid: 2147483646, token: 'a'.repeat(64), startedAt: new Date().toISOString() };
    fs.writeFileSync(path.join(folder, 'transfer.lock'), JSON.stringify(durable));
    assert.equal((await requestTransfer(input, 'ai', { configFile: file, folder, available: true })).error, 'TRANSFER_NEEDS_OPERATOR');
    assert.equal(JSON.parse(fs.readFileSync(path.join(folder, next.job.id + '.json'), 'utf8')).reason, 'TRANSFER_NEEDS_OPERATOR');
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('backup identity and hash metadata use only registered day and archive names', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-archive-'));
  try {
    const day = '2026-10-24', name = `${day}-010203-004-1234abcd`, root = path.join(temp, 'backup');
    const dir = path.join(root, input.projectId, 'DB', day);
    fs.mkdirSync(dir, { recursive: true });
    const archive = path.join(dir, name + '.dump');
    fs.writeFileSync(archive, 'fixture archive');
    const sizeBytes = fs.statSync(archive).size, sha256 = createHash('sha256').update('fixture archive').digest('hex');
    fs.writeFileSync(path.join(dir, name + '.manifest.json'), JSON.stringify({ tool: 'forest-deploy-database-backup-v1',
      projectId: input.projectId, day, archive: name + '.dump', sizeBytes, sha256 }));
    const found = resolveBackup(config(root), input.projectId, `${day}/${name}`);
    assert.equal(found.archive, archive);
    assert.equal(found.record.sha256, sha256);
    assert.throws(() => resolveBackup(config(root), input.projectId, '../wrong'), /TRANSFER_BACKUP_INVALID/);
    assert.throws(() => resolveBackup(config(root), 'edu-ai', `${day}/${name}`), /TRANSFER_BACKUP_INVALID/);
    fs.appendFileSync(archive, 'tampered');
    assert.throws(() => resolveBackup(config(root), input.projectId, `${day}/${name}`), /TRANSFER_BACKUP_INVALID/);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('job scope and remote progress require exact contracts', () => {
  const job = { ...input, id: randomUUID(), status: 'queued', requestSource: 'web' };
  assert.equal(validateTransferJob(job, config('D:/운영 백업')).id, input.projectId);
  assert.throws(() => validateTransferJob({ ...job, scope: 'full' }, config('D:/운영 백업')), /TRANSFER_JOB_INVALID/);
  assert.throws(() => validateTransferJob({ ...job, scope: 'sql' }, config('D:/운영 백업')), /TRANSFER_JOB_INVALID/);
  assert.deepEqual(parseRemoteLine('{"stage":"restoring","progressPercent":65}'), { stage: 'restoring', progressPercent: 65 });
  assert.deepEqual(parseRemoteLine('{"status":"ok","state":"running"}'), { status: 'ok' });
  assert.throws(() => parseRemoteLine('{"stage":"restoring","progressPercent":100}'), /TRANSFER_REMOTE_OUTPUT_INVALID/);
  assert.throws(() => parseRemoteLine('secret output'), /TRANSFER_REMOTE_OUTPUT_INVALID/);
});

test('durable transfer lock denies other operations and requires exact live owner token', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-gate-'));
  try {
    const gate = path.join(temp, 'database-operation-gate'), state = path.join(temp, 'database-transfer-jobs');
    fs.mkdirSync(state);
    const id = randomUUID(), token = 'a'.repeat(64), lock = path.join(state, 'transfer.lock');
    fs.writeFileSync(lock, JSON.stringify({ id, pid: process.pid, token, startedAt: new Date().toISOString() }));
    assert.equal(reserveOperation('deploy', gate, { id }), null);
    assert.equal(reserveOperation('backup', gate), null);
    assert.equal(reserveOperation('database', gate, { id, transferToken: 'b'.repeat(64) }), null);
    const owned = reserveOperation('database', gate, { id, transferToken: token });
    assert.ok(owned);
    owned.release();
    fs.writeFileSync(lock, JSON.stringify({ id, pid: 2147483646, token, startedAt: new Date().toISOString() }));
    assert.equal(reserveOperation('database', gate, { id, transferToken: token }), null);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('isolated worker copies a verified archive and requires final remote success to unlock', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-worker-'));
  const backupRoot = path.join(temp, 'backup'), folder = path.join(temp, 'database-transfer-jobs'), gateRoot = path.join(temp, 'database-operation-gate');
  const day = '2026-10-24', name = `${day}-010203-004-1234abcd`, archiveId = `${day}/${name}`;
  const archiveFolder = path.join(backupRoot, input.projectId, 'DB', day);
  try {
    fs.mkdirSync(archiveFolder, { recursive: true }); fs.mkdirSync(folder);
    const archive = path.join(archiveFolder, name + '.dump');
    fs.writeFileSync(archive, 'PGDMP fixture');
    const sha256 = createHash('sha256').update('PGDMP fixture').digest('hex');
    fs.writeFileSync(path.join(archiveFolder, name + '.manifest.json'), JSON.stringify({ tool: 'forest-deploy-database-backup-v1',
      projectId: input.projectId, day, archive: name + '.dump', sizeBytes: fs.statSync(archive).size, sha256, scope: 'full' }));
    const makeJob = id => ({ ...input, id, mode: 'backup', backupId: archiveId, status: 'queued',
      requestSource: 'web', progressPercent: 0, progressStage: 'queued', estimatedDurationSeconds: null, createdAt: new Date().toISOString() });
    const configValue = config(backupRoot), commands = [];
    const command = (exe, args) => { commands.push({ exe, args });
      return exe.endsWith('ssh.exe') ? JSON.stringify({ status: 'ok' }) : ''; };
    const firstId = randomUUID();
    fs.writeFileSync(path.join(folder, firstId + '.json'), JSON.stringify(makeJob(firstId)));
    const completed = await runTransfer(firstId, { folder, gateRoot, config: configValue, command, secureStage: () => {},
      restore: async (_id, progress) => { progress('restoring', 65); } });
    assert.equal(completed.status, 'succeeded');
    assert.equal(completed.progressPercent, 100);
    assert.equal(fs.existsSync(path.join(folder, 'transfer.lock')), false);
    assert.equal(commands.length, 3);
    assert.ok(commands[1].args.at(-1).endsWith(`/${firstId}/input.dump`));
    const secondId = randomUUID();
    fs.writeFileSync(path.join(folder, secondId + '.json'), JSON.stringify(makeJob(secondId)));
    await assert.rejects(runTransfer(secondId, { folder, gateRoot, config: configValue, command, secureStage: () => {},
      restore: async (_id, progress) => { progress('protecting', 45); throw Error('TRANSFER_REMOTE_UNCERTAIN'); } }), /TRANSFER_NEEDS_OPERATOR/);
    const failed = JSON.parse(fs.readFileSync(path.join(folder, secondId + '.json'), 'utf8'));
    assert.equal(failed.status, 'failed');
    assert.equal(failed.progressStage, 'protecting');
    assert.equal(failed.reason, 'TRANSFER_NEEDS_OPERATOR');
    assert.equal(failed.remoteReason, 'TRANSFER_REMOTE_UNCERTAIN');
    assert.equal(fs.existsSync(path.join(folder, 'transfer.lock')), true);
    assert.equal(reserveOperation('backup', gateRoot), null);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('worker configuration failure records a failed job rather than leaving it queued', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-config-fail-'));
  try {
    const folder = path.join(temp, 'database-transfer-jobs'), id = randomUUID();
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, id + '.json'), JSON.stringify({ ...input, id, status: 'queued', requestSource: 'web',
      progressPercent: 0, progressStage: 'queued', createdAt: new Date().toISOString() }));
    const result = await runTransfer(id, { folder, gateRoot: path.join(temp, 'database-operation-gate'),
      config: { ...config(temp), scope: 'development' } });
    assert.equal(result.status, 'failed');
    assert.equal(result.reason, 'TRANSFER_JOB_INVALID');
    assert.equal(fs.existsSync(path.join(folder, 'transfer.lock')), false);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('private staging ACL removes inherited access before holding a DB archive', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-transfer-acl-'));
  try { assert.doesNotThrow(() => privateStage(temp)); }
  finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
