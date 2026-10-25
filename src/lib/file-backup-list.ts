import { lstat, readFile, readdir } from "node:fs/promises";
import { join, parse, win32 } from "node:path";
import { execFile } from "node:child_process";
import { readStatusSnapshot } from "./status-read-repository.ts";
import { promisify } from "node:util";
import { readBackupStatuses } from "./backup-status";

type Archive = { backupId?: string; release: string; archiveKind?: "original-source" | "deployed-runtime";
  date: string; bytes: number; sha256: string; createdAt?: string; fileLocation?: string };
type Source = Awaited<ReturnType<typeof readBackupStatuses>>[number]["source"];
type ProjectListing = { projectId: string; source: Source; archives: Archive[] };
const releasePattern = /^(\d{8}-\d{6})\.receipt\.json$/;
const shaPattern = /^[a-f0-9]{64}$/i;

export async function readProjectSourceArchives(root: string, projectId: string): Promise<Archive[]> {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(projectId)) return [];
  const sourceRoot = join(root, projectId, "소스");
  try {
    for (const folder of [root, join(root, projectId), sourceRoot]) {
      const stat = await lstat(folder);
      if (!stat.isDirectory() || stat.isSymbolicLink()) return [];
    }
  } catch { return []; }
  const dates = await readdir(sourceRoot, { withFileTypes: true }).catch(() => []);
  const archives: Archive[] = [];
  for (const dateEntry of dates) {
    const date = dateEntry.name;
    const parsedDate = Date.parse(`${date}T00:00:00Z`);
    if (!dateEntry.isDirectory() || dateEntry.isSymbolicLink() || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(parsedDate) || new Date(parsedDate).toISOString().slice(0, 10) !== date) continue;
    const folder = join(sourceRoot, date);
    const files = await readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const entry of files) {
      const match = entry.isFile() && !entry.isSymbolicLink() ? releasePattern.exec(entry.name) : null;
      if (!match || `${match[1].slice(0, 4)}-${match[1].slice(4, 6)}-${match[1].slice(6, 8)}` !== date) continue;
      const receiptPath = join(folder, entry.name), archivePath = join(folder, `${match[1]}.tgz`);
      try {
        const receipt = JSON.parse(await readFile(receiptPath, "utf8")) as Record<string, unknown>;
        const archive = await lstat(archivePath);
        if (receipt.tool !== "forest-deploy-file-backup" || receipt.version !== 1 || receipt.project !== projectId ||
          receipt.release !== match[1] || !shaPattern.test(String(receipt.sha256)) ||
          !archive.isFile() || archive.isSymbolicLink() || archive.size <= 0 || archive.size !== receipt.bytes) continue;
        archives.push({ release: match[1], date, bytes: archive.size, sha256: String(receipt.sha256), fileLocation: archivePath });
      } catch { /* Invalid or missing receipt/archive is never displayed as a backup. */ }
    }
  }
  return archives.sort((a, b) => b.release.localeCompare(a.release)).slice(0, 100);
}

