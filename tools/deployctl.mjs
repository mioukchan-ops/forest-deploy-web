#!/usr/bin/env node
// Web and AI requests share the authenticated API; secrets remain in the process environment.
const origin = process.env.FOREST_DEPLOY_API_ORIGIN ?? 'http://127.0.0.1:4630';
const token = process.env.FOREST_DEPLOY_RUN_TOKEN;
const [command, id, target, revision, ...options] = process.argv.slice(2);
const choice = Object.fromEntries(options.map(value => value.split('=')));
const explicitBackups = options.length === 2 && options.every(value => /^--(?:source-backup|db-backup)=(?:on|off)$/.test(value)) && Object.keys(choice).length === 2 &&
  ['on', 'off'].includes(choice['--source-backup']) && ['on', 'off'].includes(choice['--db-backup']);
let endpoint, body;
if (['projects', 'status'].includes(command) && !id) endpoint = command === 'projects' ? '/api/projects' : '/api/deploy/status';
else if (command === 'plan' && /^[A-Za-z0-9_-]{1,80}$/.test(id ?? '') && ['dev', 'prod'].includes(target) && !revision)
  { endpoint = '/api/deploy/plan'; body = { projectId: id, target }; }
else if (command === 'run' && /^[A-Za-z0-9_-]{1,80}$/.test(id ?? '') && ['dev', 'prod'].includes(target) && (/^[a-f0-9]{40}$/i.test(revision ?? '') || target === 'dev' && revision === 'auto') && explicitBackups)
  { endpoint = '/api/deploy/run'; body = { projectId: id, target, ...(revision === 'auto' ? { autoCommit: true } : { revision }), source: 'ai', backupSelection: { source: choice['--source-backup'] === 'on', database: choice['--db-backup'] === 'on' } }; }
else if (command === 'rollback' && /^[0-9a-f-]{36}$/.test(id ?? '') && !target)
  { endpoint = '/api/deploy/rollback'; body = { id }; }
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(origin)) { console.error('LOCAL_API_ONLY'); process.exitCode = 2; }
else if (!endpoint) { console.error('USAGE: projects | status | plan <id> <dev|prod> | run <id> <dev|prod> <revision|auto(dev)> --source-backup=on|off --db-backup=on|off | rollback <job-id>'); process.exitCode = 2; }
else if (!token || token.length < 32) { console.error('RUN_AUTH_REQUIRED'); process.exitCode = 2; }
else {
  try {
    const response = await fetch(origin + endpoint, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    console.log(await response.text()); if (!response.ok) process.exitCode = 1;
  } catch { console.error('DEPLOY_API_UNAVAILABLE'); process.exitCode = 1; }
}
