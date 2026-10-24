import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

const FIXED = {
  'dongMng-web': { profile: 'dongMng', container: 'forest-local-production-dongmng-db' },
  'edu-ai': { profile: 'edu_ai', container: 'forest-local-production-edu-ai-db' },
  vastForest: { profile: 'vastForest', container: 'forest-local-production-vastforest-db' },
  'vastForest-erp': { profile: 'vastForest_ERP', container: 'forest-local-production-vastforest-erp-db' },
};
const IMAGE = 'supabase/postgres:17.6.1.136';
const PROFILE_ROOT = 'C:/ForestServer/environments/profiles/local-production';
const PG_DUMP = '/nix/var/nix/profiles/default/bin/pg_dump';
const PG_RESTORE = '/nix/var/nix/profiles/default/bin/pg_restore';

export function validateDockerAdapter(raw, profileRoot = PROFILE_ROOT) {
  if (raw.adapter !== 'wsl-docker' || raw.distribution !== 'ForestLocalOps' || raw.expectedImage !== IMAGE || !Array.isArray(raw.projects) || raw.projects.length !== 4) throw Error('DOCKER_CONFIG_INVALID');
  const ids = new Set(raw.projects.map((project) => project.id));
  if (ids.size !== 4 || Object.keys(FIXED).some((id) => !ids.has(id))) throw Error('DOCKER_PROJECT_ALLOWLIST_INVALID');
  for (const project of raw.projects) {
    const fixed = FIXED[project.id];
    if (!fixed || Object.keys(project).some((key) => !['id', 'profile', 'container'].includes(key)) || project.profile !== fixed.profile || project.container !== fixed.container) throw Error('DOCKER_PROJECT_ALLOWLIST_INVALID');
    const profileFile = path.join(profileRoot, fixed.profile, 'stack', '.env');
    const lines = fs.readFileSync(profileFile, 'utf8').split(/\r?\n/);
    const safe = Object.fromEntries(lines.filter((line) => /^(COMPOSE_PROJECT_NAME|POSTGRES_DB)=/.test(line)).map((line) => { const at = line.indexOf('='); return [line.slice(0, at), line.slice(at + 1)]; }));
    if (safe.COMPOSE_PROJECT_NAME !== fixed.container.slice(0, -3) || safe.POSTGRES_DB !== 'postgres') throw Error('DOCKER_PROFILE_IDENTITY_MISMATCH');
  }
  return raw.projects;
}

function args(config, dockerArgs) {
  return ['--distribution', config.distribution, '--user', 'root', '--exec', 'docker', ...dockerArgs];
}

function readOnly(config, dockerArgs) {
  const result = spawnSync(config.wsl, args(config, dockerArgs), { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 4096 });
  if (result.error || result.status !== 0) throw Error('DOCKER_IDENTITY_CHECK_FAILED');
  return result.stdout.trim();
}

export function verifyDockerIdentity(config, project) {
  if (readOnly(config, ['inspect', '--format', '{{.Config.Image}}', project.container]) !== config.expectedImage) throw Error('DOCKER_IMAGE_MISMATCH');
  const identity = readOnly(config, ['exec', '--user', 'postgres', project.container, 'psql', '-X', '-At', '-d', 'postgres', '-c', 'select current_user,current_database();']);
  if (identity !== 'postgres|postgres') throw Error('DOCKER_DATABASE_IDENTITY_MISMATCH');
}

function streamCommand(config, dockerArgs, input, output, errorCode) {
  return new Promise((resolve, reject) => {
    const child = spawn(config.wsl, args(config, dockerArgs), { windowsHide: true, stdio: [input ? 'pipe' : 'ignore', output ? 'pipe' : 'ignore', 'ignore'] });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 6 * 60 * 60 * 1000);
    const ended = new Promise((done, fail) => {
      child.once('error', () => fail(Error(errorCode)));
      child.once('exit', (code) => code === 0 ? done() : fail(Error(timedOut ? 'PROCESS_TIMEOUT' : errorCode)));
    });
    const streams = [];
    // pg_restore --list reads the archive header/TOC and may close stdin before
    // the data section is sent. EPIPE is safe only when the process exits 0.
    if (input) streams.push(pipeline(fs.createReadStream(input), child.stdin).catch((error) => {
      if (error?.code === 'EPIPE') return;
      throw error;
    }));
    if (output) streams.push(pipeline(child.stdout, fs.createWriteStream(output, { flags: 'wx' })));
    Promise.all([ended, ...streams]).then(() => { clearTimeout(timer); resolve(); }, () => { clearTimeout(timer); child.kill(); reject(Error(timedOut ? 'PROCESS_TIMEOUT' : errorCode)); });
  });
}

export async function dumpDocker(config, project, archive, { scope = 'full' } = {}) {
  if (!['data', 'full'].includes(scope)) throw Error('BACKUP_SCOPE_INVALID');
  await streamCommand(config, ['exec', '--user', 'postgres', project.container, PG_DUMP, '--format=custom',
    ...(scope === 'data' ? ['--data-only'] : []), '--no-password', '--dbname=postgres'], null, archive, 'PG_DUMP_FAILED');
}

export async function verifyDockerArchive(config, project, archive) {
  await streamCommand(config, ['exec', '-i', '--user', 'postgres', project.container, PG_RESTORE, '--list'], archive, null, 'PG_RESTORE_LIST_FAILED');
}
