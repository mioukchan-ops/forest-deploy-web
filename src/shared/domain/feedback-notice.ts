/**
 * @file vastForest-erp/src/shared/domain/feedback-notice.ts
 * 역할: 사용자·관리자가 공유하는 카드 알림의 표시 계약을 정의한다.
 * 입력: 업무 결과와 표시 문구. 출력: 색상 이름 없이 의미로 구분한 알림 자료.
 * 실패·수정 주의: 오류 원문·개인정보를 메시지에 포함하지 않는다. 스타일은 공통 카드가 맡는다.
 */
/** 색상과 아이콘 대신 업무 의미를 호출자가 지정한다. */
export type FeedbackTone =
  | "success"
  | "error"
  | "warning"
  | "info"
  | "notification"
  | "confirm";
/** 알림에 필요한 최소 표시 자료다. 다른 웹/앱에서도 같은 의미를 사용할 수 있다. */
export type FeedbackNotice = {
  /** 아이콘과 강조색을 선택할 결과 종류다. */ tone: FeedbackTone;
  /** 먼저 읽는 짧은 제목이다. */ title: string;
  /** 결과 또는 다음 행동을 설명한다. */ message: string;
};
