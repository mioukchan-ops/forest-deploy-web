import { compareRecordSortChain } from "../shared/domain/record-sort.ts";

export type DeployListJob = {
  id: string;
  status: string;
  projectId: string;
  target: string;
  requestSource?: string;
  createdAt?: string;
  progressPercent?: number;
};

export type DeployJobTarget = "all" | "dev" | "prod";

function timestamp(value: string | undefined): number | null {
  const parsed = Date.parse(value ?? "");
  return Number.isFinite(parsed) ? parsed : null;
}

function kstPart(value: string | undefined, part: "date" | "time"): string | null {
  const parsed = timestamp(value);
  if (parsed === null) return null;
  const local = new Date(parsed + 9 * 60 * 60 * 1000).toISOString();
  return part === "date" ? local.slice(0, 10) : local.slice(11, 23);
}

function latestFirst(a: DeployListJob, b: DeployListJob): number {
  const left = timestamp(a.createdAt);
  const right = timestamp(b.createdAt);
  if (left === null || right === null) {
    if (left !== right) return left === null ? 1 : -1;
  } else if (left !== right) return right - left;
  return a.id.localeCompare(b.id);
}

export function listDeployJobs<T extends DeployListJob>(
  jobs: readonly T[],
  target: DeployJobTarget,
  selected: readonly string[],
  names: Readonly<Record<string, string>>,
  statusLabel: (status: string) => string,
  progress: (job: T) => number,
): T[] {
  const fields = {
    date: { kind: "date" as const, value: (job: T) => kstPart(job.createdAt, "date") },
    time: { kind: "date" as const, value: (job: T) => kstPart(job.createdAt, "time") },
    status: { kind: "text" as const, value: (job: T) => statusLabel(job.status) },
    project: { kind: "text" as const, value: (job: T) => names[job.projectId] || job.projectId },
    source: { kind: "text" as const, value: (job: T) => job.requestSource === "ai" ? "AI" : "웹" },
    progress: { kind: "number" as const, value: (job: T) => progress(job) },
  };
  return jobs.filter(job => target === "all" || job.target === target)
    .sort((a, b) => compareRecordSortChain(a, b, selected, fields, latestFirst));
}
