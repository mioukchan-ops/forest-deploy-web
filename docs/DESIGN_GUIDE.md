# Forest Deploy 화면 디자인 가이드

## 기준과 실제 원본

이 앱은 `deploy.vast-forest.com`용 독립 Next.js 웹이다. 공통 화면의 직접 복사 원본은 개발 PC의 `D:/dongMng_web`이며, 운영 PC에서는 `\\192.168.0.2\ForestSource-dongMng-web` 공유로 읽었다. 아래 여섯 파일은 원본과 현재 파일의 SHA-256이 각각 일치함을 확인했다.

| 이 프로젝트 파일 | 용도 |
| --- | --- |
| `src/styles/design-tokens.css` | 색상, 글꼴, 곡률, 그림자 등 의미별 토큰 |
| `src/styles/common/foundation/reset.css` | 기본 요소 초기화 |
| `src/styles/common/foundation/typography.css` | 공통 글자 크기와 행간 |
| `src/styles/common/controls/buttons.css` | 공통 버튼 |
| `src/styles/common/forms/fields.css` | 입력·선택 컨트롤 |
| `src/styles/common/feedback/status.css` | 상태 표시 |

일부 복사 파일의 머리말에는 `vastForest-erp` 경로가 남아 있다. 이는 복사한 동관리 웹 파일 자체의 머리말이다. 현재 앱은 그 경로를 빌드 의존성으로 사용하지 않는다.

동관리의 업무 화면, 로그인, DB·인증 코드, 로고·사진, 배포 결과물, `node_modules`, `.next`는 복사 대상에서 제외했다. 이 프로젝트에서 사용하는 화면만 `src/app/`에 작성하고, 웹과 AI가 공유할 배포 서버 경계는 `src/lib/` 및 `src/app/api/`에 둔다. 다른 프로젝트의 소스나 DB를 동기화하지 않는다.

## 실제 화면 위치

| 화면 | 파일 | 현재 역할 |
| --- | --- | --- |
| 공통 메뉴·상단바 | `src/components/app-shell.tsx`, `src/styles/shell.css` | 대시보드·프로젝트·배포·배포 기록·설정 메뉴 |
| 대시보드 | `src/app/page.tsx`, `src/styles/dashboard.css` | 프로젝트 개수와 문제 생성 배치 조회 |
| 프로젝트 | `src/app/projects/page.tsx`, `src/styles/projects.css` | 공유 원본 폴더 자동 발견 결과와 설정 여부 |
| 배포 | `src/app/deploy/page.tsx`, `src/styles/deploy.css` | 프로젝트·환경 선택과 사전 조건 확인 |
| 배포 기록 | `src/app/history/page.tsx`, `src/styles/operations.css` | 현재 제공되는 기록 화면 |
| 설정 | `src/app/settings/page.tsx`, `src/styles/operations.css` | 현재 제공되는 설정 화면 |

`src/styles/index.css`가 공통 원본 CSS와 이 앱의 셸 CSS를 연결한다. 각 화면 전용 CSS는 해당 화면에서 가져온다. 문구·데이터·배포 권한은 동관리에서 가져오지 않는다.

## 화면 규칙과 예외

- 버튼·선택칸은 최소 44px 높이로 맞춘다. 상태 숫자는 일반 문구와 분리해 크게 표시하고 수량에는 천 단위 구분을 사용한다.
- PC는 왼쪽 메뉴와 본문을 나누고, 850px 이하에서는 메뉴를 상단 가로 탐색으로 바꾼다. 600px 이하에서 배포 선택칸은 한 열로 바뀐다. 프로젝트 카드는 928px 이하에서 세부 정보를 아래로 보낸다. 대시보드는 760px 이하에서 두 영역을 한 열로 바꾼다.
- 배치 영역은 조회 전용이다. `stale` 또는 작업 프로세스 종료가 보고되면 “상태 확인 필요”로 표시한다. 값이 없을 때 실행 중이라고 추정하지 않는다.
- 동관리 업무 기능, ERP 표·달력·금액 입력 규칙은 이 앱에 실제 사용처가 없으므로 이식하지 않는다. 현재 화면은 상태 카드와 배포 선택에 필요한 공통 요소만 쓴다.
- 기본 팔레트는 복사한 토큰의 스카이 블루다. 원본의 여러 팔레트와 다크 모드를 선택하는 UI는 현재 앱에 연결하지 않았다.

## 검증

