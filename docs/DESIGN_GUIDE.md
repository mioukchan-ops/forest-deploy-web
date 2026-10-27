# Forest Deploy 디자인 적용 기준

## 최신 적용 — 2026-10-23

사용자 요청에 따라 `\\192.168.0.2\ForestSource-dongMng-web`의 최신 웹 템플릿을 복사했다. 원본 큰숲 로고, 모니터 프레임, 로그인 숲 애니메이션, 좌우 사이드바, 버튼·입력·글자·공통 CSS를 사용한다. 독립 복사이며 다른 프로젝트의 소스나 DB를 자동 동기화하지 않는다.

전체 파일과 원본 SHA-256은 `DONG_TEMPLATE_FILES.json`에 기록한다. 원본 주석의 vastForest-erp 경로는 출처이며 외부 빌드 의존성이 아니다.

## 공통 원본과 실제 연결

| 위치 | 적용 |
| --- | --- |
| `src/styles/common/**`, `design-tokens.css` | 공통 CSS 전체. 원본 import 순서 유지 |
| `src/styles/admin/layout/**`, `admin/calendar/task-sidebar*.css` | 좌우 사이드바와 반응형 화면 틀 |
| `src/styles/admin/erp-workspace.css`, `admin/configuration.css` | 공통 카드·입력·프로필·메뉴 표시 |
| `src/components/layout/**` | 모니터 프레임, 보기 전환, 모달 포털 |
| `src/shared/components/**`, `shared/hooks/**`, `shared/domain/**` | 업무 DB에 의존하지 않는 공통 UI 전체와 의존 파일 |
| `src/features/website/**` | 원본 로그인 숲 장면과 재생 제어 |
| `src/features/authentication/components/{auth-layout,forest-background}.tsx` | 로그인 화면 틀. 제품명만 Forest Deploy로 연결 |
| `src/features/administrators/hooks/use-sidebar-layout.ts` | 좌우 접기·모바일 패널. 저장 키만 Forest Deploy로 변경 |
| `src/config/**`, `src/constants/**`, `packages/common-core/src/{calendar,mutation}.ts` | 원본 공통 설정·문구·순수 계산 |
| `public/brand/vastForest/**` | 큰숲 회사 로고, 모니터 받침, 스크롤 나무 원본. `icon.svg`는 Dong `src/app/icon.svg` 원본을 공개 정적 경로에 복사 |

공통 달력과 Excel UI를 포함하라는 요청에 따라 원본과 같은 `@daypicker/react@10.0.1`, `exceljs@4.4.0`을 사용한다. 현재 메뉴에서 사용하지 않는 공통 UI도 요청받은 재사용 템플릿 라이브러리로 보관한다. 업무 기능을 새 메뉴로 노출하지 않는다.

Dong 전용 workspace-shell, dong-* 업무 컴포넌트, 투표, 메뉴 권한/DB 계약, 공통 코드 API, 오류 보고 API는 복사하지 않는다. 원본 소스의 `docs/SHADCN_UI.md`는 존재하지 않아 가져오지 못했다. 복사 파일의 기존 출처 주석을 보존한다.

## 배포 웹 연결과 변경 위치

- `src/app/layout.tsx`: 기존 Pretendard와 관리자 인증 구조에 MonitorFrame 연결.
- `src/components/app-shell.tsx`: 6개 메뉴, 큰숲 로고, 좌측 탐색과 우측 프로필을 원본 SidebarChrome으로 구성. 메모·할 일 연동 없음.
- `src/shared/components/sidebar-chrome.tsx`: 우측 접근성 문구를 할 일 대신 프로필로 조정.
- `src/app/login/page.tsx`: 원본 로그인 레이아웃/PasswordField/Button 사용. 기존 로그인 API, 최고 관리자 제한, 오류 처리 유지. 가입·체험 없음.
- `src/app/{page,projects/page,deploy/page,history/page,backups/page,settings/page}.tsx`: 공통 제목과 아이콘, 공통 버튼 또는 동일한 `.button` 링크, 공통 카드/색상 적용.
- `src/styles/{dashboard,deploy,projects,operations,backups}.css`: 업무 데이터 배치만 유지. 중복 버튼 스킨, 바깥 여백, 제목 스타일 제거.
- `src/styles/shell.css`: 배포 경로 표시만 보완. 별도 프로필 상세/아바타와 브랜드 덮어쓰기 삭제. 옛 forest-shell/sidebar/가로 모바일 메뉴 제거.
- `src/app/api/auth/profile/route.ts`, `src/lib/admin-auth.ts`: 기존 로그인 세션과 기존 관리자 확인 API로 표시 이름/이메일/검증된 HTTPS 사진 URL만 반환. 관리자 전체 정보나 비밀값은 반환하지 않음. DB/인증 방식 변경 없음.
- `src/proxy.ts`: 공개 로고/모니터 이미지가 로그인 화면에서도 보이도록 `/brand/` 정적 자산 제외. API·업무 화면 보호 유지.

## 반응형과 표시 원칙

원본 1280px/터치 조건에 따라 좌우 사이드바를 전체 폭 패널로 전환한다. PC 접기 상태와 모바일 열기 상태는 분리한다. 좌우 패널 전환과 모니터 확대는 입력 값을 유지한다. 우측은 관리자 프로필만 표시한다. 사진이 없거나 불러오지 못하면 원본 `public/brand/default-profile.png`를 표시한다. 사진을 클릭하면 원본 프로필 모달 구조로 이름·이메일·사진을 보여준다.

공통 rem/clamp 글자 토큰, 44px 이상 버튼/입력과 원본 터치 기준을 사용한다. 메뉴의 전체 화면 축소로 글자를 줄이지 않는다. 주요 배포/커밋은 primary, 조회는 secondary다. 작업 버튼은 우측 정렬한다. 본문 내부에서 스크롤하며 긴 파일 경로와 오류 코드를 줄바꿈한다. 상태가 없으면 실행 성공으로 표시하지 않는다.

## 검증

검증 기록은 `DONG_TEMPLATE_VERIFICATION_20261023.md`, 원시 로그와 화면은 `C:/ForestDeploy/staging/dong-template`에 보존한다. 실제 브라우저 테스트는 Browser plugin이 없어 Chrome/Playwright로 수행했다. 로그인 제공자만 별도 테스트 프로세스에서 대체한 검증용 관리자 세션으로 전체 6개 메뉴를 확인한다. 이것을 실제 운영 계정 검증이라고 표현하지 않는다. 운영 도메인의 로그인/정적 자산/익명 접근 차단은 배포 후 별도로 검증한다.

## 원본 재대조 및 수정 — 2026-10-23

Replica 분석은 `replica/recon.md`, 연결표는 `replica/design/components.md`, 계산 색상은 `replica/design/tokens.json`, 파일 대조는 `replica/source-audit.json`에 기록했다. 사용자 소유 템플릿의 복사 요청을 우선해 재브랜딩이나 새 공통 UI를 만들지 않았다.

- 좌측은 원본 브랜드 div/strong 구조, 큰숲 로고, 공통 색상과 접기 효과. 제품명 Forest Deploy만 연결. 하단 설정은 로그아웃 위이며 메인 메뉴는 배포 설정이다.
- 우측은 원본 사진/프로필 버튼. 상시 프로필 상세 카드·사람 아이콘·중복 로그아웃 제거. 프로필 수정/건물/비밀번호 API는 복제하지 않고 기존 Vast 세션의 정보 표시만 연결.
- 개인 설정: 내 프로필·테마 설정·알림 설정. preferences 7개 파일과 DongNotificationPreferences 원본 UI 재사용. 테마·알림 선택은 이 브라우저의 계정별 키에 저장한다. 서버 계정 간 동기화가 아니다.
- 알림은 기존 배포/백업/배치 조회 API의 새 종료 결과를 원본 FeedbackCard로 표시한다. 30초 주기, 첫 조회는 기준값, 중복/비활성 항목 억제. 웹을 닫았을 때 발송·이메일·OS 푸시는 구현하지 않았다.
- 카드: 원본 dong-card-surfaces.css와 dong-workspace.css 전체 추가. 6개 업무 화면의 카드를 erp-card/dong-query-card/dong-card-grid에 연결. 업무 CSS의 카드 표면·제목 마진·직접 상태 색상 제거.
- 선택창은 원본 erp-field + select-menu.css, 입력은 Input, 복구 확인은 InteractionProvider. 새 선택창이나 확인창 구현 없음.
- 모든 페이지의 제목 설명은 원본 page-heading p 규칙(9px 상단 간격), 카드 제목은 원본 규칙. 로그인 안내는 “관리자 계정으로 로그인하세요.” 한 줄.

