# 배포 상태 및 Git 검토 개선 (2026-10-26)

## 요청 및 완료 조건

- 개발·운영 배포에서 진행률, 예상 시간, 완료 상태를 프로젝트 카드에서 확인한다.
- 변경 파일 조회/선택 커밋 후 Git 버전이 자동으로 배포 요청에 연결된다. 사용자가 SHA를 입력하지 않는다.
- 기존 선택 백업, 재시도, 권한, 개별 파일 커밋 및 다른 개발 작업을 보존한다.
- 실제 운영 배포 및 해당 런타임 확인까지 수행한다. 아래 기록은 단계별 검증 결과이며 배포 결과는 마지막에 추가한다.

## 확인한 원인

- 진행률은 하단 요청 목록에만 노출되어 프로젝트 카드에서는 배포 결과를 알 수 없었다.
- 상태 API의 최근 25건 제한은 오래 실행 중인 작업이나 프로젝트별 마지막 결과를 숨길 수 있었다.
- 예상 시간은 같은 조건의 성공 이력이 3건 미만이면 제공되지 않았다.
- Git 조회는 공통 조회의 10초 제한을 적용받았다. 실제 운영 HTTP 학생 웹 조회는 12.488초였으며 다른 프로젝트는 30초 이상이었다.
- Git 조회 전 빈 revision으로 준비 검사를 호출하여 수동 커밋 번호 입력을 요구하는 안내가 먼저 표시됐다. Git 조회 실패 후 재조회 버튼도 없었다.
- 실제 동관리 공유 저장소는 Git 소유권 보호 때문에 조회가 거절됐고, 일부 저장소는 Git 작성자 설정이 없었다.

## 변경 위치

- `src/app/deploy/page.tsx`: 같은 진행률 표시를 프로젝트별 개발/운영 카드와 요청 카드에서 재사용한다. 접수 응답을 즉시 반영하고 해당 환경 목록으로 이동한다. 5초 자동 조회를 유지한다. Git 조회 완료 후만 준비 검사를 요청하고 실패 재조회, 커밋 버전 자동 지정 안내를 제공한다. Git 조회만 120초 제한을 적용한다.
- `src/styles/deploy.css`: 기존 카드·색·글자 토큰을 유지하며 숫자·시간 오른쪽 정렬, 긴 상태 줄바꿈, 모바일 너비를 적용한다. 사용하지 않는 이전 진행률 스타일을 제거했다.
- `src/lib/deploy-progress.ts`: 같은 프로젝트/환경/백업/작업 종류의 최근 성공 1~5건 중앙값과 표본 수를 제공한다. 첫 배포는 추측 시간을 만들지 않는다.
- `src/lib/deploy-runner.ts`, `src/app/api/deploy/status/route.ts`: 상태 조회만 최근 목록 외 활성 작업 및 프로젝트·환경별 최신 결과를 함께 반환한다. 다른 호출의 limit 의미는 유지한다. 예상 시간은 전체 이력에서 계산한다.
- `src/lib/git-changes.ts`: 실제 Git 실행 파일을 직접 실행하고 읽기 명령만 optional lock을 사용하지 않는다. 변경 없는 저장소는 diff를 생략하고 미추적 파일 목록은 status 결과를 재사용한다. 새 파일을 커밋한 뒤 실제 index에 반영할 때 빠진 `--add`를 보완했다. 기존 staging·선택 파일·snapshot 보호는 유지한다.
- Git 소유권 예외는 서버가 발견하고 `requireProject`로 확인한 정확한 경로에만 명령 단위로 적용한다. 기존 Git 작성자 정보를 우선하며 없는 경우 해당 commit-tree에만 `Forest Deploy <forest-deploy@localhost>`를 사용한다. 전역/저장소 설정은 변경하지 않는다. 다른 경로는 신뢰하지 않는다.

## 검증 증거

원시 로그/브라우저 증거: `C:/ForestDeploy/staging/deploy-feedback`.

