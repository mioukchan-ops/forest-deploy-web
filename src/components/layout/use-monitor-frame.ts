/**
 * @file vastForest-erp/src/components/layout/use-monitor-frame.ts
 * 역할: 원본의 100% 기본 보기·화면 전원·브라우저 전체화면 상태를 디자인에서 분리한다.
 * 입력: 사용자 버튼 클릭·fullscreenchange 이벤트.
 * 출력: 실제 보기 상태, 전환 함수, 고정 실패 안내.
 * 실패·수정 주의: 100%·전원 켜짐으로 시작한다. 전원 종료는 전용 훅에 맡기며 로그인·업무를 초기화하지 않는다.
 */
"use client";
import { useCallback, useState, useSyncExternalStore } from "react";
import { monitorFrameMessages } from "@/constants/messages/monitor-frame-messages";
import { useMonitorPower } from "./use-monitor-power";

/** 서버에서는 브라우저 전체화면 API가 활성화되어 있다고 가정하지 않는다. */
const serverSnapshot = () => false;
/** 브라우저의 실제 전체화면 상태를 읽으므로 ESC 종료 후 버튼도 맞게 표시한다. */
const fullscreenSnapshot = () => document.fullscreenElement !== null;
/** 요청 결과를 가정하지 않고 브라우저가 발생시킨 상태 변경을 관찰한다. */
function subscribeFullscreen(notify: () => void) {
  document.addEventListener("fullscreenchange", notify);
  return () => document.removeEventListener("fullscreenchange", notify);
}
/** 화면 전환 상태와 실패 안내만 관리하며 업무 데이터나 로그인에 의존하지 않는다. */
export function useMonitorFrame() {
  /** Vast Forest의 초기 비율 1.0과 동일하게 브라우저 내부를 100% 채워 시작한다. */
  const [expanded, setExpanded] = useState(true);
  /** 효과·창 닫기·차단 복구를 별도 훅으로 관리한다. */
  const power = useMonitorPower();
  /** 브라우저 전체화면은 보기 저장과 별개이며 ESC/운영체제 전환으로도 바뀐다. */
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    fullscreenSnapshot,
    serverSnapshot,
  );
  /** 브라우저가 전체화면을 거절해도 기존 페이지는 계속 사용한다. */
  const [message, setMessage] = useState("");
  /** 같은 페이지 안에서는 보기 상태를 유지하고 새로고침에서는 기본 100%로 돌아간다. */
  const toggleExpanded = useCallback(() => {
    setExpanded((previous) => !previous);
    setMessage("");
  }, []);
  /** 사용자의 직접 클릭 안에서만 요청하고 실제 거절을 고정 문구로 안내한다. */
  const toggleFullscreen = useCallback(async () => {
    setMessage("");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled)
        await document.documentElement.requestFullscreen({
          navigationUI: "hide",
        });
      else setMessage(monitorFrameMessages.fullscreenUnavailable);
    } catch {
      setMessage(monitorFrameMessages.fullscreenUnavailable);
    }
  }, []);
  return {
    expanded,
    fullscreen,
    ...power,
    message: power.powerMessage || message,
    toggleExpanded,
    toggleFullscreen,
  };
}
