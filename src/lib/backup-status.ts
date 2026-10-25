import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { deploymentDatabases } from "./backup-selection";
import { operatingPath } from "./runtime-path";
import { registeredDatabases } from "./database-control";

const databaseIds = new Set(Object.values(deploymentDatabases).filter((id): id is string => id !== null));
const defaultDir = operatingPath("ForestDeploy", "state", "database-backups");
const defaultFileDir = operatingPath("ForestDeploy", "state", "file-backups");
const defaultProjectsFile = operatingPath("ForestServer", "config", "projects.json");
type BackupState = "waiting" | "running" | "success" | "failed";
type FileBackup = {
  status: "verified" | "failed" | "not_configured" | "not_run" | "unavailable";
  lastBackupAt: string | null;
  release: string | null;
  sha256: string | null;
  bytes: number | null;
  storageLocation: "operating-local" | null;
  localVerified: boolean | null;
  reasonCode: string | null;
};
type BackupSummary = {
  projectId: string;
  hasDatabase: boolean;
  hasSource: boolean;
  state: BackupState | "not_run" | "unconfigured" | "unavailable";
  startedAt: string | null;
  finishedAt: string | null;
  lastSuccessAt: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  lastFailureAt: string | null;
  failureCode: string | null;
  retentionWarning: "RETENTION_REVIEW_REQUIRED" | null;
  trigger: "scheduled" | "deployment" | "manual" | null;
  requestSource: "web" | "ai" | "scheduler" | null;
  releaseId: string | null;
  source: FileBackup;
};

const date = (value: unknown): string | null =>
  typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
const failure = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Z0-9_]{1,80}$/.test(value) ? value : null;

export async function readBackupStatuses(): Promise<BackupSummary[]> {
  const dir = process.env.FOREST_DATABASE_BACKUP_STATUS_DIR || defaultDir;
  const fileDir = process.env.FOREST_FILE_BACKUP_STATUS_DIR || defaultFileDir;
  const configuredIds = new Set((await registeredDatabases(process.env.FOREST_DATABASE_BACKUP_CONFIG_FILE ||
    operatingPath("ForestDeploy", "config", "database-backup.json")).catch(() => [])).map(row => row.id));
  const projectIds = new Set<string>(databaseIds);
  try {
    const configured = JSON.parse((await readFile(process.env.FOREST_RUNTIME_MAP || defaultProjectsFile, "utf8")).replace(/^\uFEFF/, "")) as unknown;
    if (Array.isArray(configured)) for (const item of configured) {
      const id = item && typeof item === "object" && "id" in item ? item.id : null;
      if (typeof id === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(id)) projectIds.add(id);
    }
  } catch { /* Database rows remain visible if operating project configuration is offline. */ }
  return Promise.all([...projectIds].sort((a, b) => a.localeCompare(b, "ko")).map(async (projectId) => {
    const hasDatabase = databaseIds.has(projectId);
    const hasSource = projectId !== "edu-ai";
    const source = hasSource ? await readFileBackup(fileDir, projectId) : {
      status: "not_configured" as const, lastBackupAt: null, release: null, sha256: null,
      bytes: null, storageLocation: null, localVerified: null, reasonCode: null,
    };
    const empty = {
      projectId, hasDatabase, hasSource, startedAt: null, finishedAt: null, lastSuccessAt: null,
      sizeBytes: null, sha256: null, lastFailureAt: null, failureCode: null,
      retentionWarning: null, trigger: null, requestSource: null, releaseId: null, source,
    };
    if (!hasDatabase) return { ...empty, state: "unconfigured" as const };
    try {
      const raw = JSON.parse((await readFile(join(dir, `${projectId}.json`), "utf8")).replace(/^\uFEFF/, "")) as Record<string, unknown>;
      if (raw.version !== 1 || raw.projectId !== projectId || !["waiting", "running", "success", "failed"].includes(String(raw.state)))
        return { ...empty, state: "unavailable" as const };
      if (raw.state === "success" &&
        (!date(raw.lastSuccessAt) || typeof raw.sizeBytes !== "number" || raw.sizeBytes <= 0 ||
          typeof raw.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(raw.sha256)))
        return { ...empty, state: "unavailable" as const };
      return {
        ...empty,
        state: raw.state as BackupState,
        startedAt: date(raw.startedAt),
        finishedAt: date(raw.finishedAt),
        lastSuccessAt: date(raw.lastSuccessAt),
        sizeBytes: typeof raw.sizeBytes === "number" && Number.isSafeInteger(raw.sizeBytes) && raw.sizeBytes >= 0 ? raw.sizeBytes : null,
        sha256: typeof raw.sha256 === "string" && /^[a-f0-9]{64}$/i.test(raw.sha256) ? raw.sha256 : null,
        lastFailureAt: date(raw.lastFailureAt),
        failureCode: failure(raw.failureCode),
        retentionWarning: raw.retentionWarning === "RETENTION_REVIEW_REQUIRED" ? "RETENTION_REVIEW_REQUIRED" as const : null,
        trigger: raw.trigger === "scheduled" || raw.trigger === "deployment" || raw.trigger === "manual" ? raw.trigger : null,
        requestSource: raw.requestSource === "web" || raw.requestSource === "ai" || raw.requestSource === "scheduler" ? raw.requestSource : null,
        releaseId: typeof raw.releaseId === "string" && /^[A-Za-z0-9_.-]{1,100}$/.test(raw.releaseId) ? raw.releaseId : null,
      };
    } catch (error) {
      return { ...empty, state: (error as NodeJS.ErrnoException).code === "ENOENT" ?
        configuredIds.has(projectId) ? "not_run" as const : "unconfigured" as const : "unavailable" as const };
    }
  }));
}

async function readFileBackup(dir: string, projectId: string): Promise<FileBackup> {
  const empty = { lastBackupAt: null, release: null, sha256: null, bytes: null, storageLocation: null, localVerified: null, reasonCode: null };
  try {
    const raw = JSON.parse((await readFile(join(dir, `${projectId}.json`), "utf8")).replace(/^\uFEFF/, "")) as Record<string, unknown>;
    if (raw.projectId !== projectId || !["verified", "failed", "not_configured"].includes(String(raw.status)))
      return { ...empty, status: "unavailable" };
    const sha256 = typeof raw.sha256 === "string" && /^[a-f0-9]{64}$/i.test(raw.sha256) ? raw.sha256 : null;
    const bytes = typeof raw.bytes === "number" && Number.isSafeInteger(raw.bytes) && raw.bytes > 0 ? raw.bytes : null;
    if (raw.status === "verified" && (!date(raw.lastBackupAt) || !sha256 || !bytes))
      return { ...empty, status: "unavailable" };
    return {
      status: raw.status as FileBackup["status"], lastBackupAt: date(raw.lastBackupAt),
      release: typeof raw.release === "string" && /^[A-Za-z0-9_.-]{1,100}$/.test(raw.release) ? raw.release : null,
      sha256, bytes,
      storageLocation: raw.storageLocation === "operating-local" ? "operating-local" as const : null,
      localVerified: raw.localVerified === true && raw.storageLocation === "operating-local" ? true : null,
      reasonCode: failure(raw.reasonCode),
    };
  } catch (error) {
    return { ...empty, status: (error as NodeJS.ErrnoException).code === "ENOENT" ? "not_run" : "unavailable" };
  }
}