- `regression.log`: 첫 통합 회귀 159 PASS / 0 FAIL. Git 추가 수정 이후 최종 결과는 아래 후속 기록을 따른다.
- `source-ui/results.json`: 합성 관리자와 HTTP 응답을 사용하는 실제 Next 개발 런타임에서 개발/운영 선택 커밋 → 접수 → 진행률/예상 → 완료, 10초 초과 Git 조회, 실패/재조회, 상태 오류 복구 PASS. 업무 쓰기 0건.
- `card-regression/results.json`: 백업 선택 독립성, 개발 DB 백업 제외, 차단된 계획, 취소, 딥링크, 실패 재요청 등 기존 8개 흐름 PASS.
- PC 1440×1000, 태블릿 820×1180/1180×820, 휴대폰 390×844/844×390 및 320×800: 가로 넘침·진행 문구 겹침 없음, 숫자 오른쪽 정렬 PASS. 물리 기기 검사가 아닌 브라우저 크기 에뮬레이션이다.
- Browser plugin이 없어 기존 Playwright/Chrome을 사용했다. 업무 사용자 로그인 검증으로 간주하지 않는다.
- 최초 Git 일괄 측정의 일부 실패는 PowerShell이 오류 본문을 남기지 못했다. `git-before.json`의 head=null/error=null을 성공으로 해석하지 않는다. 별도 `git-api-before.json`에서 HTTP 200, HEAD, 12.488초를 확인했다.
- `git-regression-before-newfile-fix.log`에서 새 파일 커밋 실패를 재현했고, `git-regression.log`에서 기존/신규 파일 선택 커밋·staging 보존·비밀 파일 차단·snapshot 검증 5개 PASS. 임시 저장소에서 검증했고 업무 저장소 파일은 커밋하지 않았다.
- `git-source-after.log`: 실제 학생 웹을 수정 소스로 읽기 조회하여 2.511초/0.467초 성공. 이전 HTTP 측정과 실행 조건·캐시가 다르므로 모든 프로젝트의 동일한 속도 개선을 보증하지 않는다.
- `git-identity-ownership-regression.log`: 기존 작성자 유지/누락 시 서비스 명의 적용, 등록된 정확한 경로만 허용, 미등록 경로 거절 및 Git 설정 불변을 포함한 7개 Git 회귀 PASS. `git-dong-approved-runtime.log`는 실제 동관리 저장소 읽기 6.423초/HEAD 확인 PASS.
- `compiled-fixture/git-http-results.json`: 실제 빌드된 Next HTTP Git 처리기로 임시 저장소의 기존+신규 파일 선택 커밋, 다른 staged 파일 보존, 비밀 파일 선택 거절, 오래된 snapshot 거절 PASS. 로그인 제공자는 합성 관리자이며 업무 저장소 쓰기 0건이다.
- 최종 `regression-final.log`: **163 PASS / 0 FAIL**, `lint-final.log` 및 `build-final.log`: exit 0 (빌드 내 TypeScript 검사 포함).
- `compiled-fixture-final/git-http-results.json`: 작성자 설정을 제거한 임시 저장소에서도 실제 HTTP 선택 커밋 및 `Forest Deploy <forest-deploy@localhost>` 작성자 확인 PASS. 기존 비밀 파일/오래된 snapshot 거절과 다른 staging 보존도 PASS.
- `compiled-ui/results.json`: 운영용 빌드에서 동일한 개발/운영 진행·완료, Git 지연/재시도, 6개 크기 검증 PASS. 합성 상태 응답이며 실제 업무 배포 요청은 발생하지 않는다.

## 운영 반영 — VERIFIED PASS

- 코드 커밋: `08723af25d69f597be8e98338d51d86e9a9e1a53`.
- 운영 배포 요청: `82e6c08f-bbcf-4f04-ba7b-b19be2e36d5c`, 릴리스 `20261026-025925`.
- 2026-10-26 03:00:26 KST 완료, **deployed / 100% / AI 요청**, 실제 실행 7분 8초. 대기 시간은 별도이다.
- 운영 실행기 회귀 **166 PASS / 0 FAIL**, 타입 검사·운영 빌드 성공. `production-build.log`, `production-release.log`에 원시 결과를 보존했다. 소스 백업 확인 후 Stage/Activate 실행, `RELEASE_ACTIVE` 확인.
- `production/results.json`: 공개/로컬 로그인 HTTP 200, 비로그인 배포 API 401, 활성 릴리스 경로와 커밋 일치, 공개 배포 화면 JS와 활성 런타임 파일 해시 일치 PASS.
- 실제 운영 Git API: 동관리 2.826초, EduAI 학생 2.199초, 큰숲 2.623초. 세 프로젝트 모두 실제 HEAD를 반환하고 그 값으로 개발/운영 준비 검사 6건 PASS. 캐시·네트워크 상태에 따라 시간은 달라질 수 있다.
- `production/production-servers.json`: 운영 웹 8개 모두 running 확인.
- `live-ui/results.json`: 활성 릴리스의 화면과 실제 운영 API 조회 자료를 연결하여 Forest Deploy 운영/큰숲 개발/EduAI 학생 개발 카드의 **배포 완료·100%·실제 소요시간** 확인. 환경 필터 및 PC/휴대폰 표시 PASS. 로그인만 합성 관리자이며 업무 쓰기는 0건이다.
- 최종 빌드의 `compiled-ui-final/results.json`: 6개 주요 흐름 및 6개 화면 크기 PASS. 커밋 후 준비 조회 실패 시 배포 차단·재조회도 확인했다.
- 실제 자료 표시용 검증 스크립트의 첫 시도는 종료 중 요청 처리와 `vastForest`/`vastForest-erp` 부분 일치 선택 때문에 실패했다. 요청 종료 처리와 정확한 이름 선택으로 검사기를 수정한 뒤 재실행하여 PASS했다. 제품 오류를 숨기거나 테스트 결과를 성공으로 바꾸지 않았다.
- 임시 웹 검증 실행기(4631/4632)는 모두 종료했다. 기존 운영 웹·DB·문제 생성 배치는 중지하지 않았다.

## 완료 구분

- IMPLEMENTED / VERIFIED PASS: 요청한 진행 표시, 예상/완료 시간, 선택 커밋 자동 연결, 운영 반영 및 위 회귀 확인.
- 남은 필수 작업: 없음.
- NOT VERIFIED: 개인 관리자 계정의 새 브라우저 로그인은 이번 검증에서 사용하지 않았다. 기존 인증 변경은 없으며 운영 AI 인증 조회와 합성 관리자 웹 흐름을 구분해 검증했다. 실제 업무 저장소에 시험용 커밋이나 추가 업무 배포를 만들지 않았다.
- 이 최종 검증 기록은 배포 완료 후 문서만 추가 기록한 것이다. 운영 실행 코드는 위 코드 커밋과 동일하다.
