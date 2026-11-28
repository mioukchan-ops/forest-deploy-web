import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifyActiveRelease } from '../tools/verify-active-release.mjs';

test('checks active registry, archive, every build file and health response', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-active-test-'));
  const server = path.join(root, 'server'), runtime = path.join(root, 'runtime');
  const job = { projectId: 'fixture', revision: 'a'.repeat(40), release: '20261128-120000', buildId: 'example-build' };
  const directory = `releases/${job.release}/projects/fixture`, active = path.join(server, directory);
  try {
    for (const target of [path.join(server, 'config'), path.join(server, 'state'), path.join(server, 'packages', job.release), path.join(active, '.next'), path.join(runtime, '.next')]) fs.mkdirSync(target, { recursive: true });
    for (const root of [active, runtime]) { fs.writeFileSync(path.join(root, '.next', 'BUILD_ID'), job.buildId); fs.writeFileSync(path.join(root, 'server.js'), 'const server = true;'); }
    const archive = path.join(server, 'packages', job.release, 'fixture.tgz'); fs.writeFileSync(archive, 'fixture archive');
    const digest = createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
    fs.writeFileSync(path.join(server, 'packages', job.release, 'manifest.json'), JSON.stringify([{ project: job.projectId, release: job.release, revision: job.revision, buildId: job.buildId, sha256: digest, archive: 'fixture.tgz' }]));
    fs.writeFileSync(path.join(server, 'state', `release-${job.release}.json`), JSON.stringify({ status: 'active', products: [{ id: job.projectId, buildId: job.buildId, sha256: digest, directory }] }));
    fs.writeFileSync(path.join(server, 'config', 'projects.json'), JSON.stringify([{ id: job.projectId, directory, port: 4700, healthPath: '/' }]));
    const opts = { server, probe: async url => { assert.equal(url, 'http://127.0.0.1:4700/'); return { status: 200 }; } };
    const result = await verifyActiveRelease(job, runtime, opts);
    assert.equal(result.filesCompared, 2); assert.equal(result.archiveSha256, digest); assert.equal(result.httpStatus, 200);
    fs.writeFileSync(path.join(active, 'server.js'), 'changed');
    await assert.rejects(verifyActiveRelease(job, runtime, opts), /ACTIVE_FILE_MISMATCH/);
    fs.writeFileSync(path.join(active, 'server.js'), 'const server = true;');
    await assert.rejects(verifyActiveRelease(job, runtime, { ...opts, probe: async () => ({ status: 500 }) }), /ACTIVE_HEALTH_FAILED/);
    fs.writeFileSync(archive, 'changed');
    await assert.rejects(verifyActiveRelease(job, runtime, opts), /ACTIVE_ARCHIVE_MISMATCH/);
  } finally {
    assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
