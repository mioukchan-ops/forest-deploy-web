/**
 * @file vastForest-erp/src/shared/components/company-brand-text.tsx
 * 역할: 회사 사용자·관리자·푸터·커서의 Forest 표기에 현재 테마색을 공통 적용한다.
 * 입력: DB 회사명 또는 기존 저작권 문구. 출력: 원문을 보존한 인라인 브랜드 문자.
 * 실패·수정 주의: 로고 이미지·문구·글꼴·크기를 바꾸지 않으며 다른 프로젝트를 참조하지 않는다.
 */
import { brandAccentWord } from "@/constants/strings/brand-strings";
/** 회사명이 달라져도 Forest 단어만 강조하고 나머지 원문은 그대로 표시한다. */
export function CompanyBrandText({
  value,
}: {
  /** 운영 DB의 이름과 저작권 문구를 편집 없이 받는다. */ value: string;
}) {
  /** 강조 단어를 정규식 기호가 아닌 문자로 처리한다. */
  const escaped = brandAccentWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    <>
      {value.split(new RegExp(`(\\b${escaped}\\b)`, "gi")).map((part, index) =>
        part.toLowerCase() === brandAccentWord.toLowerCase() ? (
          <span className="company-brand-accent" key={index}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
