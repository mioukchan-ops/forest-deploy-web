# 대시보드 카드·배포 백업 스위치 정렬 검증

## 결과

- IMPLEMENTED + VERIFIED PASS. 운영 반영 완료. 남은 작업 없음.
- 대시보드 확인 시간 문구와 전용 CSS 제거. 같은 행의 개발/운영 서버·DB 카드 상단과 높이 일치.
- 배포 카드에서 기존 `소스 백업`, `DB 백업` 문구 왼쪽, 스위치 오른쪽. 문구·백업 선택값·배포 기능 유지.
- 변경 파일: `src/components/dashboard-services.tsx`, `src/styles/dashboard.css`, `src/styles/deploy.css`, `docs/DESIGN_GUIDE.md`.
- 코드 커밋: `d857f8ec4e825d4a790da88a9ed871a6df1ae5d2`.
- 배포 요청: `b6a94cdb-4fa5-467e-950f-94c9ef24b742`, AI, 운영, 소스 백업 선택/DB 백업 미선택.
- 릴리스: `20261025-065247`, 2026-10-25 06:53:49 KST 배포 완료(100%).

## 검증 명령·원시 결과

원시 증거: `C:/ForestDeploy/staging/dashboard-alignment`.

- `node node_modules/typescript/bin/tsc --noEmit`, 변경 컴포넌트 ESLint: exit 0 (`typecheck.log`, `lint.log`).
- 정식 배포 빌드의 전체 typecheck/lint/Next build PASS. 테스트 158개, pass 158, fail 0, skipped 0 (`build.log`).
- `verify-dashboard-alignment.mjs`: 소스 및 실제 배포본 모두 PASS. 기존 새로고침 1개, 강제 조회/중복 클릭 차단/실패 후 재시도, 확인 시간 없음, 직접 자식 카드 4개. 1440×900, 820×1180, 1180×820, 390×844, 844×390에서 같은 행 카드 상단·높이 오차 1px 이내와 가로 넘침 없음 (`source-ui/results.json`, `compiled-ui/results.json`).
- `verify-backup-switch-alignment.mjs`: 소스 및 실제 배포본 모두 PASS. 1440×900, 820×1180, 390×844, 844×390에서 문구 오른쪽에 스위치, 수직 중심 오차 1px 이내. 프로젝트별 선택 독립성, DB 없는 프로젝트 비활성, 운영/개발 요청 값, 취소/준비 실패 차단, 재요청 등 8개 동작 검사 PASS (`source-switches/results.json`, `compiled-switches-retry/results.json`).
- 첫 배포본 스위치 검사에서 브라우저 종료 시 처리 중인 요청의 예외로 종료됐다. 테스트 스크립트에 요청 정리 대기를 추가한 뒤 같은 검사를 다시 실행해 exit 0, errors 0, 실제 업무 변경 요청 0을 확인했다. 제품 코드는 추가 변경하지 않았다.
- `verify-single-refresh-production.ps1`: 실제 운영 읽기 검사 9개 PASS. 배포 버전/릴리스 일치, 공개/로컬 로그인 응답 200, 비인증 상태 조회 401, 인증된 프로젝트·배치·서비스 조회 200, 공개 페이지 JS와 배포 파일 해시 일치 (`production/results.json`).
- 검사용 서버만 종료: 소스 PID 10584/14252, 배포본 PID 8776 및 재검사 PID 1992. 업무 서버·DB 중지 없음 (`source-cleanup.log`, `fixture-cleanup.log`, `retry-cleanup.log`).

## 검증 범위

Browser plugin이 없어 설치된 Playwright/Chrome 사용. UI는 합성 관리자/자료와 브라우저 화면 크기 변경으로 검증했다. 실제 운영 검사는 읽기 전용이며 실제 업무 DB 백업·배포 버튼 실행을 대신하지 않는다. 물리 모바일 기기 검사는 수행하지 않았다. 이번 표시·정렬 수정의 완료를 막는 미검증 항목 없음.
