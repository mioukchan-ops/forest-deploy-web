/**
 * @file vastForest-erp/src/features/website/components/forest-rain.tsx
 * 역할: 새싹 위의 비구름과 그 아랫면에서 뿌리까지 떨어지는 빗방울을 표시한다.
 * 입력: 장면별 SVG 식별자. 출력: 공통 재생 훅에서 제어하는 비구름·빗방울·물결.
 * 실패·수정 주의: 구름 모양은 ForestClouds의 정의를 공유한다. 기본 완성 화면에서는 비를 숨긴다.
 */
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";

/** 비가 허공에서 시작되지 않도록 구름과 빗방울의 위치를 같은 설정으로 맞춘다. */
export function ForestRain({
  prefix,
}: {
  /** 같은 장면의 구름 모양을 참조하는 식별자다. */ prefix: string;
}) {
  return (
    <g aria-hidden="true">
      <g
        transform={`translate(${settings.originX} ${settings.rainCloudY}) scale(.9 .7)`}
      >
        <g data-forest-rain-cloud className="forest-rain-cloud">
          <use
            href={`#${prefix}-cloud-shape`}
            fill="var(--forest-rain-cloud)"
          />
          <use
            href={`#${prefix}-cloud-shape`}
            transform="translate(-8 -5) scale(.92 .75)"
            fill="var(--forest-rain-cloud-light)"
          />
        </g>
      </g>
      <g
        data-forest-rain
        className="forest-animation-rain"
        stroke="var(--forest-rain)"
        strokeWidth="2"
        strokeLinecap="round"
      >
        {Array.from({ length: settings.rainDropCount }, (_, index) => (
          <path
            key={index}
            data-rain-drop
            d={`M${settings.originX - 75 + ((index * 43) % 160)} ${settings.rainStartY}l-5 20`}
          />
        ))}
        <ellipse
          cx={settings.originX}
          cy={settings.originY + 2}
          rx="55"
          ry="8"
          fill="none"
          opacity=".35"
        />
        <ellipse
          cx={settings.originX}
          cy={settings.originY + 2}
          rx="87"
          ry="14"
          fill="none"
          opacity=".15"
        />
      </g>
    </g>
  );
}
