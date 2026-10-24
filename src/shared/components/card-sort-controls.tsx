import { Button } from "@/shared/components/ui/button";
import { ArrowDown, ArrowDownUp, ArrowUp, ListOrdered } from "lucide-react";

export function CardSortControls({ label, value, options, onChange }: {
  label: string;
  value: readonly string[];
  options: readonly { value: string; label: string }[];
  onChange: (value: string[]) => void;
}) {
  function toggle(field: string) {
    const index = value.findIndex((item) => item === `${field}_asc` || item === `${field}_desc`);
    if (index < 0) onChange([...value, `${field}_asc`]);
    else if (value[index] === `${field}_asc`) onChange(value.map((item, position) => position === index ? `${field}_desc` : item));
    else onChange(value.filter((_, position) => position !== index));
  }
  return <div className="card-sort-area"><div className="record-actions action-strip card-sort-controls" role="group" aria-label={label}>
    {options.map((option) => {
      const priority = value.findIndex((item) => item === `${option.value}_asc` || item === `${option.value}_desc`);
      const direction = priority < 0 ? null : value[priority].endsWith("_asc") ? "asc" : "desc";
      return <Button key={option.value} icon={ListOrdered} variant={direction ? "primary" : "secondary"} aria-label={`${option.label} ${direction === "asc" ? "오름차순" : direction === "desc" ? "내림차순" : "정렬"}`} aria-pressed={!!direction} aria-description={priority >= 0 ? `정렬 ${priority + 1}순위. 다시 누르면 ${direction === "asc" ? "내림차순" : "해제"}` : "누르면 오름차순으로 정렬"} onFocus={(event) => event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })} onClick={() => toggle(option.value)}>{option.label}{direction === "asc" ? <ArrowUp size={14} aria-hidden="true" /> : direction === "desc" ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowDownUp size={14} aria-hidden="true" />}</Button>;
    })}
  </div></div>;
}
