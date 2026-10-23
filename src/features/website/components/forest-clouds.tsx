/**
 * @file vastForest-erp/src/features/website/components/forest-clouds.tsx
 * 역할: 문구 아래에서 해·달 높이를 따라 흐르는 얇은 구름 세 겹을 표시한다.
 * 입력: 장면별 SVG 식별자. 출력: 공통 재생 훅에서 제어하는 구름 그룹.
 * 실패·수정 주의: 구름은 풍경 안에만 배치한다. 회사명·소개 문구보다 위에 그리지 않는다.
 */
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";
/** 부드러운 명암의 구름 모양을 공유하고 위치·크기만 달리한다. */
export function ForestClouds({
  prefix,
}: {
  /** 다른 숲의 SVG 정의와 이름이 겹치지 않게 한다. */ prefix: string;
}) {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient
          id={`${prefix}-cloud-shade`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop stopColor="var(--forest-cloud)" stopOpacity=".72" />
          <stop offset=".7" stopColor="var(--forest-cloud)" stopOpacity=".38" />
          <stop offset="1" stopColor="var(--forest-cloud)" stopOpacity="0" />
        </linearGradient>
        <path
          id={`${prefix}-cloud-shape`}
          d="M-119 13Q-115-1-93 0Q-83-21-57-16Q-44-39-13-30Q4-40 22-20Q51-28 67-8Q90-10 102 4Q125 4 130 17Q96 33 41 28L-68 27Q-112 28-119 13Z"
        />
      </defs>
      <g
        transform={`translate(${settings.lightX + 80} ${settings.lightY + 16}) scale(.88 .62)`}
      >
        <g data-forest-cloud>
          <use
            href={`#${prefix}-cloud-shape`}
            fill={`url(#${prefix}-cloud-shade)`}
          />
        </g>
      </g>
      <g
        transform={`translate(${settings.lightX - 65} ${settings.lightY - 13}) scale(.62 .44)`}
      >
        <g data-forest-cloud>
          <use
            href={`#${prefix}-cloud-shape`}
            fill={`url(#${prefix}-cloud-shade)`}
          />
        </g>
      </g>
      <g transform={`translate(1035 ${settings.lightY + 5}) scale(.74 .5)`}>
        <g data-forest-cloud>
          <use
            href={`#${prefix}-cloud-shape`}
            fill={`url(#${prefix}-cloud-shade)`}
          />
        </g>
      </g>
    </g>
  );
}
