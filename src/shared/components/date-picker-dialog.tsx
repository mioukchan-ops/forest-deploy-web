/** 경로: src/shared/components/date-picker-dialog.tsx. 역할: 에듀와 같은 한국어 월/연도·키보드 달력을 공통 모니터 팝업에 연결한다. 입력: 날짜·범위·선택. 출력: 선택한 YYYY-MM-DD. 월만 넘기거나 ESC로 닫으면 업무 값은 바뀌지 않는다. */
"use client";
import { Button } from "@/shared/components/ui/button";
import { useState, type RefObject } from "react";
import { DayPicker, DayButton, type DayButtonProps } from "@daypicker/react";
import { ko } from "@daypicker/react/locale";
import "@daypicker/react/style.css";
import { Modal } from "./modal";
import {
  formatCalendarDate,
  koreanDate,
  parseCalendarDate,
} from "../../../packages/common-core/src/calendar";
import { searchStrings as text } from "@/constants/strings/search-strings";
import {
  calendarHolidayName,
  calendarDayTone,
  calendarYearVerified,
} from "@/shared/domain/calendar-holidays";
/** 라이브러리의 초점·키보드·선택 처리를 보존하며 스케줄과 동일한 휴일 이름을 붙인다. */
function HolidayDayButton(props: DayButtonProps) {
  const date = formatCalendarDate(props.day.date);
  const holiday = calendarHolidayName(date);
  return (
    <DayButton
      {...props}
      data-day-tone={calendarDayTone(date)}
      title={holiday || undefined}
    >
      <span>{props.children}</span>
      {holiday && <small className="date-picker-holiday">{holiday}</small>}
    </DayButton>
  );
}
export function DatePickerDialog({
  anchor,
  id,
  label,
  value,
  min,
  max,
  allowClear,
  onSelect,
  onClose,
}: {
  anchor: RefObject<HTMLElement | null>;
  id: string;
  label: string;
  value: string;
  min?: string;
  max?: string;
  allowClear: boolean;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const selected = parseCalendarDate(value);
  const today = parseCalendarDate(koreanDate())!;
  const minimum = parseCalendarDate(min ?? ""),
    maximum = parseCalendarDate(max ?? "");
  const [month, setMonth] = useState(selected ?? today);
  const fullDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "full" });
  const monthTitle = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
  });
  return (
    <Modal
      id={id}
      anchor={anchor}
      small
      title={`${label} ${text.calendar}`}
      onClose={onClose}
      initialFocusSelector='.rdp-day_button[tabindex="0"]'
    >
      <div className="date-picker-dialog">
        <DayPicker
          components={{ DayButton: HolidayDayButton }}
          weekStartsOn={0}
          mode="single"
          required
          selected={selected}
          onSelect={(date) => onSelect(formatCalendarDate(date))}
          month={month}
          onMonthChange={setMonth}
          today={today}
          locale={ko}
          captionLayout="dropdown"
          navLayout="around"
          startMonth={
            minimum ??
            new Date(Math.min(1900, selected?.getFullYear() ?? 1900), 0, 1)
          }
          endMonth={
            maximum ??
            new Date(
              Math.max(today.getFullYear() + 20, selected?.getFullYear() ?? 0),
              11,
              1,
            )
          }
          fixedWeeks
          showOutsideDays
          disabled={[
            ...(minimum ? [{ before: minimum }] : []),
            ...(maximum ? [{ after: maximum }] : []),
          ]}
          labels={{
            labelPrevious: () => text.previousMonth,
            labelNext: () => text.nextMonth,
            labelMonthDropdown: () => text.month,
            labelYearDropdown: () => text.year,
            labelGrid: (date) => `${monthTitle.format(date)} ${text.calendar}`,
            labelDayButton: (date, modifiers) =>
              `${fullDate.format(date)}${calendarHolidayName(formatCalendarDate(date)) ? `, ${calendarHolidayName(formatCalendarDate(date))}` : ""}${modifiers.today ? `, ${text.today}` : ""}${modifiers.selected ? `, ${text.selected}` : ""}`,
          }}
        />
        {!calendarYearVerified(formatCalendarDate(month)) && (
          <p className="erp-help">{text.holidaysUnverified}</p>
        )}
        <div className="date-picker-actions">
          {allowClear && (
            <Button
              type="button"
              className="button secondary"
              onClick={() => onSelect("")}
            >
              {text.clearDate}
            </Button>
          )}
          <Button
            type="button"
            className="button primary"
            disabled={Boolean(
              (minimum && today < minimum) || (maximum && today > maximum),
            )}
            onClick={() => onSelect(koreanDate())}
          >
            {text.today}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
