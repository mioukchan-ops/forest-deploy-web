/**
 * @file vastForest-erp/src/constants/strings/feedback-strings.ts
 * 역할: 공통 알림 카드·확인창·디자인 미리보기의 문구를 중앙 관리한다.
 * 입력: 없음. 출력: 결과 종류와 다음 행동을 설명하는 표시 문구.
 * 실패·수정 주의: 실제 저장 성공 전에 완료 문구를 사용하지 않는다.
 */
import { common } from "./common-strings";
import { formMessages } from "../messages/form-messages";
/** 제목은 상태를, 본문은 결과와 다음 행동을 설명한다. */
export const feedbackStrings = {
  titles: {
    success: "처리가 완료되었습니다",
    error: "처리 결과를 확인해 주세요",
    warning: "확인이 필요합니다",
    info: "안내드립니다",
    notification: "새 알림이 도착했습니다",
    confirm: "진행하기 전에 확인해 주세요",
  },
  savedTitle: "저장이 완료되었습니다",
  savedMessage: formMessages.saved,
  updatedTitle: "수정이 완료되었습니다",
  updatedMessage: formMessages.saved,
  deletedTitle: "삭제가 완료되었습니다",
  deletedMessage: formMessages.deleted,
  reorderedTitle: "표시 순서가 변경되었습니다",
  reorderedMessage: "변경한 순서를 저장했습니다.",
  loginTitle: "로그인이 완료되었습니다",
  logoutTitle: "로그아웃이 완료되었습니다",
  confirmCreateDescription: "입력한 내용으로 새 항목을 등록합니다.",
  confirmUpdateDescription: "변경한 내용을 현재 항목에 반영합니다.",
  confirmLeaveDescription:
    "저장하지 않은 변경 내용이 있습니다. 이동 여부를 확인해 주세요.",
  confirmReorderDescription: "화면에 보이는 순서로 목록을 저장합니다.",
  confirmDefaultDescription: "선택한 작업을 진행하려면 확인을 눌러 주세요.",
  previewTitle: "알림 디자인",
  previewDescription: "사용자와 관리자 화면에서 같은 카드로 안내합니다.",
  previewAppearance: "화면 모드",
  previewLight: common.light,
  previewDark: common.dark,
  previewCards: "결과 알림",
  previewConfirmations: "확인 요청",
  previewLive: "알림 띄워 보기",
  previewSaved: "저장 완료",
  previewUpdated: "수정 완료",
  previewDeleted: "삭제 완료",
  previewError: "오류 안내",
  previewWarning: "입력 확인",
  previewInfo: "일반 안내",
  previewIncoming: "새 접수 알림",
  previewIncomingMessage: "새로운 제작 문의가 접수되었습니다.",
  previewCreate: "저장 확인",
  previewUpdate: "수정 확인",
  previewDelete: "삭제 확인",
  previewLeave: "이동 확인",
  previewNote:
    "버튼을 누르면 실제 알림창이 열립니다. 미리보기에서는 데이터가 변경되지 않습니다.",
  previewTiming:
    "결과 알림은 상단에 표시됩니다. 마우스를 올리거나 키보드로 선택하면 사라지지 않습니다.",
  previewConfirmed: "확인을 선택했습니다. 실제 데이터는 변경되지 않았습니다.",
  previewCancelled: "취소를 선택했습니다. 실제 데이터는 변경되지 않았습니다.",
} as const;
