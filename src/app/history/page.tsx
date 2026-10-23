import { History } from "lucide-react";
import { RefreshCw } from "lucide-react";
import { readReleaseHistory } from "@/lib/operations-overview";
import "@/styles/operations.css";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const { available, entries } = await readReleaseHistory();
  return <div className="deploy-operations">
    <header className="page-heading deploy-operations__header"><div><h1><span className="page-title-icon"><History size={22} aria-hidden="true" /></span><span>배포 기록</span></h1><p>운영 서버에 저장된 최근 배포 상태를 확인합니다.</p></div><a className="button secondary" href="/history"><RefreshCw size={16} aria-hidden="true" /><span>새로고침</span></a></header>
    {!available ? <p className="erp-card dong-query-card deploy-operations__empty" role="status">운영 서버의 배포 기록을 읽을 수 없습니다.</p> :
      entries.length === 0 ? <p className="erp-card dong-query-card deploy-operations__empty" role="status">표시할 배포 기록이 없습니다.</p> :
        <div className="dong-card-grid deploy-operations__list">{entries.map((entry) => <article className="erp-card dong-query-card deploy-operations__card" key={entry.release}>
          <div><h2>{entry.release}</h2><p>{entry.started ? new Date(entry.started).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "시작 시각 확인 필요"}</p></div>
          <div><strong>{entry.status}</strong><p>{entry.products.length ? entry.products.join(" · ") : "제품 정보 없음"}</p><p>요청 경로: {entry.requestSource === 'web' ? '웹' : entry.requestSource === 'ai' ? 'AI' : '이전 기록 · 확인 불가'}</p>{entry.reasonCode && <p>중단 사유: {entry.reasonCode}</p>}</div>
        </article>)}</div>}
  </div>;
}
