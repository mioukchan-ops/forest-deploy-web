"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Database, RefreshCw, Server } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { query } from "@/lib/query-repository";
import { serviceGroups, type ServiceSummary } from "@/lib/service-overview";

export function DashboardServices({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<{ checkedAt: string; groups: ServiceSummary[] } | null>(null);
  const [error, setError] = useState(false);
  const [manualRefresh, setManualRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined, inFlight = false;
    let force = refreshKey > 0 || manualRefresh > 0;
    const poll = async () => {
      if (controller.signal.aborted || inFlight || document.hidden) return;
      if (!navigator.onLine) { setError(true); setRefreshing(false); return; }
      inFlight = true;
      setRefreshing(true);
      try {
        const result = await query<NonNullable<typeof data>>(`/api/service-overview${force ? "?refresh=1" : ""}`, { fresh: true, signal: controller.signal });
        force = false;
        if (!controller.signal.aborted) { setData(result); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { inFlight = false; if (!controller.signal.aborted) { setRefreshing(false); if (!document.hidden) timer = setTimeout(poll, 15000); } }
    };
    const resume = () => { if (timer) clearTimeout(timer); void poll(); };
    void poll(); document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { controller.abort(); if (timer) clearTimeout(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [refreshKey, manualRefresh]);
  return <section className="deploy-dashboard__services" aria-label="개발·운영 서버 및 DB 상태">
    <div className="deploy-dashboard__service-toolbar"><p role="status">{error ? "상태 확인에 실패했습니다. 다시 확인해 주세요." : data ? `최근 확인 ${new Date(data.checkedAt).toLocaleTimeString("ko-KR")}` : "서버·DB 상태를 확인합니다."}</p><Button icon={RefreshCw} disabled={refreshing} aria-label="서버·DB 상태 새로고침" onClick={() => { setRefreshing(true); setManualRefresh(value => value + 1); }}>{refreshing ? "확인 중…" : "새로고침"}</Button></div>
    {serviceGroups.map(group => {
      const row = data?.groups.find(item => item.resource === group.resource && item.target === group.target);
      const title = `${group.target === "dev" ? "개발" : "운영"} ${group.resource === "server" ? "서버" : "DB"}`;
      const Icon = group.resource === "server" ? Server : Database;
      const readable = !error && row?.available;
      return <article className="erp-card dong-query-card deploy-dashboard__service" key={`${group.resource}-${group.target}`}>
        <header><h2 className="project-card-title"><Icon aria-hidden="true" /><span>{title} 상태</span></h2></header>
        <dl className="deploy-key-values">{([["running", "실행"], ["stopped", "중지"], ["processing", "처리 중"], ["attention", "확인 필요"]] as const).map(([key, name]) =>
          <div key={key}><dt>{name}</dt><dd>{readable ? `${row[key]?.toLocaleString("ko-KR")}개` : ""}</dd></div>)}</dl>
        <p className="deploy-dashboard__service-note" role="status">{error || row && !row.available ? "상태 조회 확인 필요" : row ? `등록 ${row.total?.toLocaleString("ko-KR")}개${row.firstDeploymentRequired ? ` · 최초 배포 필요 ${row.firstDeploymentRequired.toLocaleString("ko-KR")}개` : ""}` : "상태 확인 중…"}</p>
        <footer><Link className="button secondary" prefetch={false} href={`/${group.resource === "server" ? "servers" : "databases"}?target=${group.target}`} aria-label={`${title} 관리 바로 가기`}><ArrowUpRight size={16} aria-hidden="true" /><span>바로 가기</span></Link></footer>
      </article>;
    })}
  </section>;
}
