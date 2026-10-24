import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { reserveOperation } from '../tools/database-operation-gate.mjs';

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-operation-gate-'));
  try { run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test('live deployment excludes DB control and standalone backup, then releases cleanly', () => fixture(root => {
  const deploy = reserveOperation('deploy', root, { id: 'job-1' });
  assert.ok(deploy);
  assert.equal(reserveOperation('deploy', root, { id: 'job-2' }), null);
  assert.equal(reserveOperation('database', root, { id: 'db-1' }), null);
  assert.equal(reserveOperation('server', root, { id: 'server-1' }), null);
  assert.equal(reserveOperation('backup', root), null);
  deploy.release();
  deploy.release();
  const database = reserveOperation('database', root, { id: 'db-1' });
  assert.ok(database);
  assert.equal(reserveOperation('backup', root), null);
  database.release();
  const server = reserveOperation('server', root, { id: 'server-1' });
  assert.ok(server);
  assert.equal(reserveOperation('deploy', root), null);
  assert.equal(reserveOperation('backup', root), null);
  server.release();
  const backup = reserveOperation('backup', root);
  assert.ok(backup);
  backup.release();
  assert.equal(fs.existsSync(path.join(root, 'backup.active')), false);
}));

test('nested backup needs the live deployment PID, job ID, and private token', () => fixture(root => {
  const deploy = reserveOperation('deploy', root, { id: 'job-1' });
  assert.equal(reserveOperation('backup', root, { deploymentId: 'job-1' }), null);
  assert.equal(reserveOperation('backup', root, { deploymentId: 'wrong', deploymentToken: deploy.token }), null);
  assert.equal(reserveOperation('backup', root, { deploymentId: 'job-1', deploymentToken: '0'.repeat(64) }), null);
  const nested = reserveOperation('backup', root, { deploymentId: 'job-1', deploymentToken: deploy.token });
  assert.ok(nested);
  nested.release();
  assert.equal(fs.existsSync(path.join(root, 'backup.active')), false);
  assert.equal(reserveOperation('database', root), null);
  deploy.release();
}));

test('dead active owner is reclaimed while a live or malformed owner fails closed', () => fixture(root => {
  const dead = spawnSync(process.execPath, ['-e', 'process.exit(0)'], { windowsHide: true });
  assert.equal(dead.status, 0);
  assert.ok(Number.isInteger(dead.pid));
  const file = path.join(root, 'database.active');
  fs.writeFileSync(file, JSON.stringify({ pid: dead.pid, id: 'old', token: 'a'.repeat(64), startedAt: new Date().toISOString() }));
  const next = reserveOperation('backup', root);
  assert.ok(next);
  next.release();
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid, id: 'live', token: 'b'.repeat(64), startedAt: new Date().toISOString() }));
  assert.equal(reserveOperation('deploy', root), null);
  fs.writeFileSync(file, '{broken');
  assert.throws(() => reserveOperation('deploy', root), /OPERATION_GATE_REVIEW_REQUIRED/);
  assert.equal(fs.existsSync(path.join(root, 'reservation.mutex')), false);
}));

test('altered owner token prevents release and a leftover mutex blocks acquisition', () => fixture(root => {
  const operation = reserveOperation('backup', root);
  const file = path.join(root, 'backup.active');
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...record, token: 'c'.repeat(64) }));
  assert.throws(() => operation.release(), /OPERATION_GATE_REVIEW_REQUIRED/);
  fs.rmSync(file);
  fs.writeFileSync(path.join(root, 'reservation.mutex'), JSON.stringify({ pid: process.pid, token: 'd'.repeat(64), startedAt: new Date().toISOString() }));
  assert.equal(reserveOperation('database', root), null);
}));

test('dead mutex owner requires review rather than deleting a possibly replaced mutex', () => fixture(root => {
  const dead = spawnSync(process.execPath, ['-e', 'process.exit(0)'], { windowsHide: true });
  assert.equal(dead.status, 0);
  fs.writeFileSync(path.join(root, 'reservation.mutex'), JSON.stringify({ pid: dead.pid, token: 'e'.repeat(64), startedAt: new Date().toISOString() }));
  assert.throws(() => reserveOperation('deploy', root), /OPERATION_GATE_REVIEW_REQUIRED/);
}));
