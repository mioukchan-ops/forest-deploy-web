/** 경로: src/constants/messages/search-messages.ts. 역할: 날짜 입력 검증의 중앙 문구. 범위 정책은 업무가 전달하고 입력을 지우지 않는다. */
export const searchMessages = {
  invalidDate: "올바른 날짜를 YYYY-MM-DD 형식으로 입력해 주세요.",
  beforeMinimum: "허용된 시작일 이후의 날짜를 선택해 주세요.",
  afterMaximum: "허용된 종료일 이전의 날짜를 선택해 주세요.",
} as const;
