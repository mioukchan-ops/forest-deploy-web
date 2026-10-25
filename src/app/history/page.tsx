import { History } from "lucide-react";
import { PageRefreshButton } from "@/components/page-refresh-button";
import { readReleaseHistory } from "@/lib/operations-overview";
import { HistorySearch } from "./history-search";
import "@/styles/operations.css";

export const dynamic = "force-dynamic";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ project?: string; target?: string }> }) {
  const [history, params] = await Promise.all([readReleaseHistory(), searchParams]);
  const { available, entries, activeProjects, warning } = history;
  return (
    <div className="deploy-operations">
      <header className="page-heading deploy-operations__header">
        <div>
          <h1><span className="page-title-icon"><History size={22} aria-hidden="true" /></span><span>배포 기록</span></h1>
          <p>개발·운영 배포의 완료·실패·중단 결과와 사유를 확인합니다.</p>
        </div>
        <PageRefreshButton />
      </header>
      {warning && available && <p role="alert" className="erp-error">{warning}</p>}
      {!available ? (
        <p className="erp-card dong-query-card deploy-operations__empty" role="status">운영 서버의 배포 기록을 읽을 수 없습니다.</p>
      ) : <HistorySearch key={`${params.project ?? ""}:${params.target ?? ""}`} entries={entries} activeProjects={activeProjects}
        initialProject={typeof params.project === "string" ? params.project : ""}
        initialTarget={params.target === "dev" || params.target === "prod" ? params.target : "all"} />}
    </div>
  );
}
