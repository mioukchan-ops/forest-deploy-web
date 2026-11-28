import "@/styles/card-job-progress.css";

export type CardJob = {
  status: string; progressPercent?: number; progressStage?: string;
  estimatedDurationSeconds?: number | null; startedAt?: string; finishedAt?: string;
  reason?: string; reasonCode?: string; message?: string;
};
const labels: Record<string, string> = {
  queued: "실행 대기", waiting_memory: "실행 대기", validating: "대상·자원 확인", executing: "명령 실행", checking: "서비스 상태 확인",
  running: "처리 중", committing: "변경 파일 자동 커밋 중", syncing: "Git 및 운영 소스 동기화 중", building: "빌드 중", packaging: "배포 파일 준비", backing_up: "백업 중", transferring: "백업 파일 전송", protecting: "개발 DB 보호", restoring: "개발 DB 복원", staging: "전환 준비", activating: "전환 중",
  built: "빌드 완료 · 반영 전", deployed: "배포 완료", rolled_back: "이전 버전 복구 완료", succeeded: "완료", failed: "실패", blocked_configuration: "실행 설정 확인 필요", cancelled: "중단됨",
};
const done = new Set(["built", "deployed", "rolled_back", "succeeded", "failed", "blocked_configuration", "cancelled"]);
function duration(seconds: number) { const n = Math.max(0, Math.floor(seconds)); return n >= 60 ? `${Math.floor(n / 60)}분 ${n % 60}초` : `${n}초`; }
export function CardJobProgress({ job, label, now, unavailable = false }: { job?: CardJob; label: string; now: number; unavailable?: boolean }) {
  const complete = job && done.has(job.status);
  const percent = job && ["deployed", "rolled_back", "succeeded"].includes(job.status) ? 100 : Math.max(0, Math.min(99, Number.isFinite(job?.progressPercent) ? job!.progressPercent! : 0));
  const start = Date.parse(job?.startedAt ?? ""), finish = Date.parse(job?.finishedAt ?? "");
  const elapsed = Number.isFinite(start) && (!complete || Number.isFinite(finish)) ? Math.max(0, ((complete ? finish : now) - start) / 1000) : null;
  const estimate = job?.estimatedDurationSeconds;
  const hasEstimate = typeof estimate === "number" && Number.isFinite(estimate) && estimate > 0;
  return <div className="card-job-progress" aria-live="polite">
    <dl className="deploy-key-values"><div><dt>최근 작업</dt><dd>{unavailable ? "조회 확인 필요" : job ? labels[job.status] ?? "상태 확인 필요" : "실행 이력 없음"}</dd></div><div><dt>진행률</dt><dd>{job ? `${percent}%` : ""}</dd></div><div><dt>{complete ? "소요 시간" : "예상 시간"}</dt><dd>{complete ? elapsed === null ? "기록 없음" : duration(elapsed) : hasEstimate ? `약 ${duration(estimate)}` : "이력 부족"}</dd></div>{job && !complete && <><div><dt>경과 시간</dt><dd>{elapsed === null ? "실행 대기" : duration(elapsed)}</dd></div><div><dt>남은 시간</dt><dd>{["queued", "waiting_memory"].includes(job.status) ? "실행 대기" : hasEstimate && elapsed !== null ? estimate > elapsed ? `약 ${duration(estimate - elapsed)}` : "예상보다 오래 걸리는 중" : "이력 부족"}</dd></div></>}</dl>
    {job && <progress value={percent} max={100} aria-label={`${label} 진행률`} />}
    {job?.status === "failed" && job.progressStage && <p className="card-job-progress__detail">마지막 단계: {labels[job.progressStage] ?? "확인 필요"}</p>}
    {(job?.message || job?.reason || job?.reasonCode) && <p className="card-job-progress__error" role="alert">{job.message ?? job.reason ?? job.reasonCode}</p>}
  </div>;
}
