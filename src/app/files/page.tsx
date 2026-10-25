"use client";
import { Copy, FolderArchive, RefreshCw, Server } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EnvironmentSwitch } from "@/shared/components/environment-switch";
import { DialogScrollCue } from "@/shared/components/dialog-scroll-cue";
import { useScrollList } from "@/components/use-scroll-list";
import { Button } from "@/shared/components/ui/button";
import { CardSortControls } from "@/shared/components/card-sort-controls";
import { compareRecordSortChain } from "@/shared/domain/record-sort";
import { query } from "@/lib/query-repository";
import { ManualBackupAction, useManualBackups } from "@/components/manual-backup-action";
import { useInteraction } from "@/shared/components/interaction-provider";
import "@/styles/files.css";

type Archive = { backupId?: string; archiveKind?: "original-source" | "deployed-runtime"; release: string; date: string; createdAt?: string; bytes: number; sha256: string; fileLocation?: string };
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
function devBackupReason(items: ReturnType<typeof useManualBackups>["unavailableTargets"], projectId: string) {
  const reason = items.find(item => item.kind === "source" && item.target === "dev" && item.projectId === projectId)?.reason;
  return reason === "DEV_SOURCE_INVALID" ? "개발 PC의 원본 소스 경로가 올바르지 않습니다." :
    reason ? "개발 PC의 원본 소스를 확인할 수 없습니다." : undefined;
}

