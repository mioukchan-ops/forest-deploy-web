// 운영 배포의 Git 동기화: 설정에 등록된 저장소와 체크아웃만 사용한다.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const ssh = 'C:/Program Files/OpenSSH/ssh.exe';
const receiver = 'D:/ForestDeploy/deployed/tools/production-git-receiver.mjs';
const node = 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const receiverCodes = new Set(['GIT_SYNC_CONFIG_REQUIRED', 'GIT_SYNC_REMOTE_INVALID', 'GIT_SYNC_COMMAND_FAILED',
  'GIT_SYNC_ROOT_INVALID', 'GIT_SYNC_BRANCH_INVALID', 'GIT_SYNC_UPSTREAM_INVALID', 'GIT_SYNC_DIRTY',
  'GIT_SYNC_REVISION_MISMATCH', 'GIT_SYNC_REMOTE_UNAVAILABLE', 'GIT_SYNC_REMOTE_MISMATCH',
  'GIT_SYNC_PUSH_FAILED', 'GIT_SYNC_DEVELOPMENT_HOST_INVALID', 'GIT_SYNC_INPUT_INVALID']);

function identity(value) {
  if (typeof value !== 'string') throw Error('GIT_SYNC_CONFIG_REQUIRED');
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(value);
  if (!match) throw Error('GIT_SYNC_REMOTE_INVALID');
  return `${match[1]}/${match[2]}`.toLowerCase();
}

function invoke(exe, root, args, code = 'GIT_SYNC_COMMAND_FAILED') {
  const result = spawnSync(exe, ['-c', `safe.directory=${root.replaceAll('\\', '/')}`, '-C', root, ...args], {
    encoding: 'utf8', windowsHide: true, timeout: 120_000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
  });
  if (result.error || result.status !== 0) throw Error(code);
  return result.stdout.trim();
}

function configFor(project) {
  const config = project?.targets?.prod?.gitSync;
  if (!config || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(config.branch ?? '') ||
      config.branch.includes('..') || config.branch.endsWith('/') ||
      !Array.isArray(config.checkouts) || !config.checkouts.length ||
      config.checkouts.some(p => typeof p !== 'string' || !path.isAbsolute(p)) ||
      config.checkouts.some(p => path.resolve(p).toLowerCase() === path.resolve(project.source).toLowerCase()) ||
      new Set(config.checkouts.map(p => path.resolve(p).toLowerCase())).size !== config.checkouts.length)
    throw Error('GIT_SYNC_CONFIG_REQUIRED');
  return { ...config, identity: identity(config.repository) };
}

function inspect(git, root, config, expected, requireExpected, { checkWorkingTree = true } = {}) {
  const run = (args, code) => invoke(git, root, args, code);
  const top = run(['rev-parse', '--show-toplevel']);
  if (path.resolve(top).toLowerCase() !== path.resolve(root).toLowerCase()) throw Error('GIT_SYNC_ROOT_INVALID');
  const branch = run(['symbolic-ref', '--quiet', '--short', 'HEAD'], 'GIT_SYNC_BRANCH_INVALID');
  if (branch !== config.branch) throw Error('GIT_SYNC_BRANCH_INVALID');
  const remote = run(['config', '--get', `branch.${branch}.remote`], 'GIT_SYNC_UPSTREAM_INVALID');
  const merge = run(['config', '--get', `branch.${branch}.merge`], 'GIT_SYNC_UPSTREAM_INVALID');
  if (!/^[A-Za-z0-9_-]+$/.test(remote) || merge !== `refs/heads/${branch}`) throw Error('GIT_SYNC_UPSTREAM_INVALID');
  for (const args of [['remote', 'get-url', '--all', remote], ['remote', 'get-url', '--all', '--push', remote]]) {
    const urls = run(args, 'GIT_SYNC_REMOTE_INVALID').split(/\r?\n/);
    if (urls.length !== 1 || identity(urls[0]) !== config.identity) throw Error('GIT_SYNC_REMOTE_INVALID');
  }
  if (checkWorkingTree && run(['status', '--porcelain=v1', '--untracked-files=normal'])) throw Error('GIT_SYNC_DIRTY');
  const head = run(['rev-parse', 'HEAD']);
  if (!/^[a-f0-9]{40}$/.test(head) || requireExpected && head !== expected) throw Error('GIT_SYNC_REVISION_MISMATCH');
  return { remote, head };
}

