/** 경로: src/constants/strings/draft-strings.ts. 역할: 공통 자동 임시저장·복구 안내. DB 저장과 기기 보관을 명확히 구분한다. */
export const draftStrings = {
  found: "이 기기에 작성 중인 내용이 있습니다.",
  restore: "이어서 작성",
  discard: "임시 내용 버리기",
  saved: "이 기기에 임시저장됨",
  pending: "임시저장 중",
  failed:
    "기기의 저장공간을 사용할 수 없어 임시저장하지 못했습니다. 정식 저장 후 종료해 주세요.",
  conflict:
    "원본 자료가 변경되었습니다. 이전 임시 내용은 자동 복구할 수 없습니다.",
  local:
    "정식 저장 전까지 이 브라우저에만 보관됩니다. 첨부할 파일은 다시 선택해야 합니다.",
  leave: "작성 내용은 이 기기에 임시 보관됩니다. 화면을 닫을까요?",
} as const;
