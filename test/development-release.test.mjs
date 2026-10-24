import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fetchDevelopmentPublicEnv, prepareDevelopmentRelease, publicEnvDigest,
  safeReceiverFailure, validateDevelopmentPublicEnv } from '../tools/development-release.mjs';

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
  const id = randomUUID(), job = { id, projectId, target: 'dev', revision: 'a'.repeat(40) };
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
    const job = { id, projectId, target: 'dev', revision: 'a'.repeat(40) };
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
