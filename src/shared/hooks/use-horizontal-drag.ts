"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";

/** 숨긴 가로 스크롤 막대 대신 마우스 드래그를 허용한다. 버튼 클릭은 이동하지 않았을 때 그대로 동작한다. */
export function useHorizontalDrag() {
  const state = useRef<{ x: number; left: number; dragging: boolean } | null>(null);
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const element = event.currentTarget;
      if (event.pointerType !== "mouse" || event.button !== 0 || element.scrollWidth <= element.clientWidth) return;
      state.current = { x: event.clientX, left: element.scrollLeft, dragging: false };
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const current = state.current;
      if (!current) return;
      const distance = event.clientX - current.x;
      if (!current.dragging && Math.abs(distance) < 5) return;
      if (!current.dragging) { current.dragging = true; event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.dataset.dragging = "true"; }
      event.currentTarget.scrollLeft = current.left - distance;
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      delete event.currentTarget.dataset.dragging;
    },
    onPointerCancel(event: PointerEvent<HTMLDivElement>) {
      state.current = null;
      delete event.currentTarget.dataset.dragging;
    },
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      if (!state.current?.dragging) return;
      event.preventDefault();
      event.stopPropagation();
      state.current = null;
    },
  };
}
