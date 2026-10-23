/** 경로: src/shared/components/formatted-input.tsx. 역할: 입력·붙여넣기·IME의 공통 문자 제한. 입력: 표준 input 속성/형식. 출력: 유효한 초안만 반영. 원래 type/min/max/step과 단축키를 유지한다. */
"use client";
import { useRef, type ChangeEvent, type ComponentProps } from "react";
import { acceptsInput, groupInputNumber, type InputFormat } from "../domain/input-format";

export function FormattedInput({
  inputFormat,
  grouping = false,
  className = "",
  ...props
}: ComponentProps<"input"> & { inputFormat?: InputFormat; grouping?: boolean }) {
  const composing = useRef(false);
  const beforeComposition = useRef("");
  const accepted = useRef(String(props.value ?? props.defaultValue ?? ""));
  function apply(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const candidate = grouping ? input.value.replaceAll(",", "") : input.value;
    if (
      !composing.current &&
      !acceptsInput(candidate, inputFormat)
    ) {
      input.value = accepted.current;
      return;
    }
    if (!composing.current && grouping) {
      const before = input.value.slice(0, input.selectionStart ?? input.value.length).replaceAll(",", "").length;
      input.value = groupInputNumber(candidate);
      let position = 0;
      let counted = 0;
      while (position < input.value.length && counted < before) {
        if (input.value[position] !== ",") counted++;
        position++;
      }
      input.setSelectionRange(position, position);
    }
    if (!composing.current) accepted.current = input.value;
    props.onChange?.(event);
  }
  return (
    <input
      {...props}
      className={`ui-input ${className}`}
      data-slot="input"
      data-input-format={inputFormat}
      data-number-grouping={grouping || undefined}
      onFocus={(event) => {
        accepted.current = event.currentTarget.value;
        props.onFocus?.(event);
      }}
      onChange={apply}
      onBeforeInput={(event) => {
        props.onBeforeInput?.(event);
        // number 입력은 브라우저가 잘못된 문자를 빈 값으로 바꾸기 전에 막는다.
        const data = (event.nativeEvent as InputEvent).data;
        if (props.type === "number" && data && !acceptsInput(data, inputFormat))
          event.preventDefault();
      }}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        if (
          props.type === "number" &&
          event.key.length === 1 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey &&
          !acceptsInput(event.key, inputFormat)
        )
          event.preventDefault();
      }}
      onPaste={(event) => {
        props.onPaste?.(event);
        if (event.defaultPrevented || !inputFormat) return;
        const input = event.currentTarget;
        const text = event.clipboardData.getData("text");
        const next =
          input.selectionStart === null
            ? text
            : input.value.slice(0, input.selectionStart) +
              text +
              input.value.slice(input.selectionEnd ?? input.selectionStart);
        if (!acceptsInput(grouping ? next.replaceAll(",", "") : next, inputFormat)) event.preventDefault();
      }}
      onCompositionStart={(event) => {
        composing.current = true;
        beforeComposition.current = event.currentTarget.value;
        props.onCompositionStart?.(event);
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        if (!acceptsInput(grouping ? event.currentTarget.value.replaceAll(",", "") : event.currentTarget.value, inputFormat))
          event.currentTarget.value = beforeComposition.current;
        apply(event as unknown as ChangeEvent<HTMLInputElement>);
        props.onCompositionEnd?.(event);
      }}
    />
  );
}
