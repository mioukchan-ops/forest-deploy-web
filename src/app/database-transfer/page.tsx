"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightLeft, History, RefreshCw, Server } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { CardJobProgress } from "@/components/card-job-progress";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { useScrollList } from "@/components/use-scroll-list";
import { query } from "@/lib/query-repository";
import "@/styles/database-transfer.css";

type Project = { id: string; name: string };
type Job = { id: string; projectId: string; mode: "latest" | "backup"; scope: "data" | "full"; requestSource: "web" | "ai"; status: string; progressPercent: number; progressStage: string; createdAt: string; startedAt?: string; finishedAt?: string; reason?: string; remoteReason?: string; estimatedDurationSeconds?: number | null };
type ResponseData = { projects: Project[]; jobs: Job[] };
const stages: Record<string, string> = { queued: "대기", validating: "대상 확인", backing_up: "백업", transferring: "백업 파일 전송", protecting: "개발 DB 보호", restoring: "개발 DB 복원", checking: "결과 확인", succeeded: "완료", failed: "실패" };
const dateTime = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "확인 필요";
const failureText = (job: Job) => job.reason === "TRANSFER_NEEDS_OPERATOR"
  ? `이관 결과를 확인해야 합니다. 추가 실행이 잠겼습니다. (TRANSFER_NEEDS_OPERATOR)${job.remoteReason ? ` 원인 코드: ${job.remoteReason}` : ""}`
  : job.reason ? `오류 코드: ${job.reason}${job.remoteReason ? ` · 원인 코드: ${job.remoteReason}` : ""}` : undefined;

export default function DatabaseTransferPage() {
  const [data, setData] = useState<ResponseData | null>(null);
  const [projectId, setProjectId] = useState("");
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
  const jobs = (data?.jobs ?? []).filter(job => job.projectId === projectId);
  return <div className="deploy-transfer">
    <header className="page-heading"><div><h1><span className="page-title-icon"><ArrowRightLeft size={22} aria-hidden="true" /></span><span>데이터 이관</span></h1><p>프로젝트별 데이터 이관 상태와 기록을 확인합니다.</p></div><Button icon={RefreshCw} disabled={loading} onClick={() => void refresh()}>새로고침</Button></header>
    <section className="deploy-transfer__project-section" aria-labelledby="transfer-setup-title"><div className="deploy-transfer__project-toolbar"><h2 id="transfer-setup-title">프로젝트 목록</h2>{data && <DialogScrollCue label="데이터 이관 프로젝트 목록을 위아래로 스크롤하세요" targetRef={listRef} />}</div>
      <p className="erp-help">데이터 이관은 AI에게 요청해 주세요. 이 화면에서는 상태와 기록만 조회할 수 있습니다.</p>
      {data && <div className="scroll-card-list" ref={listRef} role="region" aria-label="데이터 이관 프로젝트 목록" tabIndex={0}><ul className="dong-card-grid deploy-transfer__projects">{data.projects.slice(0, visibleCount).map(item => {
        const recent = data.jobs.find(job => job.projectId === item.id);
        return <li key={item.id} className="erp-card dong-query-card deploy-transfer__project-card">
          <header><h3 className="project-card-title"><Server size={20} aria-hidden="true" /><span>{item.name}</span></h3></header>
          {recent ? <dl className="deploy-key-values"><div><dt>최근 이관</dt><dd>{stages[recent.status] ?? stages[recent.progressStage] ?? recent.status}</dd></div><div><dt>마지막 요청</dt><dd>{dateTime(recent.createdAt)}</dd></div></dl> : <p className="deploy-transfer__empty erp-help">이관 기록이 없습니다.</p>}
          {recent && <footer><Button variant="secondary" icon={History} aria-label={`${item.name} 이관 기록 보기`} onClick={() => setProjectId(item.id)}>이관 기록 보기</Button></footer>}
        </li>;
      })}</ul><div className="scroll-card-list__end" ref={endRef} aria-hidden="true" /></div>}{data && <p className="scroll-card-list__summary">전체 {data.projects.length}개 · {Math.min(visibleCount,data.projects.length)}개 표시</p>}
    </section>    {loading && !data && <p role="status">이관 기록을 확인하고 있습니다.</p>}
    {error && <p className="erp-error" role="alert">{error} {data && "마지막 조회 결과를 표시합니다."}</p>}
    {project && <section className="erp-card dong-query-card deploy-transfer__jobs" aria-labelledby="transfer-jobs-title"><h2 id="transfer-jobs-title">{project.name} 이관 기록</h2>{jobs.length === 0 ? <p className="erp-help">이관 기록이 없습니다.</p> : jobs.slice(0, 5).map(job => <article key={job.id} className="deploy-transfer__job"><dl className="deploy-key-values"><div><dt>요청</dt><dd>{job.mode === "latest" ? "새 운영 백업" : "저장된 운영 백업"} · {job.scope === "full" ? "전체" : "데이터만"}</dd></div><div><dt>요청자</dt><dd>{job.requestSource === "ai" ? "AI" : "사람(웹)"}</dd></div><div><dt>시작</dt><dd>{dateTime(job.createdAt)}</dd></div><div><dt>단계</dt><dd>{stages[job.progressStage] ?? stages[job.status] ?? "상태 확인 중"}</dd></div></dl><CardJobProgress job={{ ...job, reason: failureText(job) }} label={`${project.name} 데이터 이관`} now={now} unavailable={Boolean(error)} /></article>)}</section>}
  </div>;
}