원시 검증: `C:/ForestDeploy/staging/template-correction`. 참고 원본 운영 체험 화면은 `replica/screens`, 수정본 화면은 위 증거 폴더와 `replica/clone-screens`에 보존하며 Git/배포에는 포함하지 않는다. 최신 개발 웹은 꺼져 있어 개발 원본은 소스/해시로 대조했다. 실제 관리자 자격증명 대신 격리된 제공자 시험 세션을 사용한 항목은 실계정 검증으로 표시하지 않는다.
# 2026-10-24 추가 요청: 장애 알림·자료 정렬

- 기존 동관리 개인 알림 설정 UI와 FeedbackCard를 재사용한다. `src/features/notifications/hooks/use-deployment-notifications.ts`가 기존 배포/백업/배치 조회 API를 30초마다 확인한다. 성공 알림은 제외하고 배포 실패·설정 오류, DB/소스 백업 실패, 배치 오류·중지·갱신 지연을 `장애 알림`으로 표시한다.
- 연속 2회 상태 조회 실패도 해당 종류의 장애로 알린다. 요청은 10초 뒤 시간 초과되며, 인증 만료 응답을 서버 장애로 표시하지 않는다. 같은 장애의 반복 알림은 억제하고 정상 복구 후 재발은 다시 알린다. 이미 쌓인 과거 배포 기록은 최초 조회에서 재생하지 않으며 현재 백업/배치 장애는 접속 시 표시한다.
- 종류별 설정은 계정별 현재 브라우저에 저장한다. 배포 웹이 열린 동안의 화면 알림이다. 이메일·OS 푸시·웹 종료 후 알림은 포함하지 않는다.
- `src/styles/shell.css`에 숫자 `data-align="right"` / 문자 `data-align="left"` 공통 기준을 연결했다. 대시보드·프로젝트 수량, 생성/보류 문항 수, DB/소스 백업 MB는 우측, 일반 문구·이름·경로·버전 식별자·날짜는 좌측이다. `기록 없음` 등 수치 대체 문구도 좌측이다. 버튼과 원본 프레임 디자인은 유지한다.
- 실제 연결 위치: `src/app/page.tsx`, `src/app/projects/page.tsx`, `src/app/backups/page.tsx`. 배치 설명의 일괄 우측 정렬과 배포 기록의 일괄 우측 정렬은 제거했다. 복사한 동관리 CSS 자체는 변경하지 않았다.
- 검증: `verify-notifications.mjs`로 장애 종류/원인·중복·정상복구 후 재발·상태 조회 실패·저장/재조회·성공 알림 제외를 검사한다. `verify-ui.mjs`에서 6개 메뉴/5개 크기의 실제 계산된 정렬과 화면 넘침을 검사한다. 원시 결과는 `docs/TEMPLATE_CORRECTION_VERIFICATION.md`에 기록한다.

## 전체 카드의 항목명/값 구조

- Replica 재분석 근거는 `replica/recon.md`에 원본 파일과 줄 번호로 기록했다. 동관리 관리비 카드의 양끝 배치(flex space-between), 항목 사이 12px, 행간 10px를 공통 `shell.css`에 매핑했다. 사용자 지정 한 줄 요약은 `deploy-metric`, 상세 항목명/값은 `deploy-key-values`를 재사용한다.
- 대시보드·프로젝트 요약은 왼쪽 항목명/오른쪽 숫자 한 줄. 프로젝트·백업·배포·기록·설정 카드의 기존 값들은 `dl/dt/dd` 행으로 정리했다. 원본 제목 띠와 강조선은 유지한다. 복제한 업무/공통 CSS는 수정하지 않았다.
- 배포 기록 제목에는 실제 프로젝트 ID를 표시하고, 릴리스 번호·상태·시작 시각·요청 경로·중단 사유는 본문으로 구분했다. 원본 데이터에 프로젝트가 없으면 확인 필요로 표시한다.
- 수정 위치: `src/app/{page,projects/page,backups/page,deploy/page,history/page,settings/page}.tsx`, `src/styles/{shell,dashboard,projects,backups,deploy,operations}.css`.

## 2026-10-24 후속 보정: 프로젝트 정렬·백업 버튼 간격

- `src/styles/projects.css`: 카드에 남은 `align-items:center` 때문에 짧은 내용의 본문이 축소됐다. 원본 flex 카드와 충돌하는 옛 grid/가운데 정렬 및 무효 반응형 열 규칙을 제거해 본문을 카드 폭에 맞췄다. 최신 요청대로 프로젝트 카드의 모든 dd 데이터는 우측 정렬한다.
- `src/styles/backups.css`: 조회 폼 아래 `--content-block-gap` (16px)을 적용해 버튼과 목록을 분리했다. 다른 화면 스타일은 변경하지 않았다.
- 5개 화면 크기에서 10개 프로젝트 카드의 좌우 끝점/본문 폭/넘침과 백업 목록 실제 간격을 측정했다. 상세 결과는 `PROJECT_BACKUP_SPACING_VERIFICATION.md` 참조.

## 2026-10-24 대시보드 배치 정렬·공통 조회

- 최신 요청에 따라 문제 생성 배치 카드의 모든 항목명은 좌측, 날짜·문구·숫자·확인되지 않음 등 모든 값은 우측 정렬한다. `src/styles/dashboard.css`와 `src/app/page.tsx`에 적용했으며 기존 공통 CSS는 보존했다. 이 카드에서는 앞서 기록한 문자 좌측 규칙보다 이 규칙을 우선한다.
- 대시보드·배포·백업·프로필·장애 알림의 GET은 `src/lib/query-repository.ts`를 공유한다. 진행 중인 동일 조회를 합치고 운영 상태의 완료 결과만 1초 공유한다. 수동 새로고침은 완료 캐시를 건너뛴다. 배포/커밋/복구 성공과 로그아웃/로그인 화면/인증 실패 시 조회 데이터를 비운다.
- 프로젝트 목록과 배치 상태를 각각 도착하는 즉시 표시한다. 운영 메뉴의 자동 사전 조회를 끄고 클릭 시 조회해, 대시보드 접속 때 다른 6개 화면의 인증·파일 조회가 반복되지 않게 한다.
- 실제 화면·호출 수·인증·장애 알림 회귀 검증은 `QUERY_PERFORMANCE_VERIFICATION.md`에 기록한다.

## 2026-10-24 배포 백업 선택과 개발 배포 준비 표시

