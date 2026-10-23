/** 경로: src/shared/components/search-dates.tsx. 역할: 기간 달력과 퀵버튼의 변경/선택 규칙을 재사용한다. 입력: 업무 날짜 초안·허용 범위. 출력: 수정한 기간. 전체는 기간을 비우고 즉시 검색하며 나머지는 조건을 변경한다. 기준일은 기간 필터가 아니므로 전체를 제공하지 않는다. */
"use client";
import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/shared/components/ui/button";
import { CalendarDays, CalendarRange } from "lucide-react";
import {
  datePresets,
  dateRangePreset,
  koreanDate,
  type DatePreset,
  type DateRange,
} from "../../../packages/common-core/src/calendar";
import { DateInput } from "./date-input";
import { Input } from "./ui/input";
import { searchStrings as text } from "@/constants/strings/search-strings";
import { common } from "@/constants/strings/common-strings";
const MonthPickerDialog = dynamic(() => import("./month-picker-dialog").then((module) => module.MonthPickerDialog), { ssr: false });
type Props = {
  value: DateRange;
  onChange: (value: DateRange) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
};
export function SearchDates({
  value,
  onChange,
  min,
  max,
  disabled,
  required = false,
}: Props & { required?: boolean }) {
  return (
    <>
      <DateInput
        fieldLabel={false}
        label={text.starts}
        value={value.from}
        onChange={(from) => onChange({ ...value, from })}
        min={min}
        max={value.to && (!max || value.to < max) ? value.to : max}
        disabled={disabled}
        required={required}
      />
      <DateInput
        fieldLabel={false}
        label={text.ends}
        value={value.to}
        onChange={(to) => onChange({ ...value, to })}
        min={value.from && (!min || value.from > min) ? value.from : min}
        max={max}
        disabled={disabled}
        required={required}
      />
    </>
  );
}
export function SearchDatePresets({
  value,
  onChange,
  min,
  max,
  disabled,
  presets = datePresets,
  singleDay = false,
  showAll = true,
}: Props & {
  presets?: readonly DatePreset[];
  singleDay?: boolean;
  /** 목록의 전체 조회는 기본 제공한다. 확인본 작성 등 기간 선택 폼은 제외할 수 있다. */
  showAll?: boolean;
}) {
  const [chosen, setChosen] = useState<{ key: DatePreset; from: string; to: string } | null>(null);
  return (
    <div
      className="search-quick-ranges"
      role="group"
      aria-label={text.quickPeriod}
    >
      {!singleDay && showAll && (
        <Button
          icon={CalendarRange}
          type="button"
          variant={!value.from && !value.to ? "primary" : "secondary"}
          aria-pressed={!value.from && !value.to}
          disabled={disabled}
          data-ui-tooltip
          data-tooltip-label={text.allDates}
          onClick={(event) => {
            const form = event.currentTarget.form;
            setChosen(null);
            // 검색 핸들러가 갱신된 초안을 읽도록 같은 클릭 안에서 먼저 반영한다.
            flushSync(() => onChange({ from: "", to: "" }));
            // 작성 폼의 기간 변경은 저장 동작이 아니다. 검색 폼에서만 즉시 조회한다.
            if (form?.classList.contains("search-panel")) form.requestSubmit();
          }}
        >
          {common.all}
        </Button>
      )}
      {presets.map((preset, index) => {
        const range = dateRangePreset(preset);
        if (max && range.to > max) range.to = max;
        const blocked = Boolean(
          disabled || (min && range.from < min) || (max && range.from > max),
        );
        const sameRange = (candidate: DatePreset) => {
          const dates = dateRangePreset(candidate);
          if (max && dates.to > max) dates.to = max;
          return (singleDay || dates.from === value.from) && dates.to === value.to;
        };
        // 상한일 때문에 기간이 같아지면 사용자가 마지막으로 누른 버튼만 선택한다.
        const chosenKey = chosen?.from === value.from && chosen.to === value.to ? chosen.key : null;
        const selected = sameRange(preset) && (chosenKey ? chosenKey === preset : !presets.slice(0, index).some(sameRange));
        return (
          <Button
            icon={CalendarDays}
            key={preset}
            type="button"
            className={`button ${selected ? "primary" : "secondary"}`}
            aria-pressed={selected}
            disabled={blocked}
            data-ui-tooltip
            data-tooltip-label={
              singleDay ? range.to : `${range.from} ~ ${range.to}`
            }
            onClick={() => {
              if (!blocked) { setChosen({ key: preset, from: range.from, to: range.to }); onChange(range); }
            }}
          >
            {singleDay ? text.quickDays[preset] : text.quickPeriods[preset]}
          </Button>
        );
      })}
    </div>
  );
}
/** 기준일 검색은 선택한 기간의 마지막 날짜를 사용한다. 기존 기간 검색의 시작/종료 계산은 바꾸지 않는다. */
export function SearchDayPresets({
  value,
  onChange,
  min,
  max,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
}) {
  return (
    <SearchDatePresets
      singleDay
      value={{ from: value, to: value }}
      onChange={({ to }) => onChange(to)}
      presets={["today", "lastWeek", "lastMonth", "lastYear"]}
      min={min}
      max={max}
    />
  );
}

