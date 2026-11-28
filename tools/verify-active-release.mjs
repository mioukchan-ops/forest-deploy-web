// 활성 레지스트리와 배포 파일, 원본 빌드 및 서비스 응답을 대조한다.
import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './file-backup.mjs';

export async function verifyActiveRelease(job, runtime, { server = 'C:/ForestServer', probe = fetch } = {}) {
  if (!/^\d{8}-\d{6}$/.test(job.release ?? '') || !/^[a-f0-9]{40}$/.test(job.revision ?? '') ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(job.projectId ?? '')) throw Error('ACTIVE_RELEASE_INVALID');
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const manifest = read(path.join(server, 'packages', job.release, 'manifest.json'));
  const state = read(path.join(server, 'state', `release-${job.release}.json`));
  const registry = read(path.join(server, 'config', 'projects.json'));
  const items = manifest.filter(item => item.project === job.projectId);
  const products = state.products.filter(item => item.id === job.projectId);
  const projects = registry.filter(item => item.id === job.projectId);
  if (state.status !== 'active' || items.length !== 1 || products.length !== 1 || projects.length !== 1) throw Error('ACTIVE_RELEASE_MISMATCH');
  const [item, product, project] = [items[0], products[0], projects[0]];
  const prefix = `releases/${job.release}/projects/`;
  if (item.release !== job.release || item.revision !== job.revision || item.buildId !== job.buildId ||
      item.archive !== `${job.projectId}.tgz` || !/^[a-f0-9]{64}$/i.test(item.sha256 ?? '') ||
      product.sha256?.toLowerCase() !== item.sha256.toLowerCase() || product.buildId !== job.buildId ||
      product.directory !== project.directory || !product.directory.startsWith(prefix) || product.directory.includes('..'))
    throw Error('ACTIVE_RELEASE_MISMATCH');
  const archive = path.join(server, 'packages', job.release, item.archive);
  if (sha256(archive) !== item.sha256.toLowerCase()) throw Error('ACTIVE_ARCHIVE_MISMATCH');
  const active = path.join(server, product.directory);
  if (fs.readFileSync(path.join(active, '.next', 'BUILD_ID'), 'utf8').trim() !== job.buildId) throw Error('ACTIVE_BUILD_MISMATCH');
  let files = 0;
  function verify(folder, relative = '') {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = path.join(relative, entry.name), source = path.join(folder, entry.name), target = path.join(active, name);
      if (entry.isSymbolicLink()) throw Error('ACTIVE_FILE_MISMATCH');
      if (entry.isDirectory()) verify(source, name);
      else {
        if (!entry.isFile() || !fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || sha256(source) !== sha256(target)) throw Error('ACTIVE_FILE_MISMATCH');
        files++;
      }
    }
  }
  verify(runtime);
  if (!Number.isInteger(project.port) || project.port < 1 || project.port > 65535 ||
      typeof (project.healthPath ?? '/') !== 'string' || !/^\/(?!\/)[^\r\n]*$/.test(project.healthPath ?? '/')) throw Error('ACTIVE_HEALTH_INVALID');
  let response;
  try { response = await probe(`http://127.0.0.1:${project.port}${project.healthPath ?? '/'}`, { redirect: 'manual', signal: AbortSignal.timeout(10_000) }); }
  catch { throw Error('ACTIVE_HEALTH_FAILED'); }
  if (![200, 301, 302, 303, 307, 308].includes(response.status)) throw Error('ACTIVE_HEALTH_FAILED');
  return { revision: job.revision, release: job.release, buildId: job.buildId, archiveSha256: item.sha256.toLowerCase(), filesCompared: files, httpStatus: response.status };
}
