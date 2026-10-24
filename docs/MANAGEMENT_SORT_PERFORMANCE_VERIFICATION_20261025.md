# 관리 목록 정렬 및 조회 성능 검증 — 2026-10-25

## 변경 범위

- 배포 기록 기간 퀵버튼: 전체 → 오늘 → 최근 7일 → 최근 30일. 검색 적용과 날짜 초기화 동작 유지.
- 서버/DB: 프로젝트명·서버/DB 상태·최근 실행. DB 백업/파일: 프로젝트명·백업 상태·마지막 백업·크기.
- 기존 동관리 공통 정렬 버튼을 사용하며 오름차순 → 내림차순 → 해제, 선택 순서에 따른 복합 정렬을 지원한다. 전체 자료를 먼저 정렬하고 기존 내부 스크롤로 3개씩 펼친다. 정렬/환경 전환은 스크롤을 초기화하고 자동 상태 갱신은 선택을 보존한다.
- 실제 휴대폰 Tab 검사에서 마지막 정렬 버튼이 일부 가려지는 문제를 발견했다. 공통 CardSortControls의 onFocus에서 scrollIntoView(nearest)하여 키보드 접근을 보완했다. 새 디자인/컴포넌트를 만들지 않았다.
- 공통 서버 상태 조회 저장소로 동시에 요청한 DB/개발 파일 상태 수집을 공유하고 정상 결과만 3초 재사용한다. 실패는 재시도하며 대시보드에는 보관 시간을 중첩하지 않는다. 작업 접수/명시적 파일 새로고침은 관련 저장분을 무효화한다.
- 운영 백업 상태 조회는 개발 PC 가용성 SSH 검사를 생략한다. 개발 환경은 기존 검사를 유지하고 환경 전환 뒤 해당 환경의 조회 완료 전에는 실행할 수 없다. 전체 작업 목록을 유지하여 기존 동시 작업 잠금을 보존한다.
- 인증/권한 응답을 캐시하지 않았으며 DB 스키마·업무 자료·일정을 변경하지 않았다.

## 실제 수정 위치

`src/app/history/history-search.tsx`, `src/components/service-management.tsx`, `src/app/backups/page.tsx`, `src/app/files/page.tsx`, `src/shared/components/card-sort-controls.tsx`, `src/components/manual-backup-action.tsx`, `src/lib/status-read-repository.ts`, `src/lib/database-control.ts`, `src/lib/file-backup-list.ts`, `src/app/api/service-overview/route.ts`, `src/app/api/databases/actions/route.ts`, `src/app/api/servers/actions/route.ts`, `src/app/api/manual-backups/route.ts`, `src/app/api/files/route.ts`, `test/status-read-repository.test.mjs`, `docs/DESIGN_GUIDE.md`.

수정 원본은 `D:/ForestFiles/ForestDeploy/source`이며 같은 16개 파일을 네트워크 Git 원본에 복사하고 SHA-256 일치를 확인했다. 다른 프로젝트 소스는 동기화하지 않았다.

## 원인과 수정 전 증거

원시 증거 폴더: `C:/ForestDeploy/staging/management-sort`.

실제 운영 API를 읽기 전용으로 측정해 개발 DB/개발 파일 상태의 반복 원격 수집과 운영 백업 화면의 불필요한 개발 PC 검사를 확인했다. `performance-before/snapshot-performance.json`은 반복 조회 500ms 기준으로 FAIL이며 수정 필요성을 재현했다.

| 조회 | 수정 전 최초 | 수정 전 반복 |
| --- | ---: | ---: |
| 개발 DB | 3289ms | 3588ms |
| 운영 DB | 1205ms | 1191ms |
| 개발 파일 | 2920ms | 1745ms |
| 대시보드 상태 | 3845ms | 150ms |
| 운영 수동 백업 상태 | 2816ms | 15ms |

별도 36회 기초 측정은 `C:/ForestDeploy/staging/read-performance/read-api-timings.json`에 보존했다. 원격 명령을 한 번에 모으는 실험은 더 빠르지 않아 제품 코드에 적용하지 않았다.

## 정적 검사 및 소스 실행 검증

- Node `--test test/*.test.mjs`: 154/154 PASS, 실패/건너뜀 0 (`tests.log`). 동시 수집 1회, 개발/운영 분리, 3초 만료, 실패 재시도, 작업 무효화 중 오래된 결과의 덮어쓰기 방지를 검증한다.
- `node node_modules/typescript/bin/tsc --noEmit`: exit 0 (`typecheck-final.log`).
- `node node_modules/eslint/bin/eslint.js src`: exit 0 (`lint-final.log`).
- `verify-management-sort.mjs`: 42/42 PASS (`management-sort-results.json`). 4개 화면 × PC/태블릿 세로·가로/휴대폰 세로·가로, 실제 Tab 마지막 정렬 버튼 접근, 정렬 사이클·복합 우선순위·전체 정렬 후 스크롤·환경 전환·갱신 보존을 검사했다. 스크롤 추가 조회 0, 업무 실행 POST 0, 페이지 오류 0.
- `history-quick-order-results.json`: 오늘/7일/30일/전체 초기화 및 적용 PASS.
- 실제 Tab 문제의 수정 전 증거는 `management-sort-keyboard-before.json`. 원본 디자인과 최종 화면 캡처도 같은 증거 폴더에 보존했다.
- 소스 서버의 실제 조회 경로 검사는 `source-read-results.json`: 개발 DB 반복 24ms, 운영 DB 22ms, 개발 파일 25ms, 운영 백업 30ms. 최초 요청에는 개발 서버 컴파일 시간이 포함되어 운영 성능 수치로 사용하지 않는다.
- 인증이 필요한 UI는 전용 합성 관리자와 데이터로 검증했다. 원격 업무 실행/DB 백업/이관을 수행하지 않았다. 브라우저 도구가 없어 기존 Playwright와 설치 Chrome을 사용했다. 화면 크기 검사는 브라우저 에뮬레이션이며 실제 휴대폰 검사가 아니다.
- 초기 검사 도구에서 Origin 누락 및 환경 전환 후 옛 이름으로 찾는 문제가 있었으며 검사 도구를 보완한 뒤 재실행했다. 해당 실패를 제품 결함이나 통과로 숨기지 않는다.

