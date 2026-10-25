"use client";
import { FolderKanban, History, LayoutDashboard, Server } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { BatchStatus } from "@/lib/batch-status";
import { batchLabel } from "@/constants/batch-labels";
import { query } from "@/lib/query-repository";
import { ProjectDevelopmentStatus } from "@/components/project-development-status";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { useScrollList } from "@/components/use-scroll-list";
import { CardJobProgress, type CardJob } from "@/components/card-job-progress";
import { DashboardServices } from "@/components/dashboard-services";
import { isActiveDeployment } from "@/lib/deploy-job-list";
import "../styles/dashboard.css";

type Project = { id: string; name?: string; stack?: string; configured?: boolean; sourceAvailable?: boolean; status?: string };
type Batch = BatchStatus;

function label(value: unknown, fallback = "확인되지 않음") {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function time(value: string | null | undefined) {
  if (!value) return "확인되지 않음";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "확인되지 않음" : date.toLocaleString("ko-KR");
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const { visibleCount, listRef: projectListRef, endRef: projectEndRef } = useScrollList(projects.length, "dashboard-projects");
  const [jobs, setJobs] = useState<(CardJob & { projectId: string; target: string; createdAt: string })[]>([]);
  const [jobsError, setJobsError] = useState("");
  const [now, setNow] = useState(0);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [projectsError, setProjectsError] = useState("");
  const [batchError, setBatchError] = useState("");
  const [loading, setLoading] = useState(true);
  const [serviceRefresh, setServiceRefresh] = useState(0);
  const [servicesLoading, setServicesLoading] = useState(true);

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
        const result = await query<Batch>("/api/batch", { signal: controller.signal, fresh: true });
        if (!controller.signal.aborted) { setBatch(result); setBatchError(""); }
      } catch { if (!controller.signal.aborted) setBatchError("문제 생성 배치 상태를 불러오지 못했습니다."); }
      finally { inFlight = false; if (!controller.signal.aborted) timer = setTimeout(poll, 15000); }
    };
    const resume = () => { if (timer) clearTimeout(timer); void poll(); };
    timer = setTimeout(poll, 15000);
    document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { controller.abort(); if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, []);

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
  }, [serviceRefresh]);

  const configured = projects.filter((project) => project.configured).length;
  const visibleProjects = projects.slice(0, visibleCount);
  const needsSetup = projects.length - configured;
  const batchState = batch?.operationalState ?? "unknown";
  const batchStateLabel = { running: "실행 중", stopped: "중지", error: "중지", stale: "최근 활동 없음", unknown: "상태 확인 필요" }[batchState];
  const batchNeedsCheck = batchState !== "running";
  const lastWork = batch?.lastWork;
  const lastSubject = lastWork?.subject ?? batch?.subject;
  const lastYear = lastWork?.year ?? batch?.year;
  const lastStage = lastWork?.stage ?? lastWork?.phase ?? batch?.stage ?? batch?.phase;
  const lastWorkLabel = [lastSubject && batchLabel(lastSubject), lastYear && `${lastYear}년`, lastStage && batchLabel(lastStage)].filter(Boolean).join(" · ");
  const batchReason = batch?.reasonKo || (batch?.failureCode === "PDF_QUESTION_BOUNDARY_AMBIGUOUS" ? "PDF의 문제 경계를 확인해야 합니다. 오류를 해결한 뒤 별도 절차로 다시 실행하세요." : null);

  return (
    <div className="deploy-dashboard">
      <header className="page-heading deploy-dashboard__header">
        <div>
          <h1><span className="page-title-icon"><LayoutDashboard size={22} aria-hidden="true" /></span><span>대시보드</span></h1>
          <p>프로젝트 변경 상태를 확인하고 개발·운영 배포를 시작합니다.</p>
        </div>
        <Button type="button" className="deploy-dashboard__refresh" onClick={() => { setServicesLoading(true); setServiceRefresh(value => value + 1); void refresh(true); }} disabled={loading || servicesLoading}>
          {loading || servicesLoading ? "확인 중…" : "새로고침"}
        </Button>
      </header>

      <section className="dong-card-grid deploy-dashboard__summary" aria-label="프로젝트 요약">
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>발견한 프로젝트</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "" : projects.length}</strong></article>
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>배포 대상 등록됨</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "" : configured}</strong></article>
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>설정 필요</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "" : needsSetup}</strong></article>
      </section>

      <DashboardServices refreshKey={serviceRefresh} onLoadingChange={setServicesLoading} />
      <div className="dong-card-grid deploy-dashboard__grid">
        <section className="erp-card dong-query-card deploy-dashboard__panel" aria-labelledby="dashboard-projects">
          <header className="deploy-dashboard__panel-heading"><h2 id="dashboard-projects">프로젝트 관리</h2><div className="deploy-dashboard__project-actions"><Link href="/projects" prefetch={false} className="button secondary"><FolderKanban size={16} aria-hidden="true" /><span>전체 보기</span></Link><DialogScrollCue label="프로젝트 목록을 위아래로 스크롤하세요" targetRef={projectListRef} /></div></header>
          <div ref={projectListRef} className="scroll-card-list" role="region" aria-label="전체 프로젝트 목록" tabIndex={0}>
          {jobsError && <p role="alert" className="deploy-dashboard__error">{jobsError}</p>}
          {projectsError ? <p role="alert" className="deploy-dashboard__error">{projectsError}</p> : loading && !projects.length ? <p>불러오는 중…</p> : projects.length ? (
            <><ul className="dong-card-grid deploy-dashboard__project-list">
              {visibleProjects.map((project) => {
                const projectJobs = jobs.filter(job => job.projectId === project.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
                const latestJob = projectJobs.find(job => isActiveDeployment(job.status)) ?? projectJobs[0];
                return <li className="erp-card dong-query-card deploy-dashboard__project-card" key={project.id}>
                <header className="deploy-dashboard__project-heading"><h3 className="project-card-title"><Server aria-hidden="true" /><span>{label(project.name, project.id)}</span></h3></header>
                <dl className="deploy-key-values deploy-dashboard__project-details">
                  <div><dt>종류</dt><dd>{label(project.stack, "유형 미확인")}</dd></div>
                  <div><dt>배포 대상</dt><dd><span className={project.configured && project.sourceAvailable !== false ? "deploy-dashboard__badge" : "deploy-dashboard__badge deploy-dashboard__badge--warning"}>{project.sourceAvailable === false ? "개발 PC 연결 확인 필요" : project.configured ? "등록됨" : "등록 필요"}</span></dd></div>
                </dl>
                <ProjectDevelopmentStatus projectId={project.id} configured={Boolean(project.configured)} sourceAvailable={project.sourceAvailable} refreshKey={serviceRefresh}>
                  <section className="deploy-dashboard__request-card" aria-label={`${label(project.name, project.id)} 배포 요청 상태`}>
                    <header><h4>{latestJob ? `${latestJob.target === "dev" ? "개발" : "운영"} 배포 ${isActiveDeployment(latestJob.status) ? "진행 상태" : "마지막 결과"}` : "배포 상태"}</h4></header>
                    <div className="deploy-dashboard__request-body"><CardJobProgress job={latestJob} label={`${label(project.name, project.id)} ${latestJob?.target === "dev" ? "개발" : "운영"} 배포`} now={now} unavailable={Boolean(jobsError)} /></div>
                    <footer><Link href={`/history?project=${encodeURIComponent(project.id)}`} prefetch={false} className="button secondary"><History size={16} aria-hidden="true" /><span>배포 기록 보기</span></Link></footer>
                  </section>
                </ProjectDevelopmentStatus>
              </li>;})}
            </ul>
            <div ref={projectEndRef} className="scroll-card-list__end" aria-hidden="true" /></>
          ) : <p>발견한 프로젝트가 없습니다.</p>}
          </div>
        </section>

        <section className="erp-card dong-query-card deploy-dashboard__panel" aria-labelledby="dashboard-batch">
          <header className="deploy-dashboard__panel-heading"><h2 id="dashboard-batch">문제 생성 배치</h2></header>
          {batchError ? <p role="alert" className="deploy-dashboard__error">{batchError}</p> : loading && !batch ? <p>상태를 확인하는 중…</p> : batch?.available === false ? <p>현재 배치 상태를 확인할 수 없습니다.</p> : batch ? (
            <div className="deploy-dashboard__batch">
              <p className={batchNeedsCheck ? "deploy-dashboard__batch-state deploy-dashboard__batch-state--warning" : "deploy-dashboard__batch-state"}>{batchStateLabel}</p>
              {batchReason && batchNeedsCheck && <p role="alert" className="deploy-dashboard__batch-reason">{batchReason}</p>}
              <dl className="deploy-key-values">
                {lastWorkLabel && <div><dt>마지막 작업</dt><dd>{lastWorkLabel}</dd></div>}
                {(batchState === "error" || batchState === "stopped") && <div><dt>중단 시각</dt><dd>{time(batch.stoppedAt ?? undefined)}</dd></div>}
                {batch.failureCode && <div><dt>오류 내용</dt><dd title={batch.failureCode}>{batchLabel(batch.failureCode)}</dd></div>}
                <div><dt>현재 작업</dt><dd title={batch.subject ?? undefined}>{[batch.subject && batchLabel(batch.subject), batch.year && `${batch.year}년`, batch.ordinal && `${batch.ordinal}번`].filter(Boolean).join(" · ") || "확인되지 않음"}</dd></div>
                <div><dt>진행 단계</dt><dd title={batch.stage || batch.phase || undefined}>{batchLabel(batch.stage || batch.phase)}</dd></div>
                <div><dt>분석 상태</dt><dd title={batch.analysisStatus ?? undefined}>{batchLabel(batch.analysisStatus)}</dd></div>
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
