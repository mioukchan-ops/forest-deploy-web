/**
 * @file vastForest-erp/src/features/website/components/forest-animation-scene.tsx
 * 역할: 비와 햇빛을 받은 나무가 산·강·바위와 함께 숲이 되고 회사 이름이 다가오는 장면을 표시한다.
 * 입력: 외부 재생 훅의 참조·상태. 출력: HTML 문구와 재사용 SVG 숲.
 * 실패·수정 주의: 메인과 미리보기는 같은 장면을 공유한다. SVG 원본과 실제 회사 로고는 별개다.
 */
"use client";
import { Paragraph } from "@/shared/components/paragraph";
import { useId, type CSSProperties, type RefObject } from "react";
import { forestAnimationStrings as text } from "@/constants/strings/forest-animation-strings";
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";
import { forestTrees } from "../domain/forest-scene";
import { ForestTreeShapes } from "./forest-tree-shapes";
import { ForestMountainBackground } from "./forest-mountain-background";
import { ForestClouds } from "./forest-clouds";
import { ForestStars } from "./forest-stars";
import { ForestMoon } from "./forest-moon";
import { ForestRain } from "./forest-rain";
import { ForestRiver } from "./forest-river";
import { ForestRocks } from "./forest-rocks";

/** 문구와 벡터 원본은 표시만 맡고 재생 시계는 독립 훅에서 관리한다. */
export function ForestAnimationScene({
  sceneRef,
  playback,
  hidden = false,
  denseNightSky = false,
  balloonTooltip = false,
}: {
  /** 비·나무·글씨를 같은 재생 묶음으로 제어할 컨테이너다. */ sceneRef: RefObject<HTMLDivElement | null>;
  /** 재생 없이도 완성된 회사 소개가 보이도록 기본 표시를 결정한다. */ playback: string;
  /** 다른 슬라이드에서는 장면과 내부 링크를 함께 숨긴다. */ hidden?: boolean;
  /** 로그인 야경에만 별을 더하고 다른 화면의 원래 별자리는 유지한다. */ denseNightSky?: boolean;
  /** 로그인 장면의 설명을 공통 풍선말로 표시한다. */ balloonTooltip?: boolean;
}) {
  /** 서버와 브라우저가 같은 SVG 정의 이름을 사용한다. */
  const prefix = `forest-${useId().replaceAll(":", "")}`;
  return (
    <div
      ref={sceneRef}
      className="forest-animation"
      data-forest-state={playback}
      hidden={hidden}
    >
      <div className="forest-animation-heading" data-forest-intro>
        <p className="eyebrow">{text.eyebrow}</p>
        <h1>{text.title}</h1>
        <Paragraph className="forest-animation-description">{text.description}</Paragraph>
      </div>
      <div className="forest-animation-wordmark" data-forest-brand>
        <p className="forest-animation-brand">{text.brand}</p>
        <p className="forest-animation-signature">{text.signature}</p>
      </div>
      <div className="forest-animation-landscape">
        <svg
          className="forest-animation-scene"
          viewBox={settings.viewBox}
          role="img"
          aria-labelledby={balloonTooltip ? undefined : `${prefix}-description`}
          aria-label={balloonTooltip ? text.sceneDescription : undefined}
          focusable="false"
        >
          {!balloonTooltip && <title id={`${prefix}-description`}>{text.sceneDescription}</title>}
          <ForestTreeShapes prefix={prefix} />
          <defs>
            <radialGradient id={`${prefix}-ground`}>
              <stop stopColor="var(--forest-ground)" stopOpacity=".55" />
              <stop
                offset="1"
                stopColor="var(--forest-ground)"
                stopOpacity="0"
              />
            </radialGradient>
            <radialGradient id={`${prefix}-sun`}>
              <stop stopColor="var(--forest-sun)" stopOpacity=".7" />
              <stop
                offset=".3"
                stopColor="var(--forest-sun)"
                stopOpacity=".3"
              />
              <stop offset="1" stopColor="var(--forest-sun)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${prefix}-sun-disc`} cx=".35" cy=".3" r=".85">
              <stop stopColor="var(--forest-sun-light)" />
              <stop offset="1" stopColor="var(--forest-sun-disc)" />
            </radialGradient>
            <linearGradient
              id={`${prefix}-sunbeam`}
              x1="0"
              y1="0"
              x2=".8"
              y2="1"
            >
              <stop stopColor="var(--forest-sun)" stopOpacity=".35" />
              <stop offset="1" stopColor="var(--forest-sun)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${prefix}-mist`} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--forest-sky)" stopOpacity="0" />
              <stop
                offset="1"
                stopColor="var(--forest-sky)"
                stopOpacity=".52"
              />
            </linearGradient>
          </defs>
          <ForestStars dense={denseNightSky} />
          <ForestMountainBackground prefix={prefix} />
          <g className="forest-celestial-position">
            <ForestClouds prefix={prefix} />
            <g data-forest-light className="forest-animation-light">
              <ellipse
                className="forest-light-glow"
                cx={settings.lightX}
                cy={settings.lightY}
                rx="190"
                ry="140"
                fill={`url(#${prefix}-sun)`}
              />
              <circle
                className="forest-sun-body"
                cx={settings.lightX}
                cy={settings.lightY}
                r="20"
                fill={`url(#${prefix}-sun-disc)`}
              />
              <ForestMoon prefix={prefix} />
              <path
                className="forest-light-beams"
                d="M275 113 702 475 854 475 315 147ZM304 121 897 423 1050 423 331 117ZM278 133 435 506 517 506 303 148Z"
                fill={`url(#${prefix}-sunbeam)`}
              />
            </g>
          </g>
          <ellipse
            cx="600"
            cy="430"
            rx="580"
            ry="83"
            fill={`url(#${prefix}-ground)`}
          />
          <g
            data-forest-seed
            className="forest-animation-seed"
            transform={`translate(${settings.originX} ${settings.originY})`}
          >
            <ellipse
              cx="0"
              cy="0"
              rx="20"
              ry="4"
              fill="var(--forest-shadow)"
              opacity=".14"
            />
            <path
              d="M0 0Q-3-17 1-36"
              fill="none"
              stroke="var(--forest-leaf-mid)"
              strokeWidth="3"
            />
            <path
              d="M0-19Q-26-14-22-35 0-37 0-19ZM0-28Q21-49 24-29 17-19 0-28Z"
              fill="var(--forest-leaf-mid)"
            />
          </g>
          <ForestRiver prefix={prefix} />
          {forestTrees.map((tree) => (
            <g
              key={tree.id}
              transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}
              opacity={tree.opacity}
              className={`forest-tree-tone-${tree.tone}`}
              style={
                {
                  "--tree-canopy": `url(#${prefix}-leaves-${tree.tone})`,
                } as CSSProperties
              }
            >
              <g
                data-forest-tree={tree.id}
                data-forest-delay={tree.delay}
                style={{ transformOrigin: "0 0" }}
              >
                <ellipse
                  cx="8"
                  cy="0"
                  rx="27"
                  ry="4"
                  fill="var(--forest-shadow)"
                  opacity=".18"
                />
                <use href={`#${prefix}-${tree.kind}`} />
              </g>
            </g>
          ))}
          <ForestRocks prefix={prefix} />
          <ForestRain prefix={prefix} />
          <path
            d="M0 449Q270 419 550 448T1200 440V520H0Z"
            fill={`url(#${prefix}-mist)`}
            pointerEvents="none"
          />
        </svg>
        {balloonTooltip && <span className="ui-tooltip forest-animation-tooltip" data-side="top" role="tooltip" aria-hidden="true">{text.title}</span>}
      </div>
    </div>
  );
}
