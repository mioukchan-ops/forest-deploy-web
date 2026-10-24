import type { DeployJob } from "./deploy-runner";

type Source = { state: "changed" | "clean" | "unknown"; head: string | null; changedFileCount: number | null };
type Target = { state: "changed" | "pending" | "same" | "unknown"; deployedRevision: string | null;
  basis: "last_successful_deployment"; reason: string | null };

export function targetStatus(projectId: string, target: "dev" | "prod", source: Source, jobs: DeployJob[] | null): Target {
  const base = { deployedRevision: null, basis: "last_successful_deployment" as const };
  if (source.state === "changed") return { ...base, state: "changed", reason: null };
  if (source.state === "unknown" || !jobs) return { ...base, state: "unknown", reason: "소스 또는 배포 기록을 확인할 수 없습니다." };
  const relevant = jobs.filter(job => job.projectId === projectId && job.target === target)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const successful = relevant.find(job => job.operation !== "rollback" && job.status === "deployed" && /^[a-f0-9]{40}$/i.test(job.revision));
  if (!successful) return { ...base, state: "unknown", reason: "성공한 배포 기록이 없습니다." };
  const deployedRevision = successful.revision;
  const uncertain = relevant.some(job => job.createdAt > successful.createdAt &&
    (job.operation === "rollback" && ["rolled_back", "activating", "failed"].includes(job.status) ||
      job.status === "failed" && job.progressStage === "activating"));
  if (uncertain) return { ...base, deployedRevision, state: "unknown", reason: "이후 복구 또는 전환 결과로 현재 버전 확인이 필요합니다." };
  return { ...base, deployedRevision, state: source.head?.toLowerCase() === deployedRevision.toLowerCase() ? "same" : "pending", reason: null };
}
