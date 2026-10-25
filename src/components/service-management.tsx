"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Database, Play, RefreshCw, Server, Square } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { CardSortControls } from "@/shared/components/card-sort-controls";
import { compareRecordSortChain } from "@/shared/domain/record-sort";
import { useScrollList } from "@/components/use-scroll-list";
import { EnvironmentSwitch } from "@/shared/components/environment-switch";
import { useInteraction } from "@/shared/components/interaction-provider";
import { clearQueries, query } from "@/lib/query-repository";
import { CardJobProgress } from "@/components/card-job-progress";
import "@/styles/databases.css";

type Target = "dev" | "prod";
type Action = "start" | "stop" | "restart";
type DatabaseCard = { id: string; name: string; state: string; projects: string[]; actions: Record<Action, boolean>; reason?: string };
type Job = { id: string; databaseId?: string; serverId?: string; target: Target; action: Action; requestSource: "web" | "ai"; status: string;
  progressPercent?: number; progressStage?: string; estimatedDurationSeconds?: number | null; createdAt: string; startedAt?: string; finishedAt?: string; reason?: string; message?: string };
type ResponseData = { target: Target; items: DatabaseCard[]; jobs: Job[] };
const actionNames = { start: "시작", stop: "중지", restart: "재시작" };
const stateNames: Record<string, string> = { running: "실행 중", stopped: "중지됨", processing: "처리 중", unknown: "상태 확인 불가", unavailable: "연결 확인 필요" };
function stateLabel(card: DatabaseCard) {
  return card.state === "unavailable" && card.reason === "DEV_FIRST_DEPLOY_REQUIRED"
    ? "최초 배포 필요" : stateNames[card.state] ?? "상태 확인 불가";
}
const terminal = new Set(["succeeded", "failed", "blocked_configuration", "cancelled"]);
function reasonText(reason?: string) {
  if (!reason) return "";
  const messages: Record<string, string> = {
    DEV_CONTROL_ADAPTER_REQUIRED: "개발 DB 실행기 연결을 확인해야 합니다.",
    CONTROL_ADAPTER_REQUIRED: "DB 실행기 연결을 확인해야 합니다.",
    DATABASE_CONTROL_BUSY: "이 DB에 다른 작업이 진행 중입니다.",
    DATABASE_AUTH_DEPENDENCY: "로그인에 사용하는 운영 DB입니다. 웹에서 중지할 수 없습니다.",
    AUTH_DATABASE_WEB_STOP_BLOCKED: "배포 사이트 로그인에 사용하는 운영 DB이므로 웹에서는 중지할 수 없습니다.",
    DATABASE_OPERATION_BUSY: "배포 또는 백업 작업이 진행 중입니다. 완료 후 다시 실행해 주세요.",
    DATABASE_STATE_CONFLICT: "DB 상태가 변경되었습니다. 새로고침한 뒤 다시 확인해 주세요.",
    HOST_MEMORY_LOW: "서버의 여유 메모리가 부족하여 시작하지 못했습니다.",
    DEV_MEMORY_INSUFFICIENT: "개발 PC의 여유 메모리가 부족하여 시작하지 못했습니다.",
    RESOURCE_JOB_ALREADY_RUNNING: "개발 PC의 다른 실행 작업이 공통 잠금을 사용 중입니다. 해당 작업 종료 후 다시 실행해 주세요.",
    DATABASE_HEALTH_TIMEOUT: "DB 응답 확인 시간이 초과됐습니다. 실제 상태를 확인해 주세요.",
    DEV_HEALTH_TIMEOUT: "개발 DB 또는 연결 서비스가 준비되지 않았습니다.",
    DATABASE_RECOVERY_REQUIRES_OPERATOR: "DB 재시작 중 복구를 완료하지 못했습니다. 실행기 확인이 필요합니다.",
    DEV_RECOVERY_REQUIRES_OPERATOR: "개발 서비스 복구를 완료하지 못했습니다. 실행기 확인이 필요합니다.",
    WORKER_START_FAILED: "요청을 처리할 실행기를 시작하지 못했습니다.",
    CONTROL_SITE_STOP_BLOCKED: "현재 사용 중인 배포 관리 사이트입니다. 이 화면에서는 중지할 수 없습니다.",
    AUTH_WEB_STOP_BLOCKED: "관리자 로그인에 사용하는 서버입니다. 이 화면에서는 중지할 수 없습니다.",
    SERVER_CONTROL_ADAPTER_REQUIRED: "서버 실행기 연결을 확인해야 합니다.",
    SERVER_TASK_OR_HEALTH_UNAVAILABLE: "서버 실행 권한 또는 응답 상태를 확인해야 합니다.",
    SERVER_STATUS_STALE: "서버 상태 정보가 갱신되지 않았습니다. 실행기 연결을 확인해 주세요.",
    SERVER_STATUS_UNAVAILABLE: "서버 상태를 확인하지 못했습니다. 실행기 연결을 확인해 주세요.",
    SERVER_REQUEST_ALREADY_QUEUED: "이 서버에 이미 요청한 작업이 있습니다. 처리 결과를 기다려 주세요.",
    SERVER_WORKER_INTERRUPTED: "실행기가 종료되어 작업이 중단됐습니다. 현재 상태를 확인한 뒤 다시 실행해 주세요.",
    WORKER_INTERRUPTED: "실행기가 종료되어 작업이 중단됐습니다. 현재 상태를 확인한 뒤 다시 실행해 주세요.",
    SERVER_RESTART_RECOVERED_AFTER_FAILURE: "재시작 중 오류가 발생해 이전 실행 상태로 복구했습니다.",
    SERVER_RECOVERY_REQUIRES_OPERATOR: "서버 복구를 완료하지 못했습니다. 실제 실행 상태를 확인해 주세요.",
    DEV_SERVER_HELPER_UNAVAILABLE: "개발 서버 실행기 연결을 확인해야 합니다.",
    SERVER_OPERATION_BUSY: "배포·백업 또는 다른 서버 작업이 진행 중입니다. 완료 후 다시 실행해 주세요.",
    SERVER_STATE_CONFLICT: "서버 응답과 실행 상태가 달라 실행기 확인이 필요합니다. 잠시 후 새로고침해 주세요.",
    SERVER_HEALTH_FAILED: "서버의 정상 응답을 확인하지 못했습니다. 연결 상태를 확인해 주세요.",
    DEV_FIRST_DEPLOY_REQUIRED: "웹 배포본이 없습니다. 먼저 해당 프로젝트를 개발에 배포해 주세요.",
    DEV_REQUIRED_SERVICE_MISSING: "개발 DB의 필수 로그인·API 서비스가 없습니다. 개발 서비스 구성을 복구해야 합니다.",
  };
  return messages[reason] ?? (/^[A-Z0-9_]+$/.test(reason) ? `작업을 완료하지 못했습니다. 오류 코드: ${reason}` : reason);
}

