import { History, RefreshCw } from "lucide-react";
import { readReleaseHistory } from "@/lib/operations-overview";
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
      ) : entries.length === 0 ? (
        <p className="erp-card dong-query-card deploy-operations__empty" role="status">표시할 배포 기록이 없습니다.</p>
      ) : (
        <div className="dong-card-grid deploy-operations__list">
          {entries.map((entry) => (
            <article className="erp-card dong-query-card deploy-operations__card" key={entry.release}>
              <h2>{entry.products.length ? entry.products.join(" · ") : "프로젝트 확인 필요"}</h2>
              <dl className="deploy-key-values">
                <div><dt>릴리스</dt><dd>{entry.release}</dd></div>
                <div><dt>상태</dt><dd>{entry.status}</dd></div>
                <div><dt>소스 백업</dt><dd>{entry.backupSelection === null ? "이전 정책" : entry.backupSelection.source ? "선택" : "미선택"}</dd></div>
                <div><dt>DB 백업</dt><dd>{entry.backupSelection === null ? "이전 정책" : entry.backupSelection.database ? "선택" : "미선택"}</dd></div>
                <div><dt>시작 시각</dt><dd>{entry.started ? new Date(entry.started).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "확인 필요"}</dd></div>
                <div><dt>요청 경로</dt><dd>{entry.requestSource === "web" ? "웹" : entry.requestSource === "ai" ? "AI" : "이전 기록 · 확인 불가"}</dd></div>
                {entry.reasonCode && <div><dt>중단 사유</dt><dd>{entry.reasonCode}</dd></div>}
              </dl>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
