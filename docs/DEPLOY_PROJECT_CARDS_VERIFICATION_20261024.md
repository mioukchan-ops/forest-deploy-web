# 2026-10-24 프로젝트별 배포 카드 검증

## 변경

- `src/app/deploy/page.tsx`, `src/styles/deploy.css`: 프로젝트 선택 콤보와 단일 배포 요청 패널을 프로젝트별 Forest 카드로 교체했다. 카드 헤더에 서버 아이콘·프로젝트명, 본문에 대상 정보, 푸터 우측에 소스 백업/DB 백업 스위치와 그 아래 운영 배포/개발 배포 버튼을 제공한다.
- 기존 공통 `SwitchField`·`selection-switch`·`Modal`을 사용한다. 카드별 선택은 독립적이며 PC 3열/태블릿 2열/휴대폰 1열이다. 스위치 행은 좁은 카드에서 자연스럽게 줄바꿈하며 44px 조작 영역을 유지한다.
- 배포 버튼은 해당 프로젝트/환경의 검토창을 연다. Git 파일 선택·커밋과 확정 버전 확인 후 기존 API로 접수한다. 미선택 변경 파일이 있어도 현재 확정 버전을 배포할 수 있으며, 선택한 파일이 미커밋이면 배포 요청을 막는다.
- 개발 배포는 소스 백업 선택을 유지하고 DB 백업은 적용하지 않는다. 운영 DB 백업 선택은 개발 요청 후에도 보존한다. 대상 DB가 없는 프로젝트의 DB 스위치는 비활성화한다.
- 요청 상태 카드는 기존 진행률·예상시간·결과·실패 재요청·운영 복구 기능을 유지한다. 신규 배포 기능을 상태 이력에만 넣지 않아 기록 없는 프로젝트도 선택할 수 있다.
- Git/plan 결과의 프로젝트·환경·버전 일치를 검사한다. 접수 성공 뒤 상태 조회 실패가 중복 요청을 유발하지 않도록 모달을 먼저 닫고 조회 지연만 표시한다.

## 구현 및 검증

- 구현 커밋: `a71d753f60a07f3564a39c609b816332aac1643e`. 디자인 기록은 `docs/DESIGN_GUIDE.md`.
- `node --test test/*.test.mjs`: tests 146 / pass 146 / fail 0. 원시 `C:/ForestDeploy/staging/deploy-project-cards/full-regression.log`.
- `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js src`: 각 exit 0. 원시 `typecheck.log`, `lint.log`.
- 배포 계약 회귀 11개 PASS: `deployment-contract-regression.log`.
- Browser plugin not available: 설치된 Playwright/Chrome 사용. 실제 브라우저에서 합성 관리자 세션·모의 업무 API를 사용한 화면 크기 에뮬레이션이며 물리 기기 시험은 아니다.
- `C:/ForestDeploy/verification/dong-template/verify-deploy-project-cards.mjs`: 카드별 옵션 독립, 취소, 선택 커밋의 새 revision, 개발 DB 미적용/운영 옵션 보존, 차단된 plan, deep link, 실패 재요청 등 8개 흐름 PASS. 1440×900/820×1180/390×844/844×390의 3/2/1/2열과 가로 넘침 없음. 실제 변경 POST 0건, Git/배포 요청은 전부 모의 응답이다.
- 원시: `C:/ForestDeploy/staging/deploy-project-cards/flow-regression/results.json`, `flow-regression-raw.log`. 최초 확인 문자열 차이는 실제 안내 문구와 맞춰 재검증했으며 제품 변경은 필요하지 않았다.
- 실제 발견 프로젝트 10개의 화면 캡처와 스위치 높이: `visual/results.json`, `visual/card-1440x900.png`, `visual/card-390x844.png`.

## 운영 반영

- 작업 `48734430-3714-49dc-bc21-e6b9377871aa`, AI 요청, 소스 백업 선택/DB 백업 미선택.
- 릴리스 `20261024-221045`로 배포 완료: deployed/100%. 2026-10-24 22:05:01~22:11:42 KST. 운영 빌드에서도 회귀 146/146 PASS 및 Next.js 빌드 성공. 원시 `D:/ForestFiles/ForestDeploy/builds/48734430-3714-49dc-bc21-e6b9377871aa/build.log`.
- 최종 운영 API 및 컴파일 화면 검증은 아래 결과로 구분한다.

- 운영 검증: `C:/ForestDeploy/staging/deploy-project-cards/production-final/service-controls-results.json` passed true, 63 checks, exit 0. 원시 `production-verification.log`. 실제 공개 /deploy JS와 배포 파일 SHA 일치, 인증 차단 정상, 운영 웹 8/8 및 DB 4/4 실행. 배포 전 보호 백업도 실제 해시 일치.
- 최종 컴파일 화면: `compiled-20261024-221045/results.json` passed true, 8 checks, 4 viewports, actualMutations 0, JS errors 0. 원시 `raw.log`와 화면 캡처 4개. 운영용 산출물을 격리 4632에서 HTTPS 도메인 프록시로 검증했으며 실제 업무 배포/백업 요청은 보내지 않았다.
- 검증 서버 4631/4632는 해당 작업의 프로세스 신원을 확인한 뒤 종료했다. 이번 요청 상태: IMPLEMENTED + VERIFIED PASS. 남은 작업 없음.
