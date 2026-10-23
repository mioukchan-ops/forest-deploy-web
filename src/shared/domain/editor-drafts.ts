/** 경로: src/shared/domain/editor-drafts.ts. 역할: 회사·사용자·화면·대상별 임시저장 계약. 입력은 비신뢰 브라우저 JSON이며 비밀과 File/Blob은 보관하지 않는다. */
export const draftPrefix = "dongmng-web:draft:v1:";
export const draftFlushEvent = "dongmng-web:flush-drafts";
export const draftLimits = {
  delay: 1000,
  maxBytes: 512 * 1024,
  maxAge: 7 * 86400000,
} as const;
export type DraftEntry<T = unknown> = {
  version: 1;
  updatedAt: number;
  base: string;
  value: T;
};
const secretKey = /password|passwd|token|secret|credential|api.?key/i;
export function serializableDraft(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (typeof Blob !== "undefined" && value instanceof Blob) return null;
  if (Array.isArray(value)) return value.filter((item) => !(typeof Blob !== "undefined" && item instanceof Blob)).map(serializableDraft);
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key]) =>
          !secretKey.test(key) &&
          !["__proto__", "constructor", "prototype"].includes(key),
      )
      .map(([key, child]) => [key, serializableDraft(child)]),
  );
}
export function draftStorageKey(scope: string, key: string) {
  return (
    draftPrefix + encodeURIComponent(scope) + ":" + encodeURIComponent(key)
  );
}
/** 브라우저 JSON을 폼에 넣기 전에 현재 입력 구조와 값의 형식을 확인한다. */
export function sameDraftShape(value: unknown, initial: unknown): boolean {
  if (initial === null)
    return (
      value === null || ["string", "number", "boolean"].includes(typeof value)
    );
  if (typeof initial !== "object") return typeof value === typeof initial;
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(initial))
    return (
      Array.isArray(value) &&
      value.length <= 3000 &&
      (initial.length === 0 ||
        value.every((v) => sameDraftShape(v, initial[0])))
    );
  if (Array.isArray(value)) return false;
  return Object.entries(initial).every(
    ([key, child]) =>
      secretKey.test(key) ||
      child === undefined ||
      (key in value &&
        sameDraftShape((value as Record<string, unknown>)[key], child)),
  );
}
export function readDraft<T>(
  raw: string | null,
  initial: T,
  now = Date.now(),
): DraftEntry<T> | null {
  if (!raw || raw.length > draftLimits.maxBytes) return null;
  try {
    const entry = JSON.parse(raw);
    if (
      entry.version !== 1 ||
      typeof entry.base !== "string" ||
      !Number.isFinite(entry.updatedAt) ||
      entry.updatedAt > now + 60000 ||
      now - entry.updatedAt > draftLimits.maxAge ||
      !sameDraftShape(entry.value, serializableDraft(initial))
    )
      return null;
    return { ...entry, value: serializableDraft(entry.value) };
  } catch {
    return null;
  }
}
/** 제외한 비밀번호 등의 필드는 현재 폼 기본값을 유지한다. 저장값이 신원/권한 근거가 되지 않는다. */
export function restoreDraft<T>(initial: T, saved: T): T {
  if (Array.isArray(initial) || !initial || typeof initial !== "object")
    return saved;
  const result = { ...initial } as Record<string, unknown>;
  for (const [key, value] of Object.entries(saved as object)) {
    if (
      secretKey.test(key) ||
      ["__proto__", "constructor", "prototype"].includes(key)
    )
      continue;
    result[key] = key in result ? restoreDraft(result[key], value) : value;
  }
  return result as T;
}
