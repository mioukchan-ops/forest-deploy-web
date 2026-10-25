"use client";
import { DatabaseBackup, RefreshCw, Server } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { CardSortControls } from "@/shared/components/card-sort-controls";
import { compareRecordSortChain } from "@/shared/domain/record-sort";
import { SwitchField } from "@/shared/components/switch-field";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { useScrollList } from "@/components/use-scroll-list";
import { useInteraction } from "@/shared/components/interaction-provider";

import { useCallback, useEffect, useRef, useState } from "react";
import { clearQueries, query } from "@/lib/query-repository";
import { ManualBackupAction, useManualBackups } from "@/components/manual-backup-action";
import type { BackupSchedule as Schedule, ScheduleRecord, ScheduleRunSummary } from "@/lib/backup-schedule";
import "@/styles/backups.css";

type Backup = {
  projectId: string;
  hasDatabase: boolean;
  hasSource: boolean;
  state: "waiting" | "running" | "success" | "failed" | "not_run" | "unconfigured" | "unavailable";
  lastSuccessAt: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  lastFailureAt: string | null;
  failureCode: string | null;
  retentionWarning: "RETENTION_REVIEW_REQUIRED" | null;
  trigger: "scheduled" | "deployment" | "manual" | null;
  requestSource: "web" | "ai" | "scheduler" | null;
  releaseId: string | null;
};
type ScheduleResponse = ScheduleRecord & { lastRun?: ScheduleRunSummary | null };
const weekdays = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

