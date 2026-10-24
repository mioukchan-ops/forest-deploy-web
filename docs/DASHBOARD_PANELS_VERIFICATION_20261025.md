# 프로젝트 관리 헤더와 배치 한글 표시 검증

## 결과

IMPLEMENTED + VERIFIED PASS. 운영 반영 완료, 남은 작업 없음.

- 프로젝트 관리 영역에 기존 공통 카드 표면과 header 적용. 전체 보기·스크롤 안내를 헤더에 배치하고 같은 행의 문제 생성 배치 카드와 헤더/전체 카드 높이를 맞췄다.
- 실제 배치 과목·진행 단계·분석·오류 코드를 한글 표시로 변환했다. 원본 API 값과 작업자 동작은 유지하며 진단 코드는 해당 값의 title로 확인한다.
- 변경: `src/app/page.tsx`, `src/styles/dashboard.css`, `src/constants/batch-labels.ts`, `test/batch-labels.test.mjs`, `docs/DESIGN_GUIDE.md`.
- 코드 커밋: `f561cd4b943f6eb52ff12dca0c5e306387fa6ae2`.
- 배포 요청: `05c0c638-ba1c-4ddf-84f5-1aa6ef2f7480` (AI/운영, 소스 백업 선택, DB 백업 미선택).
- 릴리스 `20261025-071634`, 2026-10-25 07:17:32 KST 배포 완료 100%.

## 검증 명령과 원시 결과

원시 증거 폴더: `C:/ForestDeploy/staging/dashboard-panels`.

- `node --test test/batch-labels.test.mjs test/batch-status.test.mjs`: 5개 PASS (`unit.log`).
- `node node_modules/typescript/bin/tsc --noEmit`: 검사용 Next 서버 시작과 동시에 실행한 첫 검사에서는 생성 중인 타입 파일 누락 발생. 서버 준비 후 재검사 exit 0 (`typecheck.log`, `typecheck-retry.log`).
- 변경 TSX/상수 파일 ESLint exit 0 (`lint.log`).
- 정식 배포 빌드 전체 타입 검사/린트/Next build PASS. 전체 테스트 160개, pass 160, fail 0, skip 0 (`build.log`).
- `verify-dashboard-panels.mjs`: 소스/실제 배포본 각각 23개 검사 PASS, errors 0, 실제 업무 실행 요청 0 (`source-ui/results.json`, `compiled-ui/results.json`).
  - 1440×900, 820×1180, 1180×820, 390×844, 844×390, 320×800: 버튼·스크롤 안내가 header 안에 있음, 넓은 화면의 헤더/카드 높이 오차 1px 이내, 가로 넘침 없음.
  - 생명과학·2022년·15번, 과목 PDF 분석 시작, 검증 완료, PDF 문항 경계 확인 필요 표시. 배치 카드 본문에 원본 영문 코드 없음.
  - 실제 마우스 휠 내부 스크롤, 전체 보기 링크 이동, 빈 목록에서 스크롤 안내 숨김, 기존 새로고침 1개·조회 중 중복 방지·실패 후 재시도 PASS.
- `verify-single-refresh-production.ps1`: 실제 운영 읽기 검사 9개 PASS. 배포 버전/릴리스 일치, 공개·로컬 로그인 응답 200, 비인증 상태 API 401, 인증된 프로젝트/배치/서버·DB 조회 200, 공개 JS와 배포 파일 해시 일치 (`production/results.json`).
- 변경 5개 파일의 소스/원본 Git 작업 폴더 해시 일치 (`source-manifest.json`). 코드 패치 `review.patch`, 배포 결과 `final-job.json` 보존.
- 검사용 소스 프로세스 11720/12792, 배포본 검사용 프로세스 13720만 종료. 검사 후 4631/4632 리스너 없음 (`source-cleanup.log`, `fixture-cleanup.log`).

## 검증 범위

Browser plugin이 없어 설치된 Playwright/Chrome 사용. 브라우저 UI 검사는 합성 관리자·자료와 화면 크기 변경이며 물리 모바일 검사는 수행하지 않았다. 실제 운영 검사는 읽기 전용이며 배치 재시작이나 업무 DB 변경은 실행하지 않았다. 이번 화면 수정의 완료를 막는 미검증 항목 없음.
