/** 경로: src/shared/domain/sentence-text.ts. 역할: 안내 문장을 바로 다음 줄로 연결한다. 입력/출력: 표시용 문자열. 주의: 빈 줄을 추가하지 않으며 저장값·숫자·날짜·주소 내부는 보존한다. */
export function sentenceText(value: string): string {
  return value.replace(/(?<=\p{L}\.)[\t ]+(?=\S)/gu, "\n");
}
