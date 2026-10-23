/**
 * @file vastForest-erp/src/features/website/components/forest-river.tsx
 * 역할: 숲 가운데의 물길과 햇빛을 반사하는 작은 물결을 표시한다.
 * 입력: 장면별 SVG 식별자. 출력: 나무 뒤에서 흐르는 공통 강 장면.
 * 실패·수정 주의: 재생은 use-forest-animation이 담당한다. 색상은 중앙 토큰을 사용하며 정지 화면에도 강이 남는다.
 */
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";
import {
  forestRiverOutline,
  getForestRiverSection,
} from "../domain/forest-river";

/** 먼 물길은 가늘고 앞쪽 물길은 넓게 보여 숲의 깊이를 만든다. */
export function ForestRiver({
  prefix,
}: {
  /** 같은 화면의 다른 SVG와 구별하는 이름이다. */ prefix: string;
}) {
  return (
    <>
      <defs>
        <linearGradient
          id={`${prefix}-river-water`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop stopColor="var(--forest-river-far)" stopOpacity=".6" />
          <stop offset=".42" stopColor="var(--forest-river-water)" />
          <stop
            offset=".84"
            stopColor="var(--forest-river-near)"
            stopOpacity=".9"
          />
          <stop
            offset="1"
            stopColor="var(--forest-river-near)"
            stopOpacity="0"
          />
        </linearGradient>
        <clipPath id={`${prefix}-river-reveal`} clipPathUnits="userSpaceOnUse">
          <rect
            data-forest-river-reveal
            x="0"
            y={settings.riverStartY}
            width="1200"
            height={settings.riverEndY - settings.riverStartY}
            style={{ transformOrigin: `600px ${settings.riverStartY}px` }}
          />
        </clipPath>
        <clipPath id={`${prefix}-river-banks`}>
          <path d={forestRiverOutline} />
        </clipPath>
      </defs>
      <g data-forest-river clipPath={`url(#${prefix}-river-reveal)`}>
        <path d={forestRiverOutline} fill={`url(#${prefix}-river-water)`} />
        <g
          clipPath={`url(#${prefix}-river-banks)`}
          fill="none"
          stroke="var(--forest-river-reflection)"
          strokeLinecap="round"
        >
          {Array.from({ length: settings.riverRippleCount }, (_, index) => {
            /** 각 물결은 강의 굴곡과 폭에 맞춰 배치한다. */
            const y = settings.riverStartY + 30 + index * 19;
            /** 강 가운데에서 작은 반사가 넓게 흩어지는 위치다. */
            const section = getForestRiverSection(y);
            /** 일정한 줄무늬로 보이지 않도록 좌우 반사 길이를 번갈아 바꾼다. */
            const width = section.halfWidth * (index % 2 ? 0.68 : 0.45);
            return (
              <path
                key={index}
                data-forest-ripple
                d={`M${section.x - width} ${y}q${width} 4 ${width * 2} 0`}
                strokeWidth={1 + index * 0.09}
                opacity=".28"
              />
            );
          })}
        </g>
      </g>
    </>
  );
}
