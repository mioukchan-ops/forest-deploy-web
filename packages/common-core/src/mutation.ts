/** 경로: packages/common-core/src/mutation.ts. 역할: 화면·DB에 의존하지 않는 값 비교와 중복 실행 차단. 입력: 정규화한 값/비동기 작업. 출력: 비교 문자열/한 번의 실행. 배열 순서·공백·0·false를 임의로 버리지 않는다. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, v]) => `${JSON.stringify(key)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

/** React의 다음 렌더링 전에 들어오는 두 번째 클릭도 거절한다. 실패·취소 후에는 다시 실행할 수 있다. */
export function createMutationGuard() {
  let running = false;
  return {
    get busy() {
      return running;
    },
    async run(action: () => Promise<void>) {
      if (running) return false;
      running = true;
      try {
        await action();
        return true;
      } finally {
        running = false;
      }
    },
  };
}
