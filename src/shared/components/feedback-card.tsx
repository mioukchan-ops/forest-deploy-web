/**
 * @file vastForest-erp/src/shared/components/feedback-card.tsx
 * 역할: 사용자·관리자의 결과·확인·신규 접수 알림을 같은 카드로 표시한다.
 * 입력: 상태·제목·본문·닫기·선택 행동. 출력: 테마를 따르는 재사용 알림 카드.
 * 실패·수정 주의: 데이터 변경이나 타이머는 호출자가 관리한다. 색상 외에 아이콘과 제목도 제공한다.
 */
import { Paragraph } from "@/shared/components/paragraph";
import type { ReactNode } from "react";
import {
  Bell,
  Check,
  CircleAlert,
  Info,
  ShieldQuestion,
  TriangleAlert,
  X,
} from "lucide-react";
import type { FeedbackNotice } from "@/shared/domain/feedback-notice";
import { ui } from "@/constants/strings/application-strings";
/** 상태는 모양과 문구로도 구분해 색상에만 의존하지 않는다. */
const feedbackIcons = {
  success: Check,
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  notification: Bell,
  confirm: ShieldQuestion,
};
/** 모든 앱 알림이 공유하는 제목·본문·닫기·행동 영역이다. */
export function FeedbackCard({
  tone,
  title,
  message,
  onClose,
  actions,
}: FeedbackNotice & {
  /** 선택적으로 알림을 닫는다. 미리보기의 정적 카드는 생략한다. */ onClose?: () => void;
  /** 확인/취소 또는 상세 보기 등 호출 화면의 행동이다. */ actions?: ReactNode;
}) {
  /** 상태에 해당하는 기존 공통 아이콘이다. */
  const Icon = feedbackIcons[tone];
  return (
    <section
      className="feedback-card"
      data-feedback-tone={tone}
      data-tooltip-placement="bottom"
    >
      <div className="feedback-card-main">
        <span className="feedback-card-icon" aria-hidden="true">
          <Icon size={22} strokeWidth={1.8} />
        </span>
        <div className="feedback-card-content">
          <h2>{title}</h2>
          <Paragraph>{message}</Paragraph>
        </div>
        {onClose && (
          <button
            type="button"
            className="feedback-card-close dialog-dismiss-control"
            aria-label={ui.close}
            data-ui-tooltip
            onClick={onClose}
          >
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      {actions && <div className="feedback-card-actions">{actions}</div>}
    </section>
  );
}
