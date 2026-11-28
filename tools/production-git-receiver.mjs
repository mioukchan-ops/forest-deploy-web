#!/usr/bin/env node
// 개발 PC의 등록된 프로젝트와 고정 커밋만 GitHub에 동기화한다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pushDevelopmentGit } from './production-git-sync.mjs';

const settings = 'D:/ForestDeploy/deployed/config/production-git-sync.json';

export function receiveProductionGit(projectId, revision, { load = () => JSON.parse(fs.readFileSync(settings, 'utf8').replace(/^\uFEFF/, '')),
  hostname = os.hostname(), git = 'git.exe', push = pushDevelopmentGit } = {}) {
  if (hostname.toUpperCase() !== 'DESKTOP-67ORG8L') throw Error('GIT_SYNC_DEVELOPMENT_HOST_INVALID');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(projectId ?? '') || !/^[a-f0-9]{40}$/.test(revision ?? '')) throw Error('GIT_SYNC_INPUT_INVALID');
  const config = load();
  if (!config || !Object.hasOwn(config, projectId)) throw Error('GIT_SYNC_CONFIG_REQUIRED');
  const entry = config[projectId];
  if (!entry || typeof entry.source !== 'string' || !path.isAbsolute(entry.source)) throw Error('GIT_SYNC_CONFIG_REQUIRED');
  push(git, { id: projectId, source: entry.source, targets: { prod: { gitSync: entry.gitSync } } }, revision);
  return { status: 'ok', projectId, revision };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4) throw Error('GIT_SYNC_INPUT_INVALID');
    console.log(JSON.stringify(receiveProductionGit(process.argv[2], process.argv[3])));
  } catch (error) {
    console.log(JSON.stringify({ status: 'failed', code: /^[A-Z_]+$/.test(error.message) ? error.message : 'GIT_SYNC_DEVELOPMENT_FAILED' }));
    process.exitCode = 1;
  }
}
