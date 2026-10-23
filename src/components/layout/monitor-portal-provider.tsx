/**
 * @file vastForest-erp/src/components/layout/monitor-portal-provider.tsx
 * 역할: Dialog·Sheet·Select를 모니터 화면 내부에 띄울 DOM 위치를 공유한다.
 * 입력: 공통 프레임이 만든 전용 팝업 컨테이너. 출력: 해당 위치를 읽는 컨텍스트.
 * 실패·수정 주의: null은 아직 준비 중, undefined는 프레임 밖이다. 준비 중 body로 잠깐 표시하지 않는다.
 */
"use client";
import { createContext, useContext } from "react";
/** DOM 컨테이너가 준비되기 전과 프레임이 없는 독립 사용을 구분한다. */
const MonitorPortalContext = createContext<HTMLElement | null | undefined>(
  undefined,
);
/** 프레임의 실제 표시 영역을 공통 팝업에 전달하는 제공자다. */
export const MonitorPortalProvider = MonitorPortalContext.Provider;
/** 브라우저 body 대신 모니터 내부에 띄울 위치를 읽는다. */
export function useMonitorPortalContainer() {
  return useContext(MonitorPortalContext);
}