- `src/app/deploy/page.tsx`, `src/styles/deploy.css`: 원본 `SwitchField`로 운영 소스/DB 백업 선택을 표시한다. 기본값은 둘 다 꺼짐이고 프로젝트 또는 대상 변경 시 초기화한다. 개발 배포에서는 두 선택을 사용할 수 없다. 요청 상태에는 선택/미선택을, 정책 도입 전 기록에는 `이전 정책`을 표시한다.
- `src/app/history/page.tsx`, `src/lib/operations-overview.ts`: 운영 배포 기록에도 같은 백업 선택을 표시한다. 과거 기록에 선택값을 추정하지 않는다.
- `src/app/backups/page.tsx`, `src/styles/backups.css`: 운영 DB 전체의 공통 정기 백업 일정(매일/매주/매월, 한국시간)을 편집한다. 저장 전 확인, 충돌 시 입력 보존, 다음 예정 시각과 마지막 실행 상태를 표시한다. 기존 조회 버튼과 백업 카드 간격은 유지한다.
- `src/lib/deploy-plan.ts`: 승인된 프로젝트 설정의 대상 `enabled`와 `activate`, 운영 PC 빌드 실행기를 확인한다. 개발 대상은 7개 업무 웹만 허용하고, 주소는 개발 PC에서 여는 `127.0.0.1:4700/4710/4720/4730~4733`으로 안내한다. `forest-deploy-web` 개발 대상은 미설정 상태다. 이 안내는 실제 개발 서비스를 실행했다는 뜻이 아니다.
- 검증: `test/deploy-plan.test.mjs` 4개 통과, TypeScript와 ESLint 통과. 격리 개발 서버 브라우저 백업 선택/일정 검증은 `C:/ForestDeploy/staging/backup-controls/development/results.json`에 12개 검사와 10개 화면 결과로 남겼다. 실제 개발 대상 활성화와 운영 배포는 이 작업에서 수행하지 않았다.

- 개발 배포 추가 검증(2026-10-24): src/app/deploy/page.tsx의 전환 상태 문구는 배포 대상 공통으로 표시한다. 수동 이전 버전 복구는 현재 지원되는 운영 배포만 표시하며 개발 배포의 전환 실패 자동 복구는 실행기가 담당한다. 최종 컴파일 fixture에서 대상별 버튼과 취소 시 요청0을 확인했다.
# 2026-10-24 진행률·검색·빠른 배포 보완

배포/백업 카드의 제목 띠와 본문 간격은 동관리 패턴을 재사용한다. 정기 백업 옵션은 PC/태블릿 한 줄, 600px 이하에서는 1열이다. 배포 기록은 공통 SearchPanel/SearchDates, 프로젝트/백업은 같은 SearchPanel을 사용한다. 대시보드와 프로젝트 목록은 ProjectDevelopmentStatus를 함께 사용한다. 실제 위치·원본 비교·검증 증거는 [DESIGN_PROGRESS_QUICK_DEPLOY.md](DESIGN_PROGRESS_QUICK_DEPLOY.md)에 기록한다.

## 2026-10-24 대시보드 프로젝트 카드·내부 스크롤

- `src/app/page.tsx`, `src/styles/dashboard.css`: 기존 줄 목록을 프로젝트별 `erp-card/dong-query-card`로 교체했다. 제목 띠, 항목명 왼쪽/값 오른쪽 본문, 하단 작업 버튼 순서다. 기존 목록용 li 스타일은 제거했다.
- 공통 `RecordPagination`을 재사용해 한 페이지에 5개씩 표시한다. 목록 발견 API는 기존 전체 목록과 요약 집계를 유지하며, 페이지 전환은 추가 인증/조회 없이 표시 범위만 바꾼다. 전 프로젝트가 이전/다음으로 접근 가능하다.
- 목록만 높이를 제한해 내부 스크롤하고 세로 스크롤바는 숨긴다. 기존 동관리 `DialogScrollCue`의 대상 ref를 연결해 `전체 보기` 버튼 옆에 넘침 안내를 표시한다. 넘침이 없으면 숨기고, 끝에서는 위쪽 방향으로 바뀐다. 휠·터치·키보드 이동은 유지한다. 하단 오버레이보다 버튼/내용을 가리지 않는 제목 옆 배치를 선택했다.
- `src/components/project-development-status.tsx`, `src/styles/projects.css`: 기존 상태 조회 버튼을 빠른 배포 버튼과 같은 하단 작업 영역에 모았다. 프로젝트 화면도 같은 공통 컴포넌트를 사용한다. 조회·배포 API와 권한은 변경하지 않는다.
- 동작 없는 `조회 전용` 문구/버튼은 최신 요청에 따라 제거했다. `전체 보기`는 기존 `/projects` 이동 링크에 공통 버튼 디자인을 적용했다.
- 검증: Browser plugin not available로 설치된 Chrome/Playwright 사용. 320/390/820/844/1180/1440 폭과 밝기 모드 2종, 5개 페이징/전 프로젝트 도달, 빈 목록, 긴 이름, 실제 상태 조회, 빠른 배포 링크, 휠·키보드·CDP 터치 스와이프 검사. 인증 제공자만 격리 검증 세션이며 실계정 인증 검증이 아니다. 원시 로그/화면: `C:/ForestDeploy/staging/dashboard-cards/`. 운영 반영 결과는 같은 폴더에 별도 보존한다.

## 2026-10-24 DB 관리 메뉴·환경 전환·공통 진행률

- `src/components/app-shell.tsx`: 동관리의 `configuration-nav-heading/children/toggle`을 재사용해 DB 관리 그룹 아래 `DB 관리`(`/databases`)와 기존 `DB 백업`(`/backups`)을 배치한다. 접기/펼치기, 현재 페이지, 모바일 메뉴, 개인 설정을 유지한다.
- `src/app/databases/page.tsx`, `src/styles/databases.css`: 기본 개발 환경, 상호 배타적인 개발 DB/운영 DB 버튼, 환경별 카드 5개 페이징, 내부 스크롤과 기존 마우스 안내를 사용한다. 헤더는 DB명, 본문은 실제 상태·연결 프로젝트·최근 실행·진행률/시간, 푸터는 시작/재시작/중지 순서다. 운영 전환 시 안내와 실행 확인창에 환경/DB/영향 프로젝트를 명시한다.
- `src/components/card-job-progress.tsx`, `src/styles/card-job-progress.css`: DB와 대시보드 프로젝트 카드의 단계·진행률·예상/경과/남은 시간·실패 사유 표시를 공유한다. 성공 확인 상태만 100%이며 실패는 마지막 진행률을 유지한다. 이력이 없으면 시간을 꾸며내지 않고 이력 부족으로 표시한다. 완료된 작업은 실제 소요시간이다.
- 조회는 기존 query-repository를 사용하며 5초마다 중복 없이 갱신하고 화면이 숨겨지면 중단한다. 환경 전환 시 이전 응답을 무시하며 조회 실패 시 마지막 결과를 남기고 실행 버튼을 비활성화한다. 실행 확인 중/접수 중/실행 중에는 중복 요청을 막는다.
- DB 컨트롤 UI 검증은 격리 응답으로 실행·실패·상태 전환을 검사한다. 실제 DB 시작/중지/재시작을 실행했다는 뜻이 아니다. 검증 로그 `C:/ForestDeploy/staging/database-controls/ui/poll-touch/results.json`: 8개 동작, 12개 화면/모드 조합 PASS, 실제 DB 변경 요청 0건. 서버 실행기 검증과 설치 결과는 별도 기록한다.

## 최종 메뉴·공통 서버/DB 화면

- 사용자 요청으로 메뉴 관리 복제는 취소했다. `app-shell.tsx`의 등록 메뉴만 직접 구성한다: 배포 관리(배포/기록/설정), 서버 관리(서버 관리), DB 관리(DB 관리/백업). 새 메뉴 관리 화면·DB는 만들지 않는다.
- `/databases`, `/servers`는 `src/components/service-management.tsx`를 함께 사용한다. 새 공통 화면을 중복 복제하지 않았으며 상태/확인창/작업 기록/페이지 이동/실패 보존/진행률은 같은 동작이다. 스타일은 실제 공통 화면에서 `src/styles/databases.css`를 사용한다.
- `src/shared/components/environment-switch.tsx`, `src/styles/environment-switch.css`: 배포·DB·서버 화면 모두 동일한 개발/운영 전환 버튼을 사용한다. 배포의 기존 환경 select는 제거했고 환경 변경 시 백업 선택과 재요청 연결을 초기화한다. 프로젝트 select는 유지한다.
- 공통 화면 최종 격리 검증: `C:/ForestDeploy/staging/database-controls/ui/final-common/`의 database(8 checks), server(5 checks), dashboard(7 checks) 및 각각 12개 화면/모드 조합 PASS. 서버/DB POST는 브라우저 테스트 응답이며 실제 작업 요청 0건이다.

