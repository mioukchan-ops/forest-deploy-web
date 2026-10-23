/** 경로: src/shared/hooks/use-editor-draft.ts. 역할: 공통 자동 임시저장과 명시적 복구. 저장 성공·취소·로그아웃과 생명주기를 공유하며 원본 충돌·저장 실패를 숨기지 않는다. */
"use client";
import { useEffect, useRef, useState } from "react";
import { useDraftScope } from "../components/draft-scope";
import {
  draftStorageKey,
  draftFlushEvent,
  draftLimits,
  readDraft,
  restoreDraft,
  serializableDraft,
  type DraftEntry,
} from "../domain/editor-drafts";
export function useEditorDraft<T>(
  key: string | false,
  initial: T,
  base: string,
  value: T,
  dirty: boolean,
  update: (value: T) => void,
) {
  const scope = useDraftScope();
  const storageKey = scope && key ? draftStorageKey(scope, key) : null;
  const [recovery, setRecovery] = useState<DraftEntry<T> | null>(null);
  const [status, setStatus] = useState<"idle" | "pending" | "saved" | "error">(
    "idle",
  );
  const latest = useRef({ value, dirty, base });
  latest.current = { value, dirty, base };
  const enabled = useRef(false),
    pending = useRef(false),
    completed = useRef(false);
  const initialValue = useRef(initial);
  const flush = useRef<() => boolean>(() => true);
  flush.current = () => {
    // 자동으로 채운 초기값만으로 초안을 만들지 않는다. 개발 StrictMode의 재연결도
    // 미입력 삭제/원본 복사 폼을 '복구 대기' 상태로 바꾸면 안 된다.
    if (
      !storageKey ||
      !enabled.current ||
      pending.current ||
      completed.current ||
      latest.current.value === initialValue.current
    )
      return true;
    try {
      if (!latest.current.dirty) {
        localStorage.removeItem(storageKey);
        setStatus("idle");
        return true;
      }
      const encoded = JSON.stringify({
        version: 1,
        updatedAt: Date.now(),
        base: latest.current.base,
        value: serializableDraft(latest.current.value),
      });
      if (encoded.length > draftLimits.maxBytes) throw Error("DRAFT_LIMIT");
      localStorage.setItem(storageKey, encoded);
      setStatus("saved");
      return true;
    } catch {
      setStatus("error");
      return false;
    }
  };
  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = localStorage.getItem(storageKey);
      const found = readDraft(raw, initialValue.current);
      if (raw && !found) localStorage.removeItem(storageKey);
      pending.current = !!found;
      setRecovery(found);
      enabled.current = true;
    } catch {
      setStatus("error");
      enabled.current = true;
    }
    const saveNow = (event: Event) => {
      if (!flush.current()) event.preventDefault();
    };
    window.addEventListener(draftFlushEvent, saveNow);
    window.addEventListener("pagehide", saveNow);
    const hide = () => {
      if (document.hidden) flush.current();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      flush.current();
      enabled.current = false;
      window.removeEventListener(draftFlushEvent, saveNow);
      window.removeEventListener("pagehide", saveNow);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [storageKey]);
  useEffect(() => {
    if (
      !storageKey ||
      !enabled.current ||
      pending.current ||
      completed.current ||
      value === initialValue.current
    )
      return;
    if (!dirty) {
      const clean = setTimeout(() => flush.current(), 0);
      return () => clearTimeout(clean);
    }
    const state = setTimeout(() => setStatus("pending"), 0);
    const timer = setTimeout(() => flush.current(), draftLimits.delay);
    return () => {
      clearTimeout(state);
      clearTimeout(timer);
    };
  }, [storageKey, value, dirty, recovery]);
  const conflict =
    !!recovery && !key.toString().endsWith(":new") && recovery.base !== base;
  return {
    enabled: !!storageKey,
    recovery,
    status,
    conflict,
    restore() {
      if (!recovery || conflict) return;
      update(restoreDraft(initialValue.current, recovery.value));
      pending.current = false;
      setRecovery(null);
    },
    discard() {
      if (storageKey)
        try {
          localStorage.removeItem(storageKey);
        } catch {
          setStatus("error");
          return;
        }
      pending.current = false;
      setRecovery(null);
      setStatus("idle");
    },
    saved() {
      completed.current = true;
      if (storageKey)
        try {
          localStorage.removeItem(storageKey);
        } catch {
          setStatus("error");
        }
    },
    flush() {
      return flush.current();
    },
  };
}
