/**
 * @file vastForest-erp/src/features/preferences/hooks/use-palette-colors.ts
 * 역할: 색상 선택기의 초기값을 중앙 CSS 팔레트에서 읽는다.
 * 입력: 미리보기 팔레트와 모드. 출력: 기본 색상과 기준 요소 참조.
 * 실패·수정 주의: 기본 색상을 TypeScript에 중복 작성하지 않는다.
 */
"use client";
import { useEffect, useRef, useState } from "react";
import type { CustomPalette, PersonalPreferences } from "@/features/preferences/domain/personal-theme";
/** 저장된 사용자 색상과 별개로 기본 팔레트의 네 색상을 읽는다. */
export function usePaletteColors(preferences: PersonalPreferences) {
  /** 기본 CSS 토큰이 적용된 숨은 기준 요소다. */
  const source = useRef<HTMLDivElement>(null);
  /** 네이티브 색상 입력에 사용할 기본값이다. */
  const [colors, setColors] = useState<CustomPalette>({});
  useEffect(() => {
    if (!source.current) return;
    /** 브라우저가 계산한 중앙 색상 토큰이다. */
    const style = getComputedStyle(source.current);
    setColors({
      accent: style.getPropertyValue("--color-accent").trim(),
      buttonText: (style.getPropertyValue("--color-button-text") || style.getPropertyValue("--color-on-accent")).trim(),
      background: style.getPropertyValue("--color-page-background").trim(),
      sidebar: style.getPropertyValue("--color-panel-background").trim(),
      text: style.getPropertyValue("--color-text").trim(),
    });
  }, [preferences.theme, preferences.color_mode, preferences.custom_colors]);
  return { source, colors };
}
