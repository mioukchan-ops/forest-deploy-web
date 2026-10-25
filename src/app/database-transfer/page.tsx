"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightLeft, RefreshCw, Server } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Modal } from "@/shared/components/modal";
import { CardJobProgress } from "@/components/card-job-progress";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { useScrollList } from "@/components/use-scroll-list";
import { query } from "@/lib/query-repository";
import "@/styles/database-transfer.css";

type Project = { id: string; name: string };
type Backup = { id: string; day: string; createdAt: string; sizeBytes: number; scope?: "data" | "full" };
type Job = { id: string; projectId: string; mode: "latest" | "backup"; scope: "data" | "full"; requestSource: "web" | "ai"; status: string; progressPercent: number; progressStage: string; createdAt: string; startedAt?: string; finishedAt?: string; reason?: string; remoteReason?: string; estimatedDurationSeconds?: number | null };
type ResponseData = { available: boolean; fullTransferAvailable?: boolean; projects: Project[]; jobs: Job[] };
type Choice = { mode: "latest" | "backup"; backupId: string | null };
const active = new Set(["queued", "running", "validating", "backing_up", "transferring", "protecting", "restoring", "checking"]);
const stages: Record<string, string> = { queued: "대기", validating: "대상 확인", backing_up: "백업", transferring: "백업 파일 전송", protecting: "개발 DB 보호", restoring: "개발 DB 복원", checking: "결과 확인", succeeded: "완료", failed: "실패" };
const dateTime = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "확인 필요";
const failureText = (job: Job) => job.reason === "TRANSFER_NEEDS_OPERATOR"
  ? `이관 결과를 확인해야 합니다. 추가 실행이 잠겼습니다. (TRANSFER_NEEDS_OPERATOR)${job.remoteReason ? ` 원인 코드: ${job.remoteReason}` : ""}`
  : job.reason ? `오류 코드: ${job.reason}${job.remoteReason ? ` · 원인 코드: ${job.remoteReason}` : ""}` : undefined;

