/**
 * @file vastForest-erp/src/config/forest-animation-settings.ts
 * 역할: 브랜드 숲의 크기·밀도·성장 시간을 한 곳에서 관리한다.
 * 입력: 없음. 출력: 벡터 장면과 재생 훅에서 공유하는 설정.
 * 실패·수정 주의: 나무 수를 늘리면 모바일에서 재생 성능을 확인한다. 위치 생성의 고정 시드는 유지한다.
 */
/** 가장 먼 숲부터 앞쪽 나무까지 네 겹을 차곡차곡 쌓는 설정이다. */
export const forestAnimationSettings = {
  seed: 20260916,
  viewBox: "0 0 1200 520",
  originX: 470,
  originY: 442,
  /** 해·달과 그 주변 구름의 공통 기준 위치다. */
  lightX: 300,
  lightY: 130,
  /** 비구름의 아랫면에서 빗방울이 시작해 새싹의 뿌리까지 떨어진다. */
  rainCloudY: 205,
  rainStartY: 226,
  rainFallDuration: 1250,
  growDuration: 1500,
  wateringDuration: 2800,
  firstTreeLead: 1100,
  mountainRevealDuration: 3500,
  mountainStagger: 320,
  /** 문구 아래, 해·달 높이의 구름이 산의 등장과 함께 천천히 이동한다. */
  cloudDriftDuration: 8500,
  cloudDriftDistance: 140,
  /** 물길은 산 아래에서 시작해 앞쪽으로 넓어지고 나무와 함께 나타난다. */
  riverStartY: 260,
  riverEndY: 540,
  riverCenterX: 600,
  riverBend: 38,
  riverWidth: 82,
  riverRevealDuration: 4000,
  riverFlowDuration: 2200,
  riverRippleCount: 12,
  rockRevealDuration: 2400,
  spreadDuration: 5300,
  settleDuration: 450,
  brandDuration: 2400,
  brandHoldDuration: 2200,
  rainDropCount: 34,
  visibleThreshold: 0.22,
  growthEasing: "cubic-bezier(0.18, 0.7, 0.25, 1)",
  layers: [
    { count: 25, left: 122, width: 956, ground: 302, scale: 0.62 },
    { count: 27, left: 86, width: 1028, ground: 348, scale: 0.76 },
    { count: 26, left: 104, width: 992, ground: 396, scale: 0.94 },
    { count: 20, left: 142, width: 916, ground: 441, scale: 1.04 },
  ],
} as const;