function remoteHead(git, root, remote, branch) {
  const result = invoke(git, root, ['ls-remote', '--heads', remote, `refs/heads/${branch}`], 'GIT_SYNC_REMOTE_UNAVAILABLE');
  const match = /^([a-f0-9]{40})\s+refs\/heads\/(.+)$/.exec(result);
  if (!match || match[2] !== branch) throw Error('GIT_SYNC_REMOTE_MISMATCH');
  return match[1];
}

// Explicit configuration is mandatory: never infer a target checkout or a GitHub repository.
export function pushDevelopmentGit(git, project, revision) {
  const config = configFor(project);
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw Error('GIT_SYNC_REVISION_MISMATCH');
  const source = inspect(git, project.source, config, revision, true);
  const before = remoteHead(git, project.source, source.remote, config.branch);
  if (before !== revision) {
    invoke(git, project.source, ['push', source.remote, `${revision}:refs/heads/${config.branch}`], 'GIT_SYNC_PUSH_FAILED');
  }
  if (remoteHead(git, project.source, source.remote, config.branch) !== revision) throw Error('GIT_SYNC_REMOTE_MISMATCH');
  inspect(git, project.source, config, revision, true);
}

function requestDevelopmentPush(projectId, revision) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(projectId ?? '') || !/^[a-f0-9]{40}$/.test(revision ?? '')) throw Error('GIT_SYNC_CONFIG_REQUIRED');
  const result = spawnSync(ssh, ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10',
    'forest-development-history', node, receiver, projectId, revision], {
    encoding: 'utf8', windowsHide: true, timeout: 180_000, maxBuffer: 64 * 1024,
  });
  let answer;
  try { answer = JSON.parse(result.stdout); } catch { throw Error('GIT_SYNC_DEVELOPMENT_FAILED'); }
  if (result.error || result.status !== 0) throw Error(receiverCodes.has(answer?.code) ? answer.code : 'GIT_SYNC_DEVELOPMENT_FAILED');
  if (answer.status !== 'ok' || answer.projectId !== projectId || answer.revision !== revision) throw Error('GIT_SYNC_DEVELOPMENT_FAILED');
}

export function synchronizeProductionGit(git, project, revision, push = requestDevelopmentPush) {
  const config = configFor(project);
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw Error('GIT_SYNC_REVISION_MISMATCH');
  // Production builds from this exact immutable SHA in its local checkout; a full SMB worktree scan can time out.
  inspect(git, project.source, config, revision, true, { checkWorkingTree: false });
  const checkouts = config.checkouts.map(root => ({ root, ...inspect(git, root, config, revision, false) }));
  const before = remoteHead(git, checkouts[0].root, checkouts[0].remote, config.branch);
  if (before !== revision) push(project.id, revision);
  if (remoteHead(git, checkouts[0].root, checkouts[0].remote, config.branch) !== revision) throw Error('GIT_SYNC_REMOTE_MISMATCH');
  // Recheck every destination before touching any checkout; never discard local files.
  for (const item of checkouts) {
    const current = inspect(git, item.root, config, revision, false);
    if (current.head !== item.head) throw Error('GIT_SYNC_CHECKOUT_CHANGED');
    invoke(git, item.root, ['fetch', '--no-tags', '--no-write-fetch-head', item.remote, `refs/heads/${config.branch}`], 'GIT_SYNC_FETCH_FAILED');
    invoke(git, item.root, ['merge-base', '--is-ancestor', item.head, revision], 'GIT_SYNC_NON_FAST_FORWARD');
  }
  for (const item of checkouts) {
    const current = inspect(git, item.root, config, revision, false);
    if (current.head !== item.head) throw Error('GIT_SYNC_CHECKOUT_CHANGED');
    if (current.head !== revision) invoke(git, item.root, ['merge', '--ff-only', revision], 'GIT_SYNC_CHECKOUT_FAILED');
  }
  verifyProductionGit(git, project, revision);
}

// Check again immediately before activation; a moving upstream must stop the release.
export function verifyProductionGit(git, project, revision) {
  const config = configFor(project);
  inspect(git, project.source, config, revision, true, { checkWorkingTree: false });
  const checkouts = config.checkouts.map(root => ({ root, ...inspect(git, root, config, revision, true) }));
  if (remoteHead(git, checkouts[0].root, checkouts[0].remote, config.branch) !== revision) throw Error('GIT_SYNC_REMOTE_MISMATCH');
}
