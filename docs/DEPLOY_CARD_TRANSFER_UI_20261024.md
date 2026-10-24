# 배포 요청 카드와 데이터 이관 확인창

- 배포 화면 `src/app/deploy/page.tsx`: 요청 상태의 각 배포 작업을 독립 `erp-card`로 표시한다. 카드 헤더에는 프로젝트명, 서버 아이콘, 진행률을 두고 본문에는 단계·시간·요청 정보, 푸터에는 해당 작업의 복구 또는 재요청 버튼을 둔다. 페이지 헤더의 새로고침은 요청 상태를 최신 조회하며 선택한 프로젝트와 입력은 유지한다. 오래된 데이터 경고는 카드 목록 위에 유지한다.
- `src/styles/deploy.css`: 위 카드와 섹션에 한정한 배치 규칙을 적용하고 기존 Forest 색상·글자 토큰을 재사용한다. 요청 카드는 가용 폭이 충분한 PC에서 3열, 태블릿에서 2열, 휴대폰 세로에서 1열로 놓으며 좁은 사이드바 구성에서는 카드 최소 폭을 우선한다.
- 3열 카드 헤더의 환경명은 한 단어로 표시하고 긴 프로젝트명은 자연스럽게 감싼다. 작업 버튼이 있는 카드는 같은 행의 푸터를 하단에 맞추며, 오류 코드 항목명은 줄바꿈하지 않는다. 알려진 `checking` 단계는 `상태 확인`으로 표시한다.
- `src/app/database-transfer/page.tsx`, `src/styles/database-transfer.css`: 공통 `modal-body` 클래스로 백업 선택창과 이관 확인창에 원본 모달의 본문 여백을 적용한다. `fieldset`의 grid/legend 조합이 만든 빈 공간은 일반 fieldset 배치로 정리하고 Forest 글자 토큰을 유지한다. 이관 요청 동작과 데이터 계약은 바꾸지 않는다.
- 검증: `tsc --noEmit`, 관련 파일 ESLint, 격리된 Chrome/Playwright 화면 검증. 브라우저 원시 결과는 `C:/ForestDeploy/staging/manual-backups/ui-results.json`과 화면 크기별 PNG에 저장한다. 이관 API의 POST는 테스트에서 차단하며 실제 데이터 이관은 실행하지 않는다.
