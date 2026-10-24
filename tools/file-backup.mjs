import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const backupFolderName = "\uC6B4\uC601 \uBC31\uC5C5";
const fileFolderName = "\uC18C\uC2A4";
const operatingBackupRoot = `D:/${backupFolderName}`;

function run(exe, args, timeout = 120_000) {
  const result = spawnSync(exe, args, { encoding: "utf8", windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw Error("BACKUP_COMMAND_FAILED");
  return result.stdout.trim();
}

function assertNoLinks(root, directory = root) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    const info = fs.lstatSync(file);
    if (info.isSymbolicLink() || info.isBlockDevice() || info.isCharacterDevice() || info.isFIFO() || info.isSocket())
      throw Error("BACKUP_SPECIAL_ENTRY_REJECTED");
    if (info.isDirectory()) assertNoLinks(root, file);
  }
}

export function sha256(file) {
  const hash = createHash("sha256");
  const fd = fs.openSync(file, "r");
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytes;
    while ((bytes = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, bytes));
  } finally { fs.closeSync(fd); }
  return hash.digest("hex");
}

export function verifyBackupArchive(archive) {
  const names = run("tar.exe", ["-tzf", archive]).split(/\r?\n/).filter(Boolean);
  const detailed = run("tar.exe", ["-tvzf", archive]).split(/\r?\n/).filter(Boolean);
  if (!names.length || names.length !== detailed.length) throw Error("BACKUP_ARCHIVE_INVALID");
  for (let index = 0; index < names.length; index++) {
    const name = names[index].replaceAll("\\", "/");
    const parts = name.split("/");
    if (name.startsWith("/") || /^[A-Za-z]:/.test(name) || parts.includes("..") ||
      /[\x00-\x1f\x7f]/.test(name) || name.includes(":")) throw Error("BACKUP_PATH_INVALID");
    if (!/^[d-]/.test(detailed[index])) throw Error("BACKUP_SPECIAL_ENTRY_REJECTED");
  }
  if (!names.some((name) => /^(?:\.\/)?\.next\/BUILD_ID$/.test(name.replaceAll("\\", "/"))))
    throw Error("BACKUP_BUILD_ID_MISSING");
  return { sha256: sha256(archive), bytes: fs.statSync(archive).size, entries: names.length };
}

export function createLocalArchive(runtimeDirectory, archive) {
  const runtime = path.resolve(runtimeDirectory);
  if (fs.lstatSync(runtime).isSymbolicLink() || !fs.statSync(runtime).isDirectory() ||
    !fs.existsSync(path.join(runtime, ".next", "BUILD_ID")))
    throw Error("BACKUP_RUNTIME_INVALID");
  assertNoLinks(runtime);
  fs.mkdirSync(path.dirname(archive), { recursive: true });
  if (fs.existsSync(archive)) throw Error("BACKUP_ALREADY_EXISTS");
  run("tar.exe", ["-czf", archive, "--exclude=.env*", "--exclude=.git", "--exclude=.next/cache",
    "--exclude=artifacts", "--exclude=test-results", "-C", runtime, "."], 10 * 60_000);
  return verifyBackupArchive(archive);
}

export function validateOperatingSource({ projectId, release, directory, root = "C:/ForestServer" }) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(projectId) || !/^\d{8}-\d{6}$/.test(release) ||
    !/^releases\/\d{8}-\d{6}\/projects\/[A-Za-z0-9_/-]+$/.test(directory) || directory.includes(".."))
    throw Error("BACKUP_SOURCE_INVALID");
  const absolute = path.resolve(root, directory);
  const allowed = path.resolve(root, "releases") + path.sep;
  if (!absolute.toLowerCase().startsWith(allowed.toLowerCase()) || path.basename(absolute) !== projectId)
    throw Error("BACKUP_SOURCE_INVALID");
  return absolute;
}

