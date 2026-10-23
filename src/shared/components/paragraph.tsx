/** 경로: src/shared/components/paragraph.tsx. 역할: 안내·설명 문장을 공통 간격으로 표시한다. 입력: p 속성과 문자열/링크 자식. 출력: 빈 줄 없이 다음 줄로 이어지는 문단. 링크·강조 요소 및 DB 원문은 그대로 유지한다. */
import { Children, type ComponentProps, type ReactNode } from "react";
import { sentenceText } from "@/shared/domain/sentence-text";

export function Paragraph({
  children,
  className = "",
  emphasis = [],
  ...props
}: ComponentProps<"p"> & {
  /** 업무가 명시한 핵심 문구만 굵게 표시하며 HTML을 해석하지 않는다. */ emphasis?: readonly string[];
}) {
  return (
    <p {...props} className={`sentence-paragraph ${className}`}>
      {Children.map(children, (child) =>
        typeof child === "string"
          ? emphasis
              .filter(Boolean)
              .reduce<ReactNode[]>(
                (parts, phrase) =>
                  parts.flatMap<ReactNode>((part) =>
                    typeof part === "string"
                      ? part
                          .split(phrase)
                          .flatMap<ReactNode>((piece, index) =>
                            index
                              ? [
                                  <strong key={`${phrase}-${index}`}>
                                    {phrase}
                                  </strong>,
                                  piece,
                                ]
                              : [piece],
                          )
                      : [part],
                  ),
                [sentenceText(child)],
              )
          : child,
      )}
    </p>
  );
}
