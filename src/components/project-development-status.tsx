"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/components/ui/button";
import { query } from "@/lib/query-repository";
import "@/styles/projects.css";

type State = "changed" | "pending" | "same" | "clean" | "unknown";
type Target = { state: State; deployedRevision: string | null; basis: "last_successful_deployment"; reason: string | null };
type ProjectStatus = {
  projectId: string;
  checkedAt: string;
  source: { state: "changed" | "clean" | "unknown"; head: string | null; changedFileCount: number | null };
  targets: { dev: Target; prod: Target };
};
const targetLabels: Record<State, string> = {
  changed: "변경 작업 있음", pending: "배포 대기", same: "마지막 성공 기록과 동일 · 현재 실행본 미확인", clean: "변경 없음", unknown: "확인 필요",
};

export function ProjectDevelopmentStatus({ projectId, configured, sourceAvailable = true, refreshKey = 0, children }: { projectId: string; configured: boolean; sourceAvailable?: boolean; refreshKey?: number; children?: ReactNode }) {
  const [status, setStatus] = useState<ProjectStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const loadingRef = useRef(false);
  const lastRefresh = useRef(refreshKey);
  const inspect = useCallback(async () => {
    if (loadingRef.current || !sourceAvailable) return;
    loadingRef.current = true;
    setLoading(true); setError("");
    try {
      const data = await query<ProjectStatus>(`/api/projects/status?projectId=${encodeURIComponent(projectId)}`, { fresh: true });
      if (data.projectId !== projectId) throw Error("프로젝트 상태가 일치하지 않습니다.");
      setStatus(data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "상태 조회 실패"); }
    finally { loadingRef.current = false; setLoading(false); }
  }, [projectId, sourceAvailable]);
  useEffect(() => {
    if (lastRefresh.current === refreshKey) return;
    lastRefresh.current = refreshKey;
    if (status) void inspect();
  }, [refreshKey, status, inspect]);
  return <div className="deploy-project-status">
    <div className="deploy-project-status__heading"><h3>개발·배포 상태</h3></div>
    {children}
    {error && <p role="alert" className="deploy-project-status__error">{error}</p>}
    {status && sourceAvailable && <dl className="deploy-key-values" aria-live="polite">
      <div><dt>개발 Git</dt><dd>{targetLabels[status.source.state]}{status.source.changedFileCount !== null ? ` · ${status.source.changedFileCount}개 파일` : ""}</dd></div>
      <div><dt>개발 배포</dt><dd>{targetLabels[status.targets.dev.state]}{status.targets.dev.deployedRevision ? ` · ${status.targets.dev.deployedRevision.slice(0, 12)}` : ""}{status.targets.dev.reason && <small>{status.targets.dev.reason}</small>}</dd></div>
      <div><dt>운영 배포</dt><dd>{targetLabels[status.targets.prod.state]}{status.targets.prod.deployedRevision ? ` · ${status.targets.prod.deployedRevision.slice(0, 12)}` : ""}{status.targets.prod.reason && <small>{status.targets.prod.reason}</small>}</dd></div>
      <div><dt>확인 시각</dt><dd>{new Date(status.checkedAt).toLocaleString("ko-KR")}</dd></div>
    </dl>}
    {!sourceAvailable ? <p className="deploy-project-status__unconfigured">개발 PC 연결 확인 필요 · 연결 후 상태 확인과 배포를 사용할 수 있습니다.</p> : !configured && <p className="deploy-project-status__unconfigured">배포 대상 등록 후 빠른 배포를 사용할 수 있습니다.</p>}
    {sourceAvailable && !status && !error && <p className="deploy-project-status__hint">상태 확인을 누르면 변경 내용과 배포 상태를 조회합니다.</p>}
    <div className="deploy-project-status__links" role="group" aria-label="프로젝트 작업">
      <Button type="button" disabled={loading || !sourceAvailable} onClick={() => void inspect()}>{loading ? "확인 중…" : "상태 확인"}</Button>
      {configured && sourceAvailable && projectId !== "forest-deploy-web" && <Link href={`/deploy?project=${encodeURIComponent(projectId)}&target=dev`} prefetch={false} className="button secondary">개발 배포</Link>}
      {configured && sourceAvailable && <Link href={`/deploy?project=${encodeURIComponent(projectId)}&target=prod`} prefetch={false} className="button secondary">운영 배포</Link>}
    </div>
  </div>;
}
