import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fetchDevelopmentPublicEnv, prepareDevelopmentRelease, publicEnvDigest,
  reuseVerifiedDevelopmentBuild, safeReceiverFailure, validateDevelopmentPublicEnv } from '../tools/development-release.mjs';

const projectId = 'edu-ai-admin-web';
const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://development.example.invalid', APP_ORIGIN: 'https://dev.example.invalid' };
const reply = { projectId, publicEnv: env, digest: publicEnvDigest(env) };

test('development public env uses only the fixed SSH receiver and validates its digest', () => {
  const calls = [];
  const result = fetchDevelopmentPublicEnv(projectId, { run: (exe, args) => {
    calls.push({ exe, args }); return JSON.stringify(reply);
  } });
  assert.deepEqual(result, { publicEnv: env, digest: reply.digest });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].exe, 'C:/Program Files/OpenSSH/ssh.exe');
  assert.deepEqual(calls[0].args.slice(-3), ['D:/ForestDeploy/deployed/tools/development-receiver.mjs', 'public-env', projectId]);
  assert.equal(calls[0].args.includes('forest-development-history'), true);
  assert.throws(() => validateDevelopmentPublicEnv({ ...reply, digest: '0'.repeat(64) }, projectId), /DEVELOPMENT_PUBLIC_ENV_INVALID/);
  assert.throws(() => validateDevelopmentPublicEnv({ ...reply, publicEnv: { SERVICE_ROLE_KEY: 'no' } }, projectId), /DEVELOPMENT_PUBLIC_ENV_INVALID/);
  assert.throws(() => fetchDevelopmentPublicEnv('forest-deploy-web', { run: () => { throw Error('SHOULD_NOT_RUN'); } }), /DEVELOPMENT_TARGET_INVALID/);
  assert.throws(() => fetchDevelopmentPublicEnv(projectId, { run: () => { throw Error('NETWORK'); } }), /DEVELOPMENT_ENV_UNAVAILABLE/);
  assert.throws(() => fetchDevelopmentPublicEnv(projectId, { run: () => { throw Error('DEV_DATABASE_NOT_READY'); } }), /DEV_DATABASE_NOT_READY/);
  assert.equal(safeReceiverFailure(JSON.stringify({ status: 'failed', code: 'DEV_DATABASE_NOT_READY' })), 'DEV_DATABASE_NOT_READY');
  assert.equal(safeReceiverFailure(JSON.stringify({ status: 'failed', code: 'PRIVATE_KEY_LEAK' })), null);
});

test('prepared archive and manifest are sent to fixed incoming paths, then activation must confirm health', () => {
  const buildsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-development-release-'));
  const id = randomUUID(), job = { id, projectId, target: 'dev', revision: 'a'.repeat(40), backupSelection: { source: true, database: false } };
  const runtime = path.join(buildsRoot, id, 'runtime');
  const calls = [], progress = [];
  try {
    fs.mkdirSync(runtime, { recursive: true });
    fs.writeFileSync(path.join(runtime, 'server.js'), 'fixture');
    const result = prepareDevelopmentRelease(job, runtime, 'fixture-build', reply.digest, {
      buildsRoot, packageRuntime: (_runtime, archive) => fs.writeFileSync(archive, 'fixture archive'),
      run: (exe, args) => {
        calls.push({ exe, args });
        return exe.endsWith('ssh.exe') ? JSON.stringify({ status: 'deployed', projectId, release: id }) : '';
      },
      onProgress: status => progress.push(status),
    });
    assert.deepEqual(progress, ['staging', 'activating']);
    assert.equal(result.release, id);
    assert.equal(result.manifest.publicEnvDigest, reply.digest);
    assert.equal(result.manifest.revision, job.revision);
    assert.deepEqual(result.manifest.backupSelection, job.backupSelection);
    assert.equal(calls.length, 3);
    assert.ok(calls[0].args.at(-1).endsWith(`/incoming/${id}.tgz`));
    assert.ok(calls[1].args.at(-1).endsWith(`/incoming/${id}.json`));
    assert.deepEqual(calls[2].args.slice(-3), ['activate', projectId, id]);
    const saved = JSON.parse(fs.readFileSync(path.join(buildsRoot, id, 'development-release', `${id}.json`), 'utf8'));
    assert.deepEqual(saved, result.manifest);
  } finally { fs.rmSync(buildsRoot, { recursive: true, force: true }); }
});