## 2026-10-24 파일 관리와 DB 백업 화면 분리

- `src/components/app-shell.tsx`: 파일 관리(`/files`)를 독립 메뉴로 등록하고 DB 관리 하위에 데이터 이관(`/database-transfer`)을 연결한다. 배포 대상 정보는 기존 `/settings` 경로를 유지한다.
- `src/app/files/page.tsx`, `src/styles/files.css`: 기존 Forest 카드·환경 전환·페이지 이동을 재사용한다. 개발/운영 선택, 백업 상태와 날짜별 보관 기록을 카드 5개씩 표시한다.
- `src/app/backups/page.tsx`, `src/styles/backups.css`: DB 백업 일정과 상태만 남기고 소스 백업 카드 및 불필요한 프로젝트명 검색 입력을 제거한다. 상태 조회 버튼은 유지한다.
- `src/lib/file-backup-list.ts`, `src/app/api/files/route.ts`: 고정 등록 프로젝트와 인증된 읽기 전용 API만 사용한다. 실제 아카이브 경로를 화면에 노출하지 않는다. 개발 PC 연결 실패는 확인 불가로 표시한다.
- 검증 기록과 한계는 `docs/FILE_BACKUP_MANAGEMENT_20261024.md`에 있다.

## 2026-10-24 요청별 카드·수동 백업·서비스 상태

- `src/app/deploy/page.tsx`, `src/styles/deploy.css`: 배포 요청 하나당 독립 Forest 카드로 구분한다. 헤더 프로젝트/환경, 본문 상태·진행률·시간, 하단 작업 버튼의 구조다. 새로고침은 페이지 헤더에 한 번 제공하고 프로젝트·환경·버전 선택을 유지한다.
- `src/styles/database-transfer.css`: 기존 문구와 기능을 보존하고 안내·본문·선택 항목 간격 및 의미별 글자 토큰을 적용한다. 긴 한국어 안내와 모바일 가로 확인창을 검증한다.
- `src/components/manual-backup-action.tsx`, `src/styles/manual-backup.css`, 파일 관리/DB 백업 페이지: 프로젝트 카드 푸터 우측의 버튼 문구는 **백업**이다. 같은 작업 상태 조회를 카드마다 중복하지 않으며, 진행률·소요 시간·요청 출처·실패 이유를 공통으로 표시한다. 개발은 원본 공유 폴더가 확인되면 첫 배포 전에도 백업할 수 있다. 원본 접근 또는 상태 조회에 실패하면 사유와 함께 실행을 막는다. 성공 후 목록을 다시 읽는다.
- `src/components/dashboard-services.tsx`, `src/styles/dashboard.css`: 프로젝트 목록 바로 위에 개발 서버/운영 서버/개발 DB/운영 DB 네 카드를 배치한다. 실행·중지·처리 중·확인 필요 수를 오른쪽 정렬하고 푸터 바로 가기에 환경을 포함한다. PC 가용 폭 44rem부터 4열, 태블릿 2열, 작은 화면 1열이다.
- `src/app/api/service-overview/route.ts`, `src/lib/service-overview.ts`: 관리자 인증 한 번으로 기존 상태 조회를 모아 반환한다. 동시 요청을 공유하고 실패·연결 불가는 중지/정상으로 계산하지 않는다. `servers/page.tsx`, `databases/page.tsx`는 URL의 target을 공통 관리 화면 초기값으로 전달한다.
- `src/components/page-refresh-button.tsx`: 프로젝트/배포 기록/배포 대상 정보는 공통 새로고침을 사용해 URL 검색 조건과 입력을 유지한다. 클라이언트 조회 화면은 각 기존 조회 함수를 사용하며 헤더의 새로고침 버튼을 중복하지 않는다. 로그인에는 업무 데이터 새로고침을 추가하지 않는다.
- 실제 브라우저 크기 에뮬레이션 증거: `C:/ForestDeploy/staging/manual-backups/deploy-transfer-cards/`, `dashboard-service-overview/`, `C:/ForestDeploy/staging/manual-backup-ui/`. 서비스 상태 네 그룹의 실제 읽기 API와 6개 화면 크기·밝은/어두운 모드, 바로 가기 네 환경, 새로고침 후 검색 조건 유지가 통과했다. 백업 UI 모의 요청과 실제 백업 검증은 구분한다.

## 2026-10-24 원본 백업·카드 정렬 추가 요청

- `src/app/files/page.tsx`, `src/lib/file-backup-list.ts`: 개발 수동 백업은 원본 소스, 운영 수동 백업은 배포 파일이다. 개발 배포 시 생성한 과거 백업과 새 원본 백업은 `archiveKind`로 구분해 보관 기록에 표시한다. 원본을 백업하려고 개발 서버를 시작하거나 최초 배포를 강제하지 않는다.
- `src/app/page.tsx`: 카드 하단의 배포 기록 보기는 기존 공통 보조 버튼과 History 아이콘으로 표시한다. 상단 전체 보기의 프로젝트 이동 기능은 유지한다.
- `src/styles/dashboard.css`, `src/styles/databases.css`: 전체 개수 안내와 관계없이 페이지 이동을 실제 목록 가운데에 배치한다. 파일 관리는 기존 가운데 정렬 공통 페이지 이동을 사용한다. 휴대폰의 안내 문구는 별도 행으로 내려간다.
- `src/app/deploy/page.tsx`, `src/styles/deploy.css`: PC 가용 폭에서는 배포 카드 3열, 태블릿 2열, 휴대폰 1열이다. 프로젝트명은 줄바꿈하되 개발/운영 단어는 한 단위로 유지하고, 같은 행의 작업 버튼은 카드 하단에 맞춘다.
- `src/lib/service-overview.ts`, `src/components/dashboard-services.tsx`: 확인 필요 중 `DEV_FIRST_DEPLOY_REQUIRED` 개수를 별도로 설명한다. 실제 개발 PC에서 Vast Forest 및 Edu 웹 4개가 최초 배포 필요, ERP 실행, 동관리 중지임을 읽기 전용으로 확인했다. 배포 필요를 정상 실행이나 일반 중지로 바꾸어 집계하지 않는다.
- 추가 UI 검증: `C:/ForestDeploy/staging/dashboard-cards/recheck-20261024/results.json`, `C:/ForestDeploy/staging/manual-backups/deploy-three-column-polished-final/results.json`. 타입·린트 원시는 `C:/ForestDeploy/staging/manual-backups/integrated-final-*.log`, 전체 146개 단위/회귀 테스트 결과는 `integrated-release-tests.log`에 보관한다. 실제 원본 백업과 운영 반영 결과는 `MANUAL_BACKUPS_20261024.md`에 이어서 기록한다.

## 2026-10-24 최종 카드 디자인 통일

