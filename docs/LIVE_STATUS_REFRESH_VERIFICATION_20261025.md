# 서버·DB 상태 새로고침 검증 — 2026-10-25

## 요청과 변경

사용자가 실시간 서버 연결 확인을 요청한 뒤 새로고침 버튼 방식도 가능하다고 수정했다. 기존 서버 관리/대시보드 전체 새로고침을 유지하면서 대시보드 상태 카드 위에 전용 새로고침을 추가했다. 최근 확인 시각, 확인 중 중복 클릭 방지, 실패 표시와 재시도를 제공한다. 기존 공통 Button/Forest 테마를 재사용했다.

기존 서버 관리 화면은 5초, 대시보드는 15초마다 조회하지만 서버 실행 소유권 자료는 실행기가 약 20초마다 수집하던 구조였다. 이 수집 간격을 지연 없는 실시간으로 표현하지 않는다. 수동 새로고침에서는 등록된 서버의 HTTP 응답도 직접 병렬 확인한다. 자동 조회는 빠른 실행기 상태 읽기를 유지한다. 실행기 기록이 실행 중이어도 응답이 끊기면 상태 확인 불가와 제어 비활성으로 표시한다. 중지 기록과 정상 응답이 모순될 때에도 실행기 확인 전에는 제어를 허용하지 않는다. 단순 응답만으로 임의 프로세스의 소유권이나 정상 로그인을 인정하지 않는다. 요청 대상은 기존 서버 허용 목록의 고정 IP/포트/검증된 경로이며 리다이렉트를 따라가지 않는다. 연결 확인은 읽기 전용, 서버당 최대 2.5초다.

DB/요약의 수동 refresh=1은 인증·환경 검증 뒤 정상 결과의 3초 재사용을 건너뛴다. 일반 자동 조회의 공유는 유지한다. 화면에서 먼저 시작한 오래된 조회가 늦게 끝나 최신 결과를 덮어쓰지 않게 순서를 확인한다. 조회에 실패한 대시보드는 오래된 정상 건수를 비우고 재시도를 제공한다.

변경 파일: `src/lib/server-control.ts`, `src/app/api/servers/route.ts`, `src/app/api/databases/route.ts`, `src/app/api/service-overview/route.ts`, `src/lib/query-repository.ts`, `src/components/service-management.tsx`, `src/components/dashboard-services.tsx`, `src/styles/dashboard.css`, `test/server-control.test.mjs`, `docs/DESIGN_GUIDE.md`.

## 소스 검증

증거 폴더: `C:/ForestDeploy/staging/live-refresh`.

- `node --test test/*.test.mjs`: 155/155 PASS, 실패/건너뜀 0 (`tests.log`). 새 검사는 끊긴 연결, 복구된 응답, 개발 IP/포트 선택, 실행기 기록과 불일치 시 제어 차단, 최초 배포 필요 상태 보존을 검증한다.
- `node node_modules/typescript/bin/tsc --noEmit` 및 `node node_modules/eslint/bin/eslint.js src`: exit 0 (명령 실행 결과 `5fb497`/후속 완료 `7a1080`).
- `verify-live-refresh.mjs`: exit 0, 10개 검사 PASS (`source-ui/results.json`, `source-ui.log`). 전용 버튼의 강제 조회 1회/중복 클릭 차단, 페이지 전체 새로고침 연동, 오류 시 정상 건수 제거/재시도, 서버·DB 관리 강제 조회를 확인했다.
- PC 1440×900, 태블릿 820×1180/1180×820, 휴대폰 390×844/844×390에서 페이지 가로 넘침 없음, 버튼 최소 44px, 기존 카드 순서 유지. 캡처를 직접 확인했다. 실제 물리 기기가 아닌 브라우저 크기 에뮬레이션이다.
- Browser 플러그인이 없어 기존 Playwright/설치 Chrome을 사용했다. 합성 관리자/응답으로 UI 상태 전환을 검사했고 업무 제어 POST 0, 페이지 오류 0이다. 실제 서버를 중지해 장애를 만들거나 DB 자료를 변경하지 않았다.
- 소스 검증용 포트 4631의 부모 PID 12468/자식 7156은 명령·소유 관계를 확인하고 종료했다.
- 원본 수정 파일 9개를 네트워크 Git 원본에 복사하고 SHA-256 일치 확인 (`source-manifest.json`). 다른 프로젝트 소스/DB를 동기화하지 않았다. 실제 diff는 `review.patch`, 커밋은 `commit.log`에 보존했다.

