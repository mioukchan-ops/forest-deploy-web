/**
 * @file vastForest-erp/src/config/feedback-settings.ts
 * 역할: 사용자·관리자 공통 완료 안내의 표시 시간을 중앙 관리한다.
 * 입력: 없음. 출력: 공통 안내 컴포넌트의 동작 기준.
 * 실패·수정 주의: 확인이 필요한 대화상자나 일정 알림의 수명에는 적용하지 않는다.
 */
/** 짧은 완료 안내를 읽을 시간을 확보하고 반복 알림에도 같은 기준을 적용한다. */
export const feedbackSettings = {
  /** 새 안내가 표시된 시점부터 자동으로 닫힐 때까지의 시간이다. */
  noticeDurationMs: 5000,
} as const;
