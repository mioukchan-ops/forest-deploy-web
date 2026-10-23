/**
 * @file vastForest-erp/src/config/tooltip-settings.ts
 * 역할: 세 웹의 메뉴·스크롤·공통 UI 풍선말 표시 규칙을 한곳에서 관리한다.
 * 입력: 없음. 출력: 지연 시간과 버튼/모니터 경계 여백.
 * 실패·수정 주의: 문구는 접근성 이름/문자열에서 받고 색상·크기는 ui-tooltip.css와 ui-tokens.css에서 관리한다.
 */
/** 마우스는 잠깐 머문 뒤 열고 키보드 초점은 즉시 안내한다. */
export const tooltipSettings = {
  /** 마우스 진입 후 표시 지연(ms)이다. */
  openDelay: 180,
  /** 버튼에서 풍선말로 이동하는 여유 시간(ms)이다. */
  closeDelay: 150,
  /** 화살표를 포함한 버튼과 풍선말의 간격(px)이다. */
  gap: 10,
  /** 풍선말이 모니터 경계에 닿지 않는 최소 여백(px)이다. */
  boundaryPadding: 8,
} as const;
