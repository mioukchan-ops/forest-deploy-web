"use client";

import { useState, type FormEvent } from "react";
import { Server } from "lucide-react";
import { SearchPanel } from "@/shared/components/search-panel";
import { SearchDates } from "@/shared/components/search-dates";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { koreanDate, parseCalendarDate, type DateRange } from "../../../packages/common-core/src/calendar";
import type { readReleaseHistory } from "@/lib/operations-overview";

type Entry = Awaited<ReturnType<typeof readReleaseHistory>>["entries"][number];
type Filter = { dates: DateRange; keyword: string; source: "all" | "web" | "ai" };
const all: DateRange = { from: "", to: "" };

function recent(days: number): DateRange {
  const today = koreanDate();
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { from: start.toISOString().slice(0, 10), to: today };
}

function timeAtKstMidnight(date: string): number {
  return Date.parse(`${date}T00:00:00+09:00`);
}

export function HistorySearch({ entries }: { entries: Entry[] }) {
  const [draft, setDraft] = useState<Filter>({ dates: all, keyword: "", source: "all" });
  const [applied, setApplied] = useState<Filter>({ dates: all, keyword: "", source: "all" });
  const [error, setError] = useState("");
  const from = applied.dates.from ? timeAtKstMidnight(applied.dates.from) : -Infinity;
  const to = applied.dates.to ? timeAtKstMidnight(applied.dates.to) + 86400000 : Infinity;
  const visible = entries.filter((entry) => {
    const started = entry.started ? Date.parse(entry.started) : NaN;
    return (!applied.dates.from && !applied.dates.to || Number.isFinite(started) && started >= from && started < to)
      && (!applied.keyword || entry.products.some((product) => product.toLocaleLowerCase("ko-KR").includes(applied.keyword)))
      && (applied.source === "all" || entry.requestSource === applied.source);
  });
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { from, to } = draft.dates;
    if (from && !parseCalendarDate(from) || to && !parseCalendarDate(to) || from && to && from > to) {
      setError("시작일과 종료일을 올바른 순서로 입력해 주세요.");
      return;
    }
    setError("");
    setApplied({ dates: { ...draft.dates }, keyword: draft.keyword.trim().toLocaleLowerCase("ko-KR"), source: draft.source });
  }
  function choose(dates: DateRange) {
    setDraft((value) => ({ ...value, dates }));
    setError("");
  }
  return <>
    <SearchPanel className="deploy-operations__search" role="search" aria-label="배포 기록 검색" noValidate onSubmit={apply}
      quickRanges={<div className="search-quick-ranges" role="group" aria-label="기간 빠른 선택">
        {([["오늘", 1], ["최근 7일", 7], ["최근 30일", 30], ["전체", 0]] as const).map(([label, days]) => {
          const dates = days ? recent(days) : all;
          const selected = draft.dates.from === dates.from && draft.dates.to === dates.to;
          return <Button key={label} type="button" variant={selected ? "primary" : "secondary"} aria-pressed={selected} onClick={() => choose(dates)}>{label}</Button>;
        })}
      </div>}
      dates={<SearchDates value={draft.dates} onChange={choose} />}
      filters={<label className="erp-field"><span>요청자</span><select aria-label="요청자" value={draft.source} onChange={(event) => setDraft((value) => ({ ...value, source: event.target.value as Filter["source"] }))}><option value="all">전체</option><option value="web">사람(웹)</option><option value="ai">AI</option></select></label>}
      keyword={<Input type="search" aria-label="프로젝트명 검색" placeholder="프로젝트명 검색" maxLength={100} value={draft.keyword} onChange={(event) => setDraft((value) => ({ ...value, keyword: event.target.value }))} />}
    >{error && <p className="erp-error" role="alert">{error}</p>}</SearchPanel>
    <p className="erp-help deploy-operations__count" role="status">보관된 배포 기록 {entries.length}건 중 {visible.length}건 표시 · 날짜는 한국시간 기준입니다.</p>
    {visible.length === 0 ? <p className="erp-card dong-query-card deploy-operations__empty" role="status">{entries.length ? "검색 조건에 맞는 배포 기록이 없습니다." : "표시할 배포 기록이 없습니다."}</p> :
      <div className="dong-card-grid deploy-operations__list">{visible.map((entry) =>
        <article className="erp-card dong-query-card deploy-operations__card" key={entry.release}>
          <h2 className="project-card-title"><Server size={20} aria-hidden="true" />{entry.products.length ? entry.products.join(" · ") : "프로젝트 확인 필요"}</h2>
          <dl className="deploy-key-values">
            <div><dt>릴리스</dt><dd>{entry.release}</dd></div>
            <div><dt>상태</dt><dd>{entry.status}</dd></div>
            <div><dt>소스 백업</dt><dd>{entry.backupSelection === null ? "이전 정책" : entry.backupSelection.source ? "선택" : "미선택"}</dd></div>
            <div><dt>DB 백업</dt><dd>{entry.backupSelection === null ? "이전 정책" : entry.backupSelection.database ? "선택" : "미선택"}</dd></div>
            <div><dt>시작 시각</dt><dd>{entry.started ? new Date(entry.started).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "확인 필요"}</dd></div>
            <div><dt>요청 경로</dt><dd>{entry.requestSource === "web" ? "사람(웹)" : entry.requestSource === "ai" ? "AI" : "이전 기록 · 확인 불가"}</dd></div>
            {entry.reasonCode && <div><dt>중단 사유</dt><dd>{entry.reasonCode}</dd></div>}
          </dl>
        </article>
      )}</div>}
  </>;
}
