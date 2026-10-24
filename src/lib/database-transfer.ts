import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, realpathSync, statSync, unlinkSync } from "node:fs";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { operatingPath } from "./runtime-path.ts";

export type TransferInput = { projectId: string; mode: "latest" | "backup"; backupId: string | null;
  scope: "data" | "full"; confirmation: string };
export type TransferJob = TransferInput & { id: string; requestSource: "web" | "ai";
  status: "queued" | "running" | "succeeded" | "failed"; progressPercent: number; progressStage: string;
  estimatedDurationSeconds: null; createdAt: string; startedAt?: string; finishedAt?: string; reason?: string; remoteReason?: string; workerPid?: number };
export type TransferBackup = { id: string; day: string; createdAt: string; sizeBytes: number; scope: "data" | "full" };
const configPath = operatingPath("ForestDeploy", "config", "database-backup.json");
const stateRoot = operatingPath("ForestDeploy", "state", "database-transfer-jobs");
const worker = operatingPath("ForestDeploy", "tools", "database-transfer-worker.mjs");
const node = operatingPath("ForestServer", "runtime", "node-v24.21.0-win-x64", "node.exe");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const backupIdPattern = /^(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2}-\d{6}-\d{3}-[a-f0-9]{8})$/;
export function parseTransferInput(value: unknown): TransferInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).sort().join(",") !== "backupId,confirmation,mode,projectId,scope" ||
    typeof row.projectId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(row.projectId) ||
    row.confirmation !== row.projectId || !["latest", "backup"].includes(String(row.mode)) ||
    !["data", "full"].includes(String(row.scope)) ||
    (row.mode === "latest" ? row.backupId !== null : typeof row.backupId !== "string" || !backupIdPattern.test(row.backupId))) return null;
  return row as TransferInput;
}
export function registeredTransferProjects(file = configPath): { id: string; name: string }[] {
  const config = JSON.parse(readFileSync(file, "utf8"));
  if (config.version !== 1 || config.scope !== "production" || config.adapter !== "wsl-docker" ||
    !Array.isArray(config.projects) || config.projects.length !== 4 ||
    path.win32.resolve(config.backupRoot).toLowerCase() !== "d:\\운영 백업") throw Error("TRANSFER_CONFIG_INVALID");
  const ids = ["dongMng-web", "edu-ai", "vastForest", "vastForest-erp"];
  if (ids.some(id => config.projects.filter((item: { id?: string }) => item.id === id).length !== 1)) throw Error("TRANSFER_CONFIG_INVALID");
  return config.projects.map((item: { id: string; profile: string }) => ({ id: item.id, name: item.profile }));
}
export function listTransferBackups(projectId: string, { file = configPath } = {}): TransferBackup[] {
  if (!registeredTransferProjects(file).some(item => item.id === projectId)) throw Error("TRANSFER_PROJECT_UNKNOWN");
  const config = JSON.parse(readFileSync(file, "utf8"));
  const root = path.join(config.backupRoot, projectId, "DB");
  if (!existsSync(root)) return [];
  const result: TransferBackup[] = [];
  for (const day of readdirSync(root)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const folder = path.join(root, day);
    if (!statSync(folder).isDirectory() || realpathSync.native(folder).toLowerCase() !== path.resolve(folder).toLowerCase()) continue;
    for (const name of readdirSync(folder)) {
      const match = name.match(/^(\d{4}-\d{2}-\d{2}-\d{6}-\d{3}-[a-f0-9]{8})\.manifest\.json$/);
      if (!match || !backupIdPattern.test(`${day}/${match[1]}`)) continue;
      const metadata = path.join(folder, name), archive = path.join(folder, `${match[1]}.dump`);
      try {
        if (realpathSync.native(metadata).toLowerCase() !== path.resolve(metadata).toLowerCase() ||
          realpathSync.native(archive).toLowerCase() !== path.resolve(archive).toLowerCase()) continue;
        const record = JSON.parse(readFileSync(metadata, "utf8"));
        const info = statSync(archive);
        if (record.tool !== "forest-deploy-database-backup-v1" || record.projectId !== projectId || record.day !== day ||
          record.archive !== `${match[1]}.dump` || !/^[a-f0-9]{64}$/.test(record.sha256) ||
          !info.isFile() || info.size !== record.sizeBytes || info.size <= 0 ||
          ![undefined, "data", "full"].includes(record.scope)) continue;
        result.push({ id: `${day}/${match[1]}`, day, createdAt: statSync(metadata).mtime.toISOString(),
          sizeBytes: info.size, scope: record.scope ?? "full" });
      } catch { /* An incomplete or altered backup is not selectable. */ }
    }
  }
  return result.sort((a, b) => b.id.localeCompare(a.id));
}
export async function listTransferJobs(folder = stateRoot, limit = 50): Promise<TransferJob[]> {
  let names: string[];
  try { names = await readdir(folder); } catch { return []; }
  const jobs = await Promise.all(names.filter(name => uuid.test(name.slice(0, -5)) && name.endsWith(".json")).map(async name => {
    const job = JSON.parse(await readFile(path.join(folder, name), "utf8")) as TransferJob;
    if (job.id + ".json" !== name || !["queued", "running", "succeeded", "failed"].includes(job.status)) throw Error("TRANSFER_JOB_REVIEW_REQUIRED");
    return job;
  }));
  return jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}
