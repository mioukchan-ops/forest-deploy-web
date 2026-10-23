"use client";
import { type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ListOrdered, Pin, PinOff } from "lucide-react";
import { useColumnPinning } from "@/shared/hooks/use-column-pinning";
import { useColumnResizing } from "@/shared/hooks/use-column-resizing";
import { type RecordSort } from "@/shared/domain/record-sort";

type Header = { key: string; label: string; actions?: boolean; sortable?: boolean };

export function ResizableRecordTable({ label, headers, className = "", sort, onSort, state, children }: {
  label: string;
  headers: Header[];
  className?: string;
  sort?: RecordSort;
  onSort?: (sort: RecordSort | undefined) => void;
  state?: { kind: "loading" | "empty"; message: string };
  children: (cellHandle: (index: number) => ReactNode, cellPin: (index: number) => {
    "data-pinned": true | undefined;
    "data-pin-edge": true | undefined;
    style: CSSProperties | undefined;
  }) => ReactNode;
}) {
  const pins = useColumnPinning(headers.map((header) => header.key), true);
  const resize = useColumnResizing(pins.tableRef, headers.map((header) => header.key));
  const cellPin = (index: number) => ({
    "data-pinned": index <= pins.pinnedIndex || undefined,
    "data-pin-edge": index === pins.pinnedIndex || undefined,
    style: pins.style(index),
  });
  const cellHandle = (index: number) => {
    const handle = resize.handle(index, pins.widths[index] ?? 100);
    return <span className="table-resize-handle" aria-hidden="true"
      onPointerDown={handle.onPointerDown} onPointerMove={handle.onPointerMove}
      onPointerUp={handle.onPointerUp} onPointerCancel={handle.onPointerCancel}
      onLostPointerCapture={handle.onLostPointerCapture} />;
  };
  return <div ref={pins.scrollRef} className="erp-table-scroll record-table-scroll" role="region" aria-label={label} tabIndex={0}>
    <table ref={pins.tableRef} className={`record-table ${className}`} aria-label={label}
      data-resized={!!resize.widths || undefined}
      style={resize.widths ? { "--record-table-width": `${resize.widths.reduce((sum, width) => sum + width, 0)}px` } as CSSProperties : undefined}>
      {resize.widths && <colgroup>{resize.widths.map((width, index) => <col key={headers[index].key} style={{ width }} />)}</colgroup>}
      <thead><tr>{headers.map((header, index) => {
        const current = sort?.column === header.key ? sort : undefined;
        const nextDirection = current?.direction === "asc" ? "desc" : current?.direction === "desc" ? null : "asc";
        return <th key={header.key} scope="col" className={header.actions ? "record-actions-cell" : undefined}
          aria-sort={current ? current.direction === "asc" ? "ascending" : "descending" : undefined} {...cellPin(index)}>
          <span className="record-header-tools">{!header.actions && header.sortable !== false && onSort ? <button type="button" className="table-sort-button"
            aria-label={`${header.label} ${current ? current.direction === "asc" ? "오름차순" : "내림차순" : "정렬"}`}
            aria-pressed={!!current}
            aria-description={`다시 누르면 ${nextDirection === "asc" ? "오름차순" : nextDirection === "desc" ? "내림차순" : "정렬 해제"}`}
            onClick={() => onSort(nextDirection ? { column: header.key, key: header.key, direction: nextDirection, kind: header.key === "date" ? "date" : "text" } : undefined)}>
            <ListOrdered size={14} aria-hidden="true" />{header.label}{!current ? <ArrowUpDown size={14} aria-hidden="true" /> : current.direction === "asc" ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />}
          </button> : header.label}</span>
          {pins.overflowing && !header.actions && <button type="button" className="table-pin-button"
            aria-label={`${header.label} ${index === pins.pinnedIndex ? "열 고정 해제" : "열 고정"}`}
            aria-pressed={index === pins.pinnedIndex} aria-disabled={!pins.canPin(index) || undefined}
            title={!pins.canPin(index) ? "가로로 탐색할 공간이 필요합니다." : undefined}
            data-ui-tooltip onClick={() => pins.toggle(header.key)}>
            {index === pins.pinnedIndex ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
          </button>}
          <span className="table-resize-handle" role="separator" aria-orientation="vertical"
            aria-label={`${header.label} 열 너비 조절`} title={`${header.label} 열 너비 조절`}
            tabIndex={0} {...resize.handle(index, pins.widths[index] ?? 100)} />
        </th>;
      })}</tr></thead>
      {state ? <tbody><tr className="record-table-status-row"><td colSpan={headers.length} role={state.kind === "loading" ? "status" : undefined}>{state.message}</td></tr></tbody> : children(cellHandle, cellPin)}
    </table>
  </div>;
}
