/** 경로: src/shared/components/page-scroll-guide.tsx. 역할: 본문 하단 중앙에 마우스·휠 안내를 표시한다. 입력: 기존 스크롤 도구가 측정한 위치. 출력: 입력을 가리지 않는 SVG. Vast Forest preview-scroll-guide.tsx의 자체 아이콘을 참고하며 외부 소스 의존성을 두지 않는다. */
import { searchStrings } from "@/constants/strings/search-strings";
export function PageScrollGuide({
  bottom,
  center,
}: {
  bottom: number;
  center: number;
}) {
  return (
    <div
      className="page-scroll-guide"
      style={{ bottom, left: center }}
      role="img"
      aria-label={searchStrings.scrollHint}
    >
      <svg
        width="40"
        height="42"
        viewBox="0 0 40 42"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="8" y="9" width="21" height="30" rx="10.5" />
        <path d="M18.5 10v9" />
        <path className="page-scroll-wheel" d="M18.5 13v3" strokeWidth="3" />
        <path
          className="page-scroll-finger"
          d="M35 24l-8-7-5-10c-.7-1.5-2.8-1.4-3.3.2-.2.6-.1 1.1.1 1.7L22 19"
        />
        <path d="m15 30 3.5 3.5L22 30" />
      </svg>
    </div>
  );
}
