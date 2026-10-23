/** 경로: src/shared/components/search-panel.tsx. 역할: 에듀의 퀵버튼→기간/분류→검색어/검색 순서를 공통 템플릿으로 제공한다. 입력: 업무 필터·검색 처리. 출력: 반응형 검색 폼. 저장소/권한/자료 필터는 호출 업무가 담당하며 필드별 폼을 중첩하지 않는다. */
"use client";
import type { ComponentProps, ReactNode } from "react";
import { Search } from "lucide-react";
import { searchStrings as text } from "@/constants/strings/search-strings";
import { Button } from "./ui/button";
export function SearchPanel({
  dates,
  quickRanges,
  filters,
  keyword,
  actions,
  options,
  loading = false,
  compact = false,
  embedded = false,
  submitLabel = text.search,
  submitDisabled = false,
  children,
  className = "",
  ...props
}: ComponentProps<"form"> & {
  dates?: ReactNode;
  quickRanges?: ReactNode;
  filters?: ReactNode;
  keyword?: ReactNode;
  /** 등록·추가 등 업무 동작은 검색 폼 위에 분리하며 검색 버튼과 섞지 않는다. */
  actions?: ReactNode;
  /** 단일 조건 스위치는 검색 입력 다음, 실행 버튼 앞에 모아 읽기/키보드 순서를 유지한다. */
  options?: ReactNode;
  loading?: boolean;
  /** 상단 통합 검색처럼 카드 없는 한 줄 검색이다. 좁은 화면에서는 실행 버튼의 문구만 숨긴다. */
  compact?: boolean;
  /** 작성 폼 안의 거래처·기간 선택. 폼/검색 버튼을 중첩하지 않고 같은 조건 배치만 사용한다. */
  embedded?: boolean;
  submitLabel?: string;
  submitDisabled?: boolean;
}) {
  const searchButton = (
    <Button
      type="submit"
      icon={null}
      variant="primary"
      className={`search-submit-button${compact ? " search-submit-compact" : ""}`}
      aria-label={submitLabel}
      disabled={submitDisabled}
      /* 조회 중 새 조건의 Enter/클릭도 받는다. useResource가 이전 응답을 취소해 새 조건에 섞이지 않게 한다. */
      aria-busy={loading || undefined}
    >
      {loading ? (
        <span className="forest-loading-tree" aria-hidden="true" />
      ) : (
        <Search size={18} aria-hidden="true" />
      )}
      <span>{text.search}</span>
    </Button>
  );
  if (compact)
    return (
      <form {...props} className={className}>
        {keyword}
        {searchButton}
      </form>
    );
  const searchActions = !embedded && (
    <div className="search-actions">{searchButton}</div>
  );
  const content = (
    <>
      {quickRanges}
      <div className="search-controls">
        {(dates || filters) && (
          <div className="search-fields">
            {dates}
            {filters}
          </div>
        )}
        {(keyword || searchActions) && (
          <div className="search-query">
            {keyword && <div className="search-keyword">{keyword}</div>}
            {!options && searchActions}
          </div>
        )}
      </div>
      {options && (
        <div className="search-options-row">
          <div className="search-options">{options}</div>
          {searchActions}
        </div>
      )}
      {children}
    </>
  );
  const panelProps = {
    className: `search-panel erp-card ${className}`,
    "data-search-has-keyword": Boolean(keyword),
    "data-search-has-filters": Boolean(dates || filters),
    "data-search-embedded": embedded || undefined,
  };
  return (
    <>
      {actions && (
        <div className="record-actions action-strip search-toolbar">
          {actions}
        </div>
      )}
      {embedded ? (
        <div {...panelProps} role="group" aria-label={props["aria-label"]}>
          {content}
        </div>
      ) : (
        <form {...props} {...panelProps}>
          {content}
        </form>
      )}
    </>
  );
}
