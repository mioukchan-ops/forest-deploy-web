"use client";

import { useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui/button";
import { Modal } from "./modal";
import { koreanDate } from "../../../packages/common-core/src/calendar";

export function MonthPickerDialog({ anchor, id, label, value, max, allowClear, onSelect, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  id: string;
  label: string;
  value: string;
  max?: string;
  allowClear: boolean;
  onSelect: (month: string) => void;
  onClose: () => void;
}) {
  const today = koreanDate().slice(0, 7);
  const maximum = max ?? today;
  const [year, setYear] = useState(() => Number((/^\d{4}-\d{2}$/.test(value) ? value : maximum).slice(0, 4)));
  const firstYear = 1900;
  const lastYear = Number(maximum.slice(0, 4));
  return <Modal id={id} anchor={anchor} small title={`${label} 선택`} onClose={onClose} initialFocusSelector=".dong-month-grid [aria-pressed='true'], .dong-month-grid button:not(:disabled)">
    <div className="date-picker-dialog dong-month-picker">
      <div className="dong-month-picker-header">
        <button type="button" className="icon-button" aria-label="이전 연도" disabled={year <= firstYear} onClick={() => setYear(year - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <select aria-label="연도 선택" value={year} onChange={(event) => setYear(Number(event.target.value))}>
          {Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index).map((item) => <option key={item} value={item}>{item}년</option>)}
        </select>
        <button type="button" className="icon-button" aria-label="다음 연도" disabled={year >= lastYear} onClick={() => setYear(year + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <div className="dong-month-grid" role="group" aria-label={`${year}년 월 선택`}>
        {Array.from({ length: 12 }, (_, index) => {
          const month = `${year}-${String(index + 1).padStart(2, "0")}`;
          return <button key={month} type="button" aria-label={`${year}년 ${index + 1}월`} aria-pressed={value === month} data-current={today === month || undefined} disabled={month > maximum} onClick={() => onSelect(month)}>{index + 1}월</button>;
        })}
      </div>
      <div className="date-picker-actions">
        {allowClear && <Button onClick={() => onSelect("")}>월 지우기</Button>}
        <Button variant="primary" disabled={today > maximum} onClick={() => onSelect(today)}>이번 달</Button>
      </div>
    </div>
  </Modal>;
}
