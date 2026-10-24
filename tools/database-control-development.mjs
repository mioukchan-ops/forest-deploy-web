import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { connect } from 'node:net';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
let admissionTools;
const acquireWorkLock = (...args) => admissionTools.acquireWorkLock(...args);
const dockerInvocation = (...args) => admissionTools.dockerInvocation(...args);
const localLinuxPath = (...args) => admissionTools.localLinuxPath(...args);

const root = 'D:/ForestDeploy/environments';
const environment = 'development';
const vendor = root + '/vendor/supabase/564eab8ad7840b13324f68b1bfac074ef8d51c21/docker';
const services = ['db', 'auth', 'rest', 'api-gw', 'storage', 'imgproxy', 'realtime', 'functions'];
const fixed = Object.freeze({
  vastForest: { profile: 'vastForest', webs: [{ id: 'vastForest', port: 4700 }] },
  'vastForest-erp': { profile: 'vastForest_ERP', webs: [{ id: 'vastForest-erp', port: 4710 }] },
  'dongMng-web': { profile: 'dongMng', webs: [{ id: 'dongMng-web', port: 4720 }] },
  'edu-ai': { profile: 'edu_ai', webs: [{ id: 'edu-ai-admin-web', port: 4730 }, { id: 'edu-ai-student-web', port: 4731 },
    { id: 'edu-ai-academy-web', port: 4732 }, { id: 'edu-ai-parent-web', port: 4733 }] },
});
const webList = Object.values(fixed).flatMap(group => group.webs);
const webNode = 'D:\\ForestDeploy\\runtime\\node-v24.21.0-win-x64\\node.exe';
const webReceiver = 'D:\\ForestDeploy\\deployed\\tools\\development-receiver.mjs';
const MiB = 1024 ** 2;
function demand(ok, code) { if (!ok) throw Error(code); }
function pointerDigest(id) {
  const file = `D:/ForestDeploy/deployed/current/${id}.json`;
  if (!fs.existsSync(file)) return null;
  const stat = fs.lstatSync(file);
  demand(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 65536, 'DEV_RELEASE_POINTER_INVALID');
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function safeError(error) { return /^[A-Z0-9_]+$/.test(error?.message ?? '') ? error.message : 'DEV_DB_CONTROL_FAILED'; }
function docker(args, profile, allowFailure = false) {
  const invocation = dockerInvocation(environment, args);
  const env = { ...process.env };
  if (profile) { env.FOREST_STACK_DIR = localLinuxPath(environment, root + '/profiles/development/' + profile + '/stack'); env.WSLENV = 'FOREST_STACK_DIR/u'; }
  const result = spawnSync(invocation.executable, invocation.args, { env, windowsHide: true, encoding: 'utf8', timeout: 180000, maxBuffer: 16 * MiB });
  if (!allowFailure) demand(!result.error && result.status === 0, 'DEV_DOCKER_COMMAND_FAILED');
  return result;
}
function inspect(name) { return JSON.parse(docker(['inspect', name]).stdout)[0]; }
function compose(profile) {
  const stack = root + '/profiles/development/' + profile + '/stack';
  return ['compose', '--project-directory', localLinuxPath(environment, vendor), '--env-file', localLinuxPath(environment, stack + '/.env'),
    '-f', localLinuxPath(environment, vendor + '/docker-compose.yml'), '-f', localLinuxPath(environment, stack + '/compose.override.yaml'),
    '-f', localLinuxPath(environment, root + '/resource-limits.override.yaml')];
}
function task(web, action) {
  const node = webNode;
  const receiver = webReceiver;
  const name = 'Forest-DevRuntime-' + web.id;
  const release = `D:\\ForestDeploy\\deployed\\current\\${web.id}.json`;
  const script = `$ErrorActionPreference='Stop';$t=Get-ScheduledTask -TaskName '${name}';` +
    `if($t.Actions.Count -ne 1 -or $t.Actions[0].Execute -ine '${node}' -or $t.Actions[0].Arguments -ine '${receiver} serve ${web.id}') { exit 9 };` +
    (action === 'start' ? `if(-not (Test-Path -LiteralPath '${release}')) { exit 10 };Enable-ScheduledTask -TaskName '${name}'|Out-Null;Start-ScheduledTask -TaskName '${name}'` :
      action === 'check-start' ? `if(-not (Test-Path -LiteralPath '${release}')) { exit 10 }` :
      action === 'stop' ? `if($t.State -eq 'Running') { Stop-ScheduledTask -TaskName '${name}' };Disable-ScheduledTask -TaskName '${name}'|Out-Null` :
        action === 'enable' ? `Enable-ScheduledTask -TaskName '${name}'|Out-Null` : '$t.State.ToString()');
  const result = spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000, maxBuffer: 1024 });
  if (result.status === 9) throw Error('DEV_WEB_TASK_NOT_OWNED');
  if (result.status === 10) throw Error('DEV_FIRST_DEPLOY_REQUIRED');
  demand(!result.error && result.status === 0, 'DEV_WEB_TASK_FAILED');
  return result.stdout.trim();
}
export function developmentWeb(id) {
  const web = webList.find(item => item.id === id);
  if (!web) throw Error('DEV_WEB_UNKNOWN');
  return { ...web };
}
export function verifyDevelopmentWebTask(id, { requireRelease = true } = {}) {
  if (process.env.COMPUTERNAME !== 'DESKTOP-67ORG8L') throw Error('DEV_HOST_REQUIRED');
  const web = developmentWeb(id);
  task(web, requireRelease ? 'check-start' : 'check');
  return web;
}
export async function controlDevelopmentWeb(id, action) {
  if (action !== 'start' && action !== 'stop' && action !== 'restart') throw Error('DEV_WEB_ACTION_INVALID');
  const web = developmentWeb(id);
  const before = await developmentWebStatus(id);
  if (action === 'start' && before.state !== 'stopped' || action !== 'start' && before.state !== 'running')
    throw Error('DEV_WEB_STATE_CONFLICT');
  let changed = false;
  try {
    if (action !== 'start') { changed = true; task(web, 'stop'); await webReachable(web.port, false); }
    if (action !== 'stop') { changed = true; task(web, 'start'); await webReachable(web.port, true); }
    return { status: 'ok', state: action === 'stop' ? 'stopped' : 'running', id };
  } catch (error) {
    if (changed) try {
      task(web, before.state === 'running' ? 'start' : 'stop');
      await webReachable(web.port, before.state === 'running');
    } catch { throw Error('DEV_WEB_RECOVERY_REQUIRES_OPERATOR'); }
    throw error;
  }
}
export function readDevelopmentTaskSnapshot(run = spawnSync) {
  const projects = JSON.stringify(webList);
  const script = `$ErrorActionPreference='Stop';$webs='${projects}'|ConvertFrom-Json;` +
    `$names=@($webs|ForEach-Object { 'Forest-DevRuntime-'+$_.id });` +
    `$tasks=@(Get-ScheduledTask -TaskName $names -ErrorAction SilentlyContinue);` +
    `$result=@(foreach($web in $webs){$name='Forest-DevRuntime-'+$web.id;` +
    `$t=@($tasks|Where-Object TaskName -eq $name|Select-Object -First 1);` +
    `if($t.Count -ne 1 -or $t[0].Actions.Count -ne 1 -or $t[0].Actions[0].Execute -ine '${webNode}' -or ` +
    `$t[0].Actions[0].Arguments -ine ('${webReceiver} serve '+$web.id)){` +
    `@{id=$web.id;taskState='Unknown';reason='DEV_WEB_TASK_NOT_OWNED'}}else{` +
    `@{id=$web.id;taskState=$t[0].State.ToString();reason=$null}}});` +
    `$result|ConvertTo-Json -Compress -Depth 3`;
  const result = run('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000, maxBuffer: 4096 });
  if (result.error || result.status !== 0) throw Error('DEV_WEB_TASK_STATUS_UNAVAILABLE');
  let rows;
  try { rows = JSON.parse(result.stdout.trim()); } catch { throw Error('DEV_WEB_TASK_STATUS_INVALID'); }
  if (!Array.isArray(rows) || rows.length !== webList.length || new Set(rows.map(row => row.id)).size !== webList.length ||
    rows.some(row => !webList.some(web => web.id === row.id))) throw Error('DEV_WEB_TASK_STATUS_INVALID');
  return rows;
}
async function probeDevelopmentWeb(port) {
  try { const response = await fetch(`http://127.0.0.1:${port}/login`, { redirect: 'manual', signal: AbortSignal.timeout(2500) });
    return response.status > 0 && response.status < 500; } catch { return false; }
}
export async function developmentWebStatuses(deps = {}) {
  if (!deps.snapshot && process.env.COMPUTERNAME !== 'DESKTOP-67ORG8L') throw Error('DEV_HOST_REQUIRED');
  const snapshot = (deps.snapshot ?? readDevelopmentTaskSnapshot)();
  const byId = new Map(snapshot.map(row => [row.id, row]));
  const pointer = deps.pointer ?? pointerDigest, probe = deps.probe ?? probeDevelopmentWeb;
  const servers = await Promise.all(webList.map(async web => {
    const taskRow = byId.get(web.id);
    if (!taskRow || taskRow.reason) return { id: web.id, state: 'unknown', reason: 'DEV_WEB_TASK_NOT_OWNED' };
    let installed;
    try { installed = !!pointer(web.id); } catch { return { id: web.id, state: 'unavailable', reason: 'DEV_RELEASE_POINTER_INVALID' }; }
    if (!installed) return { id: web.id, state: 'unavailable', reason: 'DEV_FIRST_DEPLOY_REQUIRED' };
    const responds = await probe(web.port);
    if (taskRow.taskState === 'Running' && responds) return { id: web.id, state: 'running' };
    if (['Ready', 'Disabled'].includes(taskRow.taskState) && !responds) return { id: web.id, state: 'stopped' };
    return { id: web.id, state: 'unknown', reason: responds ? 'DEV_WEB_PORT_OWNERSHIP_UNKNOWN' : 'DEV_WEB_HEALTH_FAILED' };
  }));
  return { status: 'ok', servers };
}
export async function developmentWebStatus(id) {
  developmentWeb(id);
  const all = await developmentWebStatuses();
  const server = all.servers.find(row => row.id === id);
  return { status: 'ok', ...server };
}
async function webReachable(port, shouldRun) {
  const deadline = Date.now() + (shouldRun ? 60000 : 20000);
  while (Date.now() < deadline) {
    let reachable = false;
    if (!shouldRun) reachable = await new Promise(resolve => {
      const socket = connect({ host: '127.0.0.1', port });
      socket.setTimeout(1000);
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => resolve(false));
      socket.once('timeout', () => { socket.destroy(); resolve(false); });
    });
    else try { const response = await fetch(`http://127.0.0.1:${port}/login`, { redirect: 'manual', signal: AbortSignal.timeout(2500) });
      reachable = response.status > 0 && response.status < 500; } catch { /* Listener absent or not yet ready. */ }
    if (reachable === shouldRun) return;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw Error(shouldRun ? 'DEV_WEB_HEALTH_FAILED' : 'DEV_WEB_PORT_STILL_LISTENING');
}
function identity(profile) {
  const prefix = 'forest-development-' + profile.toLowerCase().replaceAll('_', '-');
  const name = prefix + '-db', value = inspect(name);
  demand(value.Name === '/' + name && value.Config.Image === 'supabase/postgres:17.6.1.136' &&
    value.Config.Labels?.['com.forest.environment'] === environment && value.Config.Labels?.['com.forest.project'] === profile &&
    value.Config.Labels?.['com.docker.compose.service'] === 'db' &&
    value.HostConfig.Memory === 512 * MiB &&
    value.Mounts.some(m => m.Type === 'volume' && m.Name === prefix + '-database-data' && m.Destination === '/var/lib/postgresql/data'),
    'DEV_DATABASE_IDENTITY_MISMATCH');
  return value;
}
function counts(name) {
  const query = "BEGIN READ ONLY; SELECT json_build_object('publicTables',(SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public'),'authUsers',(SELECT count(*) FROM auth.users)); COMMIT;";
  return JSON.parse(docker(['exec', name, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1', '-c', query]).stdout.trim());
}
function admission(profile, members) {
  const limits = JSON.parse(fs.readFileSync(root + '/resource-limits.override.yaml', 'utf8')).services;
  const info = JSON.parse(docker(['info', '--format', '{{json .}}']).stdout);
  demand(info.DockerRootDir === '/var/lib/docker' && info.NCPU === 2, 'DEV_ENGINE_MISMATCH');
  const ids = docker(['ps', '-q']).stdout.trim().split(/\s+/).filter(Boolean);
  const running = ids.length ? JSON.parse(docker(['inspect', ...ids]).stdout) : [];
  demand(running.every(c => c.HostConfig.Memory > 0), 'DEV_UNBOUNDED_CONTAINER');
  const used = running.reduce((sum, c) => sum + c.HostConfig.Memory, 0);
  const prefix = 'forest-development-' + profile.toLowerCase().replaceAll('_', '-');
  const targets = [{ name: prefix + '-db', service: 'db' }, ...members];
  const extra = targets.reduce((sum, target) => sum + (running.some(c => c.Name === '/' + target.name) ? 0 :
    parseInt(limits[target.service].mem_limit, 10) * MiB), 0);
  const memoryRead = spawnSync('C:/Windows/System32/wsl.exe', ['--distribution', 'ForestLocalDev', '--user', 'root', '--exec', 'cat', '/proc/meminfo'],
    { encoding: 'utf8', windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024 });
  demand(!memoryRead.error && memoryRead.status === 0, 'DEV_MEMORY_READ_FAILED');
  const memory = memoryRead.stdout;
  const available = Number(/^MemAvailable:\s+(\d+) kB$/m.exec(memory)?.[1]) * 1024;
  demand(Number.isFinite(available) && used + extra + 256 * MiB <= info.MemTotal && available >= extra + 256 * MiB &&
    os.freemem() >= extra + 1024 * MiB, 'DEV_MEMORY_INSUFFICIENT');
}
function profileConfig(profile) {
  const config = JSON.parse(docker([...compose(profile), 'config', '--format', 'json'], profile).stdout);
  const prefix = 'forest-development-' + profile.toLowerCase().replaceAll('_', '-');
  demand(config.name === prefix && config.volumes?.['database-data']?.name === prefix + '-database-data' &&
    services.every(s => config.services?.[s]?.labels?.['com.forest.environment'] === environment &&
      config.services?.[s]?.labels?.['com.forest.project'] === profile), 'DEV_COMPOSE_IDENTITY_MISMATCH');
  return config;
}
function serviceContainers(config, profile) {
  const names = new Set(docker(['ps', '-a', '--format', '{{.Names}}']).stdout.trim().split(/\r?\n/).filter(Boolean));
  const required = new Set(['auth', 'rest', 'api-gw']);
  const limits = JSON.parse(fs.readFileSync(root + '/resource-limits.override.yaml', 'utf8')).services;
  return services.filter(s => s !== 'db').flatMap(service => {
    const expected = config.services[service];
    if (!names.has(expected.container_name)) {
      if (required.has(service)) throw Error('DEV_REQUIRED_SERVICE_MISSING');
      return [];
    }
    const value = inspect(expected.container_name);
    demand(value.Name === '/' + expected.container_name && value.Config.Image === expected.image &&
      value.Config.Labels?.['com.forest.environment'] === environment &&
      value.Config.Labels?.['com.forest.project'] === profile &&
      value.Config.Labels?.['com.docker.compose.service'] === service &&
      value.HostConfig.Memory === parseInt(limits[service].mem_limit, 10) * MiB, 'DEV_SERVICE_IDENTITY_MISMATCH');
    return [{ name: expected.container_name, service }];
  });
}
async function waitHealthy(name, timeout = 180000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = inspect(name);
    if (value.State.Running && ['healthy', undefined].includes(value.State.Health?.Status)) return;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  throw Error('DEV_HEALTH_TIMEOUT');
}
export async function verifyGateway(profile, deps = {}) {
  const { loadConfiguration, projects } = deps.configuration ?? await import('file:///D:/ForestDeploy/environments/select-environment.mjs');
  const selected = loadConfiguration({ environment, project: profile });
  const contract = projects[profile];
  const value = selected[contract?.url];
  const publicKey = selected[contract?.public];
  let url;
  try { url = new URL(value); } catch { throw Error('DEV_GATEWAY_URL_INVALID'); }
  demand(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '192.168.0.2'].includes(url.hostname), 'DEV_GATEWAY_URL_INVALID');
  demand(typeof publicKey === 'string' && publicKey.length > 0, 'DEV_GATEWAY_KEY_REQUIRED');
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    let response;
    try { response = await (deps.fetch ?? fetch)(new URL('/auth/v1/health', url), {
      headers: { apikey: publicKey }, redirect: 'error', signal: AbortSignal.timeout(3000) });
    } catch { /* Gateway may still be warming. */ }
    if (response?.status === 200) return;
    demand(![401, 403].includes(response?.status), 'DEV_GATEWAY_AUTH_FAILED');
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  throw Error('DEV_GATEWAY_HEALTH_FAILED');
}
async function startExistingService(member, ops, cpuPending) {
  const current = ops.inspect(member.name);
  if (current.State.Running) { await ops.waitHealthy(member.name); return; }
  if (['storage', 'realtime'].includes(member.service)) {
    const nanos = current.HostConfig?.NanoCpus;
    demand(Number.isInteger(nanos) && nanos > 0 && nanos <= 1_000_000_000, 'DEV_SERVICE_CPU_LIMIT_INVALID');
    if (nanos < 500_000_000) {
      ops.docker(['update', '--cpus', '0.5', member.name]);
      cpuPending.set(member.name, nanos);
    }
  }
  try { ops.docker(['start', member.name]); await ops.waitHealthy(member.name); }
  finally {
    if (cpuPending.has(member.name)) {
      ops.docker(['update', '--cpus', String(cpuPending.get(member.name) / 1_000_000_000), member.name]);
      cpuPending.delete(member.name);
    }
  }
}
export async function control(id, action, deps = {}) {
  if (!deps.runtime && process.env.COMPUTERNAME !== 'DESKTOP-67ORG8L') throw Error('DEV_HOST_REQUIRED');
  const selected = fixed[id];
  demand(!!selected && ['status', 'start', 'stop', 'restart'].includes(action), 'DEV_REQUEST_INVALID');
  if (!deps.runtime) admissionTools ??= await import('file:///D:/ForestDeploy/environments/resource-admission.mjs');
  const ops = deps.runtime ?? { identity, profileConfig, serviceContainers, task, inspect, counts, admission, docker,
    waitHealthy, verifyGateway, webReachable, lock: () => acquireWorkLock({ environment, project: selected.profile, mode: 'full-stack' }) };
  const profile = selected.profile;
  const db = ops.identity(profile);
  if (action === 'status') return { status: 'ok', state: db.State.Running && db.State.Health?.Status === 'healthy' ? 'running' : db.State.Running ? 'unknown' : 'stopped' };
  const lock = deps.lock ?? ops.lock();
  let changed = false, members = [], wasRunning = [], webWasRunning = [], webWasEnabled = [], webInstalled = [], pointers = [];
  const cpuPending = new Map();
  try {
    const config = ops.profileConfig(profile);
    members = ops.serviceContainers(config, profile);
    const dbName = db.Name.slice(1);
    for (const web of selected.webs) ops.task(web, 'check');
    pointers = selected.webs.map(web => ops.pointerDigest ? ops.pointerDigest(web) : pointerDigest(web.id));
    webInstalled = pointers.map(Boolean);
    wasRunning = members.map(member => !!ops.inspect(member.name).State.Running);
    const initialWebStates = selected.webs.map(web => ops.task(web, 'check'));
    webWasRunning = initialWebStates.map(state => state === 'Running');
    webWasEnabled = initialWebStates.map(state => state !== 'Disabled');
    if (action === 'start') demand(!db.State.Running, 'DEV_DATABASE_STATE_CONFLICT');
    if (action !== 'start') demand(db.State.Running, 'DEV_DATABASE_STATE_CONFLICT');
    const beforeCounts = db.State.Running ? ops.counts(dbName) : null;
    if (action === 'start' || action === 'restart') ops.admission(profile, members);
    if (action === 'stop' || action === 'restart') {
      changed = true;
      for (const web of selected.webs) { ops.task(web, 'stop'); await ops.webReachable(web.port, false); }
      for (const [index, member] of [...members.entries()].reverse()) if (wasRunning[index])
        ops.docker(['stop', '-t', '30', member.name]);
      ops.docker(['stop', '-t', '30', dbName]);
      demand(!ops.identity(profile).State.Running, 'DEV_STOP_UNVERIFIED');
    }
    if (action === 'start' || action === 'restart') {
      changed = true;
      ops.docker(['start', dbName]);
      await ops.waitHealthy(dbName, 120000);
      const baseline = ops.counts(dbName);
      for (const [index, member] of members.entries()) if (action === 'start' || wasRunning[index])
        await startExistingService(member, ops, cpuPending);
      await ops.verifyGateway(profile);
      demand(ops.counts(dbName).publicTables === (beforeCounts ?? baseline).publicTables, 'DEV_DATABASE_SCHEMA_CHANGED');
      for (const [index, web] of selected.webs.entries()) if (webInstalled[index] && (action === 'start' || webWasRunning[index])) {
        if (action !== 'start' || !webWasRunning[index]) ops.task(web, 'start');
        await ops.webReachable(web.port, true);
      }
      if (action === 'restart') for (const [index, web] of selected.webs.entries())
        if (webWasEnabled[index] && !webWasRunning[index]) ops.task(web, 'enable');
    }
    demand(selected.webs.every((web, index) => (ops.pointerDigest ? ops.pointerDigest(web) : pointerDigest(web.id)) === pointers[index]),
      'DEV_RELEASE_CHANGED_DURING_CONTROL');
    return { status: 'ok', state: action === 'stop' ? 'stopped' : 'running',
      ...(action !== 'stop' && webInstalled.includes(false) ? { reason: 'DEV_FIRST_DEPLOY_REQUIRED' } : {}) };
  } catch (error) {
    if (changed) {
      try {
        const dbRunning = !!ops.identity(profile).State.Running;
        if (db.State.Running && !dbRunning) { ops.docker(['start', db.Name.slice(1)]); await ops.waitHealthy(db.Name.slice(1), 120000); }
        for (const [index, member] of [...members.entries()].reverse()) {
          const running = !!ops.inspect(member.name).State.Running;
          if (wasRunning[index] && !running) { ops.docker(['start', member.name]); await ops.waitHealthy(member.name); }
          if (!wasRunning[index] && running) ops.docker(['stop', '-t', '30', member.name]);
        }
        if (!db.State.Running && dbRunning) ops.docker(['stop', '-t', '30', db.Name.slice(1)]);
        for (const [index, web] of selected.webs.entries()) {
          if (webWasRunning[index]) {
            if (ops.task(web, 'check') !== 'Running') ops.task(web, 'start');
            await ops.webReachable(web.port, true);
          } else {
            if (ops.task(web, 'check') === 'Running') { ops.task(web, 'stop'); await ops.webReachable(web.port, false); }
            if (webWasEnabled[index]) ops.task(web, 'enable');
          }
        }
      } catch { throw Error('DEV_RECOVERY_REQUIRES_OPERATOR'); }
    }
    throw error;
  } finally {
    let restoreFailed = false;
    for (const [name, nanos] of cpuPending) try { ops.docker(['update', '--cpus', String(nanos / 1_000_000_000), name]); }
      catch { restoreFailed = true; }
    lock.release();
    if (restoreFailed) throw Error('DEV_CPU_RESTORE_REQUIRES_OPERATOR');
  }
}

// Reuse the same verified development DB, service, task and admission contracts for transfer.
export async function developmentTransferRuntime(id) {
  if (process.env.COMPUTERNAME !== 'DESKTOP-67ORG8L') throw Error('DEV_HOST_REQUIRED');
  const selected = fixed[id];
  demand(!!selected, 'DEV_REQUEST_INVALID');
  const { loadConfiguration } = await import('file:///D:/ForestDeploy/environments/select-environment.mjs');
  loadConfiguration({ environment, project: selected.profile });
  admissionTools ??= await import('file:///D:/ForestDeploy/environments/resource-admission.mjs');
  const profile = selected.profile;
  return { profile, webs: selected.webs, identity: () => identity(profile), profileConfig: () => profileConfig(profile),
    serviceContainers: config => serviceContainers(config, profile), inspect, task, waitHealthy,
    verifyGateway: () => verifyGateway(profile), webReachable, pointerDigest,
    docker: args => docker(args, profile), localPath: file => {
      const backupRoot = 'D:/개발 백업';
      const relative = path.relative(backupRoot, file);
      if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
        const actualRoot = fs.realpathSync(backupRoot);
        const actual = fs.realpathSync(file);
        demand(actual.startsWith(actualRoot + path.sep), 'DEV_BACKUP_PATH_INVALID');
        return '/mnt/d/개발 백업/' + relative.replaceAll('\\', '/');
      }
      return localLinuxPath(environment, file);
    },
    admission: members => admission(profile, members),
    verifyDataQuery: database => {
      const name = identity(profile).Name.slice(1);
      const query = "BEGIN READ ONLY; SELECT json_build_object('publicTables',(SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public'),'authUsers',(SELECT count(*) FROM auth.users)); COMMIT;";
      const output = docker(['exec', name, 'psql', '-X', '-U', 'supabase_admin', '-d', database, '-Atq',
        '-v', 'ON_ERROR_STOP=1', '-c', query], profile).stdout.trim().split(/\r?\n/).find(line => line.startsWith('{'));
      const result = JSON.parse(output);
      demand(Number.isInteger(result.publicTables) && Number.isInteger(result.authUsers), 'DEV_DATABASE_QUERY_FAILED');
      return result;
    },
    sequenceSnapshot: (database = 'postgres') => {
      const name = identity(profile).Name.slice(1);
      const query = "SELECT coalesce(json_agg(json_build_object('schema',schemaname,'name',sequencename,'last',last_value) ORDER BY schemaname,sequencename),'[]'::json) FROM pg_sequences WHERE schemaname NOT IN ('pg_catalog','information_schema');";
      return JSON.parse(docker(['exec', name, 'psql', '-X', '-U', 'supabase_admin', '-d', database, '-Atq',
        '-v', 'ON_ERROR_STOP=1', '-c', query], profile).stdout.trim());
    },
    lock: () => acquireWorkLock({ environment, project: profile, mode: 'restore' }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const [first, second] = process.argv.slice(2);
  const request = first === 'web-status-all' && second === undefined ? developmentWebStatuses() :
    first === 'web-status' ? developmentWebStatus(second) :
    first === 'web-start' || first === 'web-stop' || first === 'web-restart' ? controlDevelopmentWeb(second, first.slice(4)) :
      control(first, second);
  request.then(value => console.log(JSON.stringify(value)),
    error => { console.log(JSON.stringify({ status: 'failed', code: safeError(error) })); process.exitCode = 1; });
}
