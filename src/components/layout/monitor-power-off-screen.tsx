/**
 * @file vastForest-erp/src/components/layout/monitor-power-off-screen.tsx
 * 역할: 자동 창 닫기가 차단된 경우 모니터 안에서 수동 닫기와 다시 켜기를 안내한다.
 * 입력: 화면 복원 콜백. 출력: 종료 안내와 접근 가능한 복원 버튼.
 * 실패·수정 주의: 로그인·업무 내용을 초기화하지 않는다. 문구와 디자인은 공통 리소스에서 관리한다.
 */
"use client";
import { Power } from "lucide-react";
import { monitorFrameStrings } from "@/constants/strings/monitor-frame-strings";
import { monitorFrameMessages } from "@/constants/messages/monitor-frame-messages";

/** 화면을 다시 켜도 페이지 이동이나 새로고침이 발생하지 않는다. */
export function MonitorPowerOffScreen({
  onRestore,
}: {
  /** 기존 입력과 화면을 그대로 다시 표시한다. */
  onRestore: () => void;
}) {
  return (
    <div
      className="monitor-power-off-screen"
      data-monitor-power-off-screen
      role="status"
    >
      <Power aria-hidden="true" />
      <h2>{monitorFrameStrings.powerOffTitle}</h2>
      <p>{monitorFrameMessages.closeBlocked}</p>
      <button
        type="button"
        onClick={onRestore}
        className="monitor-restore-button"
      >
        {monitorFrameStrings.restorePower}
      </button>
    </div>
  );
}