## 운영 반영

코드 커밋 `2a0aebda3ff77512e54cb048a65ca252fa7f16d5`.
배포 작업 `176a1152-db8b-49d4-acee-9fbdf8d7bf18`, AI 요청, 운영, 소스 백업 선택/DB 백업 미선택.

첫 릴리스 `20261025-021053`는 02:11:50 KST에 반영됐고 기존 운영 통합 63건을 통과했다. 그러나 성능 회귀 검사에서 대시보드 반복 조회 2542ms로 500ms 기준을 넘었다 (`performance-after/snapshot-performance.json`, FAIL). 매 자동 조회에 중지된 서버까지 응답을 기다리는 경로가 추가된 것이 원인이었다. 이것을 통과로 처리하지 않았다.

최종 보완 커밋 `afbd2cc05231813e098d6f05aade0d6e69c548b0`, 배포 작업 `e422c1e6-df9b-43dd-a9af-ed0aa51f1220`. HTTP 연결 확인은 사용자가 선택한 수동 새로고침에만 수행하고 자동 조회는 기존 빠른 실행기 상태 읽기를 유지하도록 바꿨다. 수동으로 발견한 연결 불일치는 같은 실행기 스냅샷의 자동 조회에서 지워지지 않으며 새로운 실행기 자료 또는 성공한 수동 검사 후 해제한다. 보관 범위는 허용 목록의 최대 15개 환경/서버 키뿐이다.

이 보완 후 다시 전체 155/155 테스트, 타입/린트 exit 0 (`tests-final.log`, `typecheck-final.log`, `lint-final.log`). 최종 수정 파일 10개의 SHA-256 일치 확인은 `final/source-manifest.json`이다. 앞선 개발 ERP 배포와 동시에 빌드하지 않고 기존 대기열 순서를 유지했다.

최종 릴리스 `20261025-023747`, 2026-10-25 02:38:57 KST deployed/100% (`final/final-job.json`, `final/build.log`). 빌드에서도 155/155 테스트와 타입·린트·Next.js 빌드를 통과했다.

- `verify-service-controls-production.ps1`에 최종 JobId/Revision을 전달: 최종 exit 0, 63/63 PASS (`final/production-final/service-controls-results.json`, `final/production-final.log`). 운영 웹 8개/DB 4개 실행 중, 개발 ERP 실행 중/로그인 200, 공개 자산 해시·소스 백업 무결성, 익명/잘못된 요청 차단과 작업 생성 0 확인.
- 위 통합 검사의 앞선 2회는 개발 백업 목록이 기존 7초 제한을 넘으며 unavailable을 반환해 FAIL이었다. `final/production-attempt-1`, `production-attempt-2`에 원시 기록을 보존했다. 고정 읽기 명령의 15초 진단도 한 차례 시간 초과 후, 재진단에서 3084ms/status ok로 회복했다 (`final/development-read-diagnostic.json`). 제한 시간을 늘리거나 실패를 정상으로 바꾸지 않았다. 이 상태에서 다시 실행한 63개 검사는 통과했다.
- 배포된 `server.js`의 별도 검증 인스턴스에서 `verify-management-sort.mjs` 42/42 및 `verify-live-refresh.mjs` 10/10, exit 0 PASS (`final/compiled-release/management-sort-results.json`, `final/compiled-refresh/results.json`). 업무 실행 POST 0, 페이지 오류 0. 합성 관리자/자료이며 실제 사용자의 로그인 세션 검사를 대신하지 않는다.
- `verify-live-refresh-api.ps1`: 실제 운영 토큰으로 강제 조회 5경로 200 및 익명 접근 3경로 401, 8/8 PASS (`final/forced-api/live-refresh-api.json`). 운영 서버 8개와 DB 4개 실행 중을 확인했다. 개발 ERP의 일시 응답 지연은 unknown으로 표시됐고, 후속 일반 통합 검사에서는 running/로그인 200으로 확인됐다. 새로고침은 실제 결과에 따라 확인 불가를 표시하며 정상으로 꾸미지 않는다.
- 소유 명령/포트를 대조한 검증 PID 15136을 종료했다. 포트 4631/4632 잔여 리스너 없음 (`final/fixture-cleanup.log`). 업무 웹/DB를 검증 목적으로 중지하지 않았다.

