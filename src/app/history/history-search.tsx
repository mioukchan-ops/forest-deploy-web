"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Server } from "lucide-react";
import { SearchPanel } from "@/shared/components/search-panel";
import { SearchDates } from "@/shared/components/search-dates";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { koreanDate, parseCalendarDate, type DateRange } from "../../../packages/common-core/src/calendar";
import type { readReleaseHistory } from "@/lib/operations-overview";
import { automaticCommitSummary, deploymentStatusLabel, type DeployJobTarget } from "@/lib/deploy-job-list";
import { deploymentDatabases } from "@/lib/backup-selection";
import { useInteraction } from "@/shared/components/interaction-provider";
import { clearQueries } from "@/lib/query-repository";

type Entry = Awaited<ReturnType<typeof readReleaseHistory>>["entries"][number];
type Filter = { dates: DateRange; keyword: string; source: "all" | "web" | "ai"; target: DeployJobTarget; status: string };
const all: DateRange = { from: "", to: "" };

function recent(days: number): DateRange {
  const today = koreanDate();
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { from: start.toISOString().slice(0, 10), to: today };
}

function timeAtKstMidnight(date: string): number {
  return Date.parse(`${date}T00:00:00+09:00`);
}

const statusGroups: Record<string, string[]> = {
  success: ["deployed", "active"], failed: ["failed", "recovery-failed"], cancelled: ["cancelled"],
  blocked: ["blocked_configuration"], restored: ["rolled_back", "rolled-back"], prepared: ["built", "ready"],
};
const dateTime = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

