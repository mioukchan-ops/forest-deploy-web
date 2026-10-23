/**
 * @file vastForest-erp/src/shared/components/interaction-provider.tsx
 * 역할: 저장/삭제/이동 확인과 상단 중앙의 완료 안내를 모니터 안에서 공통 제공한다.
 * 입력: 각 업무의 확인 요청. 출력: 명시적인 확인 결과와 공통 알림.
 * 실패·수정 주의: 비밀번호나 폼 전체를 확인 문구로 출력하지 않는다.
 */
"use client";
import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { Modal } from "@/shared/components/modal";
import { FeedbackCard } from "@/shared/components/feedback-card";
import { ConfirmationCard } from "@/shared/components/confirmation-card";
import { feedbackStrings } from "@/constants/strings/feedback-strings";
import type {
  FeedbackNotice,
  FeedbackTone,
} from "@/shared/domain/feedback-notice";
import { useMonitorPortalContainer } from "@/components/layout/monitor-portal-provider";
import { feedbackSettings } from "@/config/feedback-settings";
/** 대화상자의 외부 계약이다. */
type Interaction = {
  /** 사용자 확인을 기다린다. */ confirm: (
    title: string,
    description?: string,
  ) => Promise<boolean>;
  /** 결과를 공통 카드로 표시한다. 기존 문자열 호출은 안내 상태를 기본으로 사용한다. */ notify: (
    message: string | FeedbackNotice,
    tone?: FeedbackTone,
  ) => void;
};
/** 호출 위치가 잘못되면 조용히 승인하지 않는다. */
const InteractionContext = createContext<Interaction | null>(null);
/** 공통 확인창과 결과 알림을 한 번만 렌더링한다. */
export function InteractionProvider({
  children,
}: {
  /** 전체 앱 화면이다. */ children: ReactNode;
}) {
  /** 현재 확인 요청의 문구다. */
  const [dialog, setDialog] = useState<{
    /** 확인 제목이다. */ title: string;
    /** 선택 영향 안내다. */ description: string;
  } | null>(null);
  /** 현재 확인 요청을 완료할 함수다. */
  const resolver = useRef<((value: boolean) => void) | null>(null);
  /** 같은 문구가 다시 도착해도 표시 시간을 새로 시작하도록 객체로 구분한다. */
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);
  /** 읽거나 키보드로 닫기 버튼을 탐색하는 동안 알림을 유지한다. */
  const [paused, setPaused] = useState({ pointer: false, focus: false });
  /** 스크롤과 무관하게 모니터 화면 안에 유지할 공통 표시 영역이다. */
  const portal = useMonitorPortalContainer();
  /** 각 업무는 위치·시간을 알 필요 없이 결과 문구만 전달한다. */
  const notify = useCallback(
    (message: string | FeedbackNotice, tone: FeedbackTone = "info") => {
      setPaused({ pointer: false, focus: false });
      setNotice(
        typeof message === "string"
          ? { message, tone, title: feedbackStrings.titles[tone] }
          : { ...message },
      );
    },
    [],
  );
  useEffect(() => {
    if (!notice || paused.pointer || paused.focus) return;
    /** 새 안내가 오거나 화면이 종료되면 이전 타이머를 먼저 정리한다. */
    const timer = window.setTimeout(
      () => setNotice(null),
      feedbackSettings.noticeDurationMs,
    );
    return () => window.clearTimeout(timer);
  }, [notice, paused]);
  /** 선택한 결과를 한 번만 돌려준다. */
  function settle(approved: boolean) {
    resolver.current?.(approved);
    resolver.current = null;
    setDialog(null);
  }
  /** 이미 확인 중인 요청은 자동 승인하지 않는다. */
  function confirm(title: string, description = "") {
    if (resolver.current) return Promise.resolve(false);
    setDialog({ title, description });
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }
  return (
    <InteractionContext value={{ confirm, notify }}>
      {children}
      {notice &&
        portal &&
        createPortal(
          <div
            className="notice"
            role={notice.tone === "error" ? "alert" : "status"}
            aria-atomic="true"
            onMouseEnter={() =>
              setPaused((current) => ({ ...current, pointer: true }))
            }
            onMouseLeave={() =>
              setPaused((current) => ({ ...current, pointer: false }))
            }
            onFocusCapture={() =>
              setPaused((current) => ({ ...current, focus: true }))
            }
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setPaused((current) => ({ ...current, focus: false }));
            }}
          >
            <FeedbackCard {...notice} onClose={() => setNotice(null)} />
          </div>,
          portal,
        )}
      {dialog && (
        <Modal
          title={dialog.title}
          small
          variant="feedback"
          onClose={() => settle(false)}
        >
          <ConfirmationCard
            title={dialog.title}
            description={dialog.description}
            onChoice={settle}
          />
        </Modal>
      )}
    </InteractionContext>
  );
}
/** 화면이 공통 확인/알림을 사용하도록 한다. */
export function useInteraction() {
  /** 가장 가까운 앱의 공통 확인 제공자다. */ const context =
    useContext(InteractionContext);
  if (!context) throw new Error("INTERACTION_PROVIDER_REQUIRED");
  return context;
}
