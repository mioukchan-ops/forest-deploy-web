import { knownThemePreset } from "./theme-presets";
import { readCustomColors, type ColorMode, type CustomColors } from "./personal-theme";

export type ThemeChoice = {
  theme: string;
  mode: ColorMode;
  auto_enabled: boolean;
  manual_until: string | null;
  custom_colors: CustomColors;
};

const kstHour = (time: Date) => Number(new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul", hour: "2-digit", hourCycle: "h23",
}).format(time));

function scheduledMode(time: Date): ColorMode {
  const hour = kstHour(time);
  return hour >= 9 && hour < 18 ? "light" : "dark";
}

export function effectiveMode(choice: ThemeChoice, time = new Date()): ColorMode {
  if (!choice.auto_enabled || (choice.manual_until && Date.parse(choice.manual_until) > time.getTime())) return choice.mode;
  return scheduledMode(time);
}

export function nextScheduleBoundary(time = new Date()): string {
  const kst = new Date(time.getTime() + 9 * 60 * 60 * 1000);
  const kstDayStart = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - 9 * 60 * 60 * 1000;
  const hour = kstHour(time);
  return new Date(kstDayStart + (hour < 9 ? 9 : hour < 18 ? 18 : 33) * 60 * 60 * 1000).toISOString();
}

export function readThemeChoice(value: unknown): ThemeChoice | undefined {
  if (!value || typeof value !== "object") return undefined;
  const input = value as Record<string, unknown>;
  if (!knownThemePreset(input.theme) || !["light", "dark", "auto"].includes(String(input.mode))) return undefined;
  const legacyAuto = input.mode === "auto";
  return {
    theme: input.theme as string,
    mode: legacyAuto ? scheduledMode(new Date()) : input.mode as ColorMode,
    auto_enabled: legacyAuto || input.auto_enabled === true,
    manual_until: typeof input.manual_until === "string" && Number.isFinite(Date.parse(input.manual_until)) ? input.manual_until : null,
    custom_colors: readCustomColors(input.custom_colors),
  };
}
