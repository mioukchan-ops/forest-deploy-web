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

const activeStatuses = new Set(["queued", "waiting_memory", "committing", "syncing", "building", "packaging", "backing_up", "staging", "activating", "checking"]);
const finishedStatuses = new Set(["built", "deployed", "rolled_back", "failed", "blocked_configuration", "cancelled"]);
const statusLabels: Record<string, string> = {
  queued: "접수됨", waiting_memory: "실행 대기", committing: "변경 파일 자동 커밋 중", syncing: "Git 및 운영 소스 동기화 중", building: "빌드 중",
  built: "빌드 완료 · 반영 전", packaging: "배포 파일 준비", backing_up: "배포 전 백업", staging: "배포 대상 전환 준비",
  activating: "배포 대상 전환 중", checking: "상태 확인", deployed: "배포 완료", rolled_back: "이전 버전 복구 완료",
  blocked_configuration: "실행 설정 필요", failed: "실패", cancelled: "중단됨", active: "배포 완료",
  "rolled-back": "이전 버전 복구 완료", "recovery-failed": "복구 실패 · 확인 필요", ready: "배포 준비 완료",
  "archived-on-development": "개발 환경 보관 기록",
};

export const isActiveDeployment = (status: string): boolean => activeStatuses.has(status);
export const isFinishedDeployment = (status: string): boolean => finishedStatuses.has(status);
export const deploymentStatusLabel = (status: string): string => statusLabels[status] ?? "상태 확인 필요";

export function automaticCommitSummary(job: { autoCommit?: boolean; committedFileCount?: number; excludedFileCount?: number }): string | null {
  if (!job.autoCommit || !Number.isInteger(job.committedFileCount)) return null;
  const committed = job.committedFileCount! > 0 ? `자동 커밋 ${job.committedFileCount!.toLocaleString("ko-KR")}개 파일` : "커밋할 변경 없음 · 기존 버전 사용";
  return `${committed}${job.excludedFileCount ? ` · 보호 파일 ${job.excludedFileCount.toLocaleString("ko-KR")}개 제외` : ""}`;
}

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