const stateLabel: Record<Backup["state"], string> = {
  waiting: "다른 백업 완료 대기", running: "백업 진행 중", success: "최근 백업 성공", failed: "최근 백업 실패",
  not_run: "백업 기록 없음", unconfigured: "미설정", unavailable: "상태 확인 필요",
};
const dateLabel = (value: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "기록 없음";
const cardDateLabel = (value: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "기록 없음";

export default function BackupsPage() {
  const { confirm } = useInteraction();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [sort, setSort] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [savedSchedule, setSavedSchedule] = useState<ScheduleResponse | null>(null);
  const savedScheduleRef = useRef(savedSchedule); savedScheduleRef.current = savedSchedule;
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");
  const manual = useManualBackups(() => void refresh());
  const refreshSchedule = useCallback(async (quiet = false) => {
    if (!quiet) setScheduleLoading(true); setScheduleError("");
    try { const data = await query<ScheduleResponse>("/api/backups/schedule", { fresh: true });
      if (quiet && savedScheduleRef.current && data.revision !== savedScheduleRef.current.revision) {
        setScheduleError("다른 곳에서 백업 일정이 변경되었습니다. 작성 중인 내용을 확인한 뒤 새로고침하세요."); return;
      }
      if (!quiet) setSchedule(data.schedule); setSavedSchedule(data); }
    catch (cause) { setScheduleError(cause instanceof Error ? cause.message : "예약 일정을 읽지 못했습니다."); }
    finally { setScheduleLoading(false); }
  }, []);
  useEffect(() => { void refreshSchedule(); }, [refreshSchedule]);
  async function saveSchedule() {
    if (!schedule || !savedSchedule || scheduleSaving || JSON.stringify(schedule) === JSON.stringify(savedSchedule.schedule)) return;
    if (!await confirm("정기 DB 백업 일정 저장", "운영 DB 전체에 적용할 공통 백업 일정을 저장할까요?")) return;
    setScheduleSaving(true); setScheduleError(""); setScheduleNotice("");
    try {
      const response = await fetch("/api/backups/schedule", { method: "PUT", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schedule, expectedRevision: savedSchedule.revision }) });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 409 ? "다른 곳에서 일정이 변경되었습니다. 화면을 새로고침해 최신 일정을 확인하세요." : `일정 저장 실패: ${data.code ?? data.error ?? response.status}`);
      clearQueries(); setSavedSchedule(data as ScheduleResponse); setSchedule((data as ScheduleResponse).schedule); setScheduleNotice("정기 백업 일정을 저장했습니다.");
    } catch (cause) { setScheduleError(cause instanceof Error ? cause.message : "일정을 저장하지 못했습니다."); }
    finally { setScheduleSaving(false); }
  }

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const data = await query<{ backups?: Backup[] }>("/api/backups", { fresh: true });
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "백업 상태를 읽을 수 없습니다."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    let disposed = false, running = false, timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (running || disposed) return;
      running = true;
      if (!document.hidden && navigator.onLine) await Promise.allSettled([refresh(true), refreshSchedule(true)]);
      running = false;
      if (!disposed) timer = setTimeout(poll, 15_000);
    };
    const resume = () => { clearTimeout(timer); if (!disposed) void poll(); };
    timer = setTimeout(poll, 15_000);
    document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { disposed = true; clearTimeout(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [refresh, refreshSchedule]);

  async function refreshAll() {
    await Promise.allSettled([refresh(), refreshSchedule(), manual.refreshJobs()]);
  }

  const visibleBackups = backups.filter(backup => backup.hasDatabase).sort((a, b) => compareRecordSortChain(a, b, sort, {
    project: { kind: "text", value: row => row.projectId },
    state: { kind: "text", value: row => stateLabel[row.state] },
    date: { kind: "number", value: row => { const time = Date.parse(row.lastSuccessAt ?? ""); return Number.isFinite(time) ? time : null; } },
    size: { kind: "number", value: row => row.sizeBytes },
  }, () => 0));
  const { visibleCount, listRef, endRef } = useScrollList(visibleBackups.length, `database-backups:${sort.join(",")}`);

  return <div className="deploy-backups">
    <header className="page-heading deploy-backups__header"><div><h1><span className="page-title-icon"><DatabaseBackup size={22} aria-hidden="true" /></span><span>DB 백업</span></h1><p>운영 DB의 정기 일정과 프로젝트별 마지막 백업 기록을 확인합니다.</p></div>
      <Button type="button" icon={RefreshCw} disabled={loading || scheduleLoading} onClick={() => void refreshAll()}>{loading || scheduleLoading ? "새로고침 중…" : "새로고침"}</Button></header>
    <section className="erp-card dong-query-card deploy-backups__schedule" aria-labelledby="backup-schedule-title">
      <h2 id="backup-schedule-title">정기 DB 백업 일정</h2>
      <p className="deploy-backups__hint">운영 DB 전체를 한 번에 하나씩 순서대로 백업하는 공통 일정입니다. 배포할 때 선택하는 백업 옵션과 별개입니다. 시간은 한국시간입니다.</p>
      {scheduleLoading ? <p role="status">일정을 불러오는 중입니다.</p> : schedule ? <>
        <div className="deploy-backups__schedule-fields">
          <SwitchField label="정기 백업" checked={schedule.enabled} disabled={scheduleSaving} onChange={enabled => setSchedule(current => current && { ...current, enabled })} />
          <label className="erp-field"><span>반복</span><select value={schedule.frequency} disabled={scheduleSaving} onChange={event => setSchedule(current => current && { ...current, frequency: event.target.value as Schedule["frequency"] })}><option value="daily">매일</option><option value="weekly">매주</option><option value="monthly">매월</option></select></label>
          <label className="erp-field"><span>실행 시간 (한국시간)</span><input type="time" value={schedule.time} disabled={scheduleSaving} onChange={event => setSchedule(current => current && { ...current, time: event.target.value })} /></label>
          {schedule.frequency === "weekly" && <label className="erp-field"><span>요일</span><select value={schedule.weekday} disabled={scheduleSaving} onChange={event => setSchedule(current => current && { ...current, weekday: Number(event.target.value) })}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}
          {schedule.frequency === "monthly" && <label className="erp-field"><span>날짜</span><select value={schedule.dayOfMonth} disabled={scheduleSaving} onChange={event => setSchedule(current => current && { ...current, dayOfMonth: Number(event.target.value) })}>{Array.from({ length: 31 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}일</option>)}</select></label>}
        </div>
        <p className="deploy-backups__hint deploy-backups__schedule-help">{schedule.enabled ? "설정한 일정에 따라 실행합니다." : "정기 실행을 중지합니다."}</p>
        {(savedSchedule?.lastRun?.state === "failed" || savedSchedule?.lastRun?.projects?.some(item => item.state === "failed")) &&
          <p className="deploy-backups__hint">실패한 프로젝트는 원인을 확인한 뒤 아래 백업 버튼으로 다시 실행하세요. 다른 작업 때문에 대기 중인 프로젝트만 자동으로 재시도하며, 다음 정기 일정에는 전체 프로젝트를 다시 백업합니다.</p>}
        {schedule.frequency === "monthly" && <p className="deploy-backups__hint">선택한 날짜가 없는 달에는 그 달의 마지막 날에 실행합니다.</p>}
        <div className="deploy-backups__saved"><h3>저장된 일정</h3><dl className="deploy-key-values"><div><dt>다음 예정</dt><dd>{savedSchedule?.nextRunAt ? dateLabel(savedSchedule.nextRunAt) : "예정 없음"}</dd></div>{savedSchedule?.updatedAt && <div><dt>마지막 설정 변경</dt><dd>{dateLabel(savedSchedule.updatedAt)}</dd></div>}{savedSchedule?.lastRun && <><div><dt>마지막 정기 실행</dt><dd>{dateLabel(savedSchedule.lastRun.startedAt)}</dd></div><div><dt>실행 결과</dt><dd>{savedSchedule.lastRun.state === "waiting" ? "다른 작업 완료 후 재시도 대기" : savedSchedule.lastRun.state === "running" ? "실행 중" : savedSchedule.lastRun.state === "success" ? "성공" : "실패"}{savedSchedule.lastRun.failureCode ? ` · ${savedSchedule.lastRun.failureCode}` : ""}</dd></div></>}</dl></div>
        <div className="deploy-backups__schedule-actions"><Button variant="primary" disabled={scheduleSaving || !savedSchedule || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time) || JSON.stringify(schedule) === JSON.stringify(savedSchedule.schedule)} onClick={() => void saveSchedule()}>{scheduleSaving ? "저장 중" : "일정 저장"}</Button></div>
      </> : <p role="status">예약 일정을 표시할 수 없습니다.</p>}
      {scheduleError && <p className="deploy-backups__error" role="alert">{scheduleError}</p>}
      {scheduleNotice && <p role="status">{scheduleNotice}</p>}
    </section>
    {error && <p className="deploy-backups__error" role="alert">{error}</p>}
    {backups.length > 0 && visibleBackups.length === 0 && <p className="erp-card deploy-backups__empty">DB 백업 대상이 없습니다.</p>}
    {visibleBackups.length > 0 && <section className="deploy-backups__list-section" aria-label="프로젝트별 DB 백업 상태"><div className="deploy-backups__list-toolbar"><h2>프로젝트별 DB 백업</h2><DialogScrollCue label="DB 백업 목록을 위아래로 스크롤하세요" targetRef={listRef} /></div>
      <CardSortControls label="DB 백업 정렬" value={sort} onChange={setSort} options={[{ value: "project", label: "프로젝트명" }, { value: "state", label: "백업 상태" }, { value: "date", label: "마지막 백업" }, { value: "size", label: "크기" }]} />
      <div className="scroll-card-list" ref={listRef} role="region" aria-label="프로젝트별 DB 백업 목록" tabIndex={0}><div className="dong-card-grid deploy-backups__list">
      {visibleBackups.slice(0, visibleCount).map((backup) => <article className="erp-card dong-query-card deploy-backups__card" key={backup.projectId}>
        <header className="deploy-backups__card-head"><h2 className="project-card-title"><Server size={20} aria-hidden="true" /><span>{backup.projectId}</span></h2><strong data-state={backup.state}>{stateLabel[backup.state]}</strong></header>
        <dl className="deploy-key-values">
          <div><dt>실행 이유</dt><dd>{backup.trigger === "scheduled" ? "정기" : backup.trigger === "deployment" ? "배포 전" : backup.trigger === "manual" ? "수동" : "기록 없음"}{backup.requestSource ? ` · ${backup.requestSource === "ai" ? "AI" : backup.requestSource === "web" ? "웹" : "스케줄러"}` : ""}{backup.releaseId ? ` · ${backup.releaseId}` : ""}</dd></div>
          <div><dt>마지막 성공</dt><dd className="deploy-backups__date">{cardDateLabel(backup.lastSuccessAt)}</dd></div>
          <div><dt>백업 크기</dt><dd data-align={backup.sizeBytes === null ? "left" : "right"}>{backup.sizeBytes === null ? "기록 없음" : `${(backup.sizeBytes / 1024 ** 2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} MB`}</dd></div>
          {backup.state === "failed" && <div><dt>실패 정보</dt><dd>{backup.failureCode ?? "코드 없음"} · {dateLabel(backup.lastFailureAt)}</dd></div>}
          {backup.retentionWarning && <div><dt>보관 정리</dt><dd>오래된 백업 확인 필요</dd></div>}
        </dl>
        <ManualBackupAction kind="database" target="prod" projectId={backup.projectId}
          job={manual.jobs.find(job => job.kind === "database" && job.target === "prod" && job.projectId === backup.projectId)}
          now={manual.now} busy={manual.busy} requesting={manual.requesting === `database:prod:${backup.projectId}`}
          disabledReason={backup.state === "unconfigured" ? "DB 백업 설정이 필요합니다." : backup.state === "unavailable" ? "운영 DB 상태를 확인할 수 없습니다." : !manual.available ? manual.pollError || "백업 실행 상태를 확인하는 중입니다." : undefined}
          issue={manual.issues[`database:prod:${backup.projectId}`]}
          onStart={() => void manual.request("database", "prod", backup.projectId)} />
      </article>)}
    </div><div className="scroll-card-list__end" ref={endRef} aria-hidden="true" /></div><p className="scroll-card-list__summary">전체 {visibleBackups.length}개 · {Math.min(visibleCount,visibleBackups.length)}개 표시</p></section>}
  </div>;
}