- `src/styles/shell.css`의 공통 `deploy-key-values`에 항목명 왼쪽/값 오른쪽 정렬을 모았다. dashboard/projects/databases/database-transfer의 중복 정렬 선언을 제거했다. 빈 값은 빈칸으로 표시하고 실제 0 및 오류 안내는 보존한다.
- 데이터 이관은 `src/app/database-transfer/page.tsx`의 프로젝트 카드 목록으로 변경했다. 공통 서버 아이콘/헤더/본문/푸터를 사용하며 푸터 우측에 데이터 이관·선택 데이터 이관을 배치한다. 기존 확인창, 개발 DB 사전 백업, 실행 중 중복 방지와 전체 이관 제한은 유지한다.
- DB 백업은 PC 3열, 태블릿 2열, 휴대폰 1열이다. SHA-256 검증값 행은 사용자 화면에서 제거했지만 서버 무결성 검사와 자료는 유지한다. 파일/DB/서버 관리도 같은 헤더와 푸터 기준을 사용한다.
- 동일 PC 1440×900에서 DB 백업·파일·DB·서버 관리 제목 18.6px/700, 헤더 여백 14px 16px, 버튼 높이 44px를 실제 계산된 스타일로 확인했다. 390×844, 820×1180, 844×390 및 밝기 모드별 넘침과 카드 정렬을 검사했다.
- 화면 증거: `C:/ForestDeploy/staging/backup-three-columns/results.json`, `manual-backups/transfer-project-cards-aligned/results.json`, `empty-values-ui/results.json`, `manual-backup-ui/results.json`. 이관 UI는 모의 요청으로 대상 프로젝트/백업 선택을 검증했으며 실제 DB 이관은 실행하지 않았다.
- 회귀 검사 원시 로그: `C:/ForestDeploy/staging/manual-backups/unified-final-tests.log` (146/146 PASS), `unified-final-typecheck.log`, `unified-final-lint.log` (각 exit 0).
- 이전 통합 빌드의 PowerShell 문법 검사 자식 프로세스 5초 제한이 부하 상황에서 초과했다. `test/database-control.test.mjs`의 해당 검사 제한만 15초로 조정하고 동일 검증을 통과했다. 제품 실행 로직이나 검증 조건은 바꾸지 않았다. 운영 반영 결과는 별도 최종 증거에 기록한다.

## 2026-10-24 프로젝트별 배포 카드

- `src/app/deploy/page.tsx`와 `src/styles/deploy.css`: 단일 프로젝트 선택 영역을 공통 `erp-card dong-query-card` 프로젝트 카드 목록으로 바꿨다. 헤더는 Server 아이콘과 프로젝트명, 본문은 공통 `deploy-key-values`, 푸터는 공통 selection-switch를 우측 한 줄(좁으면 자연 줄바꿈)로 놓고 그 아래 운영·개발 배포 버튼을 우측 정렬한다. 카드 목록은 PC 3열, 태블릿 2열, 휴대폰 1열이다.
- 배포 버튼은 기존 Git 변경 파일 선택·커밋·plan·요청 흐름을 공통 `Modal`에서 연다. 선택하지 않은 변경 파일은 배포에서 제외하며 기존 HEAD를 배포할 수 있다. 선택한 파일이 커밋 대기 중이면 요청 버튼을 잠근다. 개발 배포에는 DB 백업을 적용하지 않는다. 딥링크와 실패 재요청은 해당 프로젝트의 검토창을 연다.
- 프로젝트 목록은 기존 `/api/projects`를 한 번 조회하고 Git은 카드 선택 시 조회한다. 활성 요청 중 카드 중복 조작을 막으며 plan 결과를 프로젝트·환경·버전 키와 대조한다. 요청 접수 성공 뒤 상태 조회가 실패해도 재접수하지 않고 지연 안내를 보인다.
## 2026-10-24 검색 없는 소량 목록의 내부 스크롤

- 서버 목록의 다음 페이지가 2개였던 이유는 기존 공통 관리 화면이 5개씩 나눴기 때문이다. 페이지 버튼과 페이지 상태를 제거하고 `src/components/use-scroll-list.ts`를 공통으로 사용한다. 첫 3개를 표시하고 내부 목록의 끝이 보일 때 3개씩 덧붙인다. 화면이 아직 차지 않으면 스크롤이 가능해질 때까지 같은 단위로 채운다.
- 적용 위치: `src/components/service-management.tsx`(서버/DB), `src/app/backups/page.tsx`, `src/app/database-transfer/page.tsx`(프로젝트 카드), `src/app/files/page.tsx`, `src/app/page.tsx`(대시보드 프로젝트).
- `src/styles/scroll-list.css`가 내부 최대 높이 65dvh, 숨긴 세로 스크롤바, 키보드 초점과 끝 감지 영역을 공유한다. 기존 `DialogScrollCue`는 내용이 넘칠 때만 목록 제목 옆에 표시한다. 서버/DB 카드는 PC 3열, 태블릿 2열, 휴대폰 1열이다.
- 서버/DB 및 파일의 환경 전환은 표시 개수·스크롤을 초기화한다. 같은 환경의 자동 상태 갱신은 이미 펼친 항목과 위치를 유지한다. 기존 API가 전체 소량 목록을 반환하므로 스크롤마다 추가 인증·API 조회를 만들지 않는다.
- 검색 조건이 있는 프로젝트/배포 기록 화면의 조회·검색은 변경하지 않았다. 데이터 이관의 작업 기록 제한도 이번 프로젝트 목록 변경과 구분해 보존했다.
- 참조가 없어진 `src/shared/components/record-pagination.tsx`를 제거하고 전용 CSS 별칭 및 화면별 페이징 CSS를 함께 제거했다. 기존 master-pagination과 검색 구성은 보존했다.
- 정적 검사: `C:/ForestDeploy/staging/scroll-lists/tests.log` 146/146 PASS, `typecheck.log`/`lint.log` 각 exit 0. 브라우저·운영 최종 증거는 별도 검증 문서에 기록한다.

## 2026-10-24 요청 상태의 환경 필터와 정렬

- `src/app/deploy/page.tsx`: 요청 상태만 전체/개발/운영으로 걸러 보며, 프로젝트별 배포 카드와 배포 검토창은 유지한다. 동관리 입금·지출 화면의 기존 `CardSortControls`와 `compareRecordSortChain`을 재사용한다. 정렬 버튼은 날짜·시간·배포 상태·프로젝트·요청 경로·진행률이다. 첫 클릭 오름차순, 두 번째 내림차순, 세 번째 해제이며 여러 필드를 선택한 순서대로 비교한다.
- `src/lib/deploy-job-list.ts`: 요청 날짜와 시간은 `createdAt`의 한국시간 기준이며 카드에 요청 일시를 함께 표시한다. 정렬이 없으면 최신 요청순, 같은 시각은 ID순이다. 없는 일시는 양방향 모두 마지막이다. 상태명과 진행률은 카드의 기존 표시 함수를 전달하므로 정렬과 화면의 값이 다르지 않다.
- 필터·정렬은 이미 조회한 목록에 적용한다. 추가 인증/API 호출을 만들지 않으며 자동 갱신·새로고침은 선택을 유지한다. 해당 환경에 요청이 없으면 환경별 빈 안내를 표시한다.
- `src/styles/deploy.css`: 우측 정렬된 환경 버튼과 정렬 영역의 간격만 정의하고, 공통 가로 스트립의 숨긴 스크롤바·버튼 크기·모바일 가로 스크롤을 유지한다. 공통 버튼/색상/타이포그래피 토큰은 바꾸지 않는다.
- 원본 분석·체험 클릭 결과는 `replica/recon.md` S08과 `replica/design/components.md`에 기록한다. 동관리 입금/지출은 별도 메뉴이며, 배포 환경 탭은 동관리 공통 버튼 패턴을 배포 업무에 맞게 연결한 것이다.
- 정적 검사 원시: `C:/ForestDeploy/staging/deploy-status-sort/tests.log` 151/151 PASS, `typecheck.log`/`lint.log` exit 0, `contrast.log` 기존 토큰 4개 쌍 AA 통과. 실제 브라우저와 운영 반영 결과는 별도 최종 검증 문서에 기록한다.

## 2026-10-25 관리 목록 정렬과 조회 비용