## 속도 회귀 및 외부 상태

최종 `final/performance-after/snapshot-performance.json`의 전체 반복 조회 500ms 기준은 FAIL이다. 대시보드 반복 16ms, 개발 DB 10ms, 운영 백업 13ms, 대시보드→개발 DB 공유 7ms로 해당 개선은 유지됐다. 운영 DB 반복 3678ms, 개발 파일 반복 7134ms는 기준을 넘었다. 첫 개발 파일 조회도 7052ms로 기존 원격 조회 제한에 도달했다. 실패/확인 불가 결과는 원래 캐시하지 않고 다시 확인한다.

같은 시각 별도 개발 ERP 빌드 `e70be262-f889-4572-9a72-b7484147b75b`가 운영 PC에서 실행 중이었다. 이것만으로 모든 지연의 원인을 단정하지 않는다.

응답 상태까지 기록한 추가 진단 (`final/performance-diagnostic/snapshot-performance.json`)에서는 개발 DB 반복 10ms, 운영 DB 7ms, 대시보드 8ms, 운영 백업 27ms, 화면 간 개발 DB 공유 12ms였다. 정상 DB 상태는 실행/중지로 확인됐으며 재사용 효과를 확인했다. 개발 파일은 최초 7029ms에 availability=unavailable, 재조회 2094ms에 available로 회복했다. 최초 실패 결과를 재사용하지 않아 다시 원격 조회한 것으로 확인했다. 따라서 **전체 500ms 성능 기준은 여전히 FAIL**이며, 정상 조회 공유와 새로고침 동작 통과를 전체 환경의 지연 해결로 확대 해석하지 않는다. 초기 원격 조회의 1~8초 및 간헐적인 개발 파일 시간 초과는 별도 확인 대상이다. 검사 기준을 낮추지 않았다.

선행 개발 ERP 배포 `b9ee8022-20c5-4842-833a-b93871721321`는 02:31:32 KST `DEV_COMMAND_FAILED`로 종료됐다 (`final/preceding-erp-job.json`). 해당 작업을 취소/변경/재시작하지 않았으며, 이후 ERP 로그인 200을 확인했다. 별도 ERP 배포 실패 원인은 이번 버튼 변경으로 해결했다고 보고하지 않는다.

## 판정과 확인 범위

- 요청한 새로고침 버튼/실제 연결 재확인: IMPLEMENTED + VERIFIED PASS, 운영 반영 완료. 기능 작업의 남은 항목 없음.
- 타입/린트/155개 테스트, 실제 운영 통합 63개, 배포본 UI 42+10개, 강제 조회/인증 8개: PASS. 원시 로그와 위 제한을 함께 보존한다.
- 전체 조회 속도 500ms 기준: VERIFIED FAIL. 개발 백업 원격 조회의 간헐 지연 원인과 별도 ERP 배포 실패 원인은 해결하지 않았다.
- 실제 사용자 계정 세션의 체감 속도, 물리 휴대폰 사용성: NOT_VERIFIED. 합성 인증 브라우저 및 AI 토큰을 이용한 실제 운영 읽기 결과와 구분한다.
