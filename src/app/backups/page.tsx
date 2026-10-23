"use client";
import { DatabaseBackup } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

import { useState } from "react";
import "@/styles/backups.css";

type Backup = {
  projectId: string;
  hasDatabase: boolean;
  hasSource: boolean;
  state: "waiting" | "running" | "success" | "failed" | "unconfigured" | "unavailable";
  lastSuccessAt: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  lastFailureAt: string | null;
  failureCode: string | null;
  retentionWarning: "RETENTION_REVIEW_REQUIRED" | null;
  trigger: "scheduled" | "deployment" | "manual" | null;
  requestSource: "web" | "ai" | "scheduler" | null;
  releaseId: string | null;
  source: {
    status: "verified" | "failed" | "not_configured" | "not_run" | "unavailable";
    lastBackupAt: string | null;
    release: string | null;
    sha256: string | null;
    bytes: number | null;
    storageLocation: "operating-local" | null;
    localVerified: boolean | null;
    reasonCode: string | null;
  };
};

const stateLabel: Record<Backup["state"], string> = {
  waiting: "다른 백업 완료 대기", running: "백업 진행 중", success: "최근 백업 성공", failed: "최근 백업 실패",
  unconfigured: "미설정", unavailable: "상태 확인 필요",
};
const sourceLabel: Record<Backup["source"]["status"], string> = {
  verified: "검증 완료", failed: "최근 백업 실패", not_configured: "미설정",
  not_run: "미실행", unavailable: "상태 확인 필요",
};
const dateLabel = (value: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "기록 없음";

export default function BackupsPage() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/backups", { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 401 ? "다시 로그인해 주세요." : "백업 상태를 읽을 수 없습니다.");
      const data = await response.json() as { backups?: Backup[] };
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "백업 상태를 읽을 수 없습니다."); }
    finally { setLoading(false); }
  }

  return <div className="deploy-backups">
    <header className="page-heading deploy-backups__header"><div><h1><span className="page-title-icon"><DatabaseBackup size={22} aria-hidden="true" /></span><span>운영 백업</span></h1><p>프로젝트별 DB와 소스 파일의 마지막 백업 기록을 조회합니다. 새 백업 저장 위치는 운영 PC D 드라이브입니다.</p></div></header>
    <form className="deploy-backups__form" onSubmit={(event) => { event.preventDefault(); void refresh(); }}>
      <Button type="submit" disabled={loading}>{loading ? "확인 중…" : "상태 조회"}</Button>
    </form>
    {error && <p className="deploy-backups__error" role="alert">{error}</p>}
    {backups.length > 0 && <section className="dong-card-grid deploy-backups__list" aria-label="프로젝트별 백업 상태">
      {backups.map((backup) => <article className="erp-card dong-query-card deploy-backups__card" key={backup.projectId}>
        <h2>{backup.projectId}</h2>
        {backup.hasDatabase && <><div className="deploy-backups__card-head"><h3>DB 백업</h3><strong data-state={backup.state}>{stateLabel[backup.state]}</strong></div>
        <dl className="deploy-key-values">
          <div><dt>실행 이유</dt><dd>{backup.trigger === "scheduled" ? "정기" : backup.trigger === "deployment" ? "배포 전" : backup.trigger === "manual" ? "수동" : "기록 없음"}{backup.requestSource ? ` · ${backup.requestSource === "ai" ? "AI" : backup.requestSource === "web" ? "웹" : "스케줄러"}` : ""}{backup.releaseId ? ` · ${backup.releaseId}` : ""}</dd></div>
          <div><dt>마지막 성공</dt><dd>{dateLabel(backup.lastSuccessAt)}</dd></div>
          <div><dt>백업 크기</dt><dd data-align={backup.sizeBytes === null ? "left" : "right"}>{backup.sizeBytes === null ? "기록 없음" : `${(backup.sizeBytes / 1024 ** 2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} MB`}</dd></div>
          <div><dt>검증값 SHA-256</dt><dd className="deploy-backups__hash">{backup.sha256 ?? "기록 없음"}</dd></div>
          {backup.state === "failed" && <div><dt>실패 정보</dt><dd>{backup.failureCode ?? "코드 없음"} · {dateLabel(backup.lastFailureAt)}</dd></div>}
          {backup.retentionWarning && <div><dt>보관 정리</dt><dd>오래된 백업 확인 필요</dd></div>}
        </dl>
        </>}
        {backup.hasSource && <><div className={backup.hasDatabase ? "deploy-backups__card-head deploy-backups__source" : "deploy-backups__card-head"}><h3>소스 백업</h3><strong data-state={backup.source.status}>{backup.source.status === "verified" && backup.source.localVerified ? "운영 D 드라이브 검증 완료" : sourceLabel[backup.source.status]}</strong></div>
        <dl className="deploy-key-values">
          {backup.source.status === "verified" && !backup.source.localVerified && <div><dt>저장 위치</dt><dd>이전 백업 기록 · 위치 확인 필요</dd></div>}
          <div><dt>마지막 검증</dt><dd>{dateLabel(backup.source.lastBackupAt)}</dd></div>
          <div><dt>소스 버전</dt><dd>{backup.source.release ?? "기록 없음"}</dd></div>
          <div><dt>백업 크기</dt><dd data-align={backup.source.bytes === null ? "left" : "right"}>{backup.source.bytes === null ? "기록 없음" : `${(backup.source.bytes / 1024 ** 2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} MB`}</dd></div>
          <div><dt>검증값 SHA-256</dt><dd className="deploy-backups__hash">{backup.source.sha256 ?? "기록 없음"}</dd></div>
          {backup.source.reasonCode && <div><dt>상태 코드</dt><dd>{backup.source.reasonCode}</dd></div>}
        </dl>
        </>}
      </article>)}
    </section>}
  </div>;
}
