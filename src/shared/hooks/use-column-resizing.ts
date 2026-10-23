/** 경로: src/shared/hooks/use-column-resizing.ts. 역할: PC 표 헤더 드래그/키보드로 열 너비를 바꾼다. 입력: 표 ref·열 키. 출력: 현재 화면의 너비와 조작 속성. 실제 열 폭을 먼저 고정해 옆 열이 흔들리지 않으며 열 구성이 바뀌면 초기 폭을 사용한다. */
"use client";
import {
  useRef,
  useState,
  type RefObject,
  type PointerEvent,
  type KeyboardEvent,
} from "react";

export function useColumnResizing(
  table: RefObject<HTMLTableElement | null>,
  keys: string[],
) {
  const signature = keys.join("|");
  const [state, setState] = useState<{
    signature: string;
    widths: number[];
  } | null>(null);
  const drag = useRef<{
    x: number;
    widths: number[];
    signature: string;
  } | null>(null);
  const widths = state?.signature === signature ? state.widths : undefined;
  const measure = () =>
    Array.from(table.current?.tHead?.rows[0]?.cells ?? []).map(
      (cell) => cell.getBoundingClientRect().width,
    );
  const change = (index: number, width: number, current: number[]) => {
    if (!current.length) return;
    const next = [...current];
    next[index] = Math.max(100, Math.min(1600, Math.round(width)));
    setState({ signature, widths: next });
  };
  return {
    widths,
    handle: (index: number, measuredWidth: number) => ({
      "aria-valuenow": Math.round(widths?.[index] ?? measuredWidth),
      "aria-valuemin": 100,
      "aria-valuemax": 1600,
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const current = measure();
        drag.current = { x: event.clientX, widths: current, signature };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const start = drag.current;
        if (!start || start.signature !== signature) return;
        change(
          index,
          start.widths[index] + event.clientX - start.x,
          start.widths,
        );
      },
      onPointerUp: () => {
        drag.current = null;
      },
      onLostPointerCapture: () => {
        drag.current = null;
      },
      onPointerCancel: () => {
        drag.current = null;
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Home") {
          setState(null);
          return;
        }
        const current = measure();
        change(
          index,
          current[index] +
            (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 40 : 10),
          current,
        );
      },
    }),
  };
}
