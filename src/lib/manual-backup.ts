import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { mkdir, open, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { apiAuthorized } from "./admin-auth";
import { deploymentDatabases } from "./backup-selection";
import { registeredDatabases } from "./database-control";
import { operatingPath } from "./runtime-path";

export const authorizeManualBackup = apiAuthorized;
export type ManualBackupJob = { id: string; kind: "source" | "database"; target: "dev" | "prod"; projectId: string;
  requestSource: "web" | "ai"; status: "queued" | "validating" | "executing" | "checking" | "succeeded" | "failed";
  progressPercent: number; progressStage: string; createdAt: string; startedAt?: string; finishedAt?: string;
  reason?: string; workerPid?: number; estimatedDurationSeconds: number | null };
const jobsRoot = operatingPath("ForestDeploy", "state", "manual-backup-jobs");
const worker = operatingPath("ForestDeploy", "tools", "manual-backup-worker.mjs");
const node = operatingPath("ForestServer", "runtime", "node-v24.21.0-win-x64", "node.exe");
const webIds = new Set(Object.keys(deploymentDatabases));
const active = new Set(["queued", "validating", "executing", "checking"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const devIds = [...webIds].filter(id => id !== "forest-deploy-web");
const execFileAsync = promisify(execFile);
let availabilityCache: { at: number; value: { kind: "source"; target: "dev"; projectId: string; reason: string }[] } | null = null;
let availabilityPending: Promise<{ kind: "source"; target: "dev"; projectId: string; reason: string }[]> | null = null;

export function parseManualBackup(value: unknown): { kind: "source" | "database"; target: "dev" | "prod"; projectId: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "kind,projectId,target" ||
    !["source", "database"].includes(String(raw.kind)) || !["dev", "prod"].includes(String(raw.target)) ||
    typeof raw.projectId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(raw.projectId)) return null;
  return raw as { kind: "source" | "database"; target: "dev" | "prod"; projectId: string };
}
export async function listManualJobs(folder = jobsRoot, limit = 50): Promise<ManualBackupJob[]> {
  const files = await readdir(folder).catch(() => []);
  const jobs = await Promise.all(files.filter(name => uuid.test(name.slice(0, -5)) && name.endsWith(".json"))
    .map(async name => { try { return JSON.parse(await readFile(path.join(folder, name), "utf8")) as ManualBackupJob; }
      catch { return null; } }));
  return jobs.filter((job): job is ManualBackupJob => !!job && uuid.test(job.id) && typeof job.createdAt === "string" &&
    Number.isFinite(Date.parse(job.createdAt)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}
function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException)?.code !== "ESRCH"; }
}
async function recoverInterruptedJobs(folder: string) {
  for (const job of await listManualJobs(folder, Infinity)) {
    if (!active.has(job.status)) continue;
    const queuedTooLong = job.status === "queued" && Date.now() - Date.parse(job.createdAt) > 60_000;
    const workerGone = job.status !== "queued" && (!Number.isInteger(job.workerPid) || !alive(job.workerPid!));
    if (!queuedTooLong && !workerGone) continue;
    await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify({ ...job,
      status: "failed", reason: "BACKUP_INTERRUPTED", finishedAt: new Date().toISOString() }));
  }
}
async function recoverForStatusRead(folder: string) {
  if (!existsSync(folder)) return;
  const mutex = path.join(folder, "request.lock");
  let lock;
  try { lock = await open(mutex, "wx"); }
  catch (error) {
    if (["EEXIST", "ENOENT"].includes((error as NodeJS.ErrnoException)?.code ?? "")) return;
    throw error;
  }
  try { await recoverInterruptedJobs(folder); }
  finally { await lock.close(); await unlink(mutex); }
}
export async function listManualJobsForStatus(folder = jobsRoot): Promise<ManualBackupJob[]> {
  await recoverForStatusRead(folder);
  return listManualJobs(folder);
}
export async function readManualJobForStatus(id: string, folder = jobsRoot): Promise<ManualBackupJob | null> {
  if (!uuid.test(id)) return null;
  await recoverForStatusRead(folder);
  return readManualJob(id, folder);
}
export async function readManualJob(id: string, folder = jobsRoot): Promise<ManualBackupJob | null> {
  if (!uuid.test(id)) return null;
  try { const job = JSON.parse(await readFile(path.join(folder, `${id}.json`), "utf8")) as ManualBackupJob;
    return job.id === id ? job : null; } catch { return null; }
}
export async function requestManualBackup(input: unknown, requestSource: "web" | "ai",
  options: { folder?: string; databaseIds?: string[]; spawnWorker?: typeof spawn } = {}) {
  const valid = parseManualBackup(input);
  if (!valid || valid.kind === "database" && valid.target !== "prod")
    return { error: "BACKUP_REQUEST_INVALID", status: 400 } as const;
  const dbIds = valid.kind === "database" ? options.databaseIds ?? (await registeredDatabases()).map(row => row.id) : [];
  if (valid.kind === "source" ? !webIds.has(valid.projectId) || valid.target === "dev" && valid.projectId === "forest-deploy-web"
    : !dbIds.includes(valid.projectId)) return { error: "BACKUP_PROJECT_UNKNOWN", status: 404 } as const;
  const folder = options.folder ?? jobsRoot;
  await mkdir(folder, { recursive: true });
  const mutex = path.join(folder, "request.lock");
  let lock;
  try { lock = await open(mutex, "wx"); }
  catch { return { error: "BACKUP_BUSY", status: 409 } as const; }
  try {
    await recoverInterruptedJobs(folder);
    if ((await listManualJobs(folder, Infinity)).some(job => active.has(job.status))) return { error: "BACKUP_BUSY", status: 409 } as const;
    const now = new Date().toISOString();
    const job: ManualBackupJob = { ...valid, id: randomUUID(), requestSource, status: "queued", progressPercent: 0,
      progressStage: "queued", createdAt: now, estimatedDurationSeconds: null };
    await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify(job), { flag: "wx" });
    if (!options.folder) {
      if (!existsSync(worker) || !existsSync(node)) {
        const failed = { ...job, status: "failed" as const, reason: "BACKUP_WORKER_UNAVAILABLE", finishedAt: new Date().toISOString() };
        await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify(failed));
        return { error: "BACKUP_WORKER_UNAVAILABLE", status: 503 } as const;
      }
      try {
        const child = (options.spawnWorker ?? spawn)(node, [worker, job.id], { windowsHide: true, detached: true, stdio: "ignore" });
        child.on("error", () => { void markSpawnFailure(job.id, folder, child.pid); });
        child.on("exit", code => { if (code !== 0) void markSpawnFailure(job.id, folder, child.pid); });
        child.unref();
      } catch {
        await markSpawnFailure(job.id, folder);
        return { error: "BACKUP_WORKER_UNAVAILABLE", status: 503 } as const;
      }
    }
    return { job, status: 202 } as const;
  } finally { await lock.close(); await unlink(mutex); }
}
export async function unavailableManualTargets() {
  if (availabilityCache && Date.now() - availabilityCache.at < 15_000) return availabilityCache.value;
  if (availabilityPending) return availabilityPending;
  availabilityPending = queryAvailability();
  try { return await availabilityPending; } finally { availabilityPending = null; }
}
async function queryAvailability() {
  let value: { kind: "source"; target: "dev"; projectId: string; reason: string }[];
  try {
    const { stdout } = await execFileAsync("C:/Program Files/OpenSSH/ssh.exe", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=5",
      "forest-development-history", "D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe",
      "D:/ForestDeploy/deployed/tools/development-receiver.mjs", "source-backup-availability"],
    { windowsHide: true, timeout: 8_000, maxBuffer: 8192 });
    const parsed = JSON.parse(stdout.trim()) as { status?: unknown; availability?: unknown };
    if (parsed.status !== "ok" || !Array.isArray(parsed.availability) || parsed.availability.length !== devIds.length) throw Error();
    const seen = new Set<string>();
    value = parsed.availability.map(row => {
      if (!row || typeof row !== "object") throw Error();
      const item = row as { projectId?: unknown; available?: unknown; reason?: unknown };
      if (typeof item.projectId !== "string" || !devIds.includes(item.projectId) || seen.has(item.projectId) ||
        typeof item.available !== "boolean") throw Error();
      seen.add(item.projectId);
      return { kind: "source" as const, target: "dev" as const, projectId: item.projectId,
        reason: item.available ? "" : item.reason === "DEV_CURRENT_RELEASE_MISSING" ? item.reason : "DEV_CURRENT_RELEASE_INVALID" };
    }).filter(row => !!row.reason);
  } catch {
    value = devIds.map(projectId => ({ kind: "source", target: "dev", projectId,
      reason: "DEV_BACKUP_AVAILABILITY_UNKNOWN" }));
  }
  availabilityCache = { at: Date.now(), value };
  return value;
}
async function markSpawnFailure(id: string, folder: string, pid?: number) {
  const current = await readManualJob(id, folder);
  if (current && (current.status === "queued" || active.has(current.status) && current.workerPid === pid))
    await writeFile(path.join(folder, `${id}.json`), JSON.stringify({ ...current,
    status: "failed", reason: "BACKUP_WORKER_UNAVAILABLE", finishedAt: new Date().toISOString() }));
}
