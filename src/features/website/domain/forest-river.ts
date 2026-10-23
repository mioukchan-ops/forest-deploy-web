/**
 * @file vastForest-erp/src/features/website/domain/forest-river.ts
 * 역할: 가운데 물길과 양쪽 강가의 나무 배치에 같은 좌표 기준을 제공한다.
 * 입력: 중앙 숲 설정·땅의 세로 좌표. 출력: 강 중심·폭·SVG 윤곽선.
 * 실패·수정 주의: 화면 크기나 난수를 사용하지 않는다. 강 폭을 바꾸면 강가 나무의 겹침도 확인한다.
 */
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";

/** 산에서 앞쪽으로 이어지는 완만한 물길의 단면을 계산한다. */
export function getForestRiverSection(y: number) {
  /** 원근감에 따라 물길이 넓어지는 0~1 사이 위치다. */
  const progress = Math.max(
    0,
    Math.min(
      1,
      (y - settings.riverStartY) / (settings.riverEndY - settings.riverStartY),
    ),
  );
  /** 삼각함수·거듭제곱의 환경별 소수 오차가 SSR 속성 차이가 되지 않게 반올림한다. */
  const x =
    settings.riverCenterX +
    Math.sin(progress * Math.PI * 2) * settings.riverBend +
    progress * settings.riverBend;
  /** 화면에서 구별되지 않는 소수점 둘째 자리 이하를 공통 정밀도로 맞춘다. */
  const halfWidth = 4 + Math.pow(progress, 1.4) * settings.riverWidth;
  return {
    x: Math.round(x * 100) / 100,
    halfWidth: Math.round(halfWidth * 100) / 100,
  };
}

/** 나무를 강가에 고르게 배치할 때와 동일한 단면으로 물길 윤곽을 만든다. */
function createRiverOutline() {
  /** 충분히 촘촘한 단면으로 곡선을 만들되 복잡한 SVG 필터는 사용하지 않는다. */
  const sections = Array.from({ length: 41 }, (_, index) => {
    /** 먼 산부터 가까운 물가까지의 세로 좌표다. */
    const y =
      settings.riverStartY +
      (index / 40) * (settings.riverEndY - settings.riverStartY);
    return { y, ...getForestRiverSection(y) };
  });
  /** 왼쪽 물가를 내려온 다음 오른쪽 물가를 거슬러 올라가 닫힌 도형을 만든다. */
  const banks = [
    ...sections.map(({ x, y, halfWidth }) => `${x - halfWidth},${y}`),
    ...sections
      .slice()
      .reverse()
      .map(({ x, y, halfWidth }) => `${x + halfWidth},${y}`),
  ];
  return `M${banks.join(" L")}Z`;
}

/** 강 바닥과 햇빛 반사가 같은 윤곽선을 공유한다. */
export const forestRiverOutline = createRiverOutline();

/** 중앙 물길과 나뭇잎 사이에 여백을 남기면서 각 강가에 나무 간격을 분산한다. */
export function placeTreeBesideRiver(
  x: number,
  y: number,
  left: number,
  width: number,
  depth: number,
) {
  /** 나뭇잎이 강을 덮지 않도록 줄기보다 살짝 위쪽의 강 폭을 기준으로 삼는다. */
  const section = getForestRiverSection(y - 30);
  /** 앞쪽의 큰 나무일수록 물가에 조금 더 넓은 여백을 남긴다. */
  const clearance = section.halfWidth + 38 + depth * 7;
  if (x < section.x) {
    return (
      left + ((x - left) / (section.x - left)) * (section.x - clearance - left)
    );
  }
  /** 오른쪽 강가도 전체 나무 수를 유지하면서 남은 폭에 고르게 배치한다. */
  const right = left + width;
  return (
    section.x +
    clearance +
    ((x - section.x) / (right - section.x)) * (right - section.x - clearance)
  );
}
