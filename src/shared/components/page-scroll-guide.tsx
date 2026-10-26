/** 본문 하단 중앙에 큰숲 홈페이지와 같은 마우스·휠 안내를 표시한다. 기존 스크롤 좌표를 사용하며 입력을 가로채지 않는다. */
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
      <span className="page-scroll-mouse-outline" aria-hidden="true"><i /></span>
    </div>
  );
}
