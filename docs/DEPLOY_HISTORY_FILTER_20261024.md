# 배포 기록 요청자 검색

- 변경 위치: `src/app/history/history-search.tsx`. 기존 `SearchPanel`의 필터 영역에 요청자 선택을 추가했다. 선택지는 전체, 사람(웹), AI이다. 프로젝트 카드 제목에는 공통 서버 아이콘·정렬 클래스를 사용한다.
- 검색 버튼을 누르면 기존 기간·프로젝트명 조건과 요청자 조건을 함께 적용한다. 기본값 전체는 요청 경로가 기록되지 않은 과거 배포도 포함한다.
- 카드의 `requestSource=web` 표기를 사람(웹)으로 맞췄다. `ai`는 AI, 출처가 없는 과거 기록은 기존 확인 불가 표시를 유지한다. 기록 원본/API는 변경하지 않았다.
- 검증: TypeScript `tsc --noEmit` 및 ESLint 해당 화면 검사 통과. 격리 개발 서버 `127.0.0.1:4631`에서 브라우저 1440×900, 390×844, 844×390의 전체/사람/AI 검색과 설정 제목·가로 넘침을 확인했다. 결과 `C:/ForestDeploy/staging/history-source-filter/results.json`: `passed:true`, `mutations:0`, `errors:[]`.
- 설정 화면 분석·수정: `src/app/settings/page.tsx`는 운영 등록 프로젝트의 ID와 실행 방식만 보여준다. 제목을 실제 내용에 맞게 `배포 대상 정보`로 바꾸고 불필요한 새로고침 버튼과 변경 안내를 제거했다. 저장 API와 편집 컨트롤은 없다. 실제 등록 변경은 운영 `C:/ForestServer/config/projects.json`과 Stage/Activate 계약 검증이 필요하므로 이 화면에 임의 편집을 추가하지 않았다.
