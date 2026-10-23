/** 경로: src/shared/hooks/use-editor.ts. 역할: 변경 감지·확인·중복 방지·실패 초안 유지. 입력: 정규화 함수와 저장 동작. 출력: 폼 상태/저장 함수. 확인 후 변경된 값을 몰래 저장하지 않도록 처리 중 입력을 잠근다. */
"use client";
import { useEffect, useRef, useState } from "react";
import { useInteraction } from "@/shared/components/interaction-provider";
import { canonical } from "../../../packages/common-core/src/mutation";
import { formMessages } from "@/constants/messages/form-messages";
import { useExclusiveAction } from "./use-exclusive-action";
import { useEditorDraft } from "./use-editor-draft";
import { draftStrings } from "@/constants/strings/draft-strings";
import { serializableDraft } from "../domain/editor-drafts";
export function useEditor<T>(
  initial: T,
  normalize: (value: T) => unknown,
  save: (value: T) => Promise<void>,
  close: () => void,
  validate: (value: T) => boolean,
  savedValue: T = initial,
  draftKey: string | false = false,
) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const action = useExclusiveAction(setError);
  const baseline = useRef(canonical(normalize(savedValue)));
  const draftBaseline = useRef(
    canonical(serializableDraft(normalize(savedValue))),
  );
  const { confirm, notify } = useInteraction();
  const dirty = canonical(normalize(value)) !== baseline.current;
  const draft = useEditorDraft(
    draftKey,
    initial,
    draftBaseline.current,
    value,
    dirty,
    setValue,
  );
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => {
    let ended = false;
    const sessionEnded = () => {
      ended = true;
    };
    const prevent = (event: BeforeUnloadEvent) => {
      if (
        !ended &&
        dirty &&
        (!draftRef.current.enabled || !draftRef.current.flush())
      )
        event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    window.addEventListener("dongmng-web:session-ended", sessionEnded);
    return () => {
      window.removeEventListener("beforeunload", prevent);
      window.removeEventListener("dongmng-web:session-ended", sessionEnded);
    };
  }, [dirty]);
  async function submit() {
    if (
      action.isBusy() ||
      !!draft.recovery ||
      canonical(normalize(value)) === baseline.current ||
      !validate(value)
    )
      return;
    const snapshot = structuredClone(value);
    await action.run(async () => {
      setError("");
      if (!(await confirm(formMessages.confirmSave))) return;
      await save(snapshot);
      baseline.current = canonical(normalize(snapshot));
      draftBaseline.current = canonical(serializableDraft(normalize(snapshot)));
      draft.saved();
      notify(formMessages.saved, "success");
      close();
    });
  }
  async function dismiss() {
    if (action.isBusy()) return;
    if (await confirm(
      dirty ? formMessages.leave : formMessages.confirmCancel,
      dirty
        ? draft.enabled && draft.flush()
          ? draftStrings.leave
          : formMessages.leaveDescription
        : "",
    )) close();
  }
  return {
    value,
    setValue: (next: T) => {
      if (!action.isBusy()) setValue(next);
    },
    busy: action.busy,
    error,
    dirty,
    draft,
    submit,
    dismiss,
  };
}
