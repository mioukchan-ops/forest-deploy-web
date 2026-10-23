/**
 * @file vastForest-erp/src/shared/components/password-field.tsx
 * 역할: 비밀번호 입력과 눈 아이콘의 표시/숨김 동작을 공통 제공한다.
 * 입력: 라벨과 표준 input 속성. 출력: 값을 보존하는 입력과 키보드로 조작 가능한 전환 버튼.
 * 실패·수정 주의: 표시 여부는 현재 컴포넌트에만 보관한다. 버튼은 폼을 제출하지 않으며 비밀번호를 기록하지 않는다.
 */
"use client";
import { useContext, useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ui } from "@/constants/strings/application-strings";
import { inputHint, inputTooltip } from "@/shared/domain/input-hint";
import { EntryFieldContext, Input } from "./ui/input";

/** 입력 검증·자동 완성·변경 콜백은 부모 폼의 표준 속성을 그대로 사용한다. */
type PasswordFieldProps = Omit<ComponentProps<"input">, "type"> & {
  /** 라벨 클릭과 보조 도구를 같은 입력에 연결한다. */ label: string;
  /** 로그인처럼 필수 검증은 유지하고 힌트의 별표만 숨길 때 사용한다. */ showRequiredHint?: boolean;
};

/** 눈 아이콘은 각 입력별로 독립적으로 열고 닫는다. */
export function PasswordField({
  label,
  id,
  showRequiredHint = true,
  ...inputProps
}: PasswordFieldProps) {
  /** 여러 비밀번호 칸이 한 화면에 있어도 식별자가 겹치지 않는다. */
  const generatedId = useId();
  /** 부모가 명시한 식별자는 보존한다. */
  const inputId = id ?? generatedId;
  /** 처음에는 항상 숨기며 눈 아이콘도 현재 표시 상태와 일치시킨다. */
  const [visible, setVisible] = useState(false);
  const nativeEntry = useContext(EntryFieldContext);
  /** 입력 이름을 포함해 현재/신규/확인 비밀번호의 버튼을 구별한다. */
  const visibilityLabel = `${label} ${visible ? ui.hidePassword : ui.showPassword}`;
  const hint = inputHint(label, inputProps.placeholder, showRequiredHint && inputProps.required);
  const control = (
      <div className="password-field-control">
        <Input
          {...inputProps}
          placeholder={nativeEntry ? "" : hint}
          fieldLabel={false}
          aria-label={label}
          title={undefined}
          data-ui-tooltip
          data-tooltip-label={inputTooltip(
            label,
            inputProps.title ?? inputProps.placeholder,
            inputProps.required,
          )}
          id={inputId}
          type={visible ? "text" : "password"}
        />
        <button
          type="button"
          className="password-visibility-toggle"
          aria-label={visibilityLabel}
          title={visibilityLabel}
          aria-controls={inputId}
          aria-pressed={visible}
          disabled={inputProps.disabled}
          onClick={() => setVisible((previous) => !previous)}
        >
          {visible ? (
            <Eye size={18} aria-hidden="true" />
          ) : (
            <EyeOff size={18} aria-hidden="true" />
          )}
        </button>
      </div>
  );
  return nativeEntry
    ? <fieldset className="editor-native-field editor-native-password-field"><legend aria-hidden="true">{label}{inputProps.required ? " *" : ""}</legend>{control}</fieldset>
    : <div className="password-field field-frame"><label htmlFor={inputId} className="field-label">{label}</label>{control}</div>;
}
