/** Format month words in display text only. Keep ISO dates and stored values unchanged. */
export function padMonthLabels(text: string): string {
  // 이메일은 토큰 시작에서만 검사해 긴 본문을 같은 위치부터 반복 탐색하지 않는다.
  return text.replace(/(?:https?:\/\/|www\.)[^\s<>"']+|(?<![^\s<>"'@])[^\s<>"'@]+@[^\s<>"'@]+|(?<!\d)(0?[1-9]|1[0-2])[ \t]*월/giu,
    (match, month: string | undefined) => month ? `${month.padStart(2, "0")}월` : match);
}