export function parseDevelopmentArchives(raw: unknown): ProjectListing[] {
  if (!raw || typeof raw !== "object" || (raw as { status?: unknown }).status !== "ok" ||
    !Array.isArray((raw as { backups?: unknown }).backups)) throw Error("DEV_BACKUP_RESPONSE_INVALID");
  const rows = (raw as { backups: unknown[] }).backups;
  if (rows.length > 7) throw Error("DEV_BACKUP_RESPONSE_INVALID");
  const ids = new Set<string>();
  return rows.map(value => {
    if (!value || typeof value !== "object") throw Error("DEV_BACKUP_RESPONSE_INVALID");
    const row = value as { projectId?: unknown; archives?: unknown };
    if (typeof row.projectId !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(row.projectId) ||
      ids.has(row.projectId) || !Array.isArray(row.archives) || row.archives.length > 100)
      throw Error("DEV_BACKUP_RESPONSE_INVALID");
    ids.add(row.projectId);
    const archives = row.archives.map(item => {
      const archive = item as Partial<Archive> & { createdAt?: unknown };
      if (!item || typeof item !== "object" || typeof archive.release !== "string" ||
        !/^[A-Za-z0-9_-]{1,100}$/.test(archive.release) || typeof archive.date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(archive.date) || !Number.isSafeInteger(archive.bytes) ||
        archive.bytes! <= 0 || typeof archive.sha256 !== "string" || !shaPattern.test(archive.sha256) ||
        (archive.backupId !== undefined && (typeof archive.backupId !== "string" || !/^[0-9a-f-]{36}$/i.test(archive.backupId))) ||
        (archive.archiveKind !== undefined && !["original-source", "deployed-runtime"].includes(archive.archiveKind)))
        throw Error("DEV_BACKUP_RESPONSE_INVALID");
      const createdAt = typeof archive.createdAt === "string" && Number.isFinite(Date.parse(archive.createdAt)) ? archive.createdAt : undefined;
      const clock = createdAt ? new Date(Date.parse(createdAt) + 9 * 3600_000).toISOString().slice(11, 19).replaceAll(":", "") : null;
      return { backupId: archive.backupId, release: archive.release, archiveKind: archive.archiveKind ?? "deployed-runtime",
        date: archive.date, bytes: archive.bytes!, sha256: archive.sha256,
        createdAt, ...(clock && archive.backupId ? { fileLocation: win32.join("D:/개발 백업", row.projectId as string,
          "소스", archive.date, `${clock}-${archive.backupId}`, "source.tgz") } : {}) };
    });
    const latest = archives[0];
    const source: Source = { status: latest ? "verified" : "not_run", lastBackupAt: latest?.createdAt ?? null,
      release: latest?.release ?? null, sha256: latest?.sha256 ?? null, bytes: latest?.bytes ?? null,
      storageLocation: null, localVerified: null, reasonCode: null };
    return { projectId: row.projectId, source, archives };
  });
}

const execFileAsync = promisify(execFile);
async function readDevelopmentArchives(): Promise<ProjectListing[]> {
  const { stdout } = await execFileAsync("C:/Program Files/OpenSSH/ssh.exe", ["forest-development-history",
    "D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe",
    "D:/ForestDeploy/deployed/tools/development-receiver.mjs", "source-backups"],
  { windowsHide: true, timeout: 7000, maxBuffer: 262144, encoding: "utf8" });
  return parseDevelopmentArchives(JSON.parse(stdout.trim()));
}

export async function readSourceBackupListing(target: "dev" | "prod", root = win32.join(parse(process.env.SystemRoot ?? "C:/Windows").root.replace(/^[A-Za-z]:/, "D:"), "운영 백업"),
  readDev = readDevelopmentArchives) {
  if (target === "dev") {
    try { return { target, availability: "available" as const, backups: await (readDev === readDevelopmentArchives
      ? readStatusSnapshot("files:dev", readDev, () => true) : readDev()) }; }
    catch { return { target, availability: "unavailable" as const, backups: [] }; }
  }
  try { if (!(await lstat(root)).isDirectory()) throw Error("BACKUP_ROOT_UNAVAILABLE"); }
  catch { return { target, availability: "unavailable" as const, backups: [] }; }
  const statuses = (await readBackupStatuses()).filter(row => row.hasSource);
  return { target, availability: "available" as const, backups: await Promise.all(statuses.map(async row => {
    const archives = await readProjectSourceArchives(root, row.projectId);
    const present = archives.some(item => item.release === row.source.release && item.bytes === row.source.bytes && item.sha256.toLowerCase() === row.source.sha256?.toLowerCase());
    const source = row.source.status === "verified" && !present ?
      { ...row.source, status: "unavailable" as const, localVerified: null, reasonCode: "BACKUP_ARCHIVE_MISSING" } : row.source;
    return { projectId: row.projectId, source, archives };
  })) };
}
