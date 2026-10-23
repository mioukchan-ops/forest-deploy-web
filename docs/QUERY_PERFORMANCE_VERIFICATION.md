# 대시보드 배치 정렬과 조회 성능 — 2026-10-24

## 범위와 관찰

배포 웹의 대시보드 배치 값 우측 정렬, 공통 조회 저장소, 중복 조회/인증과 표시 지연 개선. 다른 프로젝트 소스·DB·인증 제공자 설정은 변경하지 않았다. Next 16.3.8/React 19.3.0의 기존 구조를 사용한다.

현재 조회는 DB RPC가 아니다. 자체 API가 운영 파일을 읽으며, 기존 Vast 관리자 권한은 `http://127.0.0.1:3500/api/admin/context`에서 확인한다. 실제 DB 스키마나 RPC를 새로 만들지 않았다.

수정 전 운영 빌드 558cae8의 격리 실행에서 재현:

- 대시보드 접속당 API 6건. `/api/batch`는 화면과 알림에서 2회 호출.
- 메뉴 6개를 자동 사전 조회하면서 RSC 요청 12건이 추가 발생. 해당 요청들을 포함한 제공자 관리자 확인 20회/재접속(3회 모두 같음).
- 프로필 API는 proxy와 route에서 동일 권한 확인을 2회 수행.
- 배치 카드의 마지막 작업/현재 작업/진행 단계/분석 상태/마지막 활동 값이 좌측 정렬.
- 프로젝트 API를 2.5초 늦추면 이미 도착한 배치 상태도 목록 완료까지 표시하지 못함.
- 실제 프로젝트 폴더 스캔 단독 5회 측정: 82/30/28/27/27ms. 이 측정에서는 별도 파일 캐시를 추가할 근거가 없어 배포 직전 최신 소스 확인을 그대로 유지.

## 변경 위치와 호출 계약

| 화면/독자 | 조회 경로 | 공통 처리 |
| --- | --- | --- |
| 대시보드 | `/api/projects`, `/api/batch` | 각각 표시, 알림과 배치 결과 공유 |
| 배포 화면 | `/api/projects`, `/api/deploy/status`, `/api/git?projectId=...` | 공통 GET, 수동 상태/변경 파일 확인은 최신 조회 |
| 백업 화면 | `/api/backups` | 상태 조회 버튼은 최신 조회 |
| 사이드바 프로필 | `/api/auth/profile` | 공통 GET, 완료 인증 데이터 재사용 없음 |
| 장애 알림 | `/api/deploy/status`, `/api/backups`, `/api/batch` | 기존 30초 주기, 화면 요청과 합침 |
| 프로젝트/배포 기록/설정 서버 화면 | 기존 서버 함수 | 요청 시 직접 읽기, 자동 메뉴 사전 조회 제거 |

- `src/lib/query-repository.ts`: GET만 처리. 동일 진행 요청 공유, 운영 상태 4경로만 완료 결과 1초 공유. 새로고침은 완료 캐시를 건너뛰며 진행 요청은 공유. 10초 제한, 실패 캐시 없음. 화면을 떠나는 한 독자의 취소가 다른 독자 요청을 취소하지 않는다. 로그인/로그아웃/인증 실패/업무 변경 성공 시 초기화. POST는 합치거나 자동 재시도하지 않는다.
- `src/app/page.tsx`, `src/styles/dashboard.css`: 모든 배치 값 오른쪽, 항목 왼쪽. 두 API 결과를 각각 표시.
- `src/components/app-shell.tsx`: 메뉴 `prefetch=false`, 공통 프로필 GET, 로그인 화면에서 알림 중단, 로그아웃 때 데이터 초기화.
- `src/app/{deploy,backups}/page.tsx`, `src/features/notifications/hooks/use-deployment-notifications.ts`: 기존 조회를 저장소로 연결. 알림의 정상/장애/복구/중복 억제 계약 보존.
- `src/proxy.ts`, `src/app/api/auth/profile/route.ts`, `src/lib/admin-auth.ts`: GET 프로필은 route에서 sealed cookie 및 현재 최고 관리자 권한을 직접 한 번 확인. 제공자 갱신 쿠키를 다시 봉인. AI bearer 단독으로 프로필 접근 불가. 다른 경로의 인증/CSRF 검사는 유지하고 권한 결과 캐시는 사용하지 않는다.

## 검증과 증거

Browser plugin not available. 기존 Chrome/Playwright를 사용했다. 인증 제공자만 별도 검증 프로세스에서 대체하고 운영 상태 파일은 실제 읽기 전용 조회했다. 브라우저 크기 에뮬레이션이며 물리 기기 검사는 아니다.

원시 출력/JSON/스크린샷: `C:/ForestDeploy/staging/query-performance/`.
스크립트: `C:/ForestDeploy/verification/dong-template/`.

- `verify-query-performance.mjs`: 수정 전 FAIL, 개발 수정본 PASS. 배치 조회 2→1, 모든 배치 값 우측. 운영 빌드간 최종 비교는 배포 후 기록한다. 개발 서버의 컴파일/재로딩 시간은 운영 속도 개선 수치로 사용하지 않는다.
- `verify-query-waterfall.mjs`: 프로젝트 응답 2.5초 지연. 구버전 배치 표시 5627ms > 프로젝트 응답 5286ms (FAIL), 수정본 배치 표시 4738ms < 프로젝트 응답 7080ms (PASS). 동시 검증 부하가 있어 절대 시간보다 응답 의존성 제거를 확인했다.
- `verify-notifications.mjs`: PASS. 정상 알림 제외, 장애 원인, 중복 억제, 설정 저장, 연속 조회 실패, 복구 후 재발, 기존 장애 표시, 복구 취소 시 mutation 0.
- 추가 회귀 검사에서 401/업무 변경 후 초기화가 다른 진행 요청을 AbortError로 끝내는 것을 재현했다. 알림은 이 명시적 취소를 장애로 세지 않도록 보완했다. 2회 연속 인증 만료와 다른 요청 취소가 발생해도 장애 알림이 나오지 않는 브라우저 검사 PASS. TimeoutError 및 실제 HTTP 장애는 기존처럼 감지한다.
- `verify-query-static.ps1`: `tsc --noEmit --incremental false`, `eslint src`, `node --test test/*.test.mjs` 모두 exit 0. 최종 tests 44 / pass 44 / fail 0. 원시 결과는 `typecheck.log`, `lint.log`, `tests.log`.
- `verify-ui.mjs`: PASS, 6개 메뉴 × 5개 크기, 결과 46개. 정렬/넘침/프로필/사이드바/조회 조작/200% 글자 확대와 접근 차단 포함.
- 첫 개발 검증은 검사 도구의 localhost/127.0.0.1 Origin 차이로 403, 초기 컴파일 중 재로딩으로 실패했다. 소스 인증을 완화하지 않고 직접 localhost 연결 및 컴파일 완료 후 재실행해 통과했다.

실제 운영 관리자 계정 로그인은 자동화 자격증명이 없어 NOT_VERIFIED. 격리 제공자 검사와 실제 운영 공개 접근 차단/AI 조회를 구분한다. 원격 Auth/DB 설정 변경 없음.

## 운영 반영

정적 검사와 회귀 검사 후 기존 배포 실행기의 빌드·백업·Stage/Activate 절차로 반영한다. 완료된 작업 ID/버전/운영 비교 결과는 아래에 추가한다.