export function HistorySearch({ entries, activeProjects, initialProject = "", initialTarget = "all" }: {
  entries: Entry[]; activeProjects: string[]; initialProject?: string; initialTarget?: DeployJobTarget;
}) {
  const router = useRouter();
  const { confirm } = useInteraction();
  const [draft, setDraft] = useState<Filter>({ dates: all, keyword: initialProject, source: "all", target: initialTarget, status: "all" });
  const [applied, setApplied] = useState<Filter>({ dates: all, keyword: initialProject.toLocaleLowerCase("ko-KR"), source: "all", target: initialTarget, status: "all" });
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const from = applied.dates.from ? timeAtKstMidnight(applied.dates.from) : -Infinity;
  const to = applied.dates.to ? timeAtKstMidnight(applied.dates.to) + 86400000 : Infinity;
  const visible = entries.filter((entry) => {
    const started = Date.parse(entry.created ?? entry.started ?? "");
    return (!applied.dates.from && !applied.dates.to || Number.isFinite(started) && started >= from && started < to)
      && (!applied.keyword || entry.products.some((product) => product.toLocaleLowerCase("ko-KR").includes(applied.keyword)))
      && (applied.source === "all" || entry.requestSource === applied.source)
      && (applied.target === "all" || entry.target === applied.target)
      && (applied.status === "all" || statusGroups[applied.status]?.includes(entry.status));
  });
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { from, to } = draft.dates;
    if (from && !parseCalendarDate(from) || to && !parseCalendarDate(to) || from && to && from > to) {
      setError("시작일과 종료일을 올바른 순서로 입력해 주세요.");
      return;
    }
    setError("");
    setApplied({ ...draft, dates: { ...draft.dates }, keyword: draft.keyword.trim().toLocaleLowerCase("ko-KR") });
  }
  function choose(dates: DateRange) {
    setDraft((value) => ({ ...value, dates }));
    setError("");
  }
  async function requestAction(entry: Entry, action: "retry" | "rollback") {
    if (busyRef.current || !entry.jobId) return;
    const projectId = entry.products[0];
    if (!projectId) return;
    const selection = { source: entry.backupSelection?.source ?? false,
      database: entry.target === "prod" && Boolean(deploymentDatabases[projectId]) && Boolean(entry.backupSelection?.database) };
    if (action === "retry" && entry.target === "prod") {
      const params = new URLSearchParams({ project: projectId, target: "prod", retry: entry.jobId,
        sourceBackup: String(selection.source), databaseBackup: String(selection.database) });
      router.push(`/deploy?${params}`);
      return;
    }
    busyRef.current = true; setBusy(true); setActionError("");
    try {
      if (action === "rollback" && !await confirm("이전 버전으로 복구", `${projectId}의 이 배포 전 실행 버전으로 되돌릴까요? DB 데이터는 되돌리지 않습니다.`)) return;
      const response = await fetch(`/api/deploy/${action === "rollback" ? "rollback" : "run"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "rollback" ? { id: entry.jobId } : {
          projectId, target: "dev", autoCommit: true, source: "web", backupSelection: selection, retryOf: entry.jobId,
        }),
      });
      const data = await response.json();
      const code = data.code ?? data.error ?? response.status;
      if (!response.ok) throw Error(code === "DEPLOYMENT_ALREADY_ACTIVE" ? "이미 배포가 진행 중입니다. 배포 화면에서 진행 상황을 확인해 주세요." : code === "PROJECT_SOURCE_UNAVAILABLE" ? "개발 PC 소스 연결을 확인한 후 다시 배포해 주세요." : `요청하지 못했습니다. ${code}`);
      clearQueries();
      router.push(`/deploy?project=${encodeURIComponent(projectId)}&target=${entry.target}&request=${encodeURIComponent(data.job?.id ?? entry.jobId)}`);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "요청하지 못했습니다. 다시 확인해 주세요."); }
    finally { busyRef.current = false; setBusy(false); }
  }
  return <>
    <SearchPanel className="deploy-operations__search" role="search" aria-label="배포 기록 검색" noValidate onSubmit={apply}
      quickRanges={<div className="search-quick-ranges" role="group" aria-label="기간 빠른 선택">
        {([["전체", 0], ["오늘", 1], ["최근 7일", 7], ["최근 30일", 30]] as const).map(([label, days]) => {
          const dates = days ? recent(days) : all;
          const selected = draft.dates.from === dates.from && draft.dates.to === dates.to;
          return <Button key={label} type="button" variant={selected ? "primary" : "secondary"} aria-pressed={selected} onClick={() => choose(dates)}>{label}</Button>;
        })}
      </div>}
      dates={<SearchDates value={draft.dates} onChange={choose} />}
      filters={<>
        <label className="erp-field"><span>환경</span><select aria-label="배포 환경" value={draft.target} onChange={event => setDraft(value => ({ ...value, target: event.target.value as DeployJobTarget }))}><option value="all">환경 · 전체</option><option value="dev">개발</option><option value="prod">운영</option></select></label>
        <label className="erp-field"><span>상태</span><select aria-label="배포 결과" value={draft.status} onChange={event => setDraft(value => ({ ...value, status: event.target.value }))}><option value="all">상태 · 전체</option><option value="success">배포 완료</option><option value="failed">실패</option><option value="cancelled">중단</option><option value="blocked">실행 설정 필요</option><option value="restored">복구 완료</option><option value="prepared">반영 전</option></select></label>
        <label className="erp-field"><span>요청자</span><select aria-label="요청자" value={draft.source} onChange={(event) => setDraft((value) => ({ ...value, source: event.target.value as Filter["source"] }))}><option value="all">요청자 · 전체</option><option value="web">사람(웹)</option><option value="ai">AI</option></select></label>
      </>}
      keyword={<Input type="search" aria-label="프로젝트명 검색" placeholder="프로젝트명 검색" maxLength={100} value={draft.keyword} onChange={(event) => setDraft((value) => ({ ...value, keyword: event.target.value }))} />}
    >{error && <p className="erp-error" role="alert">{error}</p>}</SearchPanel>
    {actionError && <p className="erp-error" role="alert">{actionError}</p>}
    <p className="erp-help deploy-operations__count" role="status">보관된 배포 기록 {entries.length}건 중 {visible.length}건 표시 · 날짜는 한국시간 기준입니다.</p>
    {visible.length === 0 ? <p className="erp-card dong-query-card deploy-operations__empty" role="status">{entries.length ? "검색 조건에 맞는 배포 기록이 없습니다." : "표시할 배포 기록이 없습니다."}</p> :
      <div className="dong-card-grid deploy-operations__list">{visible.map((entry) =>
        <article className="erp-card dong-query-card deploy-operations__card deploy-history-card" key={entry.id}>
          <header><h2 className="project-card-title"><Server size={20} aria-hidden="true" />{entry.products.length ? entry.products.join(" · ") : "프로젝트 확인 필요"}</h2></header>
          <dl className="deploy-key-values">
            <div><dt>환경</dt><dd>{entry.target === "dev" ? "개발" : "운영"}</dd></div>
            <div><dt>상태</dt><dd>{deploymentStatusLabel(entry.status)}</dd></div>
            {entry.release && <div><dt>릴리스</dt><dd>{entry.release}</dd></div>}
            {entry.revision && <div><dt>배포 버전</dt><dd>{entry.revision.slice(0, 12)}</dd></div>}
            <div><dt>소스 백업</dt><dd>{entry.backupSelection === null ? "이전 정책" : entry.backupSelection.source ? "선택" : "미선택"}</dd></div>
            <div><dt>DB 백업</dt><dd>{entry.backupSelection === null ? "이전 정책" : entry.backupSelection.database ? "선택" : "미선택"}</dd></div>
            {entry.created && <div><dt>요청 시각</dt><dd>{dateTime(entry.created)}</dd></div>}
            {entry.started && <div><dt>시작 시각</dt><dd>{dateTime(entry.started)}</dd></div>}
            {entry.finished && <div><dt>종료 시각</dt><dd>{dateTime(entry.finished)}</dd></div>}
            <div><dt>요청 경로</dt><dd>{entry.requestSource === "web" ? "사람(웹)" : entry.requestSource === "ai" ? "AI" : "이전 기록 · 확인 불가"}</dd></div>
            {automaticCommitSummary(entry) && <div><dt>소스 반영</dt><dd>{automaticCommitSummary(entry)}</dd></div>}
            {entry.progressStage && ["failed", "cancelled", "blocked_configuration"].includes(entry.status) && <div><dt>마지막 단계</dt><dd>{deploymentStatusLabel(entry.progressStage)}</dd></div>}
            {entry.message && <div><dt>중단 사유</dt><dd>{entry.message}</dd></div>}
            {entry.reasonCode && <div><dt>오류 코드</dt><dd>{entry.reasonCode}</dd></div>}
          </dl>
          {entry.jobId && (["failed", "blocked_configuration", "cancelled"].includes(entry.status) || entry.status === "deployed" && entry.target === "prod") && <footer className="deploy-history-card__actions">
            {["failed", "blocked_configuration", "cancelled"].includes(entry.status) && <Button disabled={busy || activeProjects.includes(entry.products[0])} onClick={() => void requestAction(entry, "retry")}>{entry.target === "dev" ? "수정 후 개발 재배포" : "수정 후 재요청 준비"}</Button>}
            {entry.status === "deployed" && entry.target === "prod" && <Button icon={RotateCcw} disabled={busy || activeProjects.includes(entry.products[0])} onClick={() => void requestAction(entry, "rollback")}>이전 버전으로 복구</Button>}
          </footer>}
        </article>
      )}</div>}
  </>;
}
