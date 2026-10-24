"use client";
import { FolderKanban, History, LayoutDashboard, Server } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { BatchStatus } from "@/lib/batch-status";
import { query } from "@/lib/query-repository";
import { ProjectDevelopmentStatus } from "@/components/project-development-status";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { RecordPagination } from "@/shared/components/record-pagination";
import { CardJobProgress, type CardJob } from "@/components/card-job-progress";
import { DashboardServices } from "@/components/dashboard-services";
import "../styles/dashboard.css";

type Project = { id: string; name?: string; stack?: string; configured?: boolean; status?: string };
type Batch = BatchStatus;
const PROJECT_PAGE_SIZE = 5;

function label(value: unknown, fallback = "확인되지 않음") {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function time(value: string | null | undefined) {
  if (!value) return "확인되지 않음";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "확인되지 않음" : date.toLocaleString("ko-KR");
}

export default function DashboardPage() {
  const projectListRef = useRef<HTMLDivElement>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectPage, setProjectPage] = useState(1);
  const [jobs, setJobs] = useState<(CardJob & { projectId: string; target: string; createdAt: string })[]>([]);
  const [jobsError, setJobsError] = useState("");
  const [now, setNow] = useState(0);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [projectsError, setProjectsError] = useState("");
  const [batchError, setBatchError] = useState("");
  const [loading, setLoading] = useState(true);
  const [serviceRefresh, setServiceRefresh] = useState(0);

  const refresh = useCallback(async (fresh = false, signal?: AbortSignal) => {
    setLoading(true);
    await Promise.all([
      query<{ projects?: Project[] }>("/api/projects", { fresh, signal }).then(data => {
        if (signal?.aborted) return;
        setProjects(Array.isArray(data.projects) ? data.projects : []);
        setProjectsError("");
      }).catch(() => {
        if (!signal?.aborted) setProjectsError("프로젝트 목록을 불러오지 못했습니다.");
      }),
      query<Batch>("/api/batch", { fresh, signal }).then(data => {
        if (signal?.aborted) return;
        setBatch(data);
        setBatchError("");
      }).catch(() => {
        if (!signal?.aborted) setBatchError("문제 생성 배치 상태를 불러오지 못했습니다.");
      }),
    ]);
    if (!signal?.aborted) setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(false, controller.signal);
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined, inFlight = false;
    const poll = async () => {
      if (controller.signal.aborted || inFlight || document.hidden || !navigator.onLine) return;
      inFlight = true;
      try {
        const result = await query<{ jobs: typeof jobs }>("/api/deploy/status", { signal: controller.signal, fresh: true });
        if (!controller.signal.aborted) { setJobs(result.jobs); setJobsError(""); setNow(Date.now()); }
      } catch { if (!controller.signal.aborted) setJobsError("배포 상태 조회가 지연되고 있습니다. 마지막 확인 결과를 표시합니다."); }
      finally { inFlight = false; if (!controller.signal.aborted) timer = setTimeout(poll, 5000); }
    };
    const resume = () => { if (timer) clearTimeout(timer); void poll(); };
    void poll(); document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { controller.abort(); if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, []);

  const configured = projects.filter((project) => project.configured).length;
  const currentPage = Math.min(projectPage, Math.max(1, Math.ceil(projects.length / PROJECT_PAGE_SIZE)));
  const visibleProjects = projects.slice((currentPage - 1) * PROJECT_PAGE_SIZE, currentPage * PROJECT_PAGE_SIZE);
  const needsSetup = projects.length - configured;
  const batchState = batch?.operationalState ?? "unknown";
  const batchStateLabel = { running: "실행 중", stopped: "중지", error: "중지", stale: "최근 활동 없음", unknown: "상태 확인 필요" }[batchState];
  const batchNeedsCheck = batchState !== "running";
  const lastWork = batch?.lastWork;
  const lastWorkLabel = [lastWork?.subject ?? batch?.subject, lastWork?.year ?? batch?.year, lastWork?.stage ?? lastWork?.phase ?? batch?.stage ?? batch?.phase].filter((value) => value !== null && value !== undefined && value !== "").join(" · ");
  const batchReason = batch?.reasonKo || (batch?.failureCode === "PDF_QUESTION_BOUNDARY_AMBIGUOUS" ? "PDF의 문제 경계를 확인해야 합니다. 오류를 해결한 뒤 별도 절차로 다시 실행하세요." : null);

  return (
    <div className="deploy-dashboard">
      <header className="page-heading deploy-dashboard__header">
        <div>
          <h1><span className="page-title-icon"><LayoutDashboard size={22} aria-hidden="true" /></span><span>대시보드</span></h1>
          <p>프로젝트 변경 상태를 확인하고 개발·운영 배포를 시작합니다.</p>
        </div>
        <Button type="button" className="deploy-dashboard__refresh" onClick={() => { setServiceRefresh(value => value + 1); void refresh(true); }} disabled={loading}>
          {loading ? "확인 중…" : "새로고침"}
        </Button>
      </header>

      <section className="dong-card-grid deploy-dashboard__summary" aria-label="프로젝트 요약">
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>발견한 프로젝트</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "—" : projects.length}</strong></article>
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>배포 설정 완료</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "—" : configured}</strong></article>
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>설정 필요</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "—" : needsSetup}</strong></article>
      </section>

      <DashboardServices refreshKey={serviceRefresh} />
      <div className="dong-card-grid deploy-dashboard__grid">
        <section className="deploy-dashboard__panel" aria-labelledby="dashboard-projects">
          <div className="deploy-dashboard__panel-heading"><h2 id="dashboard-projects">프로젝트 관리</h2><div className="deploy-dashboard__project-actions"><Link href="/projects" prefetch={false} className="button secondary"><FolderKanban size={16} aria-hidden="true" /><span>전체 보기</span></Link><DialogScrollCue label="프로젝트 목록을 위아래로 스크롤하세요" targetRef={projectListRef} /></div></div>
          <div ref={projectListRef} className="deploy-dashboard__project-scroll" role="region" aria-label="전체 프로젝트 목록" tabIndex={0}>
          {jobsError && <p role="alert" className="deploy-dashboard__error">{jobsError}</p>}
          {projectsError ? <p role="alert" className="deploy-dashboard__error">{projectsError}</p> : loading && !projects.length ? <p>불러오는 중…</p> : projects.length ? (
            <ul className="dong-card-grid deploy-dashboard__project-list">
              {visibleProjects.map((project) => <li className="erp-card dong-query-card deploy-dashboard__project-card" key={project.id}>
                <header className="deploy-dashboard__project-heading"><h3 className="project-card-title"><Server aria-hidden="true" /><span>{label(project.name, project.id)}</span></h3></header>
                <dl className="deploy-key-values deploy-dashboard__project-details">
                  <div><dt>종류</dt><dd>{label(project.stack, "유형 미확인")}</dd></div>
                  <div><dt>배포 설정</dt><dd><span className={project.configured ? "deploy-dashboard__badge" : "deploy-dashboard__badge deploy-dashboard__badge--warning"}>{project.configured ? "배포 설정됨" : "설정 필요"}</span></dd></div>
                </dl>
                <ProjectDevelopmentStatus projectId={project.id} configured={Boolean(project.configured)}>
                  <section className="deploy-dashboard__request-card" aria-label={`${label(project.name, project.id)} 배포 요청 상태`}>
                    <header><h4>배포 요청 상태</h4></header>
                    <div className="deploy-dashboard__request-body"><CardJobProgress job={jobs.filter(job => job.projectId === project.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]} label={`${label(project.name, project.id)} 배포`} now={now} unavailable={Boolean(jobsError)} /></div>
                    <footer><Link href="/history" prefetch={false} className="button secondary"><History size={16} aria-hidden="true" /><span>배포 기록 보기</span></Link></footer>
                  </section>
                </ProjectDevelopmentStatus>
              </li>)}
            </ul>
          ) : <p>발견한 프로젝트가 없습니다.</p>}
          </div>
          {!projectsError && projects.length > 0 && <div className="deploy-dashboard__pagination"><span>전체 {projects.length.toLocaleString("ko-KR")}개 · 페이지당 5개</span><RecordPagination page={currentPage} total={projects.length} pageSize={PROJECT_PAGE_SIZE} busy={loading} label="프로젝트 목록" change={(page) => { setProjectPage(page); projectListRef.current?.scrollTo({ top: 0, behavior: "instant" }); }} /></div>}
        </section>

        <section className="erp-card dong-query-card deploy-dashboard__panel" aria-labelledby="dashboard-batch">
          <div className="deploy-dashboard__panel-heading"><h2 id="dashboard-batch">문제 생성 배치</h2></div>
          {batchError ? <p role="alert" className="deploy-dashboard__error">{batchError}</p> : loading && !batch ? <p>상태를 확인하는 중…</p> : batch?.available === false ? <p>현재 배치 상태를 확인할 수 없습니다.</p> : batch ? (
            <div className="deploy-dashboard__batch">
              <p className={batchNeedsCheck ? "deploy-dashboard__batch-state deploy-dashboard__batch-state--warning" : "deploy-dashboard__batch-state"}>{batchStateLabel}</p>
              {batchReason && batchNeedsCheck && <p role="alert" className="deploy-dashboard__batch-reason">{batchReason}</p>}
              <dl className="deploy-key-values">
                {lastWorkLabel && <div><dt>마지막 작업</dt><dd>{lastWorkLabel}</dd></div>}
                {(batchState === "error" || batchState === "stopped") && <div><dt>중단 시각</dt><dd>{time(batch.stoppedAt ?? undefined)}</dd></div>}
                {batch.failureCode && <div><dt>원시 오류 코드</dt><dd><code>{batch.failureCode}</code></dd></div>}
                <div><dt>현재 작업</dt><dd>{[batch.subject, batch.year, batch.ordinal].filter(Boolean).join(" · ") || "확인되지 않음"}</dd></div>
                <div><dt>진행 단계</dt><dd>{label(batch.stage || batch.phase)}</dd></div>
                <div><dt>분석 상태</dt><dd>{label(batch.analysisStatus)}</dd></div>
                <div><dt>마지막 활동</dt><dd>{time(batch.lastActivityAt)}</dd></div>
                <div><dt>생성한 문제</dt><dd>{typeof batch.insertedQuestions === "number" ? `${batch.insertedQuestions.toLocaleString("ko-KR")}개` : "확인되지 않음"}</dd></div>
                <div><dt>보류한 문제</dt><dd>{typeof batch.deferredQuestions === "number" ? `${batch.deferredQuestions.toLocaleString("ko-KR")}개` : "확인되지 않음"}</dd></div>
              </dl>
            </div>
          ) : <p>배치 상태가 없습니다.</p>}
        </section>
      </div>
    </div>
  );
}
