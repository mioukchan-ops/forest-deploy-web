/**
 * @file vastForest-erp/src/shared/components/confirmation-card.tsx
 * 역할: 모든 저장·수정·삭제·이동 확인에 공통 카드와 버튼을 제공한다.
 * 입력: 제목·설명·사용자 선택 처리. 출력: 확인을 강요하지 않는 같은 디자인의 선택 영역.
 * 실패·수정 주의: 확인 결과 전달만 맡는다. DB 변경은 기존 공통 실행기가 처리한다.
 */
import { Button } from "@/shared/components/ui/button";
import { FeedbackCard } from "@/shared/components/feedback-card";
import { common } from "@/constants/strings/common-strings";
import { formMessages } from "@/constants/messages/form-messages";
import { feedbackStrings } from "@/constants/strings/feedback-strings";
/** 기존 업무 제목을 유지하면서 비어 있던 설명도 중앙 문구로 보완한다. */
export function confirmationDescription(title: string) {
  if (title === formMessages.confirmSave)
    return feedbackStrings.confirmUpdateDescription;
  if (title === formMessages.confirmDelete) return "선택한 항목을 삭제합니다.";
  if (title === formMessages.leave) return feedbackStrings.confirmLeaveDescription;
  return feedbackStrings.confirmDefaultDescription;
}
/** 저장·삭제·이동 확인이 동일한 카드 본문을 렌더링한다. */
export function ConfirmationCard({
  title,
  description,
  onChoice,
}: {
  /** 실제 업무의 확인 제목이다. */ title: string;
  /** 업무별 영향 설명이다. 생략하면 공통 안내를 사용한다. */ description?: string;
  /** 명시적인 확인 또는 취소다. */ onChoice: (approved: boolean) => void;
}) {
  return (
    <FeedbackCard
      tone={
        title === formMessages.confirmDelete || title === formMessages.leave || title.includes("삭제")
          ? "warning"
          : "confirm"
      }
      title={title}
      message={description || confirmationDescription(title)}
      onClose={() => onChoice(false)}
      actions={
        <>
          <Button
            type="button"
            className="button"
            onClick={() => onChoice(false)}
          >
            {common.cancel}
          </Button>
          <Button
            type="button"
            className="button primary"
            onClick={() => onChoice(true)}
          >
            {common.confirm}
          </Button>
        </>
      }
    />
  );
}
