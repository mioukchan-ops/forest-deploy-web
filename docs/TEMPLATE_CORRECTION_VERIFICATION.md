# 동관리 공통 템플릿 수정 검증

## 범위

원본 좌우 사이드바, 기본 프로필 이미지와 클릭 창, 개인 설정(프로필/테마/알림), 배포 설정 메뉴명, 한 줄 로그인 안내, 공통 선택창·카드·제목 간격을 적용했다. 원본 UI 및 CSS는 복사하고 배포 데이터 연결만 조정했다. `replica/recon.md`에 분석과 예외를 기록했다.

## 원본 비교

- 원본 파일 175개 중 CSS 63개 전부 SHA-256 동일. `replica/source-audit.json`, `docs/DONG_TEMPLATE_FILES.json` 참조.
- 운영 동관리 공개 체험 화면 1440×900/390×844 총 10장 관찰. 실제 계정/업무 DB 변경 없음. 개발 4620 포트는 중지되어 최신 개발 소스는 해시와 코드로 대조했다.
- Replica `contrast.py`: 실제 브라우저 기본 테마의 글자/바탕 4쌍 모두 AA, 실패 0. 비율 6.32/6.73/5.04/5.70.
- Replica `imgdiff.py` 로그인 구조 비교 83.1(close). 제품명·짧은 로그인 안내·가입/체험 진입 제외·숲 애니메이션 시점 차이가 있어 픽셀 동일로 보고하지 않는다.
- 기능표 점수는 명시한 공통 UI 10개 항목에 한정한다. Dong 업무 전체, 계정 수정, 실제 운영 사용자 세션까지 검증했다는 의미가 아니다.

## 로컬 검증

원시 로그: `C:/ForestDeploy/staging/template-correction`.

| 명령 / 검사 | 결과 |
|---|---|
| `node node_modules/typescript/bin/tsc --noEmit` | exit 0 |
| `node node_modules/eslint/bin/eslint.js src` | exit 0 |
| `node --test test/*.test.mjs` | tests 37, pass 37, fail 0 |
| `verify-ui.mjs` | 6개 메뉴 × PC/태블릿 가로세로/휴대폰 가로세로, 46 결과 PASS |
| `verify-correction.mjs` | 로그인 한 줄, 사진 클릭/이름/이메일/기본 사진, 사용자 사진/실패 fallback, 하단 설정, 테마 9종/저장/재조회, 알림 3종 UI, 선택창, 카드 3px 강조선, 제목 간격 PASS |
| `verify-notifications.mjs` | 첫 조회 과거 알림 억제, 중복 억제, 활성/비활성, 설정 재조회, 배포/백업/배치 이벤트, 복구 취소 시 변경 요청 0 PASS |

검사 스크립트는 `C:/ForestDeploy/verification/dong-template`에 보존한다. Chrome Playwright 사용 이유: Browser plugin not available. 테스트의 관리자 제공자·알림 상태는 격리된 브라우저/별도 프로세스의 시험 응답이다. 운영 코드에 시험 로그인이나 인증 우회를 추가하지 않았다.

## 확인 범위

- 실제 운영 관리자 계정 이름·사진: NOT_VERIFIED. 실제 비밀번호/브라우저 세션을 가져오지 않았다.
- 물리 휴대폰/태블릿: NOT_VERIFIED. 실제 Chrome의 기기 화면 크기/터치 에뮬레이션이다.
- 개인 테마·알림 설정은 계정별 이 브라우저에 저장한다. 알림은 웹이 열려 있을 때 30초마다 기존 상태 API를 확인해 원본 공통 안내 카드로 표시한다. 웹 종료 후 알림·메일·OS 푸시는 이 구현에 포함되지 않는다.
- 기존 문제 생성 배치의 오류 자체를 수정하지 않았으며 그 상태와 사유를 그대로 표시한다.

## 운영 반영

검증한 Git 커밋을 기존 배포 실행기에 전달하고 빌드/백업/Stage/Activate 후 운영 도메인과 실행 산출물을 확인한다. 결과는 아래에 실제 실행 후 기록한다.

### 운영 검증 결과 — 2026-10-23 23:57 KST

