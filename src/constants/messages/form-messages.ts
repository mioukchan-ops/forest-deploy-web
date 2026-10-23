/** 경로: src/constants/messages/form-messages.ts. 역할: 공통 변경·저장·삭제·이동 안내. 입력: 작업 상태. 출력: 화면 전체에서 공유하는 결과/확인 문구. 실제 DB 성공 전에는 성공 메시지를 사용하지 않는다. */
export const formMessages = {
  confirmSave: "변경 내용을 저장할까요?",
  confirmDelete: "선택한 항목을 삭제할까요?",
  leave: "저장하지 않은 내용을 닫을까요?",
  leaveDescription: "입력한 변경 내용이 사라집니다.",
  confirmCancel: "입력을 취소할까요?",
  saved: "저장했습니다.",
  deleted: "삭제했습니다.",
  noChanges: "변경된 내용이 없습니다.",
  invalidInput: "입력 형식과 필수 항목을 확인해 주세요.",
  requestFailed:
    "처리하지 못했습니다. 입력은 유지됩니다. 연결 상태를 확인하고 다시 시도해 주세요.",
} as const;
