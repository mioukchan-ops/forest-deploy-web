/** 경로: src/shared/domain/record-sort.ts. 역할: 표 정렬 계약과 소수 정밀도를 보존하는 비교. 입력: 셀 값/정렬 방향. 출력: 안정 정렬 비교값. 빈 값은 양 방향 모두 끝에 둔다. */
export type RecordSort = {
  column: string;
  key: string;
  direction: "asc" | "desc";
  kind: "text" | "number" | "date";
};
export type RecordSorting = {
  value?: RecordSort;
  change: (value: RecordSort) => void;
  /** 페이지 분할 전 전체 건수·같은 조회 조건의 내보내기 계약이다. */
  total?: number;
  exportRows?: (signal?: AbortSignal) => Promise<unknown[]>;
};
const collator = new Intl.Collator("ko", {
  numeric: true,
  sensitivity: "base",
});
export function recordSortValue(row: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === "object"
          ? (value as Record<string, unknown>)[key]
          : undefined,
      row,
    );
}
function decimal(value: unknown): [bigint, number] | null {
  const text = String(value ?? "")
    .replace(/^₩\s*(-?[\d,]+(?:\.\d+)?)원$/, "$1")
    .replaceAll(",", "")
    .trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const [integer, fraction = ""] = text.split(".");
  return [BigInt(integer + fraction), fraction.length];
}
export function compareRecordValues(
  a: unknown,
  b: unknown,
  sort: RecordSort,
): number {
  const empty = (value: unknown) =>
    value == null || value === "" || value === "—";
  if (empty(a) || empty(b))
    return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1;
  let compared: number;
  const left = sort.kind === "number" ? decimal(a) : null;
  const right = sort.kind === "number" ? decimal(b) : null;
  if (left && right) {
    const scale = Math.max(left[1], right[1]);
    const x = left[0] * BigInt(10) ** BigInt(scale - left[1]);
    const y = right[0] * BigInt(10) ** BigInt(scale - right[1]);
    compared = x < y ? -1 : x > y ? 1 : 0;
  } else compared = collator.compare(String(a), String(b));
  return sort.direction === "asc" ? compared : -compared;
}

export function compareRecordSortChain<T>(
  a: T,
  b: T,
  selected: readonly string[],
  fields: Record<string, { kind: RecordSort["kind"]; value: (row: T) => unknown }>,
  fallback: (a: T, b: T) => number,
): number {
  for (const item of selected) {
    const match = /^(.+)_(asc|desc)$/.exec(item);
    if (!match) continue;
    const field = fields[match[1]];
    if (!field) continue;
    const result = compareRecordValues(field.value(a), field.value(b), { column: match[1], key: match[1], kind: field.kind, direction: match[2] as RecordSort["direction"] });
    if (result) return result;
  }
  return fallback(a, b);
}
