/**
 * @file vastForest-erp/src/features/preferences/components/custom-palette-editor.tsx
 * 역할: 개인·홈페이지 공통 팔레트에 직접 색상 선택과 저장 범위별 미리보기를 더한다.
 * 입력: 미저장 개인 설정과 변경 함수. 출력: 현재 모드의 버튼·배경·사이드바 색상.
 * 실패·수정 주의: 미리보기만 바꾸고 실제 저장·취소는 상위 공통 편집기에 맡긴다.
 */
"use client";
import { Palette } from "lucide-react";
import {
  personalThemeStyle,
  type PersonalPreferences,
  type CustomColors,
} from "@/features/preferences/domain/personal-theme";
import { usePaletteColors } from "@/features/preferences/hooks/use-palette-colors";
import { ui } from "@/constants/strings/application-strings";
import { themeSettingsStrings } from "@/constants/strings/theme-settings-strings";
/** 색상 선택 역할과 중앙 문구의 연결이다. */
const colorFields = [
  { key: "text", label: ui.textColor },
  { key: "buttonText", label: ui.buttonTextColor },
  { key: "accent", label: ui.accentColor },
  { key: "background", label: ui.backgroundColor },
  { key: "sidebar", label: ui.sidebarColor },
] as const;
/** 팔레트를 펼치면 운영체제 색상 선택기를 사용할 수 있다. */
export function CustomPaletteEditor({
  preferences,
  disabled,
  onChange,
  scope = "personal",
}: {
  /** 저장 전 편집 중인 설정이다. */ preferences: PersonalPreferences;
  /** 저장 중 입력 잠금이다. */ disabled: boolean;
  /** 같은 색상 역할을 적용할 실제 화면 범위다. */ scope?:
    "personal" | "homepage";
  /** 모든 모드의 색상 스냅샷을 편집기에 전달한다. */ onChange: (
    colors: CustomColors,
  ) => void;
}) {
  /** 색상 입력의 초기값과 CSS 기준 요소다. */
  const defaults = usePaletteColors(preferences);
  /** 현재 밝기의 사용자 색상이다. */
  const colors = preferences.custom_colors[preferences.color_mode] ?? {};
  return (
    <>
      <div
        ref={defaults.source}
        className="theme-color-source"
        data-theme={preferences.theme}
        data-color-mode={preferences.color_mode}
        style={personalThemeStyle(preferences)}
        aria-hidden="true"
      />
      <details className="custom-palette-editor">
        <summary>
          <Palette size={18} aria-hidden="true" />
          {ui.customPalette}
        </summary>
        <p className="muted">{ui.customPaletteHelp}</p>
        <div className="custom-color-grid">
          {colorFields.map((field) => (
            <label key={field.key} className="custom-color-field">
              <span>
                {scope === "homepage" && field.key === "sidebar"
                  ? themeSettingsStrings.homepagePanelColor
                  : field.label}
              </span>
              {defaults.colors[field.key] && (
                <input
                  type="color"
                  title={
                    scope === "homepage" && field.key === "sidebar"
                      ? themeSettingsStrings.homepagePanelColor
                      : field.label
                  }
                  aria-label={
                    scope === "homepage" && field.key === "sidebar"
                      ? themeSettingsStrings.homepagePanelColor
                      : field.label
                  }
                  value={colors[field.key] ?? defaults.colors[field.key]}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange({
                      ...preferences.custom_colors,
                      [preferences.color_mode]: {
                        ...colors,
                        [field.key]: event.target.value,
                      },
                    })
                  }
                />
              )}
              <small>{colors[field.key] ?? defaults.colors[field.key]}</small>
            </label>
          ))}
        </div>
      </details>
      <section
        className="theme-preview"
        aria-label={ui.themePreview}
        data-theme={preferences.theme}
        data-color-mode={preferences.color_mode}
        data-custom-panel={Boolean(colors.sidebar)}
        style={personalThemeStyle(preferences)}
      >
        <aside className="theme-preview-sidebar">
          <span>{ui.menus}</span>
        </aside>
        <div className="theme-preview-content">
          <strong>{ui.themePreview}</strong>
          <p>
            {scope === "homepage"
              ? themeSettingsStrings.homepagePreview
              : ui.themeDescription}
          </p>
          <span className="button primary">{ui.save}</span>
        </div>
      </section>
    </>
  );
}