2026-10-23 로컬 복사본에서 `npm run typecheck`, `npm run lint`, `npm run build`가 통과했다. Edge 브라우저에서 대시보드 1440px·768px·390px, 390px의 모든 메뉴, 배포 대상 선택과 사전 조건 확인을 실행했다. 가로 넘침은 없고 브라우저 오류는 없었다. 모바일 넘침 수정 위치는 `src/styles/shell.css`, `src/styles/dashboard.css`이며, 프로젝트 카드 320px 배치 수정 위치는 `src/styles/projects.css`다.

추가로 대시보드 320×700, 844×390, 820×1180, 1180×820에서 가로 넘침이 없음을 확인했다. 키보드 Tab/Enter와 배치 오류·오래된 상태 화면은 아직 확인하지 않았다.

2026-10-23 운영 D: 백업 이전: 실제 변경은 `src/app/backups/page.tsx`, `src/lib/backup-status.ts`. 저장 위치 문구와 로컬 검증 상태를 반영했다. Edge 실제 화면에서 DB 성공 4개와 동관리 소스의 “운영 D 드라이브 검증 완료”를 확인했다. 1440×900, 820×1180, 1180×820, 390×844, 844×390에서 가로 넘침 없음. 테스트 실행은 로컬 Next 개발 서버이며 공개 운영 배포 검증은 아니다.

## 2026-10-23 배치 오류 표시

대시보드 `src/app/page.tsx`와 `src/styles/dashboard.css`에서 문제 생성 배치의 상태를 표시한다. `/api/batch`의 `operationalState`가 `error` 또는 `stopped`이면 **중지**, `stale`이면 **최근 활동 없음**, `running`이면 **실행 중**으로 구분한다. 중지 시 한국어 이유, 원시 오류 코드, 중단 시각, 마지막 작업 정보를 읽기 전용으로 보여준다. 추가 실행·재시작 버튼은 없다. 오류 코드와 긴 설명은 카드 너비에서 줄바꿈한다.

원본 공유 폴더와 `C:/ForestDeployWork`의 위 두 UI 파일 SHA-256이 일치함을 확인했다. 작업 사본에서 `npm run typecheck`와 `npm run lint`가 모두 종료 코드 0으로 통과했다. 실제 브라우저 검증은 별도 운영자가 진행한다.
2026-10-23 추가 검증: 운영 D: 작업본에서 실제 Chrome, 1440x900 / 820x1180 / 1180x820 / 390x844 / 844x390 모두 중지/오류/시각/마지막 작업과 새로고침 PASS. 가로 넘침 및 페이지 실행 오류 없음. 원시 결과 C:/ForestDeploy/state/deploy-web-d-location/browser-results.json. favicon.ico 404는 별도 기록. 검증용 서버 종료.

2026-10-23 로그인·배포 연결: src/app/login/page.tsx, src/components/app-shell.tsx, src/app/deploy/page.tsx, src/app/backups/page.tsx, src/app/history/page.tsx를 수정했다. 기존 공통 카드·입력·버튼 스타일을 사용하고 화면별 관리자 토큰 입력을 제거했다. 최고 관리자 로그인 세션을 공통으로 사용한다. 로그인 5개 크기 실제 Chrome 검증 PASS, 가로 넘침과 페이지 오류 없음. 실행 결과 C:/ForestDeploy/staging/release-integration/auth-runtime-results.json.
# 2026-10-23 관리자 로그인 및 배포 상태

- 실제 수정 위치: `src/app/login/page.tsx`, `src/components/app-shell.tsx`, `src/app/deploy/page.tsx`, `src/app/backups/page.tsx`, `src/app/history/page.tsx`, `src/styles/deploy.css`, `src/styles/backups.css`.
- 기존 Forest 카드·버튼·입력 토큰을 재사용하고 로그인에서는 업무 사이드바를 숨겼다. 비밀키 직접 입력은 제거하고 관리자 세션을 사용한다. 버튼은 기존 우측 정렬을 유지했다.
- 메모리 대기 안내를 제거하고 순차 실행 안내로 변경했다. 배포 완료·복구·중단 원인·웹/AI 요청 경로를 표시한다.
- 실제 운영 Chrome 1440×900, 820×1180, 1180×820, 390×844, 844×390 로그인 화면에서 가로 넘침과 실행 오류 없음. 공개 HTTPS에서도 로그인 화면 표시 확인. 관리자 인증 이후 화면의 자동화 검사는 이번 검사 범위에 포함하지 않았다.