- `src/app/history/history-search.tsx`: 기간 퀵버튼을 전체 → 오늘 → 최근 7일 → 최근 30일 순서로 배치했다. 날짜 선택/검색 적용 규칙은 그대로 유지한다. 배포 요청 상태의 환경 탭 위치는 변경하지 않았다.
- `src/components/service-management.tsx`: 서버/DB 목록에 공통 CardSortControls와 compareRecordSortChain을 사용해 프로젝트명·표시 상태·최근 실행 정렬을 연결했다. 활성 작업은 카드와 정렬에서 모두 처리 중으로 취급한다. 최근 실행은 요청 시각의 숫자 값으로 비교한다.
- `src/app/backups/page.tsx`, `src/app/files/page.tsx`: 프로젝트명·백업 상태·마지막 백업·크기 정렬. 없는 날짜는 양방향 마지막이며 0바이트는 유효하다. 정렬 해제는 기존 API 순서로 돌아간다. 전체 자료를 먼저 정렬하고 기존 내부 스크롤에서 3개씩 펼친다. 정렬/환경 변경은 목록을 처음으로 돌리고 자동 갱신은 선택을 유지한다.
- 정렬 버튼의 모양·색·우측 정렬·가로 스크롤은 이미 복사된 동관리 공통 컴포넌트/CSS를 그대로 사용한다. 새 정렬 전용 컴포넌트나 테마를 만들지 않았다.
- `src/lib/status-read-repository.ts`, `database-control.ts`, `file-backup-list.ts`, `api/service-overview/route.ts`: 인증된 운영 상태 자료의 동시 수집을 공유한다. DB/개발 파일 결과는 최대 3초 재사용하고 오류·확인 불가 DB 결과는 재사용하지 않는다. 대시보드 요약에는 추가 보관 시간을 더하지 않아 캐시 시간이 중첩되지 않는다. 권한 검증/인증 응답은 캐시하지 않는다.
- DB·서버·수동 백업 요청을 접수하면 관련 상태 저장분을 무효화한다. 파일 관리의 수동 새로고침과 백업 완료 후 조회는 refresh=1로 기존 자료 재사용을 건너뛴다.
- `src/components/manual-backup-action.tsx`, `api/manual-backups/route.ts`: 운영 DB/파일 화면은 target=prod로 조회하여 불필요한 개발 PC 백업 가능 여부 SSH 조회를 생략한다. 개발 화면은 기존 검사를 유지하고, 환경을 바꾸면 그 환경의 조회가 끝나기 전까지 백업 실행을 막는다. 조회 결과의 jobs는 기존 전체 작업 범위를 유지해 동시 백업 방지 동작을 보존한다.
- DB/인증 스키마, 실제 서버/DB 시작·중지, 백업 일정은 이 변경에서 실행하거나 변경하지 않았다. 원격 초기 상태 수집 자체의 시간과 반복 조회의 재사용 효과를 구분해 측정한다.
- `src/shared/components/card-sort-controls.tsx`: 실제 휴대폰 Tab 검사에서 마지막 정렬 버튼이 일부 가려져, 초점을 받을 때 기존 가로 스크롤 영역 안에 버튼이 드러나도록 보완했다. 동관리에서 가져온 디자인은 유지한다. 서버·DB·DB 백업·파일 4개 화면과 5개 화면 크기의 브라우저 검사 42건을 통과했으며 정렬/스크롤의 추가 조회와 업무 실행 POST는 0건이다.

## 2026-10-25 서버·DB 상태 새로고침

- `src/components/dashboard-services.tsx`, `src/styles/dashboard.css`: 상태 카드 위에 최근 확인 시각과 우측 공통 새로고침 버튼을 배치한다. 확인 중 중복 클릭을 막고 실패하면 실행 건수를 비워 오래된 정상 상태로 오해하지 않게 한다. 페이지 전체 새로고침도 같은 강제 조회에 연결한다.
- `src/components/service-management.tsx`, `api/databases/route.ts`, `api/service-overview/route.ts`, `src/lib/query-repository.ts`: 수동 새로고침은 refresh=1로 3초 DB 조회 저장분을 건너뛴다. 먼저 시작한 조회가 늦게 도착해 새 결과를 덮어쓰지 않게 순서를 확인한다. 인증·환경 검증 뒤에만 무효화하며 대시보드 강제 조회도 기존 20초 제한을 사용한다.
- `src/lib/server-control.ts`: 수동 새로고침에서 등록된 개발/운영 서버의 HTTP 응답을 병렬로 확인한다. 자동 조회는 빠른 실행기 상태 읽기를 유지한다. 실행기 기록이 실행 중이어도 응답 실패면 상태 확인 불가로 표시하고 제어 버튼을 잠근다. 중지 기록과 응답이 모순될 때도 실행기 확인 전에는 제어를 허용하지 않는다. 응답만으로 실행 소유권을 인정하지 않으며 최초 배포 미완료/실행기 장애 안내를 보존한다. 연결 검사는 읽기 전용이고 최대 2.5초로 제한한다.
- 사용자 요청에 따라 수동 새로고침을 추가했다. 기존 서버 관리 5초/대시보드 15초 자동 조회는 유지하며, 이를 지연 없는 실시간으로 표현하지 않는다. 실행 소유권 자료는 기존 실행기가 약 20초마다 수집한다.
- `test/server-control.test.mjs`: 끊긴 연결/다시 응답하는 서버/실행기와 불일치/배포 미완료 시 제어 차단을 검증한다. 전체 155개 테스트, 타입/린트 exit 0. 소스 브라우저에서 10개 검사(5개 화면 크기, 수동 갱신, 실패·재시도, 중복 방지) PASS. 원시 결과 `C:/ForestDeploy/staging/live-refresh`.

## 2026-10-25 대시보드 새로고침 중복 제거

- 사용자 지적에 따라 `src/components/dashboard-services.tsx`의 별도 새로고침 버튼과 전용 클릭 상태/import를 제거했다. 최근 확인 시각만 남긴다. `src/styles/dashboard.css`에서도 불필요한 버튼 도구막대 스타일을 제거했다.
- `src/app/page.tsx`의 기존 상단 새로고침 하나로 프로젝트·배치·서버·DB 조회를 함께 갱신한다. 상태 영역의 조회 진행을 상단 버튼에 연결해 서버·DB 조회가 끝나기 전에 버튼이 다시 활성화되지 않게 했다. 실패 후 재시도도 같은 버튼을 사용한다.
- 타입 검사와 변경 TSX 린트 exit 0. 소스 브라우저에서 버튼 1개, 강제 상태 조회 1회, 프로젝트/배치 동시 갱신, 서버·DB 대기 중 비활성, 실패/재시도, 5개 화면 크기의 넘침 없음 등 8개 검사 PASS. 원시 증거 `C:/ForestDeploy/staging/single-refresh`. UI 검사는 합성 관리자/자료이며 업무 제어 요청 0건이다.

## 2026-10-25 대시보드 카드 정렬·배포 백업 스위치 순서

- `src/components/dashboard-services.tsx`: 카드 영역의 최근 확인 시각 문구와 사용하지 않는 checkedAt 표시 타입을 제거했다. 영역에는 네 상태 카드만 직접 배치한다. 각 카드의 조회 중/실패 안내와 상단 새로고침은 유지한다.
- `src/styles/dashboard.css`: 제거한 확인 시각 전용 스타일도 삭제했다.
- `src/styles/deploy.css`: 배포 카드의 기존 백업 선택 스위치만 문구 → 스위치 순서로 표시한다. 소스 백업·DB 백업 문구, 선택값, 기능, 다른 화면의 공통 스위치는 유지한다.
- 타입/변경 컴포넌트 린트 exit 0. 소스 브라우저에서 새로고침/실패·재시도, 5개 화면 크기의 카드 같은 행 상단·높이 정렬, 확인 시각 없음, 가로 넘침 없음 PASS. 배포 카드 4개 화면 크기의 문구/스위치 좌우 순서·수직 중심, 선택 독립성, DB 없음 비활성, 운영/개발 요청 값 및 재요청 회귀 검사 PASS.
- Browser plugin이 없어 설치된 Playwright/Chrome으로 확인했다. 합성 로그인/데이터 및 브라우저 화면 크기 검사이며 실제 업무 실행은 0건이다. 원시 결과: `C:/ForestDeploy/staging/dashboard-alignment`.
## 2026-10-25 프로젝트 관리 카드 헤더·배치 한글 표시