test('transfer and receiver failures never report a deployed release', () => {
  for (const failedAt of ['transfer', 'activate']) {
    const buildsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-development-failure-'));
    const id = randomUUID(), runtime = path.join(buildsRoot, id, 'runtime');
    const job = { id, projectId, target: 'dev', revision: 'a'.repeat(40), backupSelection: { source: false, database: false } };
    try {
      fs.mkdirSync(runtime, { recursive: true });
      assert.throws(() => prepareDevelopmentRelease(job, runtime, 'fixture-build', reply.digest, {
        buildsRoot, packageRuntime: (_runtime, archive) => fs.writeFileSync(archive, 'fixture archive'),
        run: (exe) => {
          if (failedAt === 'transfer' && exe.endsWith('scp.exe')) throw Error('NETWORK');
          return JSON.stringify({ status: 'failed', projectId, release: id });
        },
      }), failedAt === 'transfer' ? /DEVELOPMENT_TRANSFER_FAILED/ : /DEVELOPMENT_ACTIVATION_FAILED/);
    } finally { fs.rmSync(buildsRoot, { recursive: true, force: true }); }
  }
});

test('verified failed development archive is reused only for matching source, revision and public settings', () => {
  const buildsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-development-reuse-'));
  const oldId = randomUUID(), newId = randomUUID(), revision = 'a'.repeat(40);
  const source = '\\\\192.168.0.2\\ForestSource-vastForest-erp';
  const oldRoot = path.join(buildsRoot, oldId), oldRuntime = path.join(oldRoot, 'runtime');
  const oldPackage = path.join(oldRoot, 'development-release');
  const archive = path.join(oldPackage, `${oldId}.tgz`);
  const manifestFile = path.join(oldPackage, `${oldId}.json`);
  const runtime = path.join(buildsRoot, newId, 'runtime');
  const job = { id: newId, retryOf: oldId, target: 'dev', projectId: 'vastForest-erp', revision, source };
  const previous = { id: oldId, status: 'failed', reasonCode: 'DEV_HEALTH_FAILED', target: 'dev',
    projectId: job.projectId, revision, source, buildPath: oldRuntime, buildId: 'fixture-build', release: oldId };
  const run = (exe, args) => {
    const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    assert.equal(result.status, 0, `${exe} failed`);
    return result.stdout;
  };
  try {
    fs.mkdirSync(path.join(oldRuntime, '.next'), { recursive: true });
    fs.mkdirSync(oldPackage); fs.mkdirSync(path.dirname(runtime), { recursive: true });
    fs.writeFileSync(path.join(oldRuntime, 'server.js'), 'fixture');
    fs.writeFileSync(path.join(oldRuntime, 'package.json'), '{}');
    fs.writeFileSync(path.join(oldRuntime, '.next', 'BUILD_ID'), previous.buildId);
    const list = path.join(oldPackage, 'files.txt');
    fs.writeFileSync(list, 'server.js\npackage.json\n.next/BUILD_ID\n');
    run('tar.exe', ['-czf', archive, '-C', oldRuntime, '-T', list]);
    const manifest = { projectId: job.projectId, revision, buildId: previous.buildId,
      sha256: createHash('sha256').update(fs.readFileSync(archive)).digest('hex'),
      publicEnvDigest: reply.digest };
    fs.writeFileSync(manifestFile, JSON.stringify(manifest));
    assert.equal(reuseVerifiedDevelopmentBuild(job, previous, reply.digest, runtime, { buildsRoot, run }).buildId, previous.buildId);
    assert.equal(fs.readFileSync(path.join(runtime, '.next', 'BUILD_ID'), 'utf8'), previous.buildId);
    assert.equal(reuseVerifiedDevelopmentBuild({ ...job, revision: 'b'.repeat(40) }, previous, reply.digest,
      path.join(buildsRoot, randomUUID(), 'runtime'), { buildsRoot, run }), null);
    assert.equal(reuseVerifiedDevelopmentBuild({ ...job, source: 'other' }, previous, reply.digest,
      path.join(buildsRoot, randomUUID(), 'runtime'), { buildsRoot, run }), null);
    assert.equal(reuseVerifiedDevelopmentBuild(job, previous, 'f'.repeat(64), runtime, { buildsRoot, run }), null);
    fs.writeFileSync(archive, 'tampered archive');
    assert.throws(() => reuseVerifiedDevelopmentBuild(job, previous, reply.digest, runtime, { buildsRoot, run }),
      /DEVELOPMENT_REUSE_INVALID/);
  } finally { fs.rmSync(buildsRoot, { recursive: true, force: true }); }
});
