/**
 * @file vastForest-erp/src/config/administrator-navigation-settings.ts
 * 역할: 관리자 터치 탐색과 알림 요약의 공통 표시 기준이다.
 * 입력: 실제 브라우저 미디어 조건. 출력: 가로·세로가 같은 작은 화면 구조.
 * 실패·수정 주의: 마우스 PC의 기존 패널 구조와 저장된 PC 접힘 선호를 유지한다.
 */
/** 1280px 미만 또는 터치 입력이 있는 환경은 양쪽 서랍을 사용한다. compact-navigation.css의 미디어 조건과 함께 변경한다. */
export const administratorNavigationSettings = {
  compactQuery: "(max-width: 1279px), (any-pointer: coarse)",
  notificationSummaryDelay: 8000,
} as const;
