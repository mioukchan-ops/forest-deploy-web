/**
 * @file vastForest-erp/src/features/website/components/forest-tree-shapes.tsx
 * 역할: 숲에서 반복 사용하는 입체적인 활엽수·침엽수 벡터 원본을 정의한다.
 * 입력: 현재 장면의 고유 SVG 식별자. 출력: 음영과 가지가 있는 재사용 SVG 정의.
 * 실패·수정 주의: 뿌리는 좌표 0,0이다. 색상 원본은 design-tokens.css의 forest 토큰에서 관리한다.
 */
/** 같은 나무 원본을 use로 재사용해 나무마다 많은 잎 요소를 복사하지 않는다. */
export function ForestTreeShapes({
  prefix,
}: {
  /** 여러 장면을 함께 표시해도 충돌하지 않는 이름이다. */ prefix: string;
}) {
  return (
    <defs>
      {["leaf", "sage", "pine"].map((tone, index) => (
        <radialGradient
          key={tone}
          id={`${prefix}-leaves-${index}`}
          cx="28%"
          cy="22%"
          r="78%"
        >
          <stop offset="0" stopColor={`var(--forest-${tone}-light)`} />
          <stop offset="0.48" stopColor={`var(--forest-${tone}-mid)`} />
          <stop offset="1" stopColor={`var(--forest-${tone}-dark)`} />
        </radialGradient>
      ))}
      <linearGradient id={`${prefix}-bark`} x1="0" x2="1">
        <stop stopColor="var(--forest-bark-light)" />
        <stop offset="1" stopColor="var(--forest-bark-dark)" />
      </linearGradient>
      <g id={`${prefix}-broadleaf`}>
        <path
          d="M-5 0-3-86-29-120-24-121 2-93 20-143 24-140 7-83 8 0Z"
          fill={`url(#${prefix}-bark)`}
        />
        <path
          d="M-6-171C-30-181-52-164-50-147-75-148-90-122-75-106-95-91-79-62-59-65-61-41-24-35-7-46 12-32 46-45 47-61 74-55 91-85 75-101 91-122 71-149 49-145 50-167 23-185-6-171Z"
          fill="var(--tree-canopy)"
        />
        <g fill="var(--tree-light)">
          <path
            opacity=".46"
            d="M-42-143C-48-161-23-175-9-160-2-150-13-140-27-139Z"
          />
          <path
            opacity=".36"
            d="M-71-112C-72-132-51-144-36-130-30-114-44-107-59-108Z"
          />
          <path
            opacity=".32"
            d="M-25-121C-36-142-7-160 9-145 24-131 12-109-7-111Z"
          />
          <path
            opacity=".26"
            d="M15-151C21-169 48-157 43-140 41-128 26-129 15-135Z"
          />
          <path
            opacity=".22"
            d="M-61-83C-57-108-29-112-21-93-17-80-38-65-54-75Z"
          />
          <path
            opacity=".19"
            d="M19-113C18-134 44-142 56-123 63-106 37-98 26-103Z"
          />
        </g>
        <g
          fill="none"
          stroke="var(--tree-light)"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity=".35"
        >
          <path d="m-33-153 6-3m12-5 4 2m-46 33 7-3m10-5 4-1m15-3 6-3m12-7 5 2m17-14 6 2m9 23 6 3m-23-5 4 1m-18 5 5 2m-18 15 5-3m-27 15 6-2m39 20 6-3m30-13 5 1m-62 24 5 1" />
        </g>
        <path d="M-6-9-4-49 2-67 7-48 8-9Z" fill={`url(#${prefix}-bark)`} />
        <path
          d="m1-45-22-16m24 3 18-17"
          fill="none"
          stroke="var(--forest-bark-light)"
          strokeWidth="2"
          opacity=".7"
        />
      </g>
      <g id={`${prefix}-conifer`}>
        <path d="M-4 0-1-130 4-130 7 0Z" fill={`url(#${prefix}-bark)`} />
        <path
          d="M0-204-14-173-7-175-25-151-13-154-36-126-25-129-50-100-35-103-62-69-50-70-68-46C-39-36 29-35 64-49L46-73 56-70 32-105 44-101 23-131 34-126 11-157 22-151 6-176 12-172Z"
          fill="var(--tree-canopy)"
        />
        <g fill="var(--tree-light)">
          <path opacity=".65" d="M0-198-10-175 0-180 5-177Z" />
          <path opacity=".5" d="M-1-176-20-153-9-157 0-165 11-157Z" />
          <path opacity=".4" d="M-2-151-29-130-19-132-3-142 20-133 10-144Z" />
          <path opacity=".31" d="M-3-123-42-103-28-104-8-114 21-105 8-116Z" />
          <path opacity=".24" d="M-3-94-54-71-40-75-10-86 28-77 12-87Z" />
          <path opacity=".18" d="M-4-64-61-48-44-50-10-56 25-49 10-58Z" />
        </g>
        <g fill="none" stroke="var(--tree-dark)" strokeWidth="2" opacity=".32">
          <path d="m2-168 6 7m-9 17 16 9m-12 14 23 14m-22 13 35 17m-34 13 41 18" />
        </g>
      </g>
    </defs>
  );
}