export type MonthRange = { from: string; to: string };
function shiftedMonth(offset: number) {
  const [year, month] = koreanDate().slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
}
export function lastMonthSearchRange(): MonthRange {
  const month = shiftedMonth(-1);
  return { from: month, to: month };
}
export function SearchMonthPresets({ value, onChange, disabled = false, max = shiftedMonth(0), showAll = true }: {
  value: MonthRange;
  onChange: (value: MonthRange) => void;
  disabled?: boolean;
  max?: string;
  showAll?: boolean;
}) {
  const presets = [
    { label: "이번달", from: shiftedMonth(0), to: shiftedMonth(0) },
    { label: "지난달", from: shiftedMonth(-1), to: shiftedMonth(-1) },
    { label: "3개월", from: shiftedMonth(-2), to: shiftedMonth(0) },
    { label: "6개월", from: shiftedMonth(-5), to: shiftedMonth(0) },
    { label: "12개월", from: shiftedMonth(-11), to: shiftedMonth(0) },
  ];
  return <div className="search-quick-ranges" role="group" aria-label="월별 빠른 선택">
    {showAll && <Button icon={CalendarRange} type="button" variant={!value.from && !value.to ? "primary" : "secondary"} aria-pressed={!value.from && !value.to} disabled={disabled} onClick={(event) => {
      const form = event.currentTarget.form;
      flushSync(() => onChange({ from: "", to: "" }));
      if (form?.classList.contains("search-panel")) form.requestSubmit();
    }}>{common.all}</Button>}
    {presets.map((preset) => <Button icon={CalendarDays} key={preset.label} type="button" variant={value.from === preset.from && value.to === preset.to ? "primary" : "secondary"} aria-pressed={value.from === preset.from && value.to === preset.to} disabled={disabled || !!max && preset.from > max} onClick={() => onChange({ from: preset.from, to: max && preset.to > max ? max : preset.to })}>{preset.label}</Button>)}
  </div>;
}
export function SearchMonths({ value, onChange, max = shiftedMonth(0) }: { value: MonthRange; onChange: (value: MonthRange) => void; max?: string }) {
  const required = !!value.from || !!value.to;
  return <>
    <SearchMonthField label="시작월" value={value.from} max={max} required={required} onChange={(from) => onChange({ from, to: from && value.to && from > value.to ? from : value.to })} />
    <SearchMonthField label="종료월" value={value.to} max={max} required={required} onChange={(to) => onChange({ from: to && value.from && to < value.from ? to : value.from, to })} />
  </>;
}
function SearchMonthField({ label, value, onChange, max, required }: {
  label: string; value: string; onChange: (month: string) => void; max?: string; required: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    input.current?.setCustomValidity(value && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value < "1900-01" || !!max && value > max) ? "올바른 조회 월을 입력해 주세요." : "");
  }, [value, max]);
  return <div className="erp-field search-date-field search-month-field">
    <label className="sr-only" htmlFor={id}>{label}</label>
    <div className="date-input hinted-input" data-initial-hint={(!!value && !edited) || undefined} ref={anchor}>
      <Input fieldLabel={false} ref={input} id={id} type="text" inputMode="numeric" inputFormat="date" maxLength={7} autoComplete="off" placeholder={`${label} (YYYY-MM)`} value={value} required={required} aria-label={label} aria-haspopup="dialog" onChange={(event) => { setEdited(true); onChange(event.target.value); }} onKeyDown={(event) => { if (event.altKey && event.key === "ArrowDown") { event.preventDefault(); setOpen(true); } }} />
      {!!value && !edited && <span className="initial-input-hint" aria-hidden="true">{label}</span>}
      <button type="button" className="icon-button date-input-trigger" aria-label={`${label} 월 선택 열기`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-months` : undefined} data-ui-tooltip onClick={() => setOpen(true)}><CalendarDays size={18} aria-hidden="true" /></button>
    </div>
    {open && <MonthPickerDialog anchor={anchor} id={`${id}-months`} label={label} value={value} max={max} allowClear={!required} onClose={() => setOpen(false)} onSelect={(month) => { setEdited(true); onChange(month); setOpen(false); }} />}
  </div>;
}
