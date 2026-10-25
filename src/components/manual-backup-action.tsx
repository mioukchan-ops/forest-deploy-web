"use client";

import { Archive } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { CardJobProgress, type CardJob } from "@/components/card-job-progress";
import { query } from "@/lib/query-repository";
import "@/styles/manual-backup.css";

export type ManualBackupJob = CardJob & { id: string; kind: "source" | "database"; target: "dev" | "prod";
  projectId: string; requestSource: "web" | "ai"; createdAt: string; estimatedDurationSeconds: number | null };
type UnavailableTarget = { kind: "source"; target: "dev"; projectId: string; reason: string };
type Key = `${ManualBackupJob["kind"]}:${ManualBackupJob["target"]}:${string}`;
const key = (kind: ManualBackupJob["kind"], target: ManualBackupJob["target"], projectId: string): Key => `${kind}:${target}:${projectId}`;
const active = (job: ManualBackupJob) => ["queued", "validating", "executing", "checking"].includes(job.status);
const reasonLabels: Record<string, string> = {
  BACKUP_BUSY: "다른 백업이 진행 중입니다.", BACKUP_OPERATION_BUSY: "다른 운영 작업이 진행 중입니다.",
  DB_OPERATION_BUSY: "다른 DB 작업이 진행 중입니다.",
  DEV_SOURCE_UNAVAILABLE: "개발 PC의 원본 소스를 확인할 수 없습니다.",
  DEV_SOURCE_INVALID: "개발 PC의 원본 소스 경로가 올바르지 않습니다.",
  DEV_BACKUP_AVAILABILITY_UNKNOWN: "개발 PC의 원본 소스 상태를 확인할 수 없습니다.",
  BACKUP_INTERRUPTED: "백업 작업이 중단되었습니다.", BACKUP_WORKER_UNAVAILABLE: "백업 실행기에 연결할 수 없습니다.",
  BACKUP_SOURCE_UNAVAILABLE: "운영 배포 파일을 확인할 수 없습니다.",
  DEV_SOURCE_BACKUP_UNAVAILABLE: "개발 원본 백업 실행기를 확인할 수 없습니다.",
  DEV_SOURCE_BACKUP_INVALID: "개발 원본 백업 결과를 검증할 수 없습니다.",
};
const reasonText = (value: string) => reasonLabels[value] ? `${reasonLabels[value]} (${value})` : /^[A-Z][A-Z0-9_]{1,79}$/.test(value) ? `백업을 완료하지 못했습니다. (${value})` : "백업을 완료하지 못했습니다.";

export function useManualBackups(onSuccess: () => void, environment: "dev" | "prod" = "prod") {
  const [jobs, setJobs] = useState<ManualBackupJob[]>([]);
  const [available, setAvailable] = useState(false);
  const [availabilityTarget, setAvailabilityTarget] = useState<"dev" | "prod" | null>(null);
  const [unavailableTargets, setUnavailableTargets] = useState<UnavailableTarget[]>([]);
  const [pollError, setPollError] = useState("");
  const [requesting, setRequesting] = useState<Key | null>(null);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [now, setNow] = useState(0);
  const observed = useRef<Map<string, string> | null>(null);
  const submitting = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const refreshJobs = useCallback(async (signal?: AbortSignal) => {
    const data = await query<{ jobs: ManualBackupJob[]; unavailableTargets?: UnavailableTarget[] }>(`/api/manual-backups?target=${environment}`, { fresh: true, signal });
    if (!signal?.aborted) { setJobs(Array.isArray(data.jobs) ? data.jobs : []);
      setUnavailableTargets(Array.isArray(data.unavailableTargets) ? data.unavailableTargets : []);
      setNow(Date.now()); setAvailable(true); setAvailabilityTarget(environment); setPollError(""); }
  }, [environment]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (controller.signal.aborted) return;
      if (!document.hidden && navigator.onLine) {
        try { await refreshJobs(controller.signal); }
        catch { if (!controller.signal.aborted) { setAvailable(false); setPollError("백업 실행 상태를 확인할 수 없습니다."); } }
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 4000);
    };
    void poll();
    return () => { controller.abort(); if (timer) clearTimeout(timer); };
  }, [refreshJobs]);

  useEffect(() => {
    if (!now) return;
    const previous = observed.current;
    const completedElsewhere = previous !== null && jobs.some(job =>
      ["succeeded", "failed"].includes(job.status) && previous.get(job.id) !== job.status);
    observed.current = new Map(jobs.map(job => [job.id, job.status]));
    if (completedElsewhere) onSuccessRef.current();
  }, [jobs, now]);

  async function request(kind: ManualBackupJob["kind"], target: ManualBackupJob["target"], projectId: string) {
    const selected = key(kind, target, projectId);
    if (submitting.current || requesting || jobs.some(active) || !available || availabilityTarget !== target) return;
    submitting.current = true;
    setRequesting(selected); setIssues(current => ({ ...current, [selected]: "" }));
    try {
      const response = await fetch("/api/manual-backups", { method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, target, projectId }) });
      const data = await response.json();
      if (response.status !== 202 || !data.job?.id) throw Error(data.error ?? data.code ?? `HTTP_${response.status}`);
      setJobs(current => [data.job as ManualBackupJob, ...current.filter(job => job.id !== data.job.id)]);
    } catch (cause) {
      setIssues(current => ({ ...current, [selected]: reasonText(cause instanceof Error ? cause.message : "BACKUP_REQUEST_FAILED") }));
    } finally { submitting.current = false; setRequesting(null); }
  }

  return { jobs, now, available: available && availabilityTarget === environment, unavailableTargets, pollError, requesting, issues, request, refreshJobs,
    busy: jobs.some(active) || requesting !== null };
}

export function ManualBackupAction({ kind, target, projectId, job, now, busy, requesting, disabledReason, issue, onStart }:
  { kind: ManualBackupJob["kind"]; target: ManualBackupJob["target"]; projectId: string; job?: ManualBackupJob;
    now: number; busy: boolean; requesting: boolean; disabledReason?: string; issue?: string; onStart: () => void }) {
  return <footer className="manual-backup">
    {job && <div className="manual-backup__progress"><CardJobProgress job={job.reason ? { ...job, reason: reasonText(job.reason) } : job} label={`${projectId} 백업`} now={now} />
      <p>요청 경로: {job.requestSource === "web" ? "웹" : "AI"}</p></div>}
    {(disabledReason || issue) && <p className="manual-backup__message" role="status">{issue || disabledReason}</p>}
    <div className="manual-backup__actions"><Button type="button" icon={Archive} disabled={busy || Boolean(disabledReason)}
      aria-label={`${projectId} ${kind === "database" ? "운영 DB" : target === "dev" ? "개발 원본 소스" : "운영 배포 파일"} 백업`}
      onClick={onStart}>{requesting ? "요청 중…" : "백업"}</Button></div>
  </footer>;
}
