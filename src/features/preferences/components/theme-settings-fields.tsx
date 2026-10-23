/**
 * @file vastForest-erp/src/features/preferences/components/theme-settings-fields.tsx
 * 역할: 개인/홈페이지 편집기에서 밝기·9종 팔레트·직접 선택·미리보기를 공통 표시한다.
 * 입력: 독립 편집값과 변경 콜백. 출력: 반응형 설정 필드.
 * 실패·수정 주의: 저장은 호출자의 기존 확인/충돌 처리에 맡기며 실제 화면 테마는 바꾸지 않는다.
 */
"use client";
import { SwitchField } from "@/shared/components/switch-field";
import { ui } from "@/constants/strings/application-strings";
import { themeSettingsStrings as text } from "@/constants/strings/theme-settings-strings";
import { themePresets, legacyThemePresets } from "../domain/theme-presets";
import type {
  CustomColors,
  PersonalPreferences,
} from "../domain/personal-theme";
import { CustomPaletteEditor } from "./custom-palette-editor";
/** 같은 필드를 쓰되 저장 대상·알림·공개 여부는 섞지 않는다. */
export function ThemeSettingsFields({
  preferences,
  darkMode,
  automatic,
  disabled,
  modeHelp,
  onDark,
  onAutomatic,
  onTheme,
  onColors,
  scope = "personal",
}: {
  /** 실제 미리보기 밝기로 해석한 초안이다. */ preferences: PersonalPreferences;
  /** 저장 범위에 맞는 직접 색상·미리보기 문구를 고른다. */ scope?:
    | "personal"
    | "homepage";
  /** 현재 화면에 표시할 밝기다. */ darkMode: boolean;
  /** 시간 예약 여부는 현재 밝기와 별도로 선택한다. */ automatic: boolean;
  /** 저장 중 입력을 잠근다. */ disabled: boolean;
  /** 제품 저장 범위에 맞는 자동 규칙이다. */ modeHelp: string;
  onDark: (checked: boolean) => void;
  onAutomatic: (checked: boolean) => void;
  /** 팔레트를 선택하면 직접 색상은 호출자가 초기화한다. */ onTheme: (
    theme: string,
  ) => void;
  /** 밝기별 색상 모두를 보존한 변경값이다. */ onColors: (
    colors: CustomColors,
  ) => void;
}) {
  /** 신규/기존 팔레트가 같은 키보드와 선택 표시를 공유한다. */
  function presets(
    items: ReadonlyArray<{
      /** 저장할 팔레트 식별자다. */ id: string;
      /** 중앙에서 관리하는 표시 이름이다. */ name: string;
    }>,
  ) {
    return (
      <div className="theme-preset-grid">
        {items.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="theme-preset"
            data-theme={preset.id}
            data-color-mode={preferences.color_mode}
            aria-pressed={preferences.theme === preset.id}
            onClick={() => onTheme(preset.id)}
          >
            <span className="theme-preset-swatches" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>{preset.name}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <fieldset className="theme-settings-fields" disabled={disabled}>
      <legend>{ui.colorMode}</legend>
      <SwitchField
        className="setting-row"
        label={text.darkMode}
        checked={darkMode}
        disabled={disabled}
        onChange={onDark}
      />
      <SwitchField
        className="setting-row"
        label={text.automaticMode}
        checked={automatic}
        disabled={disabled}
        onChange={onAutomatic}
      />
      <p className="muted">{modeHelp}</p>
      <h3>{ui.theme}</h3>
      {presets(themePresets)}
      <details className="theme-legacy-options">
        <summary>{text.legacy}</summary>
        {presets(legacyThemePresets)}
      </details>
      <CustomPaletteEditor
        scope={scope}
        preferences={preferences}
        disabled={disabled}
        onChange={onColors}
      />
    </fieldset>
  );
}
