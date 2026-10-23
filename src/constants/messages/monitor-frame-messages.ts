/**
 * @file vastForest-erp/src/constants/messages/monitor-frame-messages.ts
 * 역할: 모니터 보기 전환에 실패했을 때 가능한 다음 행동을 안내한다.
 * 입력: 없음. 출력: 원문 브라우저 오류를 포함하지 않는 고정 메시지.
 * 실패·수정 주의: 표시 실패를 로그인 실패나 서버 저장 실패로 설명하지 않는다.
 */
/** 전체화면 권한과 기본 화면 사용을 구분하는 안내다. */
export const monitorFrameMessages = {
  closeBlocked:
    "이 창은 자동으로 닫을 수 없습니다. 브라우저의 탭 닫기 버튼을 누르거나 다시 켜기를 선택해 주세요.",
  selectionRequired: "항목을 선택해 주세요.",
  fullscreenUnavailable:
    "이 환경에서는 전체화면을 켤 수 없습니다. ‘화면 넓게’를 이용해 주세요.",
} as const;
