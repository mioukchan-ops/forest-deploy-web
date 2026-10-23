/** 경로: src/shared/hooks/use-exclusive-action.ts. 역할: 저장·삭제·즉시 설정·로그아웃의 공통 실행 잠금. 입력: 비동기 작업/오류 처리. 출력: 처리 상태와 실행 함수. 실패를 성공으로 표시하지 않으며 업무별 입력을 초기화하지 않는다. */
"use client";
import { useRef, useState } from "react";
import { createMutationGuard } from "../../../packages/common-core/src/mutation";
import { formMessages } from "@/constants/messages/form-messages";
import { useInteraction } from "@/shared/components/interaction-provider";
export function useExclusiveAction(onError?: (message: string) => void) {
  const guard = useRef(createMutationGuard());
  const [busy, setBusy] = useState(false);
  const { notify } = useInteraction();
  async function run(action: () => Promise<void>) {
    return guard.current.run(async () => {
      setBusy(true);
      try {
        await action();
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : formMessages.requestFailed;
        if (onError) onError(message);
        else notify(message, "error");
      } finally {
        setBusy(false);
      }
    });
  }
  return { busy, run, isBusy: () => guard.current.busy };
}
