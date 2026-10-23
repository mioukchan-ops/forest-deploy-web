/** 경로: src/shared/components/editor-form.tsx. 역할: 공통 저장/취소 모달. 입력: 업무 초안·검증·저장. 출력: 확인 후 저장. 실패 시 창과 입력을 유지한다. */
"use client";
import { Paragraph } from "@/shared/components/paragraph";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Modal } from "./modal";
import { Button } from "./ui/button";
import { useEditor } from "../hooks/use-editor";
import { common } from "@/constants/strings/common-strings";
import { draftStrings } from "@/constants/strings/draft-strings";
import { EntryFieldContext } from "./ui/input";
export function EditorForm<T>({
  title,
  initial,
  normalize,
  save,
  close,
  children,
  validate,
  embedded = false,
  cancelLabel = common.cancel,
  submitLabel = common.save,
  savedValue,
  wide = false,
  initialFocusSelector = "input,select,textarea",
  draftKey = false,
  className = "",
}: {
  title: string;
  initial: T;
  normalize: (value: T) => unknown;
  save: (value: T) => Promise<void>;
  close: () => void;
  /** contentEditable처럼 fieldset 비활성화가 적용되지 않는 입력도 저장 중 잠근다. */
  children: (
    value: T,
    update: (value: T) => void,
    state: { busy: boolean },
  ) => ReactNode;
  /** 계층·중복 등 HTML 필드만으로 확인할 수 없는 업무 규칙이다. */
  validate?: (value: T) => boolean;
  /** 비밀번호 변경처럼 독립 화면에서는 같은 저장 폼을 팝업 없이 사용한다. */
  embedded?: boolean;
  cancelLabel?: string;
  submitLabel?: string;
  /** 원본에서 새 전표를 생성할 때 저장된 빈 상태와 채워진 초안을 구분한다. */
  savedValue?: T;
  wide?: boolean;
  initialFocusSelector?: string;
  /** 업무별 작성창의 배치만 바꿀 때 사용하는 클래스다. */
  className?: string;
  /** 화면·자료 식별자다. 비밀번호/인증키 폼은 false를 지정한다. 새 자료는 :new로 끝낸다. */
  draftKey?: string | false;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [valid, setValid] = useState(false);
  const editor = useEditor(
    initial,
    normalize,
    save,
    close,
    (value) =>
      (form.current?.reportValidity() ?? false) &&
      (!validate || validate(value)),
    savedValue,
    draftKey ? `${title}:${draftKey}` : false,
  );
  useEffect(() => {
    if (!editor.busy)
      setValid(
        (form.current?.checkValidity() ?? false) &&
          (!validate || validate(editor.value)),
      );
  }, [editor.value, editor.busy, validate]);
  const content = (
    <form
      aria-label={title}
      ref={form}
      className={`erp-editor-form${className ? ` ${className}` : ""}`}
      data-form-dirty={editor.dirty}
      data-form-busy={editor.busy}
      data-draft-enabled={editor.draft.enabled}
      onSubmit={(event) => {
        event.preventDefault();
        // 포털에 열린 하위 편집 폼의 제출이 부모 업무 폼까지 실행되지 않게 한다.
        event.stopPropagation();
        void editor.submit();
      }}
    >
      {editor.draft.recovery && (
        <section className="draft-recovery" role="status">
          <Paragraph>
            {editor.draft.conflict ? draftStrings.conflict : draftStrings.found}
          </Paragraph>
          <Paragraph className="erp-help">{draftStrings.local}</Paragraph>
          <div className="record-actions">
            {!editor.draft.conflict && (
              <Button onClick={editor.draft.restore}>
                {draftStrings.restore}
              </Button>
            )}
            <Button onClick={editor.draft.discard}>
              {draftStrings.discard}
            </Button>
          </div>
        </section>
      )}
      <fieldset
        disabled={editor.busy || !!editor.draft.recovery}
        className="erp-form-fields"
      >
        <EntryFieldContext.Provider value>{children(editor.value, editor.setValue, { busy: editor.busy })}</EntryFieldContext.Provider>
      </fieldset>
      {editor.error && (
        <Paragraph className="erp-error" role="alert">
          {editor.error}
        </Paragraph>
      )}
      {editor.draft.enabled && editor.draft.status !== "idle" && (
        <Paragraph
          className={editor.draft.status === "error" ? "erp-error" : "erp-help"}
          role="status"
        >
          {
            draftStrings[
              editor.draft.status === "error" ? "failed" : editor.draft.status
            ]
          }
        </Paragraph>
      )}
      <div className="erp-form-actions">
        <Button
          type="button"
          disabled={editor.busy}
          onClick={() => void editor.dismiss()}
        >
          {cancelLabel}
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={
            editor.busy || !!editor.draft.recovery || !editor.dirty || !valid
          }
        >
          {editor.busy ? "저장 중" : submitLabel}
        </Button>
      </div>
    </form>
  );
  return embedded ? (
    content
  ) : (
    <Modal
      title={title}
      wide={wide}
      onClose={() => {
        void editor.dismiss();
      }}
      initialFocusSelector={initialFocusSelector}
    >
      {content}
    </Modal>
  );
}