- **IMPLEMENTED / VERIFIED PASS:** 애플리케이션 커밋 `e2aa6806581cfe01bd0fe04d9d9d62da2df1c29c`, 배포 작업 `df86a0de-62d0-4872-aa63-566433bcd8b4`, 릴리스 `20261023-235228`. 작업 상태 `deployed`, 요청 주체 `ai`, 완료 시각 23:53:19 KST.
- 배포 명령: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/deployctl.ps1 run forest-deploy-web prod e2aa6806581cfe01bd0fe04d9d9d62da2df1c29c`.
- 실행기의 운영 빌드: 타입/린트/37개 테스트 통과, Next.js 프로덕션 빌드 성공. 기존 외부 상태 파일 추적 경고는 남았지만 빌드/전환 실패는 없었다. 이전 실행 파일 백업 `verified`, 운영 D 드라이브 복사 검증 `localVerified: true`.
- `verify-production.ps1` → exit 0, `passed: true`. 공개 도메인과 내부 4630 모두 로그인 이동 307, 비로그인·위조 세션 401, 다른 출처 로그인 요청 403. AI 토큰을 사용자 프로필 세션으로 허용하지 않음. 로고/아이콘 SHA 동일. 공개 로그인 5개 화면 크기에서 오류·넘침 없음.
- 실제 운영 서버 3100/3200/3300/3400/3500/3600/3620 응답 모두 200. 예약 작업 `Forest-forest-deploy-web`, `Forest-DeployWorker`, `Forest-DeployTunnel` 모두 `Running`. 일반 Windows 서비스가 아니라 예약 작업으로 확인했다. 재부팅은 이번 UI 검증에서 실행하지 않았다.
- 배포한 동일 실행 파일을 별도 4632 프로세스에서 실행해 검사했다. 시험 인증 제공자만 별도 프로세스에 주입했으며 운영 인증은 변경하지 않았다.
  - `verify-correction.mjs` → exit 0, `passed: true`, 5개 크기. 설정 위치/프로필/콤보박스/카드/문구 간격, 테마 9종 및 다크 모드 저장·새로고침 검증.
  - `verify-notifications.mjs` → exit 0, `passed: true`, 최초 과거 알림 억제·중복 억제·종류별 켜기/끄기·재조회·복구 취소, 실제 변경 요청 `mutations: 0`.
  - `verify-ui.mjs` → exit 0, `passed: true`, `viewports: 5`, `menus: 6`, `results: 46`.
- PC 설정 메뉴/다크 모드, 휴대폰 프로필, 휴대폰 가로 테마 화면을 스크린샷으로 직접 확인했다.
- 원시 결과 및 화면: `C:/ForestDeploy/staging/template-correction/production/`의 `deploy-job.json`, `build.log`, `production-results.json`, `correction-results.json`, `notifications-results.json`, `ui-results.json`, `scheduled-tasks.json` 및 PNG. 검증용 4632 프로세스는 검사 후 종료한다.
- 실제 관리자 계정의 이름·사진 및 물리 휴대폰은 위 확인 범위대로 **NOT_VERIFIED**. 격리 시험 계정 결과를 실제 관리자 세션 검증으로 대체해 보고하지 않는다.

### 추가 요청 — 장애 알림 및 숫자/문자 정렬 (2026-10-24)

- 사용자 답변에 따라 완료 알림을 제외하고 장애 알림으로 연결했다. 기존 개인 알림 UI/FeedbackCard를 유지하면서 배포 실패/설정 오류, DB·소스 백업 실패, 배치 오류/중지/갱신 지연, 상태 조회 연속 실패를 표시한다. 원인 코드도 함께 표시한다.
- 과거 배포 기록은 최초 조회에서 억제하고 현재 백업/배치 장애는 접속 시 알린다. 동일 장애를 반복 표시하지 않으며 정상 복구 후 재발하면 다시 알린다. 설정은 종류별·계정별 현재 브라우저에 저장한다. 웹이 열린 동안 작동하는 화면 알림이다.
- 숫자 수량·백업 MB는 우측, 일반 문자·날짜·경로·버전 식별자와 기록 없음 문구는 좌측으로 정렬했다. `shell.css`의 공통 data-align 규칙을 실제 수치에 연결하고 배치/배포 기록의 일괄 우측 정렬을 제거했다. 복사한 동관리 공통 CSS 파일은 변경하지 않았다.
- `tsc --noEmit`, `eslint src`: exit 0. `verify-notifications.mjs`: PASS, successSuppressed/deduplication/enabled/disabled/persistence/incidentReasons/recoveryAndRecurrence/currentIncidentOnOpen/staleBatch/connectionFailure/rollbackCancel 모두 true, mutations 0.
- `verify-ui.mjs`: PASS, 6개 메뉴·5개 크기·46개 결과. 실제 계산 스타일로 숫자 우측/문자 좌측을 검사했다. 대시보드와 장애 알림 스크린샷 직접 확인.
- 알림 검사 첫 실행은 스위치 접근성 이름에 설명 문구도 포함되어 정확한 짧은 이름 선택자가 일치하지 않아 실패했다. 기존 UI를 바꾸지 않고 검사 선택자를 수정한 후 같은 검사를 재실행해 통과했다.
- 원시 개발 검증 로그: `incident-types.log`, `incident-lint.log`, `incident-notifications.log`, `alignment-ui.log` (`C:/ForestDeploy/staging/template-correction`). 검증용 4631 및 이전 4632 프로세스는 종료했다.

### Replica 카드 정렬 통합 검증 — 2026-10-24

- 사용자 요청으로 프로젝트/백업, 배포 기록/설정, 배포 화면을 나누어 병렬 구현했다. 부모가 대시보드와 공통 CSS를 적용하고 통합했다.
- 원본의 대시보드/관리비 카드 TSX와 CSS를 두 담당자가 읽기 전용으로 재분석했다. `replica/recon.md`에 실제 파일·줄 번호, 재사용 규칙, 한 줄 요약이라는 사용자 지정 예외를 기록했다.
- 공통 항목명/값 행은 동관리와 같은 flex 양끝 배치, gap 12px, 행간 10px. 수치 우측/문자 좌측, 긴 값 줄바꿈. 상세 카드 제목 띠와 표면은 원본 그대로다. 배포 기록 제목은 프로젝트 ID, 릴리스는 본문 행이다.
- `verify-ui.mjs`: PASS, 6개 메뉴 × 5개 크기, 46 결과. 수치/문자 계산 정렬, 항목명과 값의 좌우 위치·비겹침, 넘침, 200% 글자 크기, 릴리스 원본의 프로젝트 ID와 카드 제목 일치를 검사했다.
- `verify-notifications.mjs`: PASS, 장애 표시·중복 방지·끄기·저장·재조회·정상 후 재발·현재 장애·갱신 지연·연속 조회 실패·복구 취소, 실제 변경 요청 0.
- 통합 `tsc --noEmit`, `eslint src`: exit 0. 원시 로그 `card-types.log`, `card-lint.log`, `card-ui.log`, `incident-notifications.log`.
- 대시보드 PC, 배포 기록 휴대폰, 백업 PC 스크린샷 직접 검토. 검증용 4631 프로세스 종료 후 프레임워크가 자동 생성한 AGENTS.md/next-env.d.ts 변경은 원상 복원했다.

### 최종 운영 결과 — 2026-10-24

- **IMPLEMENTED / VERIFIED PASS:** 커밋 `8c6084956634a56cd0ab72e7b5a23f8750fd6296` (장애 알림 커밋 `b0d6dea` 포함), 작업 `ed2e835b-23c2-4c5a-b9ab-0dcbd5696a02`, 릴리스 `20261024-002333`. 상태 `deployed`, 요청 주체 `ai`, 완료 00:24:23 KST.
- 배포 실행기의 타입/린트 및 단위·회귀 테스트 **37/37 PASS**, 운영 빌드 성공. 소스 백업 `verified`, D 드라이브 검증 `localVerified: true`.
- `verify-production.ps1` exit 0: 공개 `https://deploy.vast-forest.com`와 내부 4630의 접근 보호, 원본 로고, 5개 화면 크기 로그인, 기존 운영 웹 7개 포트 모두 PASS. 웹/실행기/터널 예약 작업은 `Running`.
- 배포한 동일 릴리스 실행 파일을 별도 4632에서 검사: `verify-ui.mjs` exit 0 (`viewports:5`, `menus:6`, `results:46`), `verify-notifications.mjs` exit 0 (장애 종류·원인/중복 억제/설정 저장/꺼짐/재발/현재 장애/연속 조회 실패/복구 취소 모두 PASS, 실제 변경 요청 0).
- 최종 대시보드 PC·기록 휴대폰 스크린샷 직접 확인. 카드 상단 프로젝트명과 운영 릴리스 기록을 대조했다. 시험 프로세스 4632는 종료했으며 운영 실행기는 유지했다.
- 원시 증거: `C:/ForestDeploy/staging/template-correction/production-cards/`의 `deploy-job.json`, `build.log`, `production-results.json`, `ui-results.json`, `notifications-results.json`, `scheduled-tasks.json`과 PNG.
- 운영 배치 조회값은 이 검증 시점에 `stale` / `failureCode: null` (상태 갱신 지연)이었다. 장애 알림으로 표시됨을 확인했으며 배치 자체의 실행/원인 분석은 이번 UI 변경에 포함하지 않았다.
- **NOT_VERIFIED:** 실제 관리자 계정의 이름/사진, 물리 휴대폰/태블릿, 이번 변경 후 실제 재부팅. 인증 UI는 격리 시험 제공자 세션으로 검사했으며 공개 운영 인증을 우회하지 않았다.
