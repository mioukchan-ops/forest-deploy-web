import { History, RefreshCw } from "lucide-react";
import { readReleaseHistory } from "@/lib/operations-overview";
import { HistorySearch } from "./history-search";
import "@/styles/operations.css";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const { available, entries } = await readReleaseHistory();
  return (
    <div className="deploy-operations">
      <header className="page-heading deploy-operations__header">
        <div>
          <h1><span className="page-title-icon"><History size={22} aria-hidden="true" /></span><span>배포 기록</span></h1>
          <p>운영 서버에 저장된 최근 배포 상태를 확인합니다.</p>
        </div>
        <a className="button secondary" href="/history"><RefreshCw size={16} aria-hidden="true" /><span>새로고침</span></a>
      </header>
      {!available ? (
        <p className="erp-card dong-query-card deploy-operations__empty" role="status">운영 서버의 배포 기록을 읽을 수 없습니다.</p>
      ) : <HistorySearch entries={entries} />}
    </div>
  );
}
