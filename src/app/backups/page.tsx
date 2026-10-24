"use client";
import { DatabaseBackup } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { SearchPanel } from "@/shared/components/search-panel";
import { SwitchField } from "@/shared/components/switch-field";
import { useInteraction } from "@/shared/components/interaction-provider";

import { useEffect, useState } from "react";
import { clearQueries, query } from "@/lib/query-repository";
import type { BackupSchedule as Schedule, ScheduleRecord, ScheduleRunSummary } from "@/lib/backup-schedule";
import "@/styles/backups.css";

type Backup = {
  projectId: string;
  hasDatabase: boolean;
  hasSource: boolean;
  state: "waiting" | "running" | "success" | "failed" | "unconfigured" | "unavailable";
  lastSuccessAt: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  lastFailureAt: string | null;
  failureCode: string | null;
  retentionWarning: "RETENTION_REVIEW_REQUIRED" | null;
  trigger: "scheduled" | "deployment" | "manual" | null;
  requestSource: "web" | "ai" | "scheduler" | null;
  releaseId: string | null;
  source: {
    status: "verified" | "failed" | "not_configured" | "not_run" | "unavailable";
    lastBackupAt: string | null;
    release: string | null;
    sha256: string | null;
    bytes: number | null;
    storageLocation: "operating-local" | null;
    localVerified: boolean | null;
    reasonCode: string | null;
  };
};
type ScheduleResponse = ScheduleRecord & { lastRun?: ScheduleRunSummary | null };
const weekdays = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

