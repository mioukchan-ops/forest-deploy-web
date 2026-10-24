# DB·서버 관리 검증 (2026-10-24)

## 적용 범위

`src/components/service-management.tsx`를 DB·서버 화면이 함께 사용한다. 개발/운영 전환, 5개씩 조회, 카드 헤더 이름·본문 상태/진행률/시간·하단 시작/재시작/중지, 내부 스크롤을 제공한다. 대시보드는 `card-job-progress.tsx`를 함께 사용한다. 메뉴는 `app-shell.tsx`의 고정 목록이며 별도 메뉴 DB를 만들지 않는다.

## 검증 증거

- 소스 UI: `C:/ForestDeploy/staging/database-controls/ui/final-common/` — DB 8개, 서버 5개, 대시보드 7개 동작 검사, 각 화면 12개 크기/테마 통과. Chrome/Playwright 브라우저 크기 에뮬레이션이며 실제 휴대폰 검증은 아니다. 제어 POST는 합성 응답으로만 검사했다.
- 실제 조회 API: `C:/ForestDeploy/staging/database-controls/read-api/results.json` — 익명 401, 잘못된 명령 400, 관리자 인증 제공자 fixture를 통한 실제 앱 조회 API 200. 실제 관리자 계정 로그인과 구분한다.
- 최초 설치 후 전체 회귀 검사 `final-regression.log`는 109개 중 1개 실패했다. 설치되지 않은 실행기를 가정한 테스트가 실제 설치 상태에 의존한 것이 원인이었으며, 테스트에 실행기 미설치 상태를 주입하여 수정했다. `final-after-install.log`는 109/109 PASS. 두 원시 결과를 모두 보존했다.
- 타입/린트: `final-typecheck.log`, `final-lint.log`, 종료 코드 0.
- 운영 서버 실행기 설치: `C:/ForestDeploy/staging/server-controls/apply-20261024-171254-13756.log` 및 JSON PASS. 기존 8개 예약 작업의 명령·포트 소유 프로세스·등록된 실행 파일 일치를 확인했다. 새 `Forest-ServerControl-Worker`는 부팅 시 시작하고 관리자 권한으로 상태를 조회한다. 기존 웹 예약 작업은 교체하지 않았다.
- 배포/백업/DB 공통 실행 잠금 설치: `C:/ForestDeploy/staging/database-controls/shared-gate/`의 설치 결과 PASS. 진행 중인 배포가 없는 때 배포 실행기만 갱신하고 재시작했다. 기존 도구와 예약 작업 XML을 백업했다.
- 개발 DB helper 설치: `development-helper-install.log`, 설치 파일과 영수증 해시 일치. `installed-readonly-verification.log` PASS — 운영 도구 4개 해시, 개발 helper/영수증/백업 확인 및 개발 DB 4개 실제 상태 조회.

## 실제 상태 및 검증 경계

운영 DB 4개와 운영 웹 8개가 실행 중임을 읽기 전용으로 확인했다. 개발 DB는 Vast·ERP 실행 중, 동관리·Edu 중지 상태였다. 개발 에이전트의 진행 중인 배포와 상태를 보존했으며 이 검증에서 DB·웹 시작/중지/재시작 명령을 실행하지 않았다.

실제 제어 명령의 처음부터 끝까지 동작 및 실제 관리자 로그인은 `NOT VERIFIED`다. 원격 상태 조회 성공과 모의 실행기 테스트를 실제 서비스 재시작 성공으로 간주하지 않는다.

## 실제 환경 보완 및 최종 소스 검사

개발 웹 7개 조회를 SSH 1회·예약 작업 조회 1회로 묶었다. 원격 설치에서 SSH stdin 전송 지연과 PowerShell 파일 교체의 빈 백업 경로 오류를 실제로 확인하고 SCP 전송·명시적 백업 경로로 수정했다. 생성된 조회 명령의 구문 오류와 8초 시간 제한도 실제 실행에서 확인하여 파서 회귀 검사와 15초 내부 제한으로 보완했다. 이전 실패 결과는 삭제하지 않았다.

- 최종 helper 설치: `development-helper-timeout-install.log` — SHA `e746f47ecf1bf566a8b977f6907f5158dbdd6df6d50b8979435ea609e4b85ffa`, 이전 파일 백업 검증 PASS.
- 운영 상태 수집기 교체: `C:/ForestDeploy/staging/server-controls/batch-update-*.json` PASS. DB·웹 서비스 제어 없이 수집기만 교체했다.
- 최종 실제 앱 조회: `read-api-final/results.json` PASS. 개발/운영 서버 목록 응답 34/27ms. 개발 ERP 실행 중, 동관리 중지, Vast·Edu 웹 4개는 `DEV_FIRST_DEPLOY_REQUIRED`로 분리했다. 개발 도메인 연결과 실제 웹 배포본 존재는 별개다.
- 최종 회귀: `final-verified-regression.log` 112/112 PASS. `verified-typecheck.log`, `verified-lint.log` 종료 코드 0. 생성된 PowerShell의 실제 파서 검사도 포함한다.
- DB명은 등록된 DB 프로필 이름으로 표시하고 내부 제어 ID는 유지한다.

코드·실행기 설치와 웹 운영 배포는 아래 증거로 구분한다.

첫 운영 빌드 작업 `8290f46a-4e90-411a-a235-fc74f9dc74ec`는 앱 전환 전에 테스트 3개가 실패해 중단됐다. 기존 build-worker 테스트의 임시 queue 부모가 운영 루트와 같아 실제 배포의 실행 잠금을 읽은 것이 원인이다. 테스트 queue와 상태를 같은 고유 fixture 하위로 옮겨 운영 잠금과 격리했다. 원시 실패는 해당 작업 `build.log`에 보존한다.

## 운영 반영 및 브라우저 검증 PASS

- 운영 작업 `4da92503-6fb2-4111-9324-ce7215f21747`, 소스 버전 `9458fd9acc9a307006f021d243ee57eb97048228`, 릴리스 `20261024-174429`: `deployed`, 100%, AI 요청. 소스 백업 선택/DB 백업 미선택을 확인했다. 배포 안에서 타입·린트·112개 테스트·Next.js 프로덕션 빌드가 성공했다.
- `C:/ForestDeploy/staging/database-controls/production-final/service-controls-results.json` PASS: 실제 등록 릴리스, 이번 배포의 소스 백업 SHA, 공개 신규 페이지 JS SHA, 익명 조회/실행 거부, 운영 DB 4개·운영 웹 8개 상태, 기존 업무 웹 7개 HTTP 200, 개발 ERP HTTP 200 확인.
- 운영 서버 상태 조회 106ms, 개발 서버 상태 조회 120ms(동시 브라우저 검증 중 측정). 실제 동작은 상태 수집기의 최신 확인 결과를 읽으며 오래된 결과면 실행을 막는다.
- 배포된 결과물의 격리 브라우저 검사 `compiled-final/`: 대시보드 7개·DB 8개·서버 5개 동작 검사 및 각각 12개 화면 크기/테마 PASS. 실제 터치 입력과 키보드·휠·페이지 이동·메뉴 그룹·환경 전환·백업 선택 초기화를 확인했다. DB/서버 실행 POST는 합성 응답이며 실제 제어 요청은 0건이다.
- 실제 개발 ERP 웹·DB 재시작 검사는 잠깐 조회·저장을 중단하므로 승인 후 실행할 고정 대상 검증 스크립트를 준비했다. 현재 `NOT VERIFIED`이며 운영 서비스 중지·재시작 검증을 실행한 것으로 보고하지 않는다.
