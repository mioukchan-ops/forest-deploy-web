/** 경로: src/config/brand-cursor-settings.ts. 역할: 에듀에서 재사용한 공통 마우스 브랜드 장식의 간격·속도·표시 환경. 업무별 복제 없이 여기서 수정한다. */
export const brandCursorSettings = {
  pointerOffset: 20,
  edgePadding: 10,
  followDuration: 75,
  settleDistance: 0.15,
  mediaQuery:
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
} as const;