export function ServiceManagement({ resource, initialTarget = "dev" }: { resource: "database" | "server"; initialTarget?: Target }) {
  const noun = resource === "database" ? "DB" : "서버";
  const apiBase = resource === "database" ? "/api/databases" : "/api/servers";
  const Icon = resource === "database" ? Database : Server;
  const { confirm } = useInteraction();
  const [target, setTarget] = useState<Target>(initialTarget);
  const [data, setData] = useState<ResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [sorts, setSorts] = useState<string[]>([]);
  const currentTarget = useRef<Target>(initialTarget);
  const readVersion = useRef(0);
  const submitting = useRef(false);
  const refresh = useCallback(async (signal?: AbortSignal, force = false) => {
    const version = ++readVersion.current;
    try {
      const result = await query<{ target: Target; databases?: DatabaseCard[]; servers?: DatabaseCard[]; jobs: Job[] }>(`${apiBase}?target=${target}${force ? "&refresh=1" : ""}`, { fresh: true, signal });
      if (signal?.aborted || currentTarget.current !== target || version !== readVersion.current) return;
      if (result.target !== target) throw Error(`${noun} 환경이 일치하지 않습니다.`);
      setData({ target: result.target, items: (resource === "database" ? result.databases : result.servers) ?? [], jobs: result.jobs }); setError(""); setNow(Date.now());
    } catch (cause) {
      if (!signal?.aborted && currentTarget.current === target && version === readVersion.current) setError(cause instanceof Error ? cause.message : `${noun} 상태를 불러오지 못했습니다.`);
    } finally {
      if (!signal?.aborted && currentTarget.current === target && version === readVersion.current) setLoading(false);
    }
  }, [target, apiBase, noun, resource]);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined, inFlight = false;
    const poll = async () => {
      if (controller.signal.aborted || inFlight || document.hidden || !navigator.onLine) return;
      inFlight = true;
      try { await refresh(controller.signal); }
      finally { inFlight = false; if (!controller.signal.aborted) timer = setTimeout(poll, 5000); }
    };
    const resume = () => { if (timer) clearTimeout(timer); void poll(); };
    void poll(); document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { controller.abort(); if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [refresh]);
  const databases = data?.items ?? [];
  const environment = target === "dev" ? "개발" : "운영";
  const rows = databases.map((database, index) => {
    const job = data?.jobs.filter(item => (resource === "database" ? item.databaseId : item.serverId) === database.id && item.target === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { database, job, active: Boolean(job && !terminal.has(job.status)), index };
  });
  const sorted = sorts.length ? rows.sort((a, b) => compareRecordSortChain(a, b, sorts, {
    name: { kind: "text", value: row => row.database.name },
    state: { kind: "text", value: row => row.active ? "처리 중" : stateLabel(row.database) },
    last: { kind: "number", value: row => { const time = Date.parse(row.job?.createdAt ?? ""); return Number.isFinite(time) ? time : null; } },
  }, (a, b) => a.index - b.index)) : rows;
  const { visibleCount, listRef, endRef } = useScrollList(sorted.length, `${resource}:${target}:${sorts.join(",")}`);
  const visible = sorted.slice(0, visibleCount);

  function selectTarget(next: Target) {
    if (busy || currentTarget.current === next) return;
    currentTarget.current = next; setTarget(next); setData(null); setError(""); setActionError(""); setLoading(true);
    listRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }
  async function execute(database: DatabaseCard, action: Action) {
    if (submitting.current || error || !database.actions[action]) return;
    submitting.current = true; setBusy(true); setActionError("");
    try {
      const affected = database.projects.length ? `연결 프로젝트: ${database.projects.join(", ")}. ` : "";
      if (!await confirm(`${environment} ${noun} ${actionNames[action]}`, `${environment} ${noun} ‘${database.name}’을 ${actionNames[action]}할까요? ${affected}${action !== "start" ? "해당 환경의 조회·저장이 잠시 끊깁니다." : "서비스의 준비 상태를 확인한 뒤 완료됩니다."}${resource === "server" ? " DB는 유지됩니다." : ""}`)) return;
      const response = await fetch(`${apiBase}/actions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, id: database.id, action }) });
      const result = await response.json() as { job?: Job; error?: string; message?: string };
      if (result.job) setData(previous => previous ? { ...previous, jobs: [result.job!, ...previous.jobs.filter(job => job.id !== result.job!.id)] } : previous);
      if (!response.ok) throw Error(reasonText(result.message ?? result.error ?? result.job?.reason) || `${noun} 요청을 처리하지 못했습니다.`);
      clearQueries(); await refresh(undefined, true);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : `${noun} 요청 실패`); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <div className="deploy-databases">
    <header className="page-heading"><div><h1><span className="page-title-icon"><Icon size={22} aria-hidden="true" /></span><span>{noun} 관리</span></h1><p>환경별 {noun} 상태를 확인하고 시작·재시작·중지를 실행합니다.</p></div><Button icon={RefreshCw} disabled={loading || busy} onClick={() => { setLoading(true); void refresh(undefined, true); }}>{loading ? "확인 중…" : "새로고침"}</Button></header>
    <div className="deploy-databases__toolbar"><h2>{environment} {noun} 목록</h2><EnvironmentSwitch value={target} onChange={selectTarget} noun={noun} icon={Icon} disabled={busy} /><DialogScrollCue label={`${noun} 목록을 위아래로 스크롤하세요`} targetRef={listRef} /></div>
    <CardSortControls label={`${environment} ${noun} 목록 정렬`} value={sorts} onChange={setSorts}
      options={[{ value: "name", label: "프로젝트명" }, { value: "state", label: `${noun} 상태` }, { value: "last", label: "최근 실행" }]} />
    {target === "prod" && <p className="deploy-databases__production">운영 {noun} 관리 화면입니다. 중지·재시작은 연결된 운영 서비스에 영향을 줍니다.</p>}
    {error && <p role="alert" className="deploy-databases__error">{error} {data ? "마지막 조회 결과이며, 상태를 다시 확인할 때까지 실행할 수 없습니다." : ""}</p>}
    {actionError && <p role="alert" className="deploy-databases__error">{actionError}</p>}
    <div className="scroll-card-list deploy-databases__scroll" ref={listRef} role="region" aria-label={`${environment} ${noun} 목록`} tabIndex={0}>
      {loading && !data ? <p role="status">{noun} 상태를 확인하는 중…</p> : !databases.length ? <p className="erp-card deploy-databases__empty">{error ? `${noun} 목록을 확인할 수 없습니다.` : `등록된 ${noun}가 없습니다.`}</p> : <ul className="dong-card-grid deploy-databases__list">
        {visible.map(({ database, job, active }) => {
          return <li className="erp-card dong-query-card deploy-databases__card" key={database.id}>
            <header className="deploy-databases__card-heading"><h3 className="project-card-title"><Server size={20} aria-hidden="true" /><span>{database.name}</span></h3></header>
            <div className="deploy-databases__body"><dl className="deploy-key-values"><div><dt>환경</dt><dd>{environment}</dd></div><div><dt>{noun} 상태</dt><dd><span className="deploy-databases__state" data-state={active ? "processing" : database.state}>{active ? "처리 중" : stateLabel(database)}</span></dd></div><div><dt>연결 프로젝트</dt><dd>{database.projects.join(", ") || "등록된 연결 없음"}</dd></div>{job && <div><dt>최근 실행</dt><dd>{actionNames[job.action]} · {job.requestSource === "ai" ? "AI" : "웹"}</dd></div>}</dl>{database.reason && <p className="deploy-databases__reason">{reasonText(database.reason)}</p>}<CardJobProgress job={job ? { ...job, reason: reasonText(job.reason) } : undefined} label={`${environment} ${database.name}`} now={now} unavailable={Boolean(error)} /></div>
            <footer className="deploy-databases__controls"><div className="deploy-databases__actions"><Button icon={Play} disabled={busy || active || Boolean(error) || !database.actions.start} onClick={() => void execute(database, "start")}>시작</Button><Button icon={RefreshCw} disabled={busy || active || Boolean(error) || !database.actions.restart} onClick={() => void execute(database, "restart")}>재시작</Button><Button icon={Square} disabled={busy || active || Boolean(error) || !database.actions.stop} onClick={() => void execute(database, "stop")}>중지</Button></div></footer>
          </li>;
        })}
      </ul>}
      <div ref={endRef} className="scroll-card-list__end" aria-hidden="true" />
    </div>
    {databases.length > 0 && <p className="scroll-card-list__summary">전체 {databases.length.toLocaleString("ko-KR")}개 · {visibleCount.toLocaleString("ko-KR")}개 표시</p>}
  </div>;
}