function processAlive(pid: number | undefined): boolean {
  if (!Number.isInteger(pid) || pid! <= 0) return false;
  try { process.kill(pid!, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code !== "ESRCH"; }
}
async function markInterrupted(job: TransferJob, folder: string, reason: string) {
  const file = path.join(folder, `${job.id}.json`), temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify({ ...job, status: "failed", reason, finishedAt: new Date().toISOString() }), { flag: "wx" });
  await rename(temp, file);
}
export async function requestTransfer(value: unknown, source: "web" | "ai", options: { configFile?: string; folder?: string; available?: boolean; launch?: (id: string) => void } = {}) {
  const input = parseTransferInput(value);
  if (!input) return { error: "TRANSFER_REQUEST_INVALID", status: 400 } as const;
  const configFile = options.configFile ?? configPath, folder = options.folder ?? stateRoot;
  if (!registeredTransferProjects(configFile).some(item => item.id === input.projectId))
    return { error: "TRANSFER_PROJECT_UNKNOWN", status: 404 } as const;
  if (input.scope === "full") return { error: "TRANSFER_FULL_REPLACEMENT_UNAVAILABLE", status: 409 } as const;
  if (input.mode === "backup") {
    const selected = listTransferBackups(input.projectId, { file: configFile }).find(item => item.id === input.backupId);
    if (!selected) return { error: "TRANSFER_BACKUP_UNKNOWN", status: 404 } as const;
  }
  const available = options.available ?? (existsSync(worker) && existsSync(node));
  if (!available) return { error: "TRANSFER_ADAPTER_REQUIRED", status: 409 } as const;
  await mkdir(folder, { recursive: true });
  const lockFile = path.join(folder, "request.lock");
  let lock: number;
  try { lock = openSync(lockFile, "wx"); } catch { return { error: "TRANSFER_BUSY", status: 409 } as const; }
  try {
    const jobs = await listTransferJobs(folder, Infinity);
    const durableLock = path.join(folder, "transfer.lock");
    if (existsSync(durableLock)) {
      const owner = JSON.parse(await readFile(durableLock, "utf8")) as { id?: string; pid?: number };
      if (!processAlive(owner.pid)) {
        const job = jobs.find(item => item.id === owner.id);
        if (job && (job.status === "queued" || job.status === "running")) await markInterrupted(job, folder, "TRANSFER_NEEDS_OPERATOR");
      }
      return { error: "TRANSFER_NEEDS_OPERATOR", status: 409 } as const;
    }
    for (const job of jobs) {
      if (job.reason === "TRANSFER_NEEDS_OPERATOR") return { error: "TRANSFER_NEEDS_OPERATOR", status: 409 } as const;
      if (job.status !== "queued" && job.status !== "running") continue;
      const age = Date.now() - Date.parse(job.createdAt);
      if (processAlive(job.workerPid) || !Number.isFinite(age) || age < 120_000)
        return { error: "TRANSFER_BUSY", status: 409 } as const;
      // No durable transfer lock means the remote restore was never started.
      await markInterrupted(job, folder, "TRANSFER_WORKER_INTERRUPTED");
    }
    const now = new Date().toISOString();
    const job: TransferJob = { ...input, id: randomUUID(), requestSource: source, status: "queued", progressPercent: 0,
      progressStage: "queued", estimatedDurationSeconds: null, createdAt: now };
    await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify(job), { flag: "wx" });
    if (!options.folder) {
      const child = spawn(node, [worker, job.id], { windowsHide: true, detached: true, stdio: "ignore" });
      child.on("error", async () => { try {
        const saved = JSON.parse(await readFile(path.join(folder, `${job.id}.json`), "utf8")) as TransferJob;
        if (saved.status === "queued") await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify({ ...saved, status: "failed", reason: "TRANSFER_WORKER_START_FAILED", finishedAt: new Date().toISOString() }));
      } catch { /* Retain job for review. */ } });
      child.unref();
    } else options.launch?.(job.id);
    return { job, status: 202 } as const;
  } finally { closeSync(lock); unlinkSync(lockFile); }
}
