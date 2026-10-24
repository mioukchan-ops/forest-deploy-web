"use client";
import { FolderArchive, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { EnvironmentSwitch } from "@/shared/components/environment-switch";
import { RecordPagination } from "@/shared/components/record-pagination";
import { Button } from "@/shared/components/ui/button";
import { query } from "@/lib/query-repository";
import "@/styles/files.css";

type Archive = { backupId?: string; release: string; date: string; createdAt?: string; bytes: number; sha256: string };
type Source = { status: "verified" | "failed" | "not_configured" | "not_run" | "unavailable";
  lastBackupAt: string | null; release: string | null; sha256: string | null; bytes: number | null;
  storageLocation: "operating-local" | null; localVerified: boolean | null; reasonCode: string | null };
type ProjectBackup = { projectId: string; source: Source; archives: Archive[] };
type Listing = { target: "dev" | "prod"; availability: "available" | "unconfigured" | "unavailable"; backups: ProjectBackup[] };
const statusLabel: Record<Source["status"], string> = {
  verified: "최근 백업 검증 완료", failed: "최근 백업 실패", not_configured: "미설정",
  not_run: "백업 기록 없음", unavailable: "상태 확인 필요",
};
const dateLabel = (value: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "기록 없음";
const sizeLabel = (bytes: number | null) => bytes === null ? "기록 없음" : `${(bytes / 1024 ** 2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} MB`;

export default function FilesPage() {
  const [target, setTarget] = useState<"dev" | "prod">("prod");
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setListing(null); setPage(1);
    query<Listing>(`/api/files?target=${target}`, { fresh: true })
      .then(value => { if (active) setListing(value); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "소스 백업 목록을 읽지 못했습니다."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [target]);
  async function refresh() {
    setLoading(true); setError("");
    try { setListing(await query<Listing>(`/api/files?target=${target}`, { fresh: true })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "소스 백업 목록을 읽지 못했습니다."); }
    finally { setLoading(false); }
  }
  const rows = listing?.backups ?? [];
  return <div className="deploy-files">
    <header className="page-heading"><div><h1><span className="page-title-icon"><FolderArchive size={22} aria-hidden="true" /></span><span>파일 관리</span></h1><p>개발·운영 소스 백업 상태와 보관 기록을 확인합니다.</p></div></header>
    <div className="deploy-files__controls"><EnvironmentSwitch value={target} onChange={setTarget} noun="소스 백업" icon={FolderArchive} />
      <Button disabled={loading} onClick={() => void refresh()}>{loading ? "조회 중…" : "상태 조회"}</Button></div>
    {error && <p className="deploy-backups__error" role="alert">{error}</p>}
    {loading && !listing && <p role="status">백업 목록을 확인하는 중입니다.</p>}
    {listing?.availability === "unconfigured" && <p className="erp-card deploy-files__empty">개발 소스 백업 조회가 아직 연결되지 않았습니다.</p>}
    {listing?.availability === "unavailable" && <p className="erp-card deploy-files__empty">{target === "dev" ? "개발" : "운영"} PC의 소스 백업 상태를 확인할 수 없습니다.</p>}
    {listing?.availability === "available" && rows.length === 0 && <p className="erp-card deploy-files__empty">등록된 소스 백업 대상이 없습니다.</p>}
    {listing?.availability === "available" && rows.length > 0 && <>
      <section className="dong-card-grid deploy-files__list" aria-label={`${target === "dev" ? "개발" : "운영"} 소스 백업 목록`}>
        {rows.slice((page - 1) * 5, page * 5).map(row => <article className="erp-card dong-query-card deploy-files__card" key={row.projectId}>
          <div className="deploy-files__card-head"><h2 className="project-card-title"><Server size={20} aria-hidden="true" /><span>{row.projectId}</span></h2><strong data-state={row.source.status}>{statusLabel[row.source.status]}</strong></div>
          <dl className="deploy-key-values">
            <div><dt>마지막 백업</dt><dd>{dateLabel(row.source.lastBackupAt)}</dd></div>
            <div><dt>소스 버전</dt><dd>{row.source.release ?? "기록 없음"}</dd></div>
            <div><dt>크기</dt><dd data-align={row.source.bytes === null ? "left" : "right"}>{sizeLabel(row.source.bytes)}</dd></div>
            {row.source.reasonCode && <div><dt>상태 코드</dt><dd>{row.source.reasonCode}</dd></div>}
          </dl>
          <details className="deploy-files__archives"><summary>보관 기록 {row.archives.length}건</summary>
            {row.archives.length ? <ul>{row.archives.map((item, index) => <li key={item.backupId ?? `${item.date}-${item.release}-${index}`}><span>{item.createdAt ? dateLabel(item.createdAt) : `${item.date} · ${item.release}`}</span><span>{sizeLabel(item.bytes)}</span></li>)}</ul>
              : <p>보관된 백업 기록이 없습니다.</p>}
          </details>
        </article>)}
      </section>
      {rows.length > 5 && <RecordPagination page={page} total={rows.length} pageSize={5} change={setPage} label="소스 백업" />}
    </>}
  </div>;
}
