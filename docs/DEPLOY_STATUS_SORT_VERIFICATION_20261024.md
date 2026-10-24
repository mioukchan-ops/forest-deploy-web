# 배포 요청 상태 필터·정렬 검증

## 요청과 적용 범위

사용자 요청: 동관리 입금·지출의 공통 UI를 Replica 스킬로 분석하여 배포 요청 상태에 전체/개발/운영 버튼과 정렬을 적용한다.

- `src/app/deploy/page.tsx`: 환경별 요청 상태, 여섯 정렬 버튼, 한국시간 요청 일시 및 빈 목록 안내.
- `src/lib/deploy-job-list.ts`: 날짜·시간·배포 상태·프로젝트·요청 경로·진행률 비교. 기존 카드의 상태명/진행률 함수를 사용한다.
- `src/styles/deploy.css`: 제어 영역 간격과 공통 가로 스트립 연결.
- `test/deploy-job-list.test.mjs`: KST 자정, 결측 일시, 여러 정렬 조건, 환경 필터, 숫자 0, 원본 배열 보존, 안정적 기본 순서.
- `replica/recon.md`, `replica/features.csv`, `replica/design/components.md`, `docs/DESIGN_GUIDE.md`: 원본 근거와 실제 연결 위치.

동관리의 `CardSortControls`와 `compareRecordSortChain`을 재사용했다. 버튼은 오름차순 → 내림차순 → 해제, 여러 필드를 선택한 순서대로 비교한다. 기본은 최신 요청순이며 동일 시각은 ID순이다. 없는 요청 일시는 양방향 모두 마지막이다. 날짜·시간은 요청 `createdAt`의 한국시간 기준이다. 상태 정렬은 표시된 한국어 상태명 기준 문자순이다.

기존 프로젝트별 배포 카드·백업 선택·Git 검토·재요청·복구 흐름은 유지했다. 필터와 정렬은 이미 조회한 목록에 적용하며 추가 인증/조회 호출을 만들지 않는다.

## 참조 검증

Replica recon/design 스킬을 적용했다. 사용자 소유 동관리 소스는 읽기만 했고, 공통 컴포넌트 두 파일이 이미 복사된 대상과 같은 SHA임을 확인했다. 원본 `/demo?dong_view=deposit_entries`에서 일자 버튼 3회 클릭과 선택 상태를 확인했다. 입금/지출은 별도 메뉴이며, 환경 탭은 공통 버튼 패턴을 배포 업무에 맞게 연결했다.

원본 실행 버전과 최신 개발 소스의 동일성은 확인하지 않았으며 두 근거를 구분했다. 참조 사진은 Git 제외 경로 `replica/screens/status-sort-deposit-demo.png`에만 보관한다. 원시 결과: `C:/ForestDeploy/staging/replica-ledger-demo/result.json`.

## 정적·회귀 검사 — VERIFIED PASS

실행 위치: `D:/ForestFiles/ForestDeploy/source`. Node: `C:/ForestServer/runtime/node-v24.21.0-win-x64/node.exe`.

| 명령 | 원시 결과 | 증거 |
|---|---|---|
| `node --test test/*.test.mjs` | tests 151, pass 151, fail 0, exit 0 | `C:/ForestDeploy/staging/deploy-status-sort/tests.log` |
| `node node_modules/typescript/bin/tsc --noEmit` | exit 0 | 같은 폴더 `typecheck.log` |
| `node node_modules/eslint/bin/eslint.js src` | exit 0 | 같은 폴더 `lint.log` |
| Replica `contrast.py replica/design/tokens.json` | 4 pairs, 0 failing AA, exit 0 | 같은 폴더 `contrast.log` |
| `git diff --cached --check` | exit 0 | 검토 패치 `review.patch`, 파일 SHA `source-manifest.json` |

## 실제 브라우저 검사 — VERIFIED PASS

Browser 플러그인이 제공되지 않아 기존 Playwright와 Chrome을 사용했다. 소스 fixture 포트 4631에서 합성 관리자 세션과 모의 업무 자료로 실제 렌더링/클릭을 확인했다. 업무 변경 POST는 차단 또는 모의 응답으로 처리했으며 실제 배포/DB/백업 동작을 실행하지 않았다.

