import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifyOperatingProof, runSelectedBackups, selectionForJob } from '../tools/operating-release.mjs';

test('operating Stage checks actual source and DB backups, registry identity, expiry and bootstrap scope', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-operating-proof-'));
  const id = 'edu-ai-admin-web', release = '20261023-220000', registryHash = 'a'.repeat(64);
  const project = { id, directory: 'releases/20261022-220000/projects/eduForest/edu-ai-admin-web' };
  try {
    const dir = path.join(root, id, '소스', '2026-10-23'); fs.mkdirSync(dir, { recursive: true });
    const archive = path.join(dir, `${release}.tgz`), receipt = path.join(dir, `${release}.receipt.json`);
    fs.writeFileSync(archive, 'fixture');
    const hash = createHash('sha256').update('fixture').digest('hex');
    fs.writeFileSync(receipt, JSON.stringify({ tool: 'forest-deploy-file-backup', project: id, release, sha256: hash, bytes: 7 }));
    const dbArchive = path.join(root, 'edu-ai', 'DB', '2026-10-23', 'fixture.dump');
    fs.mkdirSync(path.dirname(dbArchive), { recursive: true }); fs.writeFileSync(dbArchive, 'fixture');
    const item = { project: id, release, previousRegistryHash: registryHash, operatingProof: { version: 1, release,
      createdAt: new Date().toISOString(), source: { project: id, release, registryHash, directory: project.directory,
        sha256: hash, bytes: 7, operatingBackup: { path: archive, receipt } },
      database: { projectId: 'edu-ai', state: 'success', trigger: 'deployment', releaseId: release, archivePath: dbArchive, sha256: hash, sizeBytes: 7 } } };
    assert.equal(verifyOperatingProof(item, project, registryHash, { root }), true);
    assert.throws(() => verifyOperatingProof(item, project, 'b'.repeat(64), { root }), /BUILD_REGISTRY_CHANGED/);
    assert.throws(() => verifyOperatingProof(item, project, registryHash, { root, now: Date.now() + 3 * 3600_000 }), /BACKUP_PROOF_EXPIRED/);
    const changed = structuredClone(item); changed.operatingProof.database.projectId = 'vastForest';
    assert.throws(() => verifyOperatingProof(changed, project, registryHash, { root }), /DATABASE_BACKUP_REQUIRED/);
    changed.operatingProof.source.initialInstall = true;
    assert.throws(() => verifyOperatingProof(changed, project, registryHash, { root }), /INITIAL_INSTALL_NOT_ALLOWED/);
    fs.writeFileSync(dbArchive, 'tamper');
    assert.throws(() => verifyOperatingProof(item, project, registryHash, { root }), /DATABASE_BACKUP_HASH_MISMATCH/);
    fs.writeFileSync(archive, 'tamper');
    assert.throws(() => verifyOperatingProof(item, project, registryHash, { root }), /SOURCE_BACKUP_HASH_MISMATCH/);
    const outside = structuredClone(item); outside.operatingProof.source.operatingBackup.path = path.join(root, '..', 'escape');
    assert.throws(() => verifyOperatingProof(outside, project, registryHash, { root }), /BACKUP_PATH_INVALID/);
  } finally {
    assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(root).startsWith('forest-operating-proof-'));
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('all four backup choices call only the selected adapters; invalid choices fail closed', async () => {
  const projectId = 'edu-ai-admin-web', release = '20261024-010000';
  const project = { id: projectId, directory: 'releases/20261023-220000/projects/eduForest/edu-ai-admin-web' };
  for (const source of [false, true]) for (const database of [false, true]) {
    const calls = [];
    const job = { projectId, backupSelection: { source, database } };
    const result = await runSelectedBackups(job, project, release, 'a'.repeat(64), 'unused', 'b'.repeat(64), {
      loadDatabaseConfig: () => { calls.push('config'); return {}; },
      backupDatabase: async () => { calls.push('database'); return { state: 'success' }; },
      backupSource: () => { calls.push('source'); return { project: projectId }; },
    });
    assert.deepEqual(result.selection, { source, database });
    assert.equal(result.source === null, !source);
    assert.equal(result.database === null, !database);
    assert.deepEqual(calls, [...(database ? ['config', 'database'] : []), ...(source ? ['source'] : [])]);
  }
  assert.throws(() => selectionForJob({ projectId, backupSelection: { source: true } }), /BACKUP_SELECTION_INVALID/);
  assert.throws(() => selectionForJob({ projectId, backupSelection: { source: 'true', database: false } }), /BACKUP_SELECTION_INVALID/);
  assert.throws(() => selectionForJob({ projectId: 'forest-deploy-web', backupSelection: { source: false, database: true } }), /DATABASE_BACKUP_NOT_CONFIGURED/);
  assert.deepEqual(selectionForJob({ projectId }), { source: true, database: true });
  await assert.rejects(runSelectedBackups({ projectId, backupSelection: { source: true, database: false } }, project,
    release, 'a'.repeat(64), 'unused', 'b'.repeat(64), { backupSource: () => { throw Error('SOURCE_BACKUP_FAILED'); } }), /SOURCE_BACKUP_FAILED/);
  await assert.rejects(runSelectedBackups({ projectId, backupSelection: { source: false, database: true } }, project,
    release, 'a'.repeat(64), 'unused', 'b'.repeat(64), { loadDatabaseConfig: () => ({}), backupDatabase: async () => ({ state: 'failed' }) }), /DATABASE_BACKUP_FAILED/);
});

test('version 2 proof rejects selected backup omissions and unselected backup material', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-operating-choice-'));
  const id = 'edu-ai-admin-web', release = '20261024-010000', registryHash = 'a'.repeat(64);
  const project = { id, directory: 'releases/20261023-220000/projects/eduForest/edu-ai-admin-web' };
  const base = { project: id, release, previousRegistryHash: registryHash, previousBackup: null,
    backupSelection: { source: false, database: false }, operatingProof: { version: 2, release,
      createdAt: new Date().toISOString(), backupSelection: { source: false, database: false }, source: null, database: null } };
  try {
    assert.equal(verifyOperatingProof(base, project, registryHash, { root }), true);
    const sourceMissing = structuredClone(base); sourceMissing.backupSelection.source = true; sourceMissing.operatingProof.backupSelection.source = true;
    assert.throws(() => verifyOperatingProof(sourceMissing, project, registryHash, { root }), /PREVIOUS_RUNTIME_BACKUP_MISMATCH/);
    const dbMissing = structuredClone(base); dbMissing.backupSelection.database = true; dbMissing.operatingProof.backupSelection.database = true;
    assert.throws(() => verifyOperatingProof(dbMissing, project, registryHash, { root }), /DATABASE_BACKUP_REQUIRED/);
    const tamperedSelection = structuredClone(base); tamperedSelection.operatingProof.backupSelection.source = true;
    assert.throws(() => verifyOperatingProof(tamperedSelection, project, registryHash, { root }), /BACKUP_SELECTION_INVALID/);
    const unexpectedSource = structuredClone(base); unexpectedSource.operatingProof.source = {};
    assert.throws(() => verifyOperatingProof(unexpectedSource, project, registryHash, { root }), /UNEXPECTED_SOURCE_PROOF/);
    const unexpectedDb = structuredClone(base); unexpectedDb.operatingProof.database = {};
    assert.throws(() => verifyOperatingProof(unexpectedDb, project, registryHash, { root }), /UNEXPECTED_DATABASE_PROOF/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