export default function FilesPage() {
  const { notify } = useInteraction();
  const [target, setTarget] = useState<"dev" | "prod">("prod");
  const [sort, setSort] = useState<string[]>([]);
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const targetRef = useRef(target); targetRef.current = target;
  const readVersion = useRef(0);
  const refresh = useCallback(async (force = true, quiet = false) => {
    const version = ++readVersion.current;
    if (!quiet) setLoading(true);
    try {
      const result = await query<Listing>(`/api/files?target=${target}${force ? "&refresh=1" : ""}`, { fresh: true });
      if (targetRef.current === target && version === readVersion.current) { setListing(result); setError(""); return true; }
      return false;
    } catch (cause) {
      if (targetRef.current === target && version === readVersion.current) setError(cause instanceof Error ? cause.message : "소스 백업 목록을 읽지 못했습니다.");
      return false;
    } finally { if (targetRef.current === target && version === readVersion.current) setLoading(false); }
  }, [target]);
  const manual = useManualBackups(() => void refresh(true, true), target);
  useEffect(() => {
    let disposed = false, running = false, timer: ReturnType<typeof setTimeout>;
    let fingerprint: string | null = null;
    setLoading(true); setListing(null); setError("");
    const poll = async () => {
      if (disposed || running) return;
      running = true;
      if (!document.hidden && navigator.onLine) {
        try {
          // Poll small status records; scan archives only after a completed backup/deployment changes them.
          const marker = target === "prod"
            ? JSON.stringify((await query<{ backups: { projectId: string; source: Source }[] }>("/api/backups")).backups.map(row => [row.projectId, row.source]))
            : JSON.stringify((await query<{ jobs: { id: string; target: string; status: string }[] }>("/api/deploy/status")).jobs
              .filter(job => job.target === "dev" && ["deployed", "failed", "cancelled", "blocked_configuration"].includes(job.status)).map(job => [job.id, job.status]));
          if (!disposed && (fingerprint === null || marker !== fingerprint)) {
            if (await refresh(false, true)) fingerprint = marker;
          }
        } catch {
          if (!disposed) { if (fingerprint === null) await refresh(false, true); setError("백업 변경 상태를 확인하지 못했습니다. 새로고침으로 보관 파일을 다시 확인하세요."); }
        }
      }
      running = false;
      if (!disposed) timer = setTimeout(poll, 15_000);
    };
    const resume = () => { clearTimeout(timer); void poll(); };
    void poll(); document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { disposed = true; clearTimeout(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [refresh, target]);
  async function copyLocation(location: string) {
    try { await navigator.clipboard.writeText(location); notify("백업 파일 위치를 복사했습니다.", "success"); }
    catch { notify("위치를 복사하지 못했습니다. 표시된 파일 위치를 직접 선택해 복사하세요.", "error"); }
  }
  async function refreshAll() {
    await Promise.allSettled([refresh(), manual.refreshJobs()]);
  }
  const rows = (listing?.target === target ? [...listing.backups] : []).sort((a, b) => compareRecordSortChain(a, b, sort, {
    project: { kind: "text", value: row => row.projectId },
    state: { kind: "text", value: row => statusLabel[row.source.status] },
    date: { kind: "number", value: row => { const time = Date.parse(row.source.lastBackupAt ?? ""); return Number.isFinite(time) ? time : null; } },
    size: { kind: "number", value: row => row.source.bytes },
  }, () => 0));
  const { visibleCount, listRef, endRef } = useScrollList(rows.length, `${target}:${sort.join(",")}`);
  return <div className="deploy-files">
    <header className="page-heading deploy-files__header"><div><h1><span className="page-title-icon"><FolderArchive size={22} aria-hidden="true" /></span><span>파일 관리</span></h1><p>개발 원본 소스와 운영 배포 파일의 백업 상태·보관 기록을 확인합니다.</p></div>
      <Button icon={RefreshCw} disabled={loading} onClick={() => void refreshAll()}>{loading ? "새로고침 중…" : "새로고침"}</Button></header>
    <div className="deploy-files__controls"><EnvironmentSwitch value={target} onChange={setTarget} noun="파일 백업" icon={FolderArchive} /></div>
    <p className="deploy-files__hint">{target === "dev" ? "개발 PC의 원본 소스를 백업합니다. node_modules, .next, .git, .env 등 비밀 파일은 제외합니다." : "운영 PC에서 현재 배포 중인 파일을 백업합니다."}</p>
    {error && <p className="deploy-backups__error" role="alert">{error}</p>}
    {loading && !listing && <p role="status">백업 목록을 확인하는 중입니다.</p>}
    {listing?.availability === "unconfigured" && <p className="erp-card deploy-files__empty">개발 소스 백업 조회가 아직 연결되지 않았습니다.</p>}
    {listing?.availability === "unavailable" && <p className="erp-card deploy-files__empty">{target === "dev" ? "개발" : "운영"} PC의 소스 백업 상태를 확인할 수 없습니다.</p>}
    {listing?.availability === "available" && rows.length === 0 && <p className="erp-card deploy-files__empty">등록된 소스 백업 대상이 없습니다.</p>}
    {listing?.availability === "available" && rows.length > 0 && <>
      <div className="deploy-files__list-heading"><h2>백업 목록</h2><DialogScrollCue label="파일 백업 목록을 위아래로 스크롤하세요" targetRef={listRef} /></div>
      <CardSortControls label="파일 백업 정렬" value={sort} onChange={setSort} options={[{ value: "project", label: "프로젝트명" }, { value: "state", label: "백업 상태" }, { value: "date", label: "마지막 백업" }, { value: "size", label: "크기" }]} />
      <div ref={listRef} className="scroll-card-list" role="region" aria-label={`${target === "dev" ? "개발 원본 소스" : "운영 배포 파일"} 백업 목록`} tabIndex={0}>
      <section className="dong-card-grid deploy-files__list">
        {rows.slice(0, visibleCount).map(row => <article className="erp-card dong-query-card deploy-files__card" key={row.projectId}>
          <header className="deploy-files__card-head"><h2 className="project-card-title"><Server size={20} aria-hidden="true" /><span>{row.projectId}</span></h2><strong data-state={row.source.status}>{statusLabel[row.source.status]}</strong></header>
          <dl className="deploy-key-values">
            <div><dt>마지막 백업</dt><dd>{dateLabel(row.source.lastBackupAt)}</dd></div>
            <div><dt>{target === "dev" ? "백업 식별자" : "배포 버전"}</dt><dd>{row.source.release ?? "기록 없음"}</dd></div>
            <div><dt>크기</dt><dd data-align={row.source.bytes === null ? "left" : "right"}>{sizeLabel(row.source.bytes)}</dd></div>
            {row.source.reasonCode && <div><dt>상태 안내</dt><dd>{row.source.reasonCode === "BACKUP_ARCHIVE_MISSING" ? "최근 백업 파일을 찾을 수 없습니다. 보관 위치를 확인하거나 다시 백업하세요." : row.source.reasonCode}</dd></div>}
          </dl>
          <details className="deploy-files__archives"><summary>보관 기록 {row.archives.length}건</summary>
            {row.archives.length ? <ul>{row.archives.map((item, index) => <li key={item.backupId ?? `${item.date}-${item.release}-${index}`}><span>{target === "dev" ? item.archiveKind === "original-source" ? "원본 소스" : "배포 파일" : "배포 파일"} · {item.createdAt ? dateLabel(item.createdAt) : item.date} · {item.release}</span><span>{sizeLabel(item.bytes)}</span>{item.fileLocation && <div className="deploy-files__archive-location"><code>{item.fileLocation}</code><Button variant="secondary" icon={Copy} onClick={() => void copyLocation(item.fileLocation!)}>파일 위치 복사</Button></div>}</li>)}</ul>
              : <p>보관된 백업 기록이 없습니다.</p>}
          </details>
          <ManualBackupAction kind="source" target={target} projectId={row.projectId}
            job={manual.jobs.find(job => job.kind === "source" && job.target === target && job.projectId === row.projectId)}
            now={manual.now} busy={manual.busy} requesting={manual.requesting === `source:${target}:${row.projectId}`}
            disabledReason={listing.availability !== "available" ? "백업 대상 상태를 확인할 수 없습니다." : !manual.available ? manual.pollError || "백업 실행 상태를 확인하는 중입니다." :
              target === "dev" ? devBackupReason(manual.unavailableTargets, row.projectId) : undefined}
            issue={manual.issues[`source:${target}:${row.projectId}`]}
            onStart={() => void manual.request("source", target, row.projectId)} />
        </article>)}
      </section>
      <div ref={endRef} className="scroll-card-list__end" aria-hidden="true" />
      </div>
    </>}
  </div>;
}
