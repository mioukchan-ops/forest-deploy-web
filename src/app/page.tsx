"use client";
import { LayoutDashboard } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { BatchStatus } from "@/lib/batch-status";
import "../styles/dashboard.css";

type Project = { id: string; name?: string; stack?: string; configured?: boolean; status?: string };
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
  const [batch, setBatch] = useState<Batch | null>(null);
  const [projectsError, setProjectsError] = useState("");
  const [batchError, setBatchError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [projectResult, batchResult] = await Promise.allSettled([
      fetch("/api/projects", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<{ projects?: Project[] }>;
      }),
      fetch("/api/batch", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<Batch>;
      }),
    ]);
    if (projectResult.status === "fulfilled") {
      setProjects(Array.isArray(projectResult.value.projects) ? projectResult.value.projects : []);
      setProjectsError("");
    } else {
      setProjectsError("프로젝트 목록을 불러오지 못했습니다.");
    }
    if (batchResult.status === "fulfilled") {
      setBatch(batchResult.value);
      setBatchError("");
    } else {
      setBatchError("문제 생성 배치 상태를 불러오지 못했습니다.");
    }
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const configured = projects.filter((project) => project.configured).length;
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
          <p>프로젝트와 문제 생성 작업의 현재 상태를 확인합니다.</p>
        </div>
        <Button type="button" className="deploy-dashboard__refresh" onClick={() => void refresh()} disabled={loading}>
          {loading ? "확인 중…" : "새로고침"}
        </Button>
      </header>

      <section className="dong-card-grid deploy-dashboard__summary" aria-label="프로젝트 요약">
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>발견한 프로젝트</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "—" : projects.length}</strong></article>
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>배포 설정 완료</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "—" : configured}</strong></article>
        <article className="erp-card deploy-metric deploy-dashboard__stat"><span>설정 필요</span><strong data-align={projectsError ? "left" : "right"}>{projectsError ? "—" : needsSetup}</strong></article>
      </section>

      <div className="dong-card-grid deploy-dashboard__grid">
        <section className="erp-card dong-query-card deploy-dashboard__panel" aria-labelledby="dashboard-projects">
          <div className="deploy-dashboard__panel-heading"><h2 id="dashboard-projects">프로젝트</h2><Link href="/projects">전체 보기</Link></div>
          {projectsError ? <p role="alert" className="deploy-dashboard__error">{projectsError}</p> : loading && !projects.length ? <p>불러오는 중…</p> : projects.length ? (
            <ul className="deploy-dashboard__project-list">
              {projects.slice(0, 5).map((project) => <li key={project.id}><span><strong>{label(project.name, project.id)}</strong><small>{label(project.stack, "유형 미확인")}</small></span><span className={project.configured ? "deploy-dashboard__badge" : "deploy-dashboard__badge deploy-dashboard__badge--warning"}>{project.configured ? "배포 설정됨" : "설정 필요"}</span></li>)}
            </ul>
          ) : <p>발견한 프로젝트가 없습니다.</p>}
        </section>

        <section className="erp-card dong-query-card deploy-dashboard__panel" aria-labelledby="dashboard-batch">
          <div className="deploy-dashboard__panel-heading"><h2 id="dashboard-batch">문제 생성 배치</h2><span className="deploy-dashboard__readonly">조회 전용</span></div>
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
                <div><dt>생성한 문제</dt><dd data-align={typeof batch.insertedQuestions === "number" ? "right" : "left"}>{typeof batch.insertedQuestions === "number" ? `${batch.insertedQuestions.toLocaleString("ko-KR")}개` : "확인되지 않음"}</dd></div>
                <div><dt>보류한 문제</dt><dd data-align={typeof batch.deferredQuestions === "number" ? "right" : "left"}>{typeof batch.deferredQuestions === "number" ? `${batch.deferredQuestions.toLocaleString("ko-KR")}개` : "확인되지 않음"}</dd></div>
              </dl>
            </div>
          ) : <p>배치 상태가 없습니다.</p>}
        </section>
      </div>
    </div>
  );
}
