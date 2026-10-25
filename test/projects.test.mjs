import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('discovery retains registered offline projects and distinguishes registration from source availability', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'forest-discovery-'));
  const variables = ['FOREST_SOURCE_MAP', 'FOREST_RUNTIME_MAP', 'FOREST_SOURCE_ROOT', 'FOREST_SOURCE_SERVER'];
  const saved = variables.map(key => process.env[key]);
  try {
    const source = path.join(root, 'sources'); await fs.mkdir(source);
    await fs.mkdir(path.join(source, 'online'));
    await fs.mkdir(path.join(source, 'not-a-project'));
    await fs.writeFile(path.join(source, 'online', 'package.json'), JSON.stringify({ dependencies: { next: '16' } }));
    const map = path.join(root, 'mapping.json'), runtime = path.join(root, 'runtime.json');
    await fs.writeFile(map, JSON.stringify({ projects: { offline: 'V' } }));
    await fs.writeFile(runtime, JSON.stringify([{ id: 'online', directory: 'releases/online' }, { id: 'offline', directory: 'releases/offline' }]));
    Object.assign(process.env, { FOREST_SOURCE_MAP: map, FOREST_RUNTIME_MAP: runtime, FOREST_SOURCE_ROOT: source, FOREST_SOURCE_SERVER: '127.0.0.1' });
    const { discoverProjects } = await import('../src/lib/projects.ts');
    const rows = await discoverProjects();
    const online = rows.find(row => row.id === 'online'), offline = rows.find(row => row.id === 'offline');
    assert.equal(online.stack, 'Next.js / React'); assert.equal(online.sourceAvailable, true);
    assert.equal(online.status, '배포 대상 등록됨');
    assert.equal(offline.configured, true); assert.equal(offline.sourceAvailable, false);
    assert.equal(offline.status, '개발 PC 연결 확인 필요');
    assert.equal(offline.target, 'releases/offline');
    assert.equal(rows.some(row => row.id === 'not-a-project'), false);
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  } finally {
    variables.forEach((key, index) => { if (saved[index] === undefined) delete process.env[key]; else process.env[key] = saved[index]; });
    await fs.rm(root, { recursive: true, force: true });
  }
});
