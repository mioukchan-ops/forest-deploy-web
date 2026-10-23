/**
 * @file vastForest-erp/src/features/preferences/domain/theme-presets.ts
 * 역할: 회사 홈페이지·개인설정이 같은 9종 신규 팔레트와 기존 선택을 사용한다.
 * 입력: 없음. 출력: 안정적인 자체 ID·중앙 표시 이름.
 * 실패·수정 주의: 2026-09-23 에듀의 9종 구성을 선별 이식했다. 이후 독립 관리하며 색상은 CSS에만 둔다.
 */
import { themeSettingsStrings as text } from "@/constants/strings/theme-settings-strings";
import { ui } from "@/constants/strings/application-strings";
/** 기존 forest/lavender 저장값의 색이 갑자기 변하지 않도록 새 ID를 사용한다. */
export const themePresets = [
  { id: "palette-sky", name: text.sky },
  { id: "palette-royal", name: text.royal },
  { id: "palette-lavender", name: text.lavender },
  { id: "palette-midnight", name: text.midnight },
  { id: "palette-forest", name: text.forest },
  { id: "palette-sage", name: text.sage },
  { id: "palette-deep", name: text.deep },
  { id: "palette-grass", name: text.grass },
  { id: "palette-vivid", name: text.vivid },
] as const;
/** 기존 DB 설정과 복귀 선택을 보존하는 별도 접힌 목록이다. */
export const legacyThemePresets = [
  { id: "sky-blue", name: ui.sky },
  { id: "forest", name: ui.forest },
  { id: "lavender", name: ui.lavender },
  { id: "midnight", name: ui.midnight },
  { id: "vintage-grape", name: ui.vintageGrape },
  { id: "dark-cyan", name: ui.darkCyan },
] as const;
/** 임의 CSS 선택값은 받지 않고 등록된 식별자만 적용한다. */
export function knownThemePreset(value: unknown): value is string {
  return [...themePresets, ...legacyThemePresets].some(
    (preset) => preset.id === value,
  );
}