const stateLabel: Record<Backup["state"], string> = {
  waiting: "다른 백업 완료 대기", running: "백업 진행 중", success: "최근 백업 성공", failed: "최근 백업 실패",
  unconfigured: "미설정", unavailable: "상태 확인 필요",
};
const sourceLabel: Record<Backup["source"]["status"], string> = {
  verified: "검증 완료", failed: "최근 백업 실패", not_configured: "미설정",
  not_run: "미실행", unavailable: "상태 확인 필요",
};
const dateLabel = (value: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "기록 없음";

export default function BackupsPage() {
  const { confirm } = useInteraction();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const [searchApplied, setSearchApplied] = useState("");
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [savedSchedule, setSavedSchedule] = useState<ScheduleResponse | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");
  useEffect(() => { let active = true; query<ScheduleResponse>("/api/backups/schedule", { fresh: true })
    .then((data) => { if (active) { setSchedule(data.schedule); setSavedSchedule(data); } })
    .catch((cause) => { if (active) setScheduleError(cause instanceof Error ? cause.message : "예약 일정을 읽지 못했습니다."); })
    .finally(() => { if (active) setScheduleLoading(false); });
    return () => { active = false; }; }, []);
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

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await query<{ backups?: Backup[] }>("/api/backups", { fresh: true });
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "백업 상태를 읽을 수 없습니다."); }
    finally { setLoading(false); }
  }

  const visibleBackups = backups.filter(backup => backup.projectId.toLocaleLowerCase("ko").includes(searchApplied.toLocaleLowerCase("ko")));

  return <div className="deploy-backups">
    <header className="page-heading deploy-backups__header"><div><h1><span className="page-title-icon"><DatabaseBackup size={22} aria-hidden="true" /></span><span>운영 백업</span></h1><p>프로젝트별 DB와 소스 파일의 마지막 백업 기록을 조회합니다. 새 백업 저장 위치는 운영 PC D 드라이브입니다.</p></div></header>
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
        {schedule.frequency === "monthly" && <p className="deploy-backups__hint">선택한 날짜가 없는 달에는 그 달의 마지막 날에 실행합니다.</p>}
        <div className="deploy-backups__saved"><h3>저장된 일정</h3><dl className="deploy-key-values"><div><dt>다음 예정</dt><dd>{savedSchedule?.nextRunAt ? dateLabel(savedSchedule.nextRunAt) : "예정 없음"}</dd></div>{savedSchedule?.updatedAt && <div><dt>마지막 설정 변경</dt><dd>{dateLabel(savedSchedule.updatedAt)}</dd></div>}{savedSchedule?.lastRun && <><div><dt>마지막 정기 실행</dt><dd>{dateLabel(savedSchedule.lastRun.startedAt)}</dd></div><div><dt>실행 결과</dt><dd>{savedSchedule.lastRun.state === "running" ? "실행 중" : savedSchedule.lastRun.state === "success" ? "성공" : "실패"}{savedSchedule.lastRun.failureCode ? ` · ${savedSchedule.lastRun.failureCode}` : ""}</dd></div></>}</dl></div>
        <div className="deploy-backups__schedule-actions"><Button variant="primary" disabled={scheduleSaving || !savedSchedule || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time) || JSON.stringify(schedule) === JSON.stringify(savedSchedule.schedule)} onClick={() => void saveSchedule()}>{scheduleSaving ? "저장 중" : "일정 저장"}</Button></div>
      </> : <p role="status">예약 일정을 표시할 수 없습니다.</p>}
      {scheduleError && <p className="deploy-backups__error" role="alert">{scheduleError}</p>}
      {scheduleNotice && <p role="status">{scheduleNotice}</p>}
    </section>
    <SearchPanel aria-label="백업 프로젝트 검색" className="deploy-backups__search" onSubmit={event => { event.preventDefault(); setSearchApplied(searchDraft.trim()); }}
      keyword={<Input type="search" aria-label="프로젝트명" placeholder="프로젝트명 검색" value={searchDraft} onChange={event => setSearchDraft(event.target.value)} />}
      actions={(searchDraft || searchApplied) && <Button type="button" onClick={() => { setSearchDraft(""); setSearchApplied(""); }}>검색 초기화</Button>} />
    <form className="deploy-backups__form" onSubmit={(event) => { event.preventDefault(); void refresh(); }}>
      <Button type="submit" disabled={loading}>{loading ? "확인 중…" : "상태 조회"}</Button>
    </form>
    {error && <p className="deploy-backups__error" role="alert">{error}</p>}
    {backups.length > 0 && visibleBackups.length === 0 && <p className="erp-card deploy-backups__empty">검색 결과가 없습니다.</p>}
    {visibleBackups.length > 0 && <section className="dong-card-grid deploy-backups__list" aria-label="프로젝트별 백업 상태">
      {visibleBackups.map((backup) => <article className="erp-card dong-query-card deploy-backups__card" key={backup.projectId}>
        <h2>{backup.projectId}</h2>
        {backup.hasDatabase && <><div className="deploy-backups__card-head"><h3>DB 백업</h3><strong data-state={backup.state}>{stateLabel[backup.state]}</strong></div>
        <dl className="deploy-key-values">
          <div><dt>실행 이유</dt><dd>{backup.trigger === "scheduled" ? "정기" : backup.trigger === "deployment" ? "배포 전" : backup.trigger === "manual" ? "수동" : "기록 없음"}{backup.requestSource ? ` · ${backup.requestSource === "ai" ? "AI" : backup.requestSource === "web" ? "웹" : "스케줄러"}` : ""}{backup.releaseId ? ` · ${backup.releaseId}` : ""}</dd></div>
          <div><dt>마지막 성공</dt><dd>{dateLabel(backup.lastSuccessAt)}</dd></div>
          <div><dt>백업 크기</dt><dd data-align={backup.sizeBytes === null ? "left" : "right"}>{backup.sizeBytes === null ? "기록 없음" : `${(backup.sizeBytes / 1024 ** 2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} MB`}</dd></div>
          <div><dt>검증값 SHA-256</dt><dd className="deploy-backups__hash">{backup.sha256 ?? "기록 없음"}</dd></div>
          {backup.state === "failed" && <div><dt>실패 정보</dt><dd>{backup.failureCode ?? "코드 없음"} · {dateLabel(backup.lastFailureAt)}</dd></div>}
          {backup.retentionWarning && <div><dt>보관 정리</dt><dd>오래된 백업 확인 필요</dd></div>}
        </dl>
        </>}
        {backup.hasSource && <><div className={backup.hasDatabase ? "deploy-backups__card-head deploy-backups__source" : "deploy-backups__card-head"}><h3>소스 백업</h3><strong data-state={backup.source.status}>{backup.source.status === "verified" && backup.source.localVerified ? "운영 D 드라이브 검증 완료" : sourceLabel[backup.source.status]}</strong></div>
        <dl className="deploy-key-values">
          {backup.source.status === "verified" && !backup.source.localVerified && <div><dt>저장 위치</dt><dd>이전 백업 기록 · 위치 확인 필요</dd></div>}
          <div><dt>마지막 검증</dt><dd>{dateLabel(backup.source.lastBackupAt)}</dd></div>
          <div><dt>소스 버전</dt><dd>{backup.source.release ?? "기록 없음"}</dd></div>
          <div><dt>백업 크기</dt><dd data-align={backup.source.bytes === null ? "left" : "right"}>{backup.source.bytes === null ? "기록 없음" : `${(backup.source.bytes / 1024 ** 2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} MB`}</dd></div>
          <div><dt>검증값 SHA-256</dt><dd className="deploy-backups__hash">{backup.source.sha256 ?? "기록 없음"}</dd></div>
          {backup.source.reasonCode && <div><dt>상태 코드</dt><dd>{backup.source.reasonCode}</dd></div>}
        </dl>
        </>}
      </article>)}
    </section>}
  </div>;
}
