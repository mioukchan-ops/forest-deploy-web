import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { listJobs, type DeployJob } from "./deploy-runner";
import type { BackupSelection } from "./backup-selection";
import { operatingPath } from "./runtime-path";
import { isActiveDeployment, isFinishedDeployment } from "./deploy-job-list";

const stateRoot = operatingPath("ForestServer", "state");
const configFile = operatingPath("ForestServer", "config", "projects.json");

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
const string = (value: unknown): string | null => typeof value === "string" ? value : null;
const parseJson = (value: string): unknown => JSON.parse(value.replace(/^\uFEFF/, ""));

export type ReleaseHistoryEntry = {
  id: string; jobId: string | null; release: string | null; products: string[]; target: "dev" | "prod";
  requestSource: "web" | "ai" | null; backupSelection: BackupSelection | null; status: string;
  started: string | null; finished: string | null; created: string | null; revision: string | null;
  reasonCode: string | null; message: string | null; progressStage: string | null;
  autoCommit?: boolean; committedFileCount?: number; excludedFileCount?: number;
};

/** Keep each finished request, including failed pre-release jobs; legacy files only fill missing releases. */
export function mergeReleaseHistory(jobs: DeployJob[], legacy: ReleaseHistoryEntry[]): ReleaseHistoryEntry[] {
  const releases = new Set(jobs.filter(job => job.release).map(job => job.release));
  const entries: ReleaseHistoryEntry[] = jobs.filter(job => isFinishedDeployment(job.status)).map(job => ({
    id: job.id, jobId: job.id, release: job.release ?? null, products: [job.projectId], target: job.target,
    requestSource: job.requestSource ?? null, backupSelection: job.backupSelection ?? null, status: job.status,
    started: job.startedAt ?? null, finished: job.finishedAt ?? null, created: job.createdAt,
    revision: job.revision || null, reasonCode: job.reasonCode ?? null, message: job.message ?? null,
    progressStage: job.progressStage ?? null, autoCommit: job.autoCommit,
    committedFileCount: job.committedFileCount, excludedFileCount: job.excludedFileCount,
  }));
  for (const entry of legacy) if (!releases.has(entry.release ?? "") && !isActiveDeployment(entry.status)) {
    entries.push(entry);
    if (entry.release) releases.add(entry.release);
  }
  return entries.sort((a, b) => (b.created ?? b.started ?? "").localeCompare(a.created ?? a.started ?? "") || a.id.localeCompare(b.id));
}

export async function readReleaseHistory(directory = stateRoot) {
  const jobs = await listJobs(Number.MAX_SAFE_INTEGER);
  let legacyAvailable = true;
  let names: string[];
  try { names = (await readdir(directory)).filter(name => /^release-[\d-]+\.json$/.test(name)); }
  catch { names = []; legacyAvailable = false; }
  const legacy = await Promise.all(names.map(async (name): Promise<ReleaseHistoryEntry | null> => {
    try {
      const value = object(parseJson(await readFile(join(directory, name), "utf8")));
      if (!value) return null;
      const release = string(value.release) ?? name.slice(8, -5);
      return {
        id: `release:${release}`, jobId: null, release, requestSource: null, backupSelection: null,
        reasonCode: null, message: null, revision: null, progressStage: null,
        status: string(value.status) ?? "unknown", target: "prod", started: string(value.started),
        finished: string(value.finished), created: string(value.started),
        products: Array.isArray(value.products)
          ? value.products.map(item => string(object(item)?.id)).filter((id): id is string => Boolean(id)) : [],
      };
    } catch { return null; }
  }));
  return {
    available: legacyAvailable || jobs.length > 0,
    warning: legacyAvailable ? null : "이전 운영 릴리스 기록을 읽지 못해 배포 요청 기록만 표시합니다.",
    activeProjects: [...new Set(jobs.filter(job => isActiveDeployment(job.status)).map(job => job.projectId))],
    entries: mergeReleaseHistory(jobs, legacy.filter((entry): entry is ReleaseHistoryEntry => entry !== null)),
  };
}

export async function readConfiguredProjects() {
  try {
    const value = parseJson(await readFile(configFile, "utf8"));
    if (!Array.isArray(value)) return { available: false, projects: [] };
    return {
      available: true,
      projects: value.map((item) => object(item)).filter((item): item is RecordValue => item !== null)
        .map((item) => ({ id: string(item.id), runtimeMode: string(item.runtimeMode) }))
        .filter((item) => item.id !== null),
    };
  } catch { return { available: false, projects: [] }; }
}
