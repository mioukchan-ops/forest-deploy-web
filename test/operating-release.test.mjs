import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifyOperatingProof } from '../tools/operating-release.mjs';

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
