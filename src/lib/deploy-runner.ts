import { timingSafeEqual, randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { openSync, closeSync, unlinkSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Project } from "./projects";
import { validatePlanInput } from "./deploy-plan";
import { deploymentDatabases, parseBackupSelection, type BackupSelection } from "./backup-selection";
import { estimateForJob, progressForJob } from "./deploy-progress";
import { operatingPath } from "./runtime-path";

export type DeployJob = {
  id: string;
  projectId: string;
  target: "dev" | "prod";
  revision: string;
  autoCommit?: boolean;
  committedFileCount?: number;
  excludedFileCount?: number;
  source: string;
  requestSource: "web" | "ai";
  backupSelection?: BackupSelection;
  retryOf?: string;
  status: "queued" | "waiting_memory" | "committing" | "syncing" | "building" | "built" | "packaging" | "backing_up" | "staging" | "activating" | "deployed" | "rolled_back" | "blocked_configuration" | "failed" | "cancelled";
  progressPercent?: number;
  progressStage?: string;
  estimatedDurationSeconds?: number | null;
  estimatedSampleCount?: number;
  release?: string;
  operation?: "deploy" | "rollback";
  rollbackOf?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  updatedAt: string;
  reasonCode?: string;
  message?: string;
  buildPath?: string;
};

const DEFAULT_QUEUE = operatingPath("ForestDeploy", "queue");
const JOB_ID = /^[0-9a-f-]{36}$/;

function queueRoot(): string {
  const root = path.resolve(process.env.FOREST_DEPLOY_QUEUE_ROOT ?? DEFAULT_QUEUE);
  if (!path.isAbsolute(root) || root.includes("..") ||
    !(root.toLowerCase().startsWith("c:\\forestdeploy\\") || root.toLowerCase() === "c:\\forestdeploy\\queue"))
    throw new Error("QUEUE_ROOT_INVALID");
  return root;
}

export function authorized(token: string | null, expected: string | undefined): boolean {
  if (!expected || expected.length < 32 || !token) return false;
  const actualBytes = Buffer.from(token);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

export function validateRunInput(input: unknown, projects: Project[]):
  { project: Project; target: "dev" | "prod"; revision: string; autoCommit: boolean; requestSource: "web" | "ai"; backupSelection: BackupSelection; retryOf?: string } | { code: string } {
  const base = validatePlanInput(input);
  if (!base || !input || typeof input !== "object" || Array.isArray(input)) return { code: "RUN_INPUT_INVALID" };
  const revision = (input as Record<string, unknown>).revision;
  const requestSource = (input as Record<string, unknown>).source;
  const retryOf = (input as Record<string, unknown>).retryOf;
  const autoCommit = (input as Record<string, unknown>).autoCommit;
  if (autoCommit !== undefined && typeof autoCommit !== "boolean") return { code: "RUN_INPUT_INVALID" };
  if (autoCommit === true && (base.target !== "dev" || revision !== undefined)) return { code: "AUTO_COMMIT_DEVELOPMENT_ONLY" };
  if (!autoCommit && (typeof revision !== "string" || !/^[a-f0-9]{40}$/i.test(revision))) return { code: "REVISION_REQUIRED" };
  if (requestSource !== undefined && requestSource !== "web" && requestSource !== "ai") return { code: "RUN_INPUT_INVALID" };
  if (retryOf !== undefined && (typeof retryOf !== "string" || !JOB_ID.test(retryOf))) return { code: "RUN_INPUT_INVALID" };
  const project = projects.find((item) => item.id === base.projectId);
  if (!project) return { code: "PROJECT_UNKNOWN" };
  if (project.sourceAvailable === false) return { code: "PROJECT_SOURCE_UNAVAILABLE" };
  const backupSelection = parseBackupSelection((input as Record<string, unknown>).backupSelection);
  if (!backupSelection) return { code: "BACKUP_SELECTION_REQUIRED" };
  if (base.target === "dev" && backupSelection.database) return { code: "DATABASE_BACKUP_PRODUCTION_ONLY" };
  if (backupSelection.database && !deploymentDatabases[project.id]) return { code: "DATABASE_BACKUP_NOT_AVAILABLE" };
  return { project, target: base.target, revision: autoCommit ? "" : (revision as string).toLowerCase(), autoCommit: autoCommit === true, requestSource: requestSource ?? "web", backupSelection, retryOf };
}

export async function enqueueJob(input: unknown, projects: Project[], root = queueRoot()): Promise<DeployJob | { code: string }> {
  const valid = validateRunInput(input, projects);
  if ("code" in valid) return valid;
  if (valid.retryOf) {
    try {
      const previous = JSON.parse(await readFile(path.join(root, "jobs", `${valid.retryOf}.json`), "utf8")) as DeployJob;
      if (previous.projectId !== valid.project.id || previous.target !== valid.target ||
        !["failed", "blocked_configuration", "cancelled"].includes(previous.status)) return { code: "RETRY_NOT_ALLOWED" };
    } catch { return { code: "RETRY_NOT_FOUND" }; }
  }
  await mkdir(path.join(root, "jobs"), { recursive: true });
  const now = new Date().toISOString();
  const job: DeployJob = { id: randomUUID(), projectId: valid.project.id, target: valid.target,
    revision: valid.revision, source: valid.project.source, requestSource: valid.requestSource,
    backupSelection: valid.backupSelection,
    ...(valid.autoCommit ? { autoCommit: true } : {}),
    ...(valid.retryOf ? { retryOf: valid.retryOf } : {}),
    status: "queued", progressPercent: 0, progressStage: "queued", createdAt: now, updatedAt: now };
  // Keep the short enqueue check/write atomic across web processes. Never lock a running deployment here.
  const lock = path.join(root, "enqueue.lock");
  let fd: number;
  try { fd = openSync(lock, "wx"); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") return { code: "QUEUE_BUSY" }; throw error; }
  try {
    for (const name of readdirSync(path.join(root, "jobs")).filter(name => /^[0-9a-f-]{36}\.json$/.test(name))) {
      let previous: DeployJob;
      try { previous = JSON.parse(readFileSync(path.join(root, "jobs", name), "utf8")); }
      catch { return { code: "QUEUE_BUSY" }; }
      if ((valid.autoCommit || previous.autoCommit) && previous.projectId === job.projectId &&
        ["queued", "waiting_memory", "committing", "syncing", "building", "packaging", "backing_up", "staging", "activating"].includes(previous.status))
        return { code: "DEPLOYMENT_ALREADY_ACTIVE" };
    }
    writeFileSync(path.join(root, "jobs", `${job.id}.json`), JSON.stringify(job), { flag: "wx" });
  } finally { closeSync(fd); unlinkSync(lock); }
  return job;
}

export async function listJobs(limit = 25, root = queueRoot(), options: { includeProjectStatus?: boolean } = {}): Promise<DeployJob[]> {
  const folder = path.join(root, "jobs");
  let names: string[];
  try { names = await readdir(folder); } catch { return []; }
  const jobs: DeployJob[] = [];
  for (const name of names.filter((item) => JOB_ID.test(item.slice(0, -5)) && item.endsWith(".json"))) {
    try {
      const job = JSON.parse(await readFile(path.join(folder, name), "utf8")) as DeployJob;
      jobs.push({ ...job, ...progressForJob(job) });
    }
    catch { /* Ignore a partial or invalid job without modifying it. */ }
  }
  jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latestProjects = new Set<string>();
  const selected = options.includeProjectStatus ? jobs.filter((job, index) => {
    const key = `${job.projectId}:${job.target}`;
    const latest = !latestProjects.has(key);
    latestProjects.add(key);
    const active = ["queued", "waiting_memory", "committing", "syncing", "building", "packaging", "backing_up", "staging", "activating"].includes(job.status);
    return index < limit || latest || active;
  }) : jobs.slice(0, limit);
  return selected.map(job => ({ ...job, ...estimateForJob(job, jobs) }));
}

export async function enqueueRollback(id: unknown, requestSource: "web" | "ai", root = queueRoot()) {
  if (typeof id !== "string" || !JOB_ID.test(id)) return { code: "ROLLBACK_INPUT_INVALID" };
  let previous: DeployJob;
  try { previous = JSON.parse(await readFile(path.join(root, "jobs", `${id}.json`), "utf8")) as DeployJob; }
  catch { return { code: "ROLLBACK_JOB_NOT_FOUND" }; }
  if (previous.status !== "deployed" || previous.target !== "prod" || !/^\d{8}-\d{6}$/.test(previous.release ?? ""))
    return { code: "ROLLBACK_NOT_ALLOWED" };
  const now = new Date().toISOString();
  const job: DeployJob = { id: randomUUID(), projectId: previous.projectId, source: previous.source, revision: previous.revision,
    target: "prod", operation: "rollback", rollbackOf: previous.id, release: previous.release, requestSource,
    status: "queued", progressPercent: 0, progressStage: "queued", createdAt: now, updatedAt: now };
  await writeFile(path.join(root, "jobs", `${job.id}.json`), JSON.stringify(job), { flag: "wx" });
  return { job };
}
