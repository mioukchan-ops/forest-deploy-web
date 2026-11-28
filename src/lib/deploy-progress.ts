export type ProgressJob = {
  id?: string;
  projectId?: string;
  target?: "dev" | "prod";
  status: string;
  operation?: "deploy" | "rollback";
  backupSelection?: { source: boolean; database: boolean };
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
  progressPercent?: number;
  progressStage?: string;
};

const deploymentProgress: Record<string, number> = {
  queued: 0, waiting_memory: 5, committing: 5, syncing: 7, building: 10, packaging: 65,
  built: 70, backing_up: 75, staging: 85, activating: 95, deployed: 100,
};
const rollbackProgress: Record<string, number> = { queued: 0, activating: 50, rolled_back: 100 };

export function progressForJob(job: ProgressJob): { progressPercent: number; progressStage: string } {
  const stages = job.operation === "rollback" ? rollbackProgress : deploymentProgress;
  if (["failed", "blocked_configuration", "cancelled"].includes(job.status)) {
    const last = Number.isInteger(job.progressPercent) && job.progressPercent! >= 0 && job.progressPercent! < 100
      ? job.progressPercent! : 0;
    return { progressPercent: last, progressStage: job.progressStage && job.progressStage !== "failed" ? job.progressStage : "queued" };
  }
  return { progressPercent: stages[job.status] ?? 0, progressStage: job.status };
}

export function estimateForJob(job: ProgressJob, history: ProgressJob[]): { estimatedDurationSeconds: number | null; estimatedSampleCount: number } {
  const unavailable = { estimatedDurationSeconds: null, estimatedSampleCount: 0 };
  if (["built", "deployed", "rolled_back", "failed", "blocked_configuration", "cancelled"].includes(job.status)) return unavailable;
  const created = Date.parse(job.createdAt ?? "");
  if (!Number.isFinite(created)) return unavailable;
  const selection = JSON.stringify(job.backupSelection ?? null);
  const operation = job.operation ?? "deploy";
  const success = operation === "rollback" ? "rolled_back" : "deployed";
  const seconds = history.filter(item => item.id !== job.id && item.projectId === job.projectId &&
    item.target === job.target && (item.operation ?? "deploy") === operation &&
    JSON.stringify(item.backupSelection ?? null) === selection && item.status === success)
    .map(item => ({ item, started: Date.parse(item.startedAt ?? ""), finished: Date.parse(item.finishedAt ?? "") }))
    .filter(({ started, finished }) => Number.isFinite(started) && Number.isFinite(finished) &&
      finished > started && finished <= created)
    .sort((a, b) => b.finished - a.finished).slice(0, 5)
    .map(({ started, finished }) => (finished - started) / 1000).sort((a, b) => a - b);
  if (!seconds.length) return unavailable;
  const middle = Math.floor(seconds.length / 2);
  return {
    estimatedDurationSeconds: Math.round(seconds.length % 2 ? seconds[middle] : (seconds[middle - 1] + seconds[middle]) / 2),
    estimatedSampleCount: seconds.length,
  };
}