- `src/app/page.tsx`, `src/styles/dashboard.css`: 프로젝트 관리도 기존 erp-card/dong-query-card 표면을 사용하고 전체 보기·기존 스크롤 안내를 header에 배치했다. 두 패널 헤더는 같은 입력 높이 토큰과 패딩으로 최소 높이를 공유하고, PC 같은 행의 카드 전체 높이도 일치시킨다. 내부 스크롤·추가 목록 표시·전체 보기 이동은 유지한다.
- `src/constants/batch-labels.ts`: 화면용 배치 문구를 한곳에서 관리한다. 실제 운영값 LIFE_SCIENCE, SUBJECT_ANALYSIS_PDF_STARTED, PDF_QUESTION_BOUNDARY_AMBIGUOUS 등 과목·단계·분석·오류를 한글로 표시하고 연도/문항에 년/번을 붙인다. 알 수 없는 영문 코드는 성공으로 오해하지 않도록 상태 확인 필요로 표시한다. 원본 API·작업자 코드는 변경하지 않으며 상세 원본은 해당 값의 title에 보존한다.
- `test/batch-labels.test.mjs`: 실제 운영 코드, 누락값, 새 코드, 기존 한글, 대소문자 처리를 검사한다. 기존 batch-status 검사와 합계 5개 PASS. 타입 검사는 검사용 Next 서버 시작과 동시에 실행되어 생성 중인 타입 파일 누락으로 한 차례 실패했으며 서버 준비 후 재검사 exit 0. 변경 파일 린트 exit 0.
- 소스 브라우저: 1440×900, 820×1180, 1180×820, 390×844, 844×390, 320×800에서 헤더 안의 버튼·스크롤 안내, PC 같은 행 헤더·카드 높이 오차 1px 이내, 한글 상태·오류, 문서 가로 넘침 없음 PASS. 실제 휠 내부 스크롤, 전체 보기 이동, 빈 목록 스크롤 안내 숨김, 기존 새로고침/오류·재시도 동작 PASS. 합성 로그인/자료, 업무 쓰기 0건. 증거: `C:/ForestDeploy/staging/dashboard-panels`.

## 2026-10-25 개발 서버 최초 배포 상태 구분

- `src/components/service-management.tsx`: 실행기가 DEV_FIRST_DEPLOY_REQUIRED를 반환한 미배포 서버는 연결 확인 필요 대신 최초 배포 필요로 표시한다. 목록 정렬과 상태 표시에 같은 함수를 재사용한다. 개발 DB 필수 서비스 누락 이유도 한글로 표시한다.
- 버튼은 실제 서버 API가 허용한 시작/재시작/중지만 활성화한다. 상태 오류나 배포본 부재를 무시하고 버튼을 켜지 않는다.
- 타입/변경 파일 린트 exit 0. 브라우저 7개 검사 PASS: 미배포 구분, 중지 시 시작, 실행 시 재시작/중지, 최신 조회 후 상태 전환, 조회 실패 시 비활성, PC/태블릿/휴대폰 가로·세로 넘침 없음. UI 검사는 합성 로그인/자료이며 실제 쓰기 0건. 증거 `C:/ForestDeploy/staging/dev-edu-controls/source-ui/results.json`.
# 2026-10-25 개발 DB 실행 차단 사유

- `src/components/service-management.tsx`: 다른 개발 작업이 공통 잠금을 보유한 경우 `RESOURCE_JOB_ALREADY_RUNNING`을 한글로 안내한다. 기존 카드·버튼 배치와 상태별 실행 허용 조건은 유지한다.
- 실행기 `tools/database-control-worker.mjs`는 이 확인된 오류 코드만 추가로 전달하며 원격 출력 원문은 계속 숨긴다.
- 검증: 제어 관련 테스트 38개 통과, 타입 검사·린트 통과. 실제 화면 및 운영 반영 결과는 `docs/INITIAL_SERVER_CONTROLS_20261025.md`와 해당 증거 폴더에 기록한다.

## 2026-10-26 프로젝트별 배포 진행 상태

- `src/app/deploy/page.tsx`, `src/styles/deploy.css`: 프로젝트 카드 본문에 개발/운영 상태를 구분하고 기존 요청 카드와 같은 진행률·예상/실제 시간 표시를 재사용한다. 상태는 왼쪽, 백분율과 시간은 오른쪽 정렬한다. 기존 카드 헤더/푸터, 백업 스위치와 배포 버튼을 유지한다.
- 접수 후 요청 목록의 해당 환경을 선택하고 해당 영역으로 이동한다. 성공 이력 1~2건의 예상은 참고값임을 표시하고, 첫 배포에는 완료 이력 수집 중이라고 안내한다. 실제 완료 전 100%를 표시하지 않는다.
- Git 조회 중에는 커밋 번호 입력 오류를 표시하지 않는다. 실패 시 재조회 버튼을 제공하며 선택 커밋 결과를 자동으로 배포 버전에 연결한다. 커밋 설명 입력에는 기존 Input의 힌트를 적용한다.
- 실제 검증 및 운영 반영 기록: `docs/DEPLOY_FEEDBACK_20261026.md`. 기존 동관리 디자인을 재복사하거나 업무 코드·DB를 동기화하지 않았다.


## 개발 배포 자동 커밋 (2026-10-26)
기존 배포 카드와 공통 버튼을 유지한다. src/app/deploy/page.tsx의 개발 버튼은 수동 커밋 모달 없이 요청하며, committing 상태와 확정 전 버전을 표시한다. src/components/card-job-progress.tsx도 같은 한글 상태를 사용한다. PC/태블릿/휴대폰 6크기 브라우저 검사 통과. 상세: docs/ONE_CLICK_DEVELOPMENT_DEPLOY_20261026.md.

## 2026-10-26 전체 사용 흐름 개선

- 로그인의 당시 전체 폭·오른쪽 아래 폼 조정은 아래의 PC 복원/모바일 하단 배치 요청으로 대체했다. 원본 브랜드와 애니메이션·인증 동작은 유지한다.
- 배포는 현재 요청과 종료 이력을 분리하고, 기록 검색에 환경/결과를 추가한다. 기록 카드의 본문·푸터 여백과 검색 기본 문구도 공통 기준으로 맞춘다. 상세: [DEPLOY_HISTORY_SEPARATION_20261026.md](DEPLOY_HISTORY_SEPARATION_20261026.md).
- 첫 백업/외부 완료 갱신/파일 위치 복사와 파일 누락 안내: [BACKUP_RELIABILITY_20261026.md](BACKUP_RELIABILITY_20261026.md).
- 데이터 이관의 상태 조회·백업 선택 목록을 분리하고 빈 상태와 조회 오류를 구분한다. 상세 및 전체 이관 제한: [DATABASE_TRANSFER_REVIEW_20261026.md](DATABASE_TRANSFER_REVIEW_20261026.md).
- 프로젝트 연결 상태, 조회 제한, 검증 범위와 운영 반영 근거: [PRODUCT_IMPROVEMENTS_20261026.md](PRODUCT_IMPROVEMENTS_20261026.md).

## 2026-10-26 데이터 이관 실행 버튼 숨김