## 운영 반영 및 최종 검증

코드 커밋: `c1eff8f8c0b24c748074e5624ee032def7c1048b`.
배포 작업: `8f7bb81e-f63e-400c-ad14-5684c992b6b4` (AI, 운영, 소스 백업 선택, DB 백업 미선택).

운영 릴리스 `20261025-014828`, 2026-10-25 01:49:28 KST에 deployed/100% 확인. 기존 Stage/Activate 경로로 반영했다. `final-job.json`, `build.log`, `source-manifest.json`, `review.patch`, `commit.log`에 원시 기록을 보존했다. 빌드 실행기에서도 타입/린트/154개 테스트/Next.js production build를 통과했다.

- `verify-service-controls-production.ps1 -JobId 8f7bb81e-f63e-400c-ad14-5684c992b6b4 -Revision c1eff8f8c0b24c748074e5624ee032def7c1048b`: exit 0, 63/63 PASS (`production-final/service-controls-results.json`, `production-final.log`). 내부/공개 조회 200, 익명 접근 401/403, 유효하지 않은 요청 차단과 작업 생성 0, 공개 정적 파일 SHA-256 일치, 배포 전 소스 백업 존재/무결성을 확인했다. 기존 운영 웹 8개/DB 4개 실행 중, 개발 ERP 웹/DB 실행 중을 읽기 전용으로 확인했다. 기존 백업 기록은 보존됐다.
- 배포 릴리스의 `server.js`를 별도 검증 포트 4632에서 실행하여 `verify-management-sort.mjs` 42/42, `verify-deploy-status-sort.mjs` 16/16 PASS. `compiled-release/management-sort-results.json`, `compiled-deploy-regression/deploy-status-sort-results.json`에 저장. 업무 실행 POST 0, 페이지 오류 0. 기존 배포 환경 필터/정렬도 회귀 검사했다.
- `verify-history-quick-order.mjs` 3/3 PASS, exit 0 (`compiled-history-final/history-quick-order-results.json`, `compiled-history-final.log`). 첫 실행에서 화면 검사는 통과했으나 브라우저 종료 시 진행 중인 테스트용 route.fetch가 Request context disposed 오류를 냈다. `context.unrouteAll({behavior: 'wait'})`로 진행 중인 조회를 기다린 뒤 종료하도록 검사 도구를 수정하고 통과했다. 제품 코드를 다시 수정하지 않았다. 진단 로그의 임시 합성 세션 쿠키는 가렸다.
- 소스/컴파일된 검증 프로세스는 소유 PID·명령·포트를 대조해 종료했다 (`fixture-cleanup.log`). 운영 서비스는 중지하지 않았다.

## 운영 성능 결과

`measure-snapshot-performance.ps1 -Evidence C:/ForestDeploy/staging/management-sort/performance-after`: exit 0, PASS. 3.2초를 기다려 이전 결과가 만료된 뒤 최초/연속 요청을 분리했다. 모든 응답 200이며 반복 조회 500ms 기준을 통과했다.

| 조회 | 수정 후 최초 | 수정 후 반복 | 수정 전 반복 |
| --- | ---: | ---: | ---: |
| 개발 DB | 3962ms | 11ms | 3588ms |
| 운영 DB | 826ms | 7ms | 1191ms |
| 개발 파일 | 1711ms | 7ms | 1745ms |
| 대시보드 상태 | 2494ms | 9ms | 150ms |
| 운영 수동 백업 상태 | 14ms | 12ms | 15ms |

대시보드 조회 직후 개발 DB를 별도 API로 조회한 결과도 6ms로, 실제 배포 결과에서 화면 간 상태 공유가 동작함을 확인했다. 운영 백업의 최초 조회는 2816ms에서 14ms로 감소했다. 잘못된 환경 400/익명 warm 조회 401도 확인했다. 원시 결과: `performance-after/snapshot-performance.json`, `performance-after.log`.

성능 숫자는 실제 운영 API에 허용된 AI 토큰으로 접근한 로컬 측정이며, 사람의 로그인 세션 검증 시간/인터넷 왕복/화면 전체 표시 시간을 뜻하지 않는다. 실제 사용자 계정의 체감 시간은 별도로 측정하지 않았다. 최초 원격 조회의 1~4초는 남아 있으며 단일 측정이므로 평균/최악 시간으로 일반화하지 않는다. 정상 결과를 3초 재사용하는 것이므로 상태가 최대 그만큼 늦게 보일 수 있다. 접근 권한 검사와 실행 전 검증은 유지한다.

## 판정

IMPLEMENTED + VERIFIED PASS. 요청한 정렬/검색 순서/조회 중복 감소와 적용 범위의 회귀 검증을 완료했다. 현재 변경의 남은 작업 없음. 실제 사용자 로그인 세션의 체감 시간과 물리 휴대폰 사용성은 NOT_VERIFIED이며, 합성 인증 브라우저 및 실제 운영 API 결과와 구분한다. 원격 DB 자료 변경/실제 시작·중지/수동 백업/이관은 이번 성능 검사를 위해 실행하지 않았다.