- `C:/ForestDeploy/verification/dong-template/verify-deploy-status-sort.mjs`: 16개 검사 통과. 8건의 기본 최신순, 6정렬의 3단계 전환, KST 날짜/시간 경계, 다중 정렬, 3탭, 빈 개발 탭, 5초 폴링·수동 새로고침 후 선택 유지. 탭/정렬 추가 API 0, 실제 action POST 0, page error 0.
- 화면 크기 1440×900, 768×1024, 1180×820, 390×844, 844×390에서 페이지 가로 넘침 0. 휴대폰 정렬 영역은 내부 가로 스크롤이며 마지막 버튼 키보드 초점 시 scrollLeft 358, 첫 버튼 초점 시 0으로 돌아왔다. 브라우저 크기 에뮬레이션이며 물리 기기/터치 제스처 검증으로 표시하지 않는다.
- `verify-deploy-project-cards.mjs`: 기존 배포 카드 흐름 8개와 4개 화면 크기 통과. 카드별 백업 선택 독립성, 선택 파일 커밋 버전, 개발 DB 백업 제외, 준비 실패 차단, 딥링크, 실패 재요청 확인. 실제 변경 요청 0.
- 최초 외부 테스트의 예상 요청 경로 정렬이 한국어 collator 기준과 달랐고, 빈 안내 카드를 실제 요청 카드로 세는 선택자 오류가 있었다. 테스트 기준을 실제 표시 문자열과 목록 `li`에 맞춰 고친 뒤 전체를 다시 통과했다. 제품 소스에서 해당 결함은 발견하지 않았다.

원시 증거: `C:/ForestDeploy/staging/deploy-status-sort/deploy-status-sort-results.json`, 같은 폴더의 5개 화면 캡처, `project-flow.log` 및 `project-flow/`.

## 운영 반영

코드 커밋: `45f6a1a59f40cc9dcbfe6a963ebde3d978760dee`.

배포 요청: `b19f7a5e-89cd-45a4-be76-960f8fc46877`, `forest-deploy-web`, 운영, AI 경로, 소스 백업 선택/DB 백업 미선택. 일반 배포 API를 사용했다. 요청 및 단계 기록은 `C:/ForestDeploy/staging/deploy-status-sort/deployment-request.json`, `deployment-progress.json`에 보관한다.

운영 빌드·활성화와 배포본 브라우저 검증을 모두 완료했다.

대기열 확인: 이 요청보다 먼저 접수된 개발 ERP 배포 2건이 정상 완료된 뒤, 배포 웹 빌드가 2026-10-25 00:12:13 KST에 시작됐다. 최초 15분 관찰 명령은 대기 중 제한 시간에 도달했으나 작업 실패는 아니었고, 별도 완료 감시를 유지했다. 앞선 작업의 순서나 실행 상태는 변경하지 않았다.

### 최종 운영 검증 — VERIFIED PASS

- 릴리스 `20261025-001726`, 배포 완료 `2026-10-25 00:18:17 KST`, 상태 `deployed`, 진행률 100. 운영 빌드에서도 151/151 테스트, 타입·린트, Next.js 빌드가 통과했다. 빌드 원시: `D:/ForestFiles/ForestDeploy/builds/b19f7a5e-89cd-45a4-be76-960f8fc46877/build.log`.
- `release.log`: `OPERATING_BACKUPS_VERIFIED`, `RELEASE_READY`, `RELEASE_ACTIVE`. 소스 백업을 확인했고 DB 백업은 요청하지 않았다.
- `verify-service-controls-production.ps1 -JobId b19f7a5e-89cd-45a4-be76-960f8fc46877 -Revision 45f6a1a59f40cc9dcbfe6a963ebde3d978760dee`: 63개 검사 PASS. 운영/공개 도메인 접근 보호, 권한 없는 요청 차단, API 읽기, 배포 버전/JS 파일 해시, 백업 무결성, 기존 운영 웹 8개/DB 4개, 개발 ERP 4710 응답을 확인했다. 업무 배포/DB 동작의 추가 승인 POST는 실행하지 않았다.
- 정확한 운영 릴리스의 별도 검증 프로세스(4632)에 합성 세션/업무 fixture를 연결해 새 정렬 검사 16개와 기존 프로젝트 배포 흐름 8개를 다시 통과했다. 각각 5개/4개 화면 크기에서 가로 넘침 0, 실제 업무 변경 0, JS 오류 0. 운영 데이터에 테스트 요청을 보내지 않았다.
- 원시 결과: `C:/ForestDeploy/staging/deploy-status-sort/production-final/service-controls-results.json`, `production-verification.log`, `compiled-20261025-001726/deploy-status-sort-results.json`, `compiled-20261025-001726/project-flow/results.json`, `final-verification.json`.
- 검증에만 사용한 소스 fixture 4631과 배포본 fixture 4632는 프로세스 소유를 확인한 뒤 종료했다. 실제 운영 프로세스와 다른 업무 프로세스는 검증 목적으로 종료하지 않았다.

결론: IMPLEMENTED + VERIFIED PASS. 요청 범위의 남은 작업 없음. 필수 확인 필요 없음. 물리 휴대폰의 터치 제스처 검증은 수행하지 않았으며, 화면 크기 에뮬레이션과 키보드 접근성 검증으로 구분한다.
