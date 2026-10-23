/**
 * @file vastForest-erp/src/features/website/components/forest-mountain-background.tsx
 * 역할: 숲 뒤에 먼 산·가운데 능선·가까운 산자락을 겹쳐 깊이감을 만든다.
 * 입력: 장면의 고유 SVG 식별자. 출력: 재생 훅에서 차례로 표시할 세 겹의 푸른 산.
 * 실패·수정 주의: 나무보다 먼저 그려 배경에 둔다. 색상은 중앙 토큰, 등장 시간은 숲 설정에서 관리한다.
 */
/** 능선 아래를 비워 산자락이 숲과 안개에 자연스럽게 이어지게 한다. */
export function ForestMountainBackground({
  prefix,
}: {
  /** 같은 문서의 다른 숲과 그라데이션 이름이 겹치지 않게 한다. */ prefix: string;
}) {
  return (
    <g aria-hidden="true">
      <defs>
        {["far", "middle", "near"].map((depth) => (
          <linearGradient
            key={depth}
            id={`${prefix}-mountain-${depth}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop
              stopColor={`var(--forest-mountain-${depth})`}
              stopOpacity=".9"
            />
            <stop
              offset=".55"
              stopColor={`var(--forest-mountain-${depth})`}
              stopOpacity=".65"
            />
            <stop
              offset="1"
              stopColor={`var(--forest-mountain-${depth})`}
              stopOpacity="0"
            />
          </linearGradient>
        ))}
      </defs>
      <g data-forest-mountain>
        <path
          d="M-30 343Q69 301 155 245L204 194 239 210 304 155 343 173 410 99 456 128 514 73 553 108 590 80 669 156 714 139 780 202 832 170 894 103 934 125 979 111 1051 214Q1123 252 1230 342V450H-30Z"
          fill={`url(#${prefix}-mountain-far)`}
        />
        <path
          d="m514 73 39 35 37-28-36 81-43-19-50 86 27-91Zm380 30 40 22 45-14-28 55-34-6-28 45 18-57Z"
          fill="var(--forest-mountain-highlight)"
          opacity=".22"
        />
      </g>
      <g data-forest-mountain>
        <path
          d="M-30 375Q75 330 169 274L232 222 281 239 348 184 394 217 441 180 523 244 573 217 639 165 687 194 731 182 796 255 851 233 896 256 981 187 1021 223 1092 258Q1162 310 1230 357V465H-30Z"
          fill={`url(#${prefix}-mountain-middle)`}
        />
      </g>
      <g data-forest-mountain>
        <path
          d="M-30 407Q103 360 199 327T354 262Q379 248 407 263L469 293 523 265Q560 252 599 278L660 317Q699 335 743 292L806 249Q833 234 868 257L931 288Q1037 294 1230 403V480H-30Z"
          fill={`url(#${prefix}-mountain-near)`}
        />
      </g>
    </g>
  );
}
