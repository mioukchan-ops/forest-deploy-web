import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pushDevelopmentGit, synchronizeProductionGit, verifyProductionGit } from '../tools/production-git-sync.mjs';
import { receiveProductionGit } from '../tools/production-git-receiver.mjs';

const operatingGit = 'C:/ForestServer/runtime/mingit/cmd/git.exe';
const git = process.platform === 'win32' && fs.existsSync(operatingGit) ? operatingGit : 'git';
function command(args, cwd, env = {}) {
  const result = spawnSync(git, args, { cwd, encoding: 'utf8', windowsHide: true, env: { ...process.env, ...env } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('real Git push and fast-forward use only registered repository, preserve dirty files, and reject drift', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-git-sync-test-'));
  const bare = path.join(root, 'remote.git'), source = path.join(root, 'source'), first = path.join(root, 'first'), second = path.join(root, 'second'), writer = path.join(root, 'writer');
  const ssh = path.join(root, 'ssh-fixture.cjs');
  const saved = { ssh: process.env.GIT_SSH_COMMAND, bare: process.env.FOREST_TEST_BARE, git: process.env.FOREST_TEST_GIT };
  try {
    // The fake SSH transport executes real Git upload-pack/receive-pack on a temporary bare repository.
    fs.writeFileSync(ssh, `const {spawnSync}=require('node:child_process');const arg=process.argv.at(-1)||'';const action=arg.includes('git-upload-pack')?'upload-pack':arg.includes('git-receive-pack')?'receive-pack':null;if(!action)process.exit(1);const r=spawnSync(process.env.FOREST_TEST_GIT,[action,process.env.FOREST_TEST_BARE],{stdio:'inherit',windowsHide:true});process.exit(r.status??1);`);
    command(['init', '--bare', bare], root);
    command(['init', '-b', 'main', source], root);
    command(['config', 'user.name', 'Fixture'], source);
    command(['config', 'user.email', 'fixture@example.invalid'], source);
    fs.writeFileSync(path.join(source, 'a.txt'), 'one\n');
    command(['add', 'a.txt'], source); command(['commit', '-m', 'initial'], source);
    command(['remote', 'add', 'origin', bare], source); command(['push', '-u', 'origin', 'main'], source);
    command(['clone', '-b', 'main', bare, first], root); command(['clone', '-b', 'main', bare, second], root);
    for (const directory of [source, first, second]) command(['remote', 'set-url', 'origin', 'git@github.com:fixture/project.git'], directory);
    process.env.GIT_SSH_COMMAND = `"${process.execPath.replaceAll('\\', '/')}" "${ssh.replaceAll('\\', '/')}"`;
    process.env.FOREST_TEST_BARE = bare;
    process.env.FOREST_TEST_GIT = git;
    const project = { id: 'fixture', source, targets: { prod: { gitSync: { repository: 'https://github.com/fixture/project.git', branch: 'main', checkouts: [first, second] } } } };
    fs.writeFileSync(path.join(source, 'a.txt'), 'two\n');
    command(['add', 'a.txt'], source); command(['commit', '-m', 'update'], source);
    const revision = command(['rev-parse', 'HEAD'], source);
    synchronizeProductionGit(git, project, revision, () => pushDevelopmentGit(git, project, revision));
    assert.equal(command(['rev-parse', 'HEAD'], first), revision);
    assert.equal(command(['rev-parse', 'HEAD'], second), revision);
    verifyProductionGit(git, project, revision);
    // Already-pushed immutable releases do not depend on a responsive SMB source worktree.
    const pendingSourceFile = path.join(source, 'not-part-of-release.txt');
    fs.writeFileSync(pendingSourceFile, 'local-only\n');
    synchronizeProductionGit(git, project, revision, () => assert.fail('must not push an already-pushed revision'));
    verifyProductionGit(git, project, revision);
    assert.equal(fs.readFileSync(pendingSourceFile, 'utf8'), 'local-only\n');
    fs.unlinkSync(pendingSourceFile);
    fs.writeFileSync(path.join(first, 'a.txt'), 'uncommitted\n');
    assert.throws(() => synchronizeProductionGit(git, project, revision, () => assert.fail('must not push')), /GIT_SYNC_DIRTY/);
    assert.equal(fs.readFileSync(path.join(first, 'a.txt'), 'utf8'), 'uncommitted\n');
    command(['checkout', '--', 'a.txt'], first);
    fs.writeFileSync(path.join(second, 'keep.txt'), 'other work\n');
    assert.throws(() => synchronizeProductionGit(git, project, revision, () => assert.fail('must not push')), /GIT_SYNC_DIRTY/);
    assert.equal(fs.readFileSync(path.join(second, 'keep.txt'), 'utf8'), 'other work\n');
    fs.unlinkSync(path.join(second, 'keep.txt'));
    fs.writeFileSync(path.join(source, 'keep.txt'), 'new local work\n');
    assert.throws(() => pushDevelopmentGit(git, project, revision), /GIT_SYNC_DIRTY/);
    assert.equal(fs.readFileSync(path.join(source, 'keep.txt'), 'utf8'), 'new local work\n');
    fs.unlinkSync(path.join(source, 'keep.txt'));
    command(['remote', 'set-url', 'origin', 'git@github.com:other/project.git'], second);
    assert.throws(() => synchronizeProductionGit(git, project, revision, () => assert.fail('must not push')), /GIT_SYNC_REMOTE_INVALID/);
    command(['remote', 'set-url', 'origin', 'git@github.com:fixture/project.git'], second);
    // A different writer advancing GitHub while the build runs is detected before activation.
    command(['clone', '-b', 'main', bare, writer], root);
    command(['config', 'user.name', 'Fixture'], writer); command(['config', 'user.email', 'fixture@example.invalid'], writer);
    fs.writeFileSync(path.join(writer, 'remote.txt'), 'remote work\n');
    command(['add', 'remote.txt'], writer); command(['commit', '-m', 'remote advance'], writer); command(['push', 'origin', 'main'], writer);
    const remoteRevision = command(['rev-parse', 'HEAD'], writer);
    assert.throws(() => verifyProductionGit(git, project, revision), /GIT_SYNC_REMOTE_MISMATCH/);
    fs.writeFileSync(path.join(source, 'a.txt'), 'three\n');
    command(['add', 'a.txt'], source); command(['commit', '-m', 'third'], source);
    assert.throws(() => verifyProductionGit(git, project, revision), /GIT_SYNC_REVISION_MISMATCH/);
    const localRevision = command(['rev-parse', 'HEAD'], source);
    assert.throws(() => pushDevelopmentGit(git, project, localRevision), /GIT_SYNC_PUSH_FAILED/);
    assert.equal(command(['--git-dir', bare, 'rev-parse', 'refs/heads/main'], root), remoteRevision);
  } finally {
    if (saved.ssh === undefined) delete process.env.GIT_SSH_COMMAND; else process.env.GIT_SSH_COMMAND = saved.ssh;
    if (saved.bare === undefined) delete process.env.FOREST_TEST_BARE; else process.env.FOREST_TEST_BARE = saved.bare;
    if (saved.git === undefined) delete process.env.FOREST_TEST_GIT; else process.env.FOREST_TEST_GIT = saved.git;
    assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('receiver accepts only a fixed registered project and an exact revision', () => {
  const revision = 'a'.repeat(40), root = path.resolve(os.tmpdir(), 'registered');
  const config = { example: { source: root, gitSync: { repository: 'https://github.com/owner/repo.git', branch: 'main', checkouts: [root] } } };
  let count = 0;
  const options = { hostname: 'DESKTOP-67ORG8L', load: () => config, push: (_git, project, sha) => { count++; assert.equal(project.source, root); assert.equal(sha, revision); } };
  assert.deepEqual(receiveProductionGit('example', revision, options), { status: 'ok', projectId: 'example', revision });
  assert.throws(() => receiveProductionGit('../example', revision, options), /GIT_SYNC_INPUT_INVALID/);
  assert.throws(() => receiveProductionGit('missing', revision, options), /GIT_SYNC_CONFIG_REQUIRED/);
  assert.throws(() => receiveProductionGit('example', 'HEAD', options), /GIT_SYNC_INPUT_INVALID/);
  assert.throws(() => receiveProductionGit('example', revision, { ...options, hostname: 'other' }), /GIT_SYNC_DEVELOPMENT_HOST_INVALID/);
  assert.equal(count, 1);
});
