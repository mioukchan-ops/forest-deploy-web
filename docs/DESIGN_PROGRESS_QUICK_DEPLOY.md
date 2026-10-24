# 배포 화면 정돈 · 진행률 · 빠른 배포 · 검색 (2026-10-24)

## 요청과 구현 범위

- 동관리 웹의 승인된 모니터/로고/사이드바/공통 컨트롤을 보존하고, 배포·백업 카드의 제목 띠와 본문 간격을 원본 패턴에 맞춘다.
- 배포 진행률은 실제 작업 단계 기준으로 표시한다. 시간에 따라 임의 증가하지 않는다. 실패 시 마지막 단계/진행률/사유를 보존하고 성공 후에만 100%가 된다.
- 예상 실행시간은 동일 프로젝트·개발/운영·작업 종류·백업 선택의 최근 성공 5건 중 중앙값이다. 유효 기록 3건 미만은 예측하지 않는다. 대기시간은 별도 표시하고 예상 초과도 완료로 표시하지 않는다.
- 프로젝트/대시보드에서 개발 Git 변경 상태를 명시적으로 조회한다. HEAD와 마지막 성공 배포 버전을 비교하며 개발 작업 완료나 현재 운영 상태를 단정하지 않는다. 파일 내용·비밀 파일명은 이 응답에 포함하지 않는다.
- 빠른 배포 링크는 프로젝트/환경 선택과 변경 파일 조회까지만 수행한다. 커밋/배포는 기존 관리자 검토 및 실행 흐름을 유지한다.
- 배포 기록은 공통 SearchPanel/SearchDates로 기간 퀵버튼·시작일·종료일·프로젝트명을 검색한다. 프로젝트와 백업 목록도 같은 검색영역을 사용한다.
- 정기 DB 백업 설정은 PC/태블릿에서 한 줄, 모바일에서 항목별 한 줄로 표시한다. 예약 API와 실제 백업 실행 정책은 바꾸지 않는다.

## 실제 수정 경계

`src/app/deploy/page.tsx`, `src/styles/deploy.css`: 카드 제목/본문, 자동 상태 갱신, 진행률, 시간, 빠른 배포 링크.

`src/lib/deploy-progress.ts`, `src/lib/deploy-runner.ts`, `tools/build-worker.mjs`: 공통 상태 계약, 실제 단계 저장, 과거 작업 정규화, 통계 기반 예상시간.

`src/lib/git-changes.ts`, `src/lib/project-deploy-status.ts`, `src/app/api/projects/status/route.ts`: 승인된 공유 프로젝트의 가벼운 Git 요약과 마지막 성공 버전 비교. 개별 Git 명령 3초 상한, 변경 내용을 해시하는 기존 커밋 검토와 분리한다. 미추적 폴더는 변경 있음으로 표시하되 정확한 파일 수를 추측하지 않는다.

`src/components/project-development-status.tsx`, `src/app/page.tsx`, `src/app/projects/page.tsx`, `src/styles/dashboard.css`, `src/styles/projects.css`: 같은 조회/빠른 배포 UI 재사용. 초기 화면 로딩에 Git 전체 조회를 추가하지 않는다.

`src/app/backups/page.tsx`, `src/styles/backups.css`: 공통 카드/검색과 한 줄 예약 설정.

`src/app/history/page.tsx`, `src/app/history/history-search.tsx`, `src/styles/operations.css`, `src/lib/operations-overview.ts`: 보관된 배포 기록 검색. 한국시간 시작일 포함/종료 다음날 제외.

## 디자인 비교 근거

원본 `replica/screens/S02-desktop.png` 및 동관리 `dong-card-surfaces.css`/`dong-dashboard.css`의 제목 띠·테마색·간격을 확인했다. 기존 배포 화면은 제목 띠가 없었고 백업 일정 입력/저장 정보 구분이 약했다. 기존 `erp-card`, `dong-query-card`, `SearchPanel`, `SearchDates`, `Input`, `Button`, `SwitchField`를 사용하며 공통 원본 파일을 자동 동기화하지 않는다.

## 검증 증거

증거 루트: `C:/ForestDeploy/staging/design-progress/`.

- `unit-tests.log`: Node 테스트 원시 결과. `typecheck.log`, `lint.log`: 전체 정적 검사 원시 결과.
- `contrast.log`: 기존 테마의 본문/배경 색 대비 4쌍 AA 통과.
- `progress/results.json`, `progress-e2e.log`: 격리된 실제 상태 파일→API→자동 화면 갱신, 0/10/95/100%, 실패 95% 유지, 통신 실패 후 이전 상태 보존, 예상시간 초과, 실제 터치 이벤트 스크롤. 320~1440px 및 밝기 모드 검증.
- `history-search-results.json`, `quick-deploy-link-results.json`: 기록 검색 및 링크 검증 결과.
- `regression-backup/`: 백업 옵션 4조합과 예약 설정/충돌/비인증 회귀 검사.

Browser 플러그인이 제공되지 않아 기존 Playwright/Chrome을 사용했다. 관리자 인증 제공자만 격리 대역을 사용하고 상태/검색/예약/요청 API는 실제 앱 구현을 실행한다. 테스트 큐와 예약 파일은 운영과 다른 `C:/ForestDeploy/verification/design-progress`에 둔다. 이는 물리 기기나 실제 운영 관리자 로그인 검증을 대신하지 않는다.

운영 반영 및 컴파일된 배포 결과는 실제 완료 후 아래에 기록한다.
