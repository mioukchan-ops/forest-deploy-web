/**
 * @file vastForest-erp/src/features/website/components/forest-rocks.tsx
 * 역할: 강가와 나무 아래에 돌·바위·이끼를 더해 자연스러운 숲 바닥을 표시한다.
 * 입력: 장면별 SVG 식별자와 공통 강 좌표. 출력: 크기와 방향이 다른 바위 무리.
 * 실패·수정 주의: 강 폭이 바뀌어도 바위는 물가를 따른다. 색상은 중앙 토큰, 등장 시간은 숲 재생 훅에서 관리한다.
 */
import { getForestRiverSection } from "../domain/forest-river";

/** 양쪽 물가를 따라 띄엄띄엄 놓이는 바위 위치다. */
const riverRocks = [
  { y: 322, side: 1, scale: 0.32, gap: 4 },
  { y: 353, side: -1, scale: 0.48, gap: 8 },
  { y: 374, side: 1, scale: 0.4, gap: 2 },
  { y: 397, side: -1, scale: 0.62, gap: 5 },
  { y: 404, side: -1, scale: 0.28, gap: 15 },
  { y: 423, side: 1, scale: 0.74, gap: 3 },
  { y: 448, side: -1, scale: 0.58, gap: 9 },
  { y: 468, side: 1, scale: 1.05, gap: 5 },
  { y: 476, side: 1, scale: 0.42, gap: 24 },
  { y: 489, side: -1, scale: 1.12, gap: 4 },
  { y: 498, side: -1, scale: 0.45, gap: 21 },
  { y: 514, side: 1, scale: 0.62, gap: 2 },
].map(({ y, side, scale, gap }) => {
  /** 바위가 물길 중앙을 막지 않도록 같은 강 단면을 따른다. */
  const river = getForestRiverSection(y);
  return {
    x: river.x + side * (river.halfWidth + gap),
    y,
    scale,
    direction: side,
  };
});
/** 물가 바위와 가까운 나무 아래의 작은 돌을 같은 원본으로 표시한다. */
const forestRocks = [
  ...riverRocks,
  { x: 278, y: 458, scale: 0.9, direction: 1 },
  { x: 304, y: 463, scale: 0.45, direction: -1 },
  { x: 453, y: 453, scale: 0.55, direction: 1 },
  { x: 850, y: 460, scale: 1.02, direction: -1 },
  { x: 883, y: 466, scale: 0.49, direction: 1 },
  { x: 974, y: 430, scale: 0.6, direction: -1 },
].sort((left, right) => left.y - right.y);

/** 둥글게 닳은 바위에 옅은 면과 이끼를 얹어 강가의 깊이를 표현한다. */
export function ForestRocks({
  prefix,
}: {
  /** 장면의 다른 SVG 정의와 구별하는 이름이다. */ prefix: string;
}) {
  return (
    <>
      <defs>
        <g id={`${prefix}-rock`}>
          <ellipse
            cy="5"
            rx="25"
            ry="5"
            fill="var(--forest-shadow)"
            opacity=".16"
          />
          <path
            d="M-23 3Q-22-4-16-10L-4-16Q3-18 10-12L20-5Q25 3 20 7L-11 9Q-21 8-23 3Z"
            fill="var(--forest-rock-base)"
          />
          <path
            d="M-22 1Q-21-5-16-10L-4-16Q1-17 5-15L-1-4-13 3Z"
            fill="var(--forest-rock-light)"
          />
          <path
            d="M-12 4-1-4 9-2 20 7-11 9Z"
            fill="var(--forest-rock-shadow)"
            opacity=".42"
          />
          <path
            d="M-17-9Q-12-15-4-16L3-14-4-11-7-7Z"
            fill="var(--forest-rock-moss)"
            opacity=".72"
          />
        </g>
      </defs>
      {forestRocks.map((rock, index) => (
        <g
          key={index}
          transform={`translate(${rock.x} ${rock.y}) scale(${rock.scale * rock.direction} ${rock.scale})`}
        >
          <g data-forest-rock>
            <use href={`#${prefix}-rock`} />
          </g>
        </g>
      ))}
    </>
  );
}
