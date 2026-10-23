/** 경로: src/shared/domain/calendar-holidays.ts. 역할: 기기 시간대와 무관한 휴일 표시 규칙. 확인하지 않은 연도는 주말만 표시하며 공휴일을 추측하지 않는다. */
import {
  calendarHolidays,
  calendarHolidayYears,
} from "../../constants/strings/calendar-holidays";
/** 음력·대체공휴일 계산을 화면별로 복제하지 않는다. */
export function calendarHolidayName(date: string): string {
  return calendarHolidays[date] ?? "";
}
export function calendarYearVerified(date: string): boolean {
  return calendarHolidayYears.includes(date.slice(0, 4));
}
/** 토요일이 공휴일이면 파랑보다 휴일 빨강을 우선한다. */
export function calendarDayTone(
  date: string,
): "holiday" | "saturday" | "weekday" {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return calendarHolidayName(date) || weekday === 0
    ? "holiday"
    : weekday === 6
      ? "saturday"
      : "weekday";
}
