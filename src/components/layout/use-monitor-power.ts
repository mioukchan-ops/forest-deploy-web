/**
 * @file vastForest-erp/src/components/layout/use-monitor-power.ts
 * 역할: 꺼짐 효과 완료 후 현재 창만 닫고, 취소·차단 시 기존 화면과 입력을 복원한다.
 * 입력: 전원 클릭·CSS 애니메이션 완료·브라우저 종료 이벤트.
 * 출력: 전원 단계·종료 함수·복구 안내. 업무 데이터·로그인·저장소는 변경하지 않는다.
 * 실패·수정 주의: 종료 확인을 우회하지 않는다. 화면 자식은 실제 창이 닫힐 때까지 유지한다.
 */
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { monitorFrameConfig } from "@/config/monitor-frame-config";
import { monitorFrameMessages } from "@/constants/messages/monitor-frame-messages";

/** 켜짐, 꺼지는 효과, 자동 닫기가 차단된 화면을 구분한다. */
type MonitorPowerPhase = "on" | "closing" | "off";

/** 종료 직전 보이는 편집 입력을 확인한다. 입력 원문은 저장하거나 외부로 보내지 않는다. */
function hasEditableInput() {
  /** 화면 안의 편집 가능한 입력만 검사하며 검색·숨김 입력은 제외한다. */
  const controls = document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >(
    ".monitor-power-surface input, .monitor-power-surface textarea, .monitor-power-surface select",
  );
  return (
    Array.from(controls).some((control) => {
      if (control.disabled || control.getClientRects().length === 0)
        return false;
      if (control instanceof HTMLSelectElement)
        return Array.from(control.options).some(
          (option) => option.selected !== option.defaultSelected,
        );
      if (control.readOnly) return false;
      if (control instanceof HTMLInputElement) {
        if (
          ["hidden", "submit", "button", "reset", "search"].includes(
            control.type,
          )
        )
          return false;
        if (["checkbox", "radio"].includes(control.type))
          return control.checked !== control.defaultChecked;
      }
      return control.value.trim().length > 0;
    }) ||
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '.monitor-power-surface [contenteditable="true"]',
      ),
    ).some(
      (control) =>
        control.getClientRects().length > 0 && !!control.textContent?.trim(),
    )
  );
}

/** CSS 효과와 창 종료를 연결하며, 실패한 종료를 실제 로그아웃으로 취급하지 않는다. */
export function useMonitorPower() {
  /** 렌더링 상태와 같은 틱의 중복 클릭을 막는 즉시 상태를 함께 유지한다. */
  const [powerPhase, setPowerPhase] = useState<MonitorPowerPhase>("on");
  /** React 렌더링 전에 같은 전원 클릭이 반복되는 것을 차단한다. */
  const phase = useRef<MonitorPowerPhase>("on");
  /** 브라우저가 창 닫기를 허용하지 않을 때 표시할 안내다. */
  const [powerMessage, setPowerMessage] = useState("");
  /** 애니메이션 이벤트 누락과 창 닫기 차단에 대비한 서로 다른 타이머다. */
  const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 종료 취소 또는 자동 닫기 차단을 확인하는 타이머다. */
  const recoveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 이번 종료 시도의 브라우저 이벤트만 제거하는 함수다. */
  const removeCloseObserver = useRef<(() => void) | null>(null);
  /** CSS 완료와 예비 타이머가 동시에 창 닫기를 요청하지 않도록 한다. */
  const closeRequested = useRef(false);

  /** 복원·언마운트 시 이번 종료 시도에서 만든 자원만 해제한다. */
  const clearAttempt = useCallback(() => {
    if (animationTimer.current) clearTimeout(animationTimer.current);
    if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    animationTimer.current = null;
    recoveryTimer.current = null;
    removeCloseObserver.current?.();
    removeCloseObserver.current = null;
    closeRequested.current = false;
  }, []);

  useEffect(() => clearAttempt, [clearAttempt]);

  /** 컴포넌트를 다시 만들지 않아 취소 전 입력과 열었던 업무가 그대로 보인다. */
  const restorePower = useCallback(() => {
    clearAttempt();
    phase.current = "on";
    setPowerPhase("on");
    setPowerMessage("");
  }, [clearAttempt]);

  /** 효과가 끝난 후 한 번만 닫는다. 브라우저의 미저장 내용 확인은 그대로 존중한다. */
  const finishPowerOff = useCallback(() => {
    if (phase.current !== "closing" || closeRequested.current) return;
    closeRequested.current = true;
    if (animationTimer.current) clearTimeout(animationTimer.current);
    animationTimer.current = null;
    /** 실제 종료 확인이 열렸는지 관찰해 취소와 닫기 차단의 복구를 구분한다. */
    let beforeUnloadSeen = false;
    /** 업무에 별도 보호 기능이 없어도 보이는 편집 입력을 종료 확인으로 보호한다. */
    const protectInput = hasEditableInput();
    /** 업무에서 이미 등록한 종료 확인을 제거하거나 승인하지 않는다. */
    const observeClose = (event: BeforeUnloadEvent) => {
      beforeUnloadSeen = true;
      // 기존 업무의 beforeunload 보호와 함께 작동하며 브라우저 확인창은 한 번만 나타난다.
      if (protectInput) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", observeClose);
    removeCloseObserver.current = () =>
      window.removeEventListener("beforeunload", observeClose);
    try {
      window.close();
    } catch {
      // 닫기 권한이 없으면 아래 복구 경로에서 고정 안내를 표시한다.
    }
    recoveryTimer.current = setTimeout(() => {
      if (beforeUnloadSeen) {
        // 실제 종료라면 이 실행 문맥도 사라진다. 남아 있으면 사용자가 종료를 취소한 것이다.
        restorePower();
        return;
      }
      clearAttempt();
      phase.current = "off";
      setPowerPhase("off");
      setPowerMessage(monitorFrameMessages.closeBlocked);
      // 탭의 닫기 버튼을 사용할 수 있게 주소창을 복원한다. F11이나 다른 창을 제어하지 않는다.
      if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => {});
    }, monitorFrameConfig.closeRecoveryMs);
  }, [clearAttempt, restorePower]);

  /** 전원이 꺼진 안내에서는 복원하며, 종료가 진행 중이면 중복 클릭을 무시한다. */
  const togglePower = useCallback(() => {
    if (phase.current === "closing") return;
    if (phase.current === "off") {
      restorePower();
      return;
    }
    phase.current = "closing";
    setPowerPhase("closing");
    setPowerMessage("");
    // CSS 효과가 비활성화된 환경에서도 전원 버튼이 계속 잠기지 않게 한다.
    animationTimer.current = setTimeout(
      finishPowerOff,
      monitorFrameConfig.closeAnimationWatchdogMs,
    );
  }, [finishPowerOff, restorePower]);

  return {
    powerPhase,
    powerOn: powerPhase === "on",
    powerClosing: powerPhase === "closing",
    powerMessage,
    togglePower,
    finishPowerOff,
    restorePower,
  };
}
