/** 경로: src/shared/components/date-time-input.tsx. 역할: 일정 날짜도 공통 달력으로 선택하고 시간 입력과 조합한다. 입력: 한국 로컬 YYYY-MM-DDTHH:mm. 출력: 같은 형식의 초안. 시간대 변환은 업무 저장 규칙에서 한 번만 처리한다. */
"use client";
import { DateInput } from "./date-input";
import { Input } from "./ui/input";
export function DateTimeInput({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const [date = "", time = ""] = value.split("T");
  return (
    <div className="date-time-input">
      <DateInput
        label={label}
        value={date}
        required={required}
        onChange={(next) => onChange(`${next}T${time || "09:00"}`)}
      />
      <label className="erp-field">
        <span className="sr-only">{label} 시간</span>
        <Input
          aria-label={`${label} 시간`}
          placeholder={`${label} 시간`}
          type="time"
          required={required}
          value={time}
          onChange={(event) => onChange(`${date}T${event.target.value}`)}
        />
      </label>
    </div>
  );
}
