/** 경로: src/shared/components/date-input.tsx. 역할: 직접 입력과 모니터 내부 달력을 같은 필드로 제공한다. 입력: 업무 날짜·범위. 출력: 변경 문자열/HTML 유효성. 실패해도 입력을 유지하며 달력은 열 때만 내려받는다. */
"use client";
import dynamic from "next/dynamic";
import { useContext, useEffect, useId, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { parseCalendarDate } from "../../../packages/common-core/src/calendar";
import { searchStrings as text } from "@/constants/strings/search-strings";
import { searchMessages } from "@/constants/messages/search-messages";
import { inputHint, inputTooltip } from "@/shared/domain/input-hint";
import { common } from "@/constants/strings/common-strings";
import { FormattedInput } from "./formatted-input";
import { EntryFieldContext } from "./ui/input";
const DatePickerDialog = dynamic(
  () =>
    import("./date-picker-dialog").then((module) => module.DatePickerDialog),
  { ssr: false },
);
export function DateInput({
  label,
  value,
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  name,
  fieldLabel = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  name?: string;
  fieldLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const nativeEntry = useContext(EntryFieldContext) && fieldLabel;
  const Container = nativeEntry ? "fieldset" : "div";
  const searchLabel = label;
  const searchHint = `${searchLabel} · ${text.placeholder}`;
  const entryHint = inputHint(label, text.placeholder, required);
  useEffect(() => {
    input.current?.setCustomValidity(
      !value
        ? ""
        : !parseCalendarDate(value)
          ? searchMessages.invalidDate
          : min && parseCalendarDate(min) && value < min
            ? searchMessages.beforeMinimum
            : max && parseCalendarDate(max) && value > max
              ? searchMessages.afterMaximum
              : "",
    );
  }, [value, min, max]);
  return (
    <Container
      className={`erp-field search-date-field${nativeEntry ? " editor-native-field editor-native-date-field" : fieldLabel ? " field-frame" : ""}`}
      data-input-hint={fieldLabel ? entryHint : searchHint}
    >
      {nativeEntry ? <legend aria-hidden="true">{label}{required ? " *" : ""}</legend> : <label htmlFor={id} className={fieldLabel ? "field-label" : "sr-only"}>{label}</label>}
      <div
        className="date-input hinted-input"
        data-initial-hint={(!fieldLabel && !!value && !edited) || undefined}
        ref={anchor}
      >
        <FormattedInput
          id={id}
          aria-label={nativeEntry ? label : undefined}
          ref={input}
          name={name}
          type="text"
          inputFormat="date"
          size={1}
          value={value}
          placeholder={nativeEntry ? "" : fieldLabel ? entryHint : searchHint}
          data-ui-tooltip
          data-tooltip-label={fieldLabel ? inputTooltip(label, text.placeholder, required) : `${searchHint}${required ? ` · ${common.requiredInput}` : ""}`}
          autoComplete="off"
          maxLength={10}
          required={required}
          disabled={disabled}
          onChange={(event) => {
            setEdited(true);
            onChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.altKey && event.key === "ArrowDown" && !disabled) {
              event.preventDefault();
              setOpen(true);
            }
          }}
        />
        {!fieldLabel && !!value && !edited && (
          <span className="initial-input-hint" aria-hidden="true">
            {searchLabel}
          </span>
        )}
        <button
          type="button"
          className="icon-button date-input-trigger"
          aria-label={`${label} ${text.openCalendar}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? `${id}-calendar` : undefined}
          disabled={disabled}
          data-ui-tooltip
          onClick={() => {
            if (!input.current?.matches(":disabled")) setOpen(true);
          }}
        >
          <CalendarDays size={18} aria-hidden="true" />
        </button>
      </div>
      {open && !disabled && (
        <DatePickerDialog
          anchor={anchor}
          id={`${id}-calendar`}
          label={label}
          value={value}
          min={min}
          max={max}
          allowClear={!required}
          onSelect={(next) => {
            setEdited(true);
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </Container>
  );
}