// Keep a second verified copy on the operating PC's D: backup volume.
export function copyToOperatingBackup(archive, projectId, release, expectedHash, root = operatingBackupRoot) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(projectId) || !/^\d{8}-\d{6}$/.test(release) ||
    !/^[a-f0-9]{64}$/.test(expectedHash)) throw Error("BACKUP_TARGET_INVALID");
  if (!fs.lstatSync(archive).isFile() || fs.lstatSync(archive).isSymbolicLink() || sha256(archive) !== expectedHash)
    throw Error("LOCAL_BACKUP_HASH_MISMATCH");
  const date = `${release.slice(0, 4)}-${release.slice(4, 6)}-${release.slice(6, 8)}`;
  const directory = path.join(root, projectId, fileFolderName, date);
  const destination = path.join(directory, `${release}.tgz`);
  const receiptPath = path.join(directory, `${release}.receipt.json`);
  let current = path.parse(path.resolve(root)).root;
  for (const part of path.resolve(root, projectId, fileFolderName, date).slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw Error("BACKUP_LINK_REJECTED");
  }
  fs.mkdirSync(directory, { recursive: true });
  if (fs.existsSync(destination) || fs.existsSync(receiptPath)) throw Error("BACKUP_ALREADY_EXISTS");
  fs.copyFileSync(archive, destination, fs.constants.COPYFILE_EXCL);
  const result = { sha256: sha256(destination), bytes: fs.statSync(destination).size };
  if (result.sha256 !== expectedHash || result.bytes !== fs.statSync(archive).size) throw Error("LOCAL_BACKUP_HASH_MISMATCH");
  const receipt = { tool: "forest-deploy-file-backup", version: 1, project: projectId,
    release, sha256: result.sha256, bytes: result.bytes };
  fs.writeFileSync(receiptPath, JSON.stringify(receipt), { flag: "wx" });
  return { host: os.hostname(), path: destination, sha256: result.sha256, bytes: result.bytes, receipt: receiptPath,
    storageLocation: "operating-local" };
}

export function writeBackupStatus(value, root = "C:/ForestDeploy/state/file-backups") {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(value.projectId) ||
    !["verified", "failed", "not_configured"].includes(value.status)) throw Error("BACKUP_STATUS_INVALID");
  fs.mkdirSync(root, { recursive: true });
  const file = path.join(root, `${value.projectId}.json`);
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value));
  fs.renameSync(temporary, file);
  return file;
}

export function kstDate(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function retentionCutoff(now = new Date()) {
  const today = kstDate(now);
  return new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10);
}

export function retentionCandidate(folderDate, cutoff, receipt, actualHash, actualBytes) {
  return /^\d{4}-\d{2}-\d{2}$/.test(folderDate) && folderDate < cutoff &&
    receipt?.tool === "forest-deploy-file-backup" && receipt.version === 1 &&
    /^\d{8}-\d{6}$/.test(receipt.release ?? "") &&
    `${receipt.release.slice(0, 4)}-${receipt.release.slice(4, 6)}-${receipt.release.slice(6, 8)}` === folderDate &&
    /^[a-f0-9]{64}$/.test(receipt.sha256 ?? "") && receipt.sha256 === actualHash &&
    receipt.bytes === actualBytes;
}

// Called only after a new D: archive and its tool-owned receipt have been verified.
export function pruneOperatingBackups(projectId, now = new Date(), root = operatingBackupRoot) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(projectId)) throw Error("BACKUP_TARGET_INVALID");
  const base = path.join(root, projectId, fileFolderName);
  const cutoff = retentionCutoff(now);
  if (!fs.existsSync(base)) return { deleted: 0, cutoff };
  for (const parent of [root, path.join(root, projectId), base])
    if (fs.lstatSync(parent).isSymbolicLink()) throw Error("BACKUP_LINK_REJECTED");
  let deleted = 0;
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.name) || entry.name >= cutoff) continue;
    const folder = path.join(base, entry.name);
    if (fs.lstatSync(folder).isSymbolicLink()) continue;
    for (const filename of fs.readdirSync(folder)) {
      if (!/^\d{8}-\d{6}\.receipt\.json$/.test(filename)) continue;
      const receiptFile = path.join(folder, filename);
      if (fs.lstatSync(receiptFile).isSymbolicLink()) continue;
      let receipt;
      try { receipt = JSON.parse(fs.readFileSync(receiptFile, "utf8")); } catch { continue; }
      if (receipt.project !== projectId || !/^\d{8}-\d{6}$/.test(receipt.release ?? "") ||
        filename !== `${receipt.release}.receipt.json`) continue;
      const archive = path.join(folder, `${receipt.release}.tgz`);
      if (!fs.existsSync(archive) || fs.lstatSync(archive).isSymbolicLink()) continue;
      if (!retentionCandidate(entry.name, cutoff, receipt, sha256(archive), fs.statSync(archive).size)) continue;
      fs.unlinkSync(archive);
      fs.unlinkSync(receiptFile);
      deleted++;
    }
    if (fs.readdirSync(folder).length === 0) fs.rmdirSync(folder);
  }
  return { deleted, cutoff };
}