export default function DatabaseTransferPage() {
  const [data, setData] = useState<ResponseData | null>(null);
  const [projectId, setProjectId] = useState("");
  const [browse, setBrowse] = useState(false);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupsError, setBackupsError] = useState("");
  const backupRequest = useRef(0);
  const [day, setDay] = useState("");
  const [choice, setChoice] = useState<Choice | null>(null);
  const [scope, setScope] = useState<"data" | "full">("data");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const inFlight = useRef(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const result = await query<ResponseData>("/api/database-transfer", { fresh: true, signal });
      if (!signal?.aborted) { setData(result);setError("");setNow(Date.now()); }
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "이관 정보를 읽지 못했습니다.");
    } finally { inFlight.current = false;if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!controller.signal.aborted && !document.hidden && navigator.onLine) await refresh(controller.signal);
      if (!controller.signal.aborted) timer = setTimeout(poll, 5000);
    };
    void poll();return () => { controller.abort();clearTimeout(timer); };
  }, [refresh]);
  const { visibleCount, listRef, endRef } = useScrollList(data?.projects.length ?? 0, "database-transfer");
  const project = data?.projects.find(item => item.id === projectId);
  const selectedBackup = choice?.mode === "backup" ? backups.find(item => item.id === choice.backupId) : null;
  const days = [...new Set(backups.map(item => item.day))].sort().reverse();
  const jobs = (data?.jobs ?? []).filter(job => job.projectId === projectId);
  const anyCurrent = (data?.jobs ?? []).some(job => active.has(job.status));
  const locked = (data?.jobs ?? []).some(job => job.reason === "TRANSFER_NEEDS_OPERATOR");
  function selectProject(id: string) { setProjectId(id);backupRequest.current++;setBackups([]);setBackupsError("");setBrowse(false);setChoice(null);setDay("");setTyped("");setError(""); }
  async function loadBackups(id: string) {
    const request = ++backupRequest.current;
    setBackupsLoading(true);setBackupsError("");
    try {
      const result = await query<{ backups: Backup[] }>(`/api/database-transfer/backups?projectId=${encodeURIComponent(id)}`, { fresh: true });
      if (request === backupRequest.current) setBackups(result.backups);
    } catch (cause) {
      if (request === backupRequest.current) setBackupsError(cause instanceof Error ? cause.message : "백업 목록을 읽지 못했습니다.");
    } finally { if (request === backupRequest.current) setBackupsLoading(false); }
  }
  async function submit() {
    if (!choice || !project || typed !== projectId || busy || loading || anyCurrent || locked || error || !data?.available || scope === "full" && (!data.fullTransferAvailable || selectedBackup?.scope === "data")) return;
    setBusy(true);setError("");
    try {
      const response = await fetch("/api/database-transfer/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, mode: choice.mode, backupId: choice.backupId, scope, confirmation: projectId }) });
      const result = await response.json() as { job?: Job; error?: string };
      if (!response.ok || !result.job) throw Error(result.error ?? `이관 요청 실패 (HTTP ${response.status})`);
      setData(previous => previous ? { ...previous, jobs: [result.job!, ...previous.jobs] } : previous);
      setChoice(null);setTyped("");await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "이관 요청에 실패했습니다."); }
    finally { setBusy(false); }
  }
  return <div className="deploy-transfer">
    <header className="page-heading"><div><h1><span className="page-title-icon"><ArrowRightLeft size={22} aria-hidden="true" /></span><span>데이터 이관</span></h1><p>운영 DB 백업을 선택한 프로젝트의 개발 DB에 적용합니다.</p></div><Button icon={RefreshCw} disabled={busy || loading} onClick={() => void refresh()}>새로고침</Button></header>
    <section className="deploy-transfer__project-section" aria-labelledby="transfer-setup-title"><div className="deploy-transfer__project-toolbar"><h2 id="transfer-setup-title">이관 대상</h2>{data && <DialogScrollCue label="데이터 이관 프로젝트 목록을 위아래로 스크롤하세요" targetRef={listRef} />}</div>
      <p className="erp-help">운영 DB는 변경하지 않습니다. 선택한 프로젝트의 개발 DB만 교체합니다.</p>
      {data && <div className="scroll-card-list" ref={listRef} role="region" aria-label="데이터 이관 프로젝트 목록" tabIndex={0}><ul className="dong-card-grid deploy-transfer__projects">{data.projects.slice(0, visibleCount).map(item => {
        const recent = data.jobs.find(job => job.projectId === item.id);
        const disabled = !data.available || loading || busy || anyCurrent || locked || Boolean(error);
        return <li key={item.id} className="erp-card dong-query-card deploy-transfer__project-card">
          <header><h3 className="project-card-title"><Server size={20} aria-hidden="true" /><span>{item.name}</span></h3></header>
          {recent ? <dl className="deploy-key-values"><div><dt>최근 이관</dt><dd>{stages[recent.status] ?? stages[recent.progressStage] ?? recent.status}</dd></div><div><dt>마지막 요청</dt><dd>{dateTime(recent.createdAt)}</dd></div></dl> : <p className="deploy-transfer__empty erp-help">이관 기록이 없습니다.</p>}
          <footer><Button aria-label={`${item.name} 데이터 이관`} disabled={disabled} onClick={() => {if(projectId !== item.id) selectProject(item.id);setScope("data");setTyped("");setChoice({mode:"latest",backupId:null});}}>데이터 이관</Button><Button variant="secondary" aria-label={`${item.name} 선택 데이터 이관`} disabled={disabled} onClick={() => {if(projectId !== item.id) selectProject(item.id);setDay("");setBrowse(true);void loadBackups(item.id);}}>선택 데이터 이관</Button></footer>
        </li>;
      })}</ul><div className="scroll-card-list__end" ref={endRef} aria-hidden="true" /></div>}{data && <p className="scroll-card-list__summary">전체 {data.projects.length}개 · {Math.min(visibleCount,data.projects.length)}개 표시</p>}
    </section>    {loading && !data && <p role="status">이관 대상을 확인하고 있습니다.</p>}
    {error && <p className="erp-error" role="alert">{error} {data && "마지막 조회 결과를 표시하지만 새 요청은 할 수 없습니다."}</p>}
    {data && !data.available && <p className="erp-error" role="alert">이관 실행기를 사용할 수 없습니다. 상태를 확인해 주세요.</p>}
    {project && <section className="erp-card dong-query-card deploy-transfer__jobs" aria-labelledby="transfer-jobs-title"><h2 id="transfer-jobs-title">{project.name} 이관 기록</h2>{jobs.length === 0 ? <p className="erp-help">이관 기록이 없습니다.</p> : jobs.slice(0, 5).map(job => <article key={job.id} className="deploy-transfer__job"><dl className="deploy-key-values"><div><dt>요청</dt><dd>{job.mode === "latest" ? "새 운영 백업" : "저장된 운영 백업"} · {job.scope === "full" ? "전체" : "데이터만"}</dd></div><div><dt>요청자</dt><dd>{job.requestSource === "ai" ? "AI" : "사람(웹)"}</dd></div><div><dt>시작</dt><dd>{dateTime(job.createdAt)}</dd></div><div><dt>단계</dt><dd>{stages[job.progressStage] ?? stages[job.status] ?? "상태 확인 중"}</dd></div></dl><CardJobProgress job={{ ...job, reason: failureText(job) }} label={`${project.name} 데이터 이관`} now={now} unavailable={Boolean(error)} /></article>)}</section>}
    {browse && project && <Modal title="저장된 운영 DB 백업 선택" onClose={() => setBrowse(false)}><div className="modal-body deploy-transfer__browser"><p className="erp-help">{project.name}의 서버 백업 폴더입니다. 날짜를 고른 뒤 백업 파일을 선택하세요.</p><div className="deploy-transfer__actions"><Button variant="secondary" icon={RefreshCw} disabled={backupsLoading} onClick={() => void loadBackups(projectId)}>목록 새로고침</Button></div>{backupsError && <p role="alert" className="erp-error">{backupsError}</p>}{backupsLoading ? <p role="status">백업 목록을 확인하고 있습니다.</p> : backupsError ? null : days.length === 0 ? <p role="status">선택할 백업이 없습니다.</p> : <><label className="erp-field"><span>날짜 폴더</span><select aria-label="백업 날짜" value={day} onChange={event => setDay(event.target.value)}><option value="">날짜 선택</option>{days.map(value => <option key={value} value={value}>{value}</option>)}</select></label>{day && <div className="deploy-transfer__files">{backups.filter(item => item.day === day).map(item => <Button key={item.id} variant="secondary" onClick={() => {setScope("data");setTyped("");setChoice({ mode: "backup", backupId: item.id });setBrowse(false);}}>{dateTime(item.createdAt)} · {item.scope === "data" ? "데이터만" : "전체"} · {(item.sizeBytes / 1048576).toFixed(1)} MB</Button>)}</div>}</>}</div></Modal>}
    {choice && project && <Modal title="개발 DB 덮어쓰기 확인" onClose={() => {if(!busy)setChoice(null);}}><div className="modal-body deploy-transfer__confirm"><p className="deploy-transfer__warning">{project.name} 개발 DB의 현재 내용이 교체됩니다. 먼저 개발 DB를 보호 백업하고, 실패 시 복구를 시도합니다.</p><p>{choice.mode === "latest" ? `${scope === "full" ? "전체" : "데이터만"} 새 운영 DB 백업을 만든 뒤 이관합니다.` : `선택한 운영 백업: ${choice.backupId} · ${selectedBackup?.scope === "data" ? "데이터만" : "전체"}`}</p><fieldset><legend>이관 범위</legend><label><input type="radio" name="transfer-scope" value="data" checked={scope === "data"} onChange={() => setScope("data")} /> 데이터만: 개발 DB의 테이블 구조와 함수를 유지하고 데이터 내용을 교체</label><label><input type="radio" name="transfer-scope" value="full" checked={scope === "full"} disabled={!data?.fullTransferAvailable || selectedBackup?.scope === "data"} onChange={() => setScope("full")} /> 전체: 테이블 구조, 함수, 데이터를 함께 교체</label>{!data?.fullTransferAvailable ? <p className="erp-help">전체 이관은 준비 중입니다. 현재 데이터만 이관할 수 있습니다.</p> : selectedBackup?.scope === "data" && <p className="erp-help">이 백업에는 데이터만 들어 있어 전체 이관을 선택할 수 없습니다.</p>}</fieldset><label className="erp-field"><span>확인하려면 프로젝트 ID {projectId} 입력</span><input value={typed} autoComplete="off" onChange={event => setTyped(event.target.value)} /></label><div className="deploy-transfer__actions"><Button variant="secondary" disabled={busy} onClick={() => setChoice(null)}>취소</Button><Button disabled={typed !== projectId || busy || loading || anyCurrent || locked || Boolean(error)} onClick={() => void submit()}>개발 DB 이관 요청</Button></div></div></Modal>}
  </div>;
}
