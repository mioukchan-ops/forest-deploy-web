# 조회 값이 없는 경우의 표시

- 수정 위치: `src/app/page.tsx`, `src/components/dashboard-services.tsx`, `src/components/card-job-progress.tsx`.
- 프로젝트 요약·서버/DB 요약·작업 진행률의 데이터가 없으면 값 영역을 빈칸으로 표시한다. 숫자 `0`과 실제 조회 실패 안내는 유지한다.
- 검색 입력의 안내 문구, 기간·범위 기호, 업무 상태 문구는 변경하지 않는다.
