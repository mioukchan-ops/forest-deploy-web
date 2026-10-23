/** 경로: src/shared/hooks/use-column-pinning.ts. 역할: 목록의 선택 열까지 실제 너비로 고정한다. 입력: 표시 열 키·자료 존재 여부. 출력: 고정 범위·열별 왼쪽 위치. 글꼴/창 크기가 바뀌면 재측정하고 가로 탐색 공간 120px을 보존한다. */
"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
export function useColumnPinning(keys: string[], hasRows: boolean) {
  const tableRef = useRef<HTMLTableElement>(null),
    scrollRef = useRef<HTMLDivElement>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const [sizes, setSizes] = useState<{
    widths: number[];
    viewport: number;
    overflow: boolean;
  }>({ widths: [], viewport: 0, overflow: false });
  const signature = keys.join("|");
  useLayoutEffect(() => {
    const table = tableRef.current,
      scroll = scrollRef.current;
    if (!table || !scroll) return;
    const measure = () => {
      const widths = Array.from(table.tHead?.rows[0]?.cells ?? []).map(
        (cell) => cell.offsetWidth,
      );
      const viewport = scroll.clientWidth;
      // 카드의 정렬 헤더만 넘치는 경우는 열 고정 대상이 아니다.
      const overflow =
        getComputedStyle(table).display === "table" &&
        scroll.scrollWidth > viewport + 1;
      setSizes((previous) =>
        previous.viewport === viewport &&
        previous.overflow === overflow &&
        previous.widths.join() === widths.join()
          ? previous
          : { widths, viewport, overflow },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(table);
    observer.observe(scroll);
    Array.from(table.tHead?.rows[0]?.cells ?? []).forEach((cell) =>
      observer.observe(cell),
    );
    return () => observer.disconnect();
  }, [signature, hasRows]);
  const offsets = sizes.widths.map((_, index) =>
    sizes.widths.slice(0, index).reduce((a, b) => a + b, 0),
  );
  const canPin = (index: number) =>
    sizes.widths.length > index &&
    offsets[index] + sizes.widths[index] <= sizes.viewport - 120;
  const selected = keys.indexOf(pinnedKey ?? "");
  // 회전/사이드바 변경으로 폭이 줄면 들어가는 앞쪽 범위만 고정하고 넓어지면 원래 범위를 복원한다.
  const pinnedIndex = sizes.overflow
    ? keys.findLastIndex((_, index) => index <= selected && canPin(index))
    : -1;
  return {
    tableRef,
    scrollRef,
    pinnedIndex,
    canPin,
    overflowing: sizes.overflow,
    widths: sizes.widths,
    toggle: (key: string) => {
      const index = keys.indexOf(key);
      if (index < 0 || !canPin(index)) return;
      setPinnedKey(index === pinnedIndex ? null : key);
    },
    style: (index: number) =>
      index <= pinnedIndex
        ? ({ "--pinned-left": `${offsets[index]}px` } as CSSProperties)
        : undefined,
  };
}