- 사용자 요청에 따라 `src/app/database-transfer/page.tsx`의 데이터 이관/선택 데이터 이관 버튼과 실행 확인창, 백업 선택창, 화면의 POST 요청 코드를 제거했다. 메뉴와 프로젝트 카드·상태·기록·새로고침은 유지한다. 기록이 있는 카드에는 기존 공통 보조 버튼으로 이관 기록 보기를 제공한다.
- 화면은 AI에게 이관을 요청하고 상태와 기록만 조회하도록 안내한다. AI의 전체 이관 기능이 완성됐다는 의미는 아니다. 서버 API와 실행기, 백업 기능, 보호 정책은 수정하지 않았다.
- `src/styles/database-transfer.css`에서 호출되지 않는 실행창 스타일만 제거했다. 원본 카드·숫자 정렬·내부 스크롤과 공통 버튼 디자인은 유지한다.
- TypeScript 및 변경 화면 ESLint exit 0, 기존 이관 테스트 16 PASS. 실제 소스 브라우저에서 버튼/확인창 부재, 기록 보기, 새로고침, 조회 오류 상태와 6개 화면 크기(1440×1000, 820×1180, 1180×820, 390×844, 844×390, 320×740)를 검증했다. JavaScript 오류·업무 쓰기·백업 목록 조회는 0건이다. 로그인은 격리 검증 서버의 합성 관리자이며 기록 상세는 합성 자료다. 물리 기기 검증은 하지 않았다.
- 초기 브라우저 검사는 검증용 개발 서버의 주소 불일치로 로그인 이동에 실패했다. 실제 허용 Origin인 localhost 주소로 검증 도구를 수정한 뒤 통과했다. 제품 인증 코드는 변경하지 않았다.
- 원시 검증 및 배포 증거 위치: `C:/ForestDeploy/staging/hide-transfer-20261026/`.

## 2026-10-26 PC 로그인 복원 및 모바일 하단 배치

- `src/styles/shell.css`: PC 전체 폭/오른쪽 아래 폼 재정의와 짧은 PC 화면 제목 보정 규칙을 제거해 `c2590f6` 이전 공통 디자인의 좌우 배치와 중앙 폼을 복원했다. 기존 공통 CSS는 수정하지 않았다.
- 모니터 내부 폭 760px 이하에서 숲 영역이 남는 높이를 사용하고 폼을 하단에 배치한다. 고정 최소 높이 20rem은 아래 모바일 가림 수정에서 화면 높이에 맞게 변경했다.
- 소스 실행 화면 7크기(1440×1000, 1366×768, 1180×820, 820×1180, 390×844, 844×390, 320×740)에서 PC 좌우/중앙 배치, 모바일 폼 하단, 가로 넘침 없음, 입력 및 키보드로 로그인 버튼 접근을 검증했다. 브라우저 JavaScript 오류 0건, 업무 API 쓰기 차단. 스크린샷으로 PC·모바일 세로·가로를 확인했다.
- Browser 플러그인이 없어 설치된 Playwright/Chrome으로 검사했다. 브라우저 크기 모의 검증이며 물리 기기 검증은 아니다. 로그인 처리·인증·DB는 변경하지 않았다.
- 원시 결과, 운영 빌드/회귀 검사와 공개 로그인 화면 재검증 증거: `C:/ForestDeploy/staging/login-responsive-20261026/`.

## 2026-10-26 모바일 로그인 가림 및 간격 수정

- `src/styles/shell.css`: 320×568 화면에서 이전 폼 하단이 656.5px에 위치해 가려지는 현상을 재현했다. 숲 최소 높이를 `clamp(8rem, 30cqh, 20rem)`으로 바꾸고 폼 위 1rem, 아래 최소 1rem 및 기기 안전 여백을 확보한다. 애니메이션 제목 상단 간격도 화면 높이에 맞춰 조절한다.
- 폭 1023px 이하/높이 600px 이하의 가로 화면에도 같은 세로 흐름을 적용하고 숲의 sticky 위치를 해제해 스크롤 시 폼과 겹치지 않게 한다. PC 좌우 배치는 유지한다.
- 소스 실행의 실제 애니메이션/터치 기기 에뮬레이션에서 7크기(1440×1000, 390×844, 375×667, 320×568, 844×390, 667×375, 390×450) 검사 PASS. 320×568 폼 하단 552px, 375×667 하단 651px, 숲/카드 간격 16px. 입력·키보드 초점 이동 후 버튼 hit test로 가려짐 없음을 확인했다. 낮은 가로 화면은 내부 스크롤로 접근한다.
- 원시 결과/스크린샷/운영 회귀 검사: `C:/ForestDeploy/staging/login-spacing-20261026/`. Browser 플러그인이 없어 기존 Playwright/Chrome 사용. 물리 기기 및 실제 휴대폰 키보드 미검증(낮은 높이 모의 검사만 수행). 공통 원본·인증·DB는 변경하지 않았다.

## 2026-10-27 하단 중앙 스크롤 표시

- 사용자 요청에 따라 큰숲 홈페이지의 `src/shared/components/scroll-mouse-hint.tsx`, `src/styles/common/scroll/page-scroll-controls.css`, `homepage/navigation/public-floating-scroll.css`를 읽기 전용으로 참고했다. 해당 프로젝트 파일은 수정하거나 자동 동기화하지 않았다.
- 배포 웹의 `src/shared/components/page-scroll-guide.tsx`에서 기존 손가락 SVG를 마우스 테두리/휠로 교체했다. 기존 위치 측정, 아래 내용이 있을 때만 표시, 화면 낭독기 문구와 입력 통과 동작을 유지한다.
- `src/styles/common/scroll/page-scroll-controls.css`에 동일한 40×44 표시 영역, 20×30 마우스, 2×5 휠, 2초 주기/6px 이동 애니메이션을 적용했다. 더 이상 사용하지 않는 손가락/옛 휠 스타일을 제거했다. 색상은 `scroll-tooltip-tokens.css`에서 홈페이지와 같은 현재 테마 강조색과 어두운 마우스 배경으로 관리한다.
- 소스 브라우저 6크기(PC 1440×1000, 태블릿 820×1180/1180×820, 휴대폰 390×844/844×390/320×568)에서 하단 중앙 정렬, 크기/애니메이션, 맨 아래 숨김/맨 위 재표시, 스크롤 없는 화면 숨김, 동작 줄이기 설정을 검증했다. 기존 위/아래 버튼 동작 PASS. 업무 쓰기 0건, JavaScript 오류 0건. 합성 관리자/기록을 사용한 격리 실행이며 실제 DB 이관은 하지 않았다.
- Browser 플러그인이 없어 기존 Playwright/Chrome을 사용했다. 물리 기기 검증은 하지 않았다. 원시 결과/운영 빌드/설치본 재검증: `C:/ForestDeploy/staging/scroll-hint-20261027/`.

## 2026-10-27 스크롤 표시 테마 연동

- `src/styles/common/scroll/scroll-tooltip-tokens.css`의 고정 검정 배경을 `--color-accent`로 교체하고 휠·테두리는 `--color-on-accent`로 연결했다. 현재 테마의 대표색과 대비색을 사용하며 테마 저장, 모드 변경, 사용자 지정 색상 갱신을 기존 CSS 변수로 즉시 따른다. 모양·위치·스크롤 처리 코드는 변경하지 않았다.
- 격리 브라우저에서 실제 설정 화면의 포레스트/라벤더 선택·저장 확인, 다크 모드 저장, 새로고침 복원 PASS. 9개 팔레트 × 라이트/다크의 계산된 색상과 사용자 지정 CSS 색상도 검사했다. PC·태블릿·휴대폰 6크기에서 중앙 정렬, 끝에서 숨김/위로 돌아오면 재표시, 동작 줄이기 설정과 기존 이동 버튼 회귀 검증 PASS.
- 합성 관리자/기록을 사용한 검증이며 업무 쓰기·JavaScript 오류 0건이다. 실제 사용자 테마 설정은 변경하지 않았다. Browser 플러그인이 없어 Playwright/Chrome 사용, 물리 기기 미검증. 원시 결과·스크린샷·운영 빌드·설치본 재검증: `C:/ForestDeploy/staging/scroll-theme-20261027/`.