export function createBackupReceipt({ projectId, release, directory, registryHash, archive, local, operatingBackup }) {
  if (!operatingBackup || operatingBackup.storageLocation !== "operating-local" ||
    operatingBackup.sha256 !== local.sha256 || operatingBackup.bytes !== local.bytes ||
    !/^[a-f0-9]{64}$/i.test(registryHash)) throw Error("LOCAL_BACKUP_REQUIRED");
  return { tool: "forest-deploy-file-backup", version: 1, project: projectId, release, directory, registryHash,
    operatingHost: os.hostname(), archive, sha256: local.sha256, bytes: local.bytes,
    operatingBackup, createdAt: new Date().toISOString() };
}

export function pruneLocalBackups(projectId, now = new Date(), root = "C:/ForestDeploy/backups") {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(projectId)) throw Error("BACKUP_TARGET_INVALID");
  if (!fs.existsSync(root)) return { deleted: 0, cutoff: retentionCutoff(now) };
  if (fs.lstatSync(root).isSymbolicLink()) throw Error("BACKUP_LINK_REJECTED");
  const cutoff = retentionCutoff(now);
  let deleted = 0;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{8}-\d{6}$/.test(entry.name)) continue;
    const day = `${entry.name.slice(0, 4)}-${entry.name.slice(4, 6)}-${entry.name.slice(6, 8)}`;
    if (day >= cutoff) continue;
    const folder = path.join(root, entry.name);
    if (fs.lstatSync(folder).isSymbolicLink()) continue;
    const receiptFile = path.join(folder, `${projectId}.receipt.json`);
    const archive = path.join(folder, `${projectId}.tgz`);
    if (!fs.existsSync(receiptFile) || !fs.existsSync(archive) ||
      fs.lstatSync(receiptFile).isSymbolicLink() || fs.lstatSync(archive).isSymbolicLink()) continue;
    let receipt;
    try { receipt = JSON.parse(fs.readFileSync(receiptFile, "utf8")); } catch { continue; }
    if (receipt.tool !== "forest-deploy-file-backup" || receipt.project !== projectId ||
      receipt.release !== entry.name || receipt.sha256 !== sha256(archive) ||
      receipt.bytes !== fs.statSync(archive).size) continue;
    fs.unlinkSync(archive);
    fs.unlinkSync(receiptFile);
    deleted++;
    if (fs.readdirSync(folder).length === 0) fs.rmdirSync(folder);
  }
  return { deleted, cutoff };
}

// The operating release adapter rechecks this receipt and the actual archive before Stage.
export function backupOperatingFiles({ projectId, release, directory, registryHash, backupId = release }) {
  const root = "C:/ForestServer";
  const registry = path.join(root, "config", "projects.json");
  if (!/^\d{8}-\d{6}$/.test(backupId)) throw Error("BACKUP_TARGET_INVALID");
  const archive = path.join("C:/ForestDeploy/backups", backupId, `${projectId}.tgz`);
  try {
    const runtime = validateOperatingSource({ projectId, release, directory, root });
    const projects = JSON.parse(fs.readFileSync(registry, "utf8").replace(/^\uFEFF/, ""));
    if (sha256(registry) !== registryHash.toLowerCase() ||
      !projects.some((item) => item.id === projectId && item.directory === directory))
      throw Error("BACKUP_REGISTRY_CHANGED");
    if (fs.existsSync(archive)) throw Error("BACKUP_ALREADY_EXISTS");
    const local = createLocalArchive(runtime, archive);
    const operatingBackup = copyToOperatingBackup(archive, projectId, backupId, local.sha256);
    if (sha256(registry) !== registryHash.toLowerCase()) throw Error("BACKUP_REGISTRY_CHANGED");
    const receipt = createBackupReceipt({ projectId, release: backupId, directory, registryHash,
      archive, local, operatingBackup });
    const receiptFile = path.join("C:/ForestDeploy/backups", backupId, `${projectId}.receipt.json`);
    fs.writeFileSync(receiptFile, JSON.stringify(receipt), { flag: "wx" });
    const retention = { backupVolume: pruneOperatingBackups(projectId), temporary: pruneLocalBackups(projectId) };
    writeBackupStatus({ projectId, status: "verified", lastBackupAt: receipt.createdAt,
      release: backupId, archivePath: operatingBackup.path, sha256: local.sha256, bytes: local.bytes,
      storageLocation: "operating-local", localVerified: true, backupHost: operatingBackup.host,
      retention });
    return receipt;
  } catch (error) {
    const reasonCode = /^[A-Z_]+$/.test(error.message) ? error.message : "BACKUP_FAILED";
    if (/^[A-Za-z0-9-]{1,64}$/.test(projectId)) writeBackupStatus({ projectId, status: "failed",
      lastBackupAt: new Date().toISOString(), release: backupId, reasonCode });
    throw Error(reasonCode);
  }
}
