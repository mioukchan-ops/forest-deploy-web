/**
 * @file vastForest-erp/src/features/website/components/forest-moon.tsx
 * 역할: 다크 모드의 보름달과 은은한 표면 무늬를 표시한다.
 * 입력: 장면별 SVG 식별자. 출력: 산 위 하늘의 둥근 달.
 * 실패·수정 주의: 표시 모드는 중앙 테마 토큰, 빛의 재생은 공통 숲 시계에서 관리한다.
 */
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";
/** 초승달 마스크 없이 원 전체를 그려 보름달을 유지한다. */
export function ForestMoon({
  prefix,
}: {
  /** 그라데이션 식별자를 장면마다 구분한다. */ prefix: string;
}) {
  return (
    <g className="forest-moon-body" aria-hidden="true">
      <defs>
        <radialGradient id={`${prefix}-moon`} cx=".35" cy=".3" r=".8">
          <stop stopColor="var(--forest-moon-light)" />
          <stop offset="1" stopColor="var(--forest-moon-shade)" />
        </radialGradient>
      </defs>
      <circle
        cx={settings.lightX}
        cy={settings.lightY}
        r="25"
        fill={`url(#${prefix}-moon)`}
      />
      <g
        transform={`translate(${settings.lightX} ${settings.lightY})`}
        fill="var(--forest-moon-detail)"
        opacity=".14"
      >
        <ellipse cx="-9" cy="-8" rx="7" ry="5" />
        <circle cx="7" cy="11" r="5" />
        <circle cx="13" cy="-5" r="3" />
        <ellipse cx="-10" cy="13" rx="3" ry="2" />
      </g>
    </g>
  );
}
