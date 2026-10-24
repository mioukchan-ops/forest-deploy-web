import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// This lock exists only while a deployment, backup, DB control, or server control job runs.
// The long-lived build-worker.lock is intentionally separate.
const kinds = ['deploy', 'backup', 'database', 'server'];
const review = () => Error('OPERATION_GATE_REVIEW_REQUIRED');
const activeFile = (root, kind) => path.join(root, `${kind}.active`);
const validRecord = value => value && Number.isInteger(value.pid) && value.pid > 0 &&
  typeof value.token === 'string' && /^[a-f0-9]{64}$/.test(value.token) &&
  typeof value.startedAt === 'string' && Number.isFinite(Date.parse(value.startedAt));
function alive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return error?.code !== 'ESRCH'; } // Access denied means the process may still be alive.
}
function readRecord(file) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 1024) throw review();
  let record;
  try { record = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw review(); }
  if (!validRecord(record)) throw review();
  return record;
}
function existing(root, kind) {
  const file = activeFile(root, kind);
  if (!fs.existsSync(file)) return null;
  let record;
  try { record = readRecord(file); }
  catch (error) { if (error?.code === 'ENOENT') return null; throw error; }
  if (alive(record.pid)) return record;
  // A dead owner cannot release its marker. Only the short mutex holder removes it.
  if (readRecord(file).token !== record.token) throw review();
  fs.unlinkSync(file);
  return null;
}
function equalToken(actual, expected) {
  if (typeof actual !== 'string' || !/^[a-f0-9]{64}$/.test(actual)) return false;
  return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

/** Returns null when another live operation owns the gate. Malformed mutexes require review. */
export function reserveOperation(kind, root, { id = null, deploymentId = null, deploymentToken = null, transferToken = null } = {}) {
  if (!kinds.includes(kind) || !path.isAbsolute(root) || (id !== null && (typeof id !== 'string' || id.length > 100)) ||
    (deploymentId !== null && (typeof deploymentId !== 'string' || id !== null)) ||
    (transferToken !== null && (kind !== 'database' || typeof transferToken !== 'string' || !/^[a-f0-9]{64}$/.test(transferToken)))) throw Error('OPERATION_GATE_INVALID');
  fs.mkdirSync(root, { recursive: true });
  const mutex = path.join(root, 'reservation.mutex');
  let fd;
  try { fd = fs.openSync(mutex, 'wx'); }
  catch (error) {
    if (error?.code !== 'EEXIST') throw error;
    // The owner may release between open and stat. A crashed mutex needs review.
    let info;
    try { info = fs.statSync(mutex); }
    catch (cause) { if (cause?.code === 'ENOENT') return null; throw cause; }
    if (info.size > 0) {
      let owner;
      try { owner = readRecord(mutex); }
      catch (cause) { if (cause?.code === 'ENOENT') return null; throw cause; }
      if (!alive(owner.pid)) throw review();
    }
    else if (Date.now() - info.mtimeMs > 5000) throw review();
    return null;
  }
  const mutexToken = randomBytes(32).toString('hex');
  try {
    fs.writeSync(fd, JSON.stringify({ pid: process.pid, token: mutexToken, startedAt: new Date().toISOString() }));
    const transferLock = path.join(path.dirname(root), 'database-transfer-jobs', 'transfer.lock');
    if (fs.existsSync(transferLock)) {
      const transfer = readRecord(transferLock);
      if (kind !== 'database' || transfer.pid !== process.pid || transfer.id !== id ||
        !equalToken(transferToken, transfer.token)) return null;
    }
    const owners = Object.fromEntries(kinds.map(name => [name, existing(root, name)]));
    if (kind === 'backup' && owners.deploy && !owners.backup && !owners.database && !owners.server) {
      const owner = owners.deploy;
      if (owner.pid !== process.pid || owner.id !== deploymentId || !equalToken(deploymentToken, owner.token)) return null;
      return { release() {} }; // The deployment owns the gate through activation.
    }
    if (Object.values(owners).some(Boolean)) return null;
    const token = randomBytes(32).toString('hex');
    const file = activeFile(root, kind);
    fs.writeFileSync(file, JSON.stringify({ pid: process.pid, id, token, startedAt: new Date().toISOString() }), { flag: 'wx' });
    let released = false;
    return { token, release() {
      if (released) return;
      const current = readRecord(file);
      if (current.pid !== process.pid || !equalToken(current.token, token)) throw review();
      fs.unlinkSync(file);
      released = true;
    } };
  } finally { fs.closeSync(fd); fs.unlinkSync(mutex); }
}
