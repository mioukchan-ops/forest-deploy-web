import { common } from "@/constants/strings/common-strings";

export function inputHint(label: string, example?: string, required = false) {
  const name = required ? `${label} *` : label;
  return example && example !== label ? `${name} · ${example}` : name;
}
export function fieldRules({ minLength, maxLength, title }: {
  minLength?: number; maxLength?: number; title?: string;
}) {
  return [minLength ? `${minLength}자 이상` : "", maxLength ? `${maxLength}자 이하` : "", title || ""]
    .filter(Boolean).join(" · ") || undefined;
}
export function inputTooltip(
  label: string,
  example?: string,
  required = false,
) {
  return [inputHint(label, example), required ? common.requiredInput : ""]
    .filter(Boolean)
    .join(" · ");
}
