/** 경로: packages/common-core/src/calendar.ts. 역할: 한국 업무 날짜·기간의 순수 계산. 입력: 날짜/기준 시각. 출력: 검증한 날짜와 양 끝을 포함한 기간. 기기 시간대·윤년·연말을 보존하며 UI·DB에 의존하지 않는다. Edu Forest calendar-date/date-range-presets 규칙을 ERP 독립 원본으로 재사용한다. */
export function formatCalendarDate(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function parseCalendarDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return undefined;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return formatCalendarDate(date) === value ? date : undefined;
}
export function koreanDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)!.value)
    .join("-");
}
export type DateRange = { from: string; to: string };
export type DatePreset =
  | "today"
  | "week"
  | "lastWeek"
  | "month"
  | "lastMonth"
  | "lastYear"
  | "year";
export const datePresets: readonly DatePreset[] = [
  "today",
  "week",
  "lastWeek",
  "month",
  "lastMonth",
  "lastYear",
  "year",
];
/** 주는 월~일, 월/연도는 전체 달력 기간이다. 과거 기록만 조회하는 화면은 to를 오늘로 제한한다. */
export function dateRangePreset(
  preset: DatePreset,
  now = new Date(),
): DateRange {
  const today = koreanDate(now);
  if (preset === "today") return { from: today, to: today };
  const day = new Date(`${today}T00:00:00Z`);
  const year = day.getUTCFullYear(),
    month = day.getUTCMonth();
  const date = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  if (preset === "week" || preset === "lastWeek") {
    const monday =
      day.getUTCDate() -
      ((day.getUTCDay() + 6) % 7) -
      (preset === "lastWeek" ? 7 : 0);
    return {
      from: date(year, month, monday),
      to: date(year, month, monday + 6),
    };
  }
  if (preset === "month" || preset === "lastMonth") {
    const selected = month - (preset === "lastMonth" ? 1 : 0);
    return { from: date(year, selected, 1), to: date(year, selected + 1, 0) };
  }
  const selected = year - (preset === "lastYear" ? 1 : 0);
  return { from: date(selected, 0, 1), to: date(selected, 11, 31) };
}
