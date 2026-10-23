/** 경로: src/shared/components/ui/input.tsx. 역할: shadcn/ui Input을 Forest 토큰에 연결한다. 입력/출력: 표준 input 속성과 ref. 실패·주의: 검증/저장은 호출 폼이 담당하며 출처·MIT 고지는 docs/SHADCN_UI.md를 따른다. */
"use client";
import { createContext, useContext, type ComponentProps } from "react";
import { FormattedInput } from "../formatted-input";
import { groupInputNumber, resolveInputFormat, type InputFormat } from "@/shared/domain/input-format";
import { fieldRules } from "@/shared/domain/input-hint";

export const EntryFieldContext = createContext(false);

export function Input({
  className = "",
  type,
  inputFormat,
  grouping = false,
  maxLength,
  fieldLabel = true,
  ...props
}: ComponentProps<"input"> & { inputFormat?: InputFormat; grouping?: boolean; fieldLabel?: boolean; "data-ui-tooltip"?: boolean; "data-tooltip-label"?: string }) {
  const format = resolveInputFormat({ ...props, type, inputFormat });
  const length = maxLength ?? (props.readOnly || type === "file" || type === "hidden" || type === "checkbox" || type === "radio" ? undefined
    : type === "email" ? 254 : type === "tel" ? 20 : type === "password" ? 128 : type === "search" ? 100 : type === "number" ? undefined : 200);
  const label = fieldLabel && !["file", "hidden", "checkbox", "radio", "range"].includes(type ?? "") ? props["aria-label"] : undefined;
  const entryField = useContext(EntryFieldContext);
  const control = (
    <FormattedInput
      type={type}
      className={className}
      inputFormat={format}
      grouping={grouping}
      maxLength={length}
      inputMode={props.inputMode ?? (format === "decimal" || format === "signed-decimal" ? "decimal" : format === "digits" || format === "integer" ? "numeric" : undefined)}
      {...props}
      placeholder={entryField && label ? "" : props.placeholder}
      data-ui-tooltip={label ? true : props["data-ui-tooltip"]}
      data-tooltip-label={label ? props["data-tooltip-label"] ?? fieldRules({ maxLength: length, minLength: props.minLength, title: props.title }) : props["data-tooltip-label"]}
      value={grouping && props.value !== undefined ? groupInputNumber(String(props.value).replaceAll(",", "")) : props.value}
      defaultValue={grouping && props.defaultValue !== undefined ? groupInputNumber(String(props.defaultValue).replaceAll(",", "")) : props.defaultValue}
    />
  );
  return label ? entryField
    ? <fieldset className="editor-native-field"><legend aria-hidden="true">{label}{props.required ? " *" : ""}</legend>{control}</fieldset>
    : <span className="input-field field-frame"><span className="field-label" aria-hidden="true">{label}</span>{control}</span> : control;
}

export function TextAreaInput({ fieldLabel = true, ...props }: ComponentProps<"textarea"> & { fieldLabel?: boolean; "data-ui-tooltip"?: boolean; "data-tooltip-label"?: string }) {
  const label = fieldLabel ? props["aria-label"] : undefined;
  const entryField = useContext(EntryFieldContext);
  const control = <textarea {...props} placeholder={entryField && label ? "" : props.placeholder} data-ui-tooltip={label ? true : props["data-ui-tooltip"]} data-tooltip-label={label ? props["data-tooltip-label"] ?? fieldRules({ maxLength: props.maxLength, minLength: props.minLength, title: props.title }) : props["data-tooltip-label"]} />;
  return label ? entryField
    ? <fieldset className="editor-native-field"><legend aria-hidden="true">{label}{props.required ? " *" : ""}</legend>{control}</fieldset>
    : <span className="input-field field-frame"><span className="field-label" aria-hidden="true">{label}</span>{control}</span> : control;
}
