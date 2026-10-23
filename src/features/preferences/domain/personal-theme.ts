/**
 * @file vastForest-erp/src/features/preferences/domain/personal-theme.ts
 * 역할: 개인 팔레트·화면 모드·직접 선택한 색상을 공통 표시 계약으로 정규화한다.
 * 입력: 본인 설정 JSON. 출력: 검증된 색상과 CSS 변수.
 * 실패·수정 주의: CSS 코드 대신 여섯 자리 색상 값만 받으며 기본 색상 원본은 디자인 토큰에 둔다.
 */
/** 화면의 밝기 선택이다. 팔레트 종류와 별개로 저장한다. */
export type ColorMode = "light" | "dark";
/** 사용자가 직접 선택할 수 있는 색상 역할이다. */
export type ThemeColor = "accent" | "buttonText" | "background" | "sidebar" | "text";
/** 한 모드의 직접 선택값이며 없는 값은 기본 팔레트를 사용한다. */
export type CustomPalette = Partial<Record<ThemeColor, string>>;
/** 라이트와 다크의 직접 선택값을 독립적으로 보관한다. */
export type CustomColors = Partial<Record<ColorMode, CustomPalette>>;
/** 편집기와 헤더가 공유하는 개인 설정이다. */
export type PersonalPreferences = {
  /** 기본 팔레트 이름이다. */ theme: string;
  /** 현재 밝기다. */ color_mode: ColorMode;
  /** 밝기별 사용자 색상이다. */ custom_colors: CustomColors;
};
/** 저장소의 임의 속성이 스타일로 전달되지 않도록 허용 목록을 사용한다. */
export function readCustomColors(value: unknown): CustomColors {
  /** 검증을 통과한 모드별 결과다. */
  const result: CustomColors = {};
  if (!value || typeof value !== "object") return result;
  for (const mode of ["light", "dark"] as const) {
    /** 해당 모드의 원본 색상이다. */
    const palette = (value as Record<string, unknown>)[mode];
    if (!palette || typeof palette !== "object") continue;
    for (const key of ["accent", "buttonText", "background", "sidebar", "text"] as const) {
      /** 색상 역할 하나의 값이다. */
      const color = (palette as Record<string, unknown>)[key];
      if (typeof color === "string" && /^#[\da-f]{6}$/i.test(color))
        (result[mode] ??= {})[key] = color.toLowerCase();
    }
  }
  return result;
}
/** 선택한 바탕 위에서 더 잘 읽히는 밝은/어두운 글자 토큰을 고른다. */
function readableText(color: string) {
  /** sRGB를 선형 밝기로 바꾼 세 채널이다. */
  const channels = [1, 3, 5].map((offset) => {
    /** 채널 하나를 0~1 값으로 읽는다. */
    const value = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  /** 표준 상대 밝기 가중치로 글자 대비를 비교한다. */
  const luminance =
    channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
  return luminance > 0.179
    ? "var(--custom-dark-text)"
    : "var(--custom-light-text)";
}
/** 화면과 미리보기가 같은 색상 변환을 사용한다. */
export function personalThemeStyle(
  preferences: PersonalPreferences,
): Record<string, string> {
  /** 현재 모드의 사용자 색상만 덮어쓴다. */
  const colors = preferences.custom_colors[preferences.color_mode] ?? {};
  /** 기본 팔레트의 나머지 토큰은 CSS가 제공한다. */
  const style: Record<string, string> = {};
  // 임의의 밝은 버튼 색상을 골라도 링크·아이콘 글자는 바탕 위에서 읽히게 한다.
  if (colors.accent || colors.background)
    style["--color-accent-readable"] = "var(--color-text)";
  if (colors.background) {
    style["--color-page-background"] = colors.background;
    style["--color-panel-background"] = colors.background;
    style["--color-card-background"] = colors.background;
    style["--color-text"] = readableText(colors.background);
    style["--color-text-muted"] = readableText(colors.background);
    style["--color-border"] =
      `color-mix(in srgb, ${readableText(colors.background)} 25%, ${colors.background})`;
  }
  if (colors.text) {
    style["--color-text"] = colors.text;
    style["--color-text-muted"] = `color-mix(in srgb, ${colors.text} 82%, var(--color-card-background))`;
  }
  if (colors.buttonText) style["--color-button-text"] = colors.buttonText;
  if (colors.accent) {
    style["--color-accent"] = colors.accent;
    style["--color-accent-hover"] =
      `color-mix(in srgb, ${colors.accent} 85%, ${readableText(colors.accent)})`;
    style["--color-on-accent"] = readableText(colors.accent);
    style["--color-accent-soft"] =
      `color-mix(in srgb, ${colors.accent} 12%, var(--color-card-background))`;
    style["--color-focus"] = colors.accent;
  }
  if (colors.sidebar) {
    style["--custom-panel-background"] = colors.sidebar;
    style["--custom-panel-text"] = readableText(colors.sidebar);
  }
  return style;
}
