# 동관리 웹 공통 템플릿 재사용 분석

## 범위와 근거

- 사용자 소유 동관리 웹을 배포 웹의 템플릿으로 그대로 사용한다. 사용자가 소스·로고·CSS 복사를 명시했으므로 Replica의 제3자 제품 재창작 지침 대신 이 요청을 적용한다.
- 대상: Next.js 16 / React 19 배포 웹. 배포·백업·배치·프로젝트 데이터 처리는 기존 구현을 유지한다.
- 최신 원본: `\\192.168.0.2\ForestSource-dongMng-web`의 `workspace-shell.tsx`, `dong-profile-editor.tsx`, `features/preferences`, `styles/index.css`, `styles/common`, `styles/dong-card-surfaces.css`.
- 수정 대상: `D:/ForestFiles/ForestDeploy/source`; Git 원본 `\\192.168.0.2\ForestSource-forest-deploy-web`.
- 실행 참고: `http://127.0.0.1:3620/login`, `/demo` 공개 체험. 최신 개발 포트 4620은 중지 상태다. 운영 화면과 개발 소스를 동일 버전이라고 가정하지 않는다.
- Browser plugin not available: Chrome/Playwright 사용. 실제 계정이나 DB를 변경하지 않는다.

## 화면 목록

| ID | 화면 | 원본 구성 | 배포 웹 요구 |
|---|---|---|---|
| S01 | 로그인 | AuthLayout / ForestBackground / PasswordField / Button | 원본 구성, 안내는 한 줄 |
| S02 | 공통 틀 | MonitorFrame / SidebarChrome / useSidebarLayout / ScreenTemplateTools | 로고, 색상, 효과, 접기, 모바일 패널 동일 |
| S03 | 설정 창 | Modal / personal-settings-menu | 좌측 하단 설정 진입 복원 |
| S04 | 프로필 창 | DongProfileImage / Modal / record-media-tools / Input | 원본 기본 사진, 사진 클릭 시 정보 표시 |
| S05 | 테마 설정 | DongThemeSettings / ThemeSettingsFields / CustomPaletteEditor | 팔레트, 밝기, 자동 전환, 직접 색상, 저장/취소 |
| S06 | 배포 입력 | erp-field / select-menu.css / Input / Button | 기본 OS 선택창이 아닌 원본 공통 선택창, 키보드 보존 |
| S07 | 업무 카드 | erp-card / dong-card-surfaces / dong-card-grid | 6개 메뉴에 원본 강조선·표면·글자·여백 적용 |

## 동작 비교

- F01 로그인 → 6개 업무 메뉴: 기존 인증·권한을 유지한다.
- F02 우측 프로필 사진 → 내 프로필 창 → 닫기: 상시 표시하던 별도 상세 카드와 추가 로그아웃 제거.
- F03 좌측 설정 → 내 프로필 / 테마 설정: 원본 메뉴·모달·편집기 재사용.
- F04 테마 변경 → 공통 확인 → 저장 → 새로고침: 원본 브라우저 저장 경로를 배포 웹 전용 키로 연결.
- F05 배포 대상 선택 → 프로젝트 / 환경 선택: 원본 `.erp-field` 구조를 연결. 선택으로 배포가 실행되지 않는다.
- F06 복구 버튼 → 원본 공통 확인창 → 취소: 취소 시 복구 요청이 없어야 한다.

## 발견한 차이와 원인

1. 우측에 원본에 없는 상시 프로필 상세·추가 로그아웃·사람 아이콘을 만들었다.
2. 좌측 하단 개인 설정이 빠졌고, 업무 배포 설정 페이지와 혼동됐다.
3. `.erp-field`가 없어 이미 복사된 `select-menu.css`의 선택창 디자인이 적용되지 않았다.
4. 원본 `dong-card-surfaces.css`가 빠지고 여러 업무 카드가 `.erp-card`도 사용하지 않았다.
5. 업무 CSS가 카드 표면과 상태 색상을 별도로 덮어썼다.
6. 좌측 로고에 별도 링크와 색상 덮어쓰기가 있었다. 원본 div/strong 구조와 계산된 글자색을 그대로 사용하고 제품명만 Forest Deploy로 표시한다.
7. 원본 프로필은 Dong 회원 수정·사진 업로드·비밀번호·건물/호수에 연결된다. 현재 배포 계정 제공자는 Vast 관리자다. 사용자가 요청한 정보 표시에는 이름·이메일·사진만 기존 세션에서 투영한다. Dong 회원 DB를 연결하거나 없는 프로필 필드를 만들어 내지 않는다.

## 데이터/범위 경계

DB 스키마 변경 없음. 기존 관리자 문맥의 display_name/email/avatar_url만 표시한다. 메모는 사용자 요청에 따라 제외. Dong 건물·검침 업무, 회원 정보 수정·비밀번호 변경은 배포 업무로 새로 만들지 않는다. 개인 테마는 원본의 브라우저 저장 동작을 사용하며 서버 계정 동기화로 표시하지 않는다.

## 검증 기준

PC·태블릿·휴대폰 가로/세로, 프로필 사진/오류 fallback, 설정/테마 저장/취소, 콤보 선택/키보드, 카드 표면, 로그인 한 줄, 글자 확대, 기존 6개 메뉴, 익명/위조 세션 차단을 실제 브라우저에서 검사한다. 구현과 운영 배포 및 실제 관리자 계정 검증을 구분한다.

## 알림 연결 범위

2026-10-24 사용자 답변에 따라 배포·백업·배치 장애 알림으로 확정했다. 성공 알림은 제외한다. 원본 알림 설정 UI의 transport를 기존 상태 API와 계정별 브라우저 설정에 연결한다. 다른 회사 계정의 알림 설정/DB는 변경하지 않는다. 알림은 이 웹이 열려 있을 때의 공통 안내 카드이며 원격 푸시나 메일로 표시하지 않는다.

## 카드 정렬 재분석 — 2026-10-24

원본은 사용자 소유의 `//192.168.0.2/ForestSource-dongMng-web`이며 읽기만 했다. 병렬 담당자가 대시보드와 관리비/조회 카드를 각각 분석하고 부모가 실제 CSS와 기존 원본 스크린샷 `screens/S02-desktop.png`를 재확인했다.

- `src/features/dashboard/components/dong-dashboard-screen.tsx:109`: 요약 카드는 제목/설명/값을 세로로 배치한다. `src/styles/dong-dashboard.css:25-34` 제목 띠와 숫자 우측/문자 좌측 규칙, `:48-52` 요약 3열과 gap 16px를 사용한다.
- `src/features/billing/components/dong-fee-assignment-screen.tsx:103-105`: `erp-card dong-bill-card dong-query-card` 안의 제목 + `dl > div > dt/dd`가 관리비 카드 구조다.
- `src/styles/dong-bill-management.css:21-25`: dl 행간 10px, 행은 flex/space-between/gap 12px, 항목명 muted, 값은 기본 우측이다. `src/styles/dong-dashboard.css:45-47`의 퇴거 상세도 같은 양끝 배치다.
- `src/styles/dong-card-surfaces.css:22-41`: 제목 띠 14px/16px, 본문 좌우 16px. 기존 복사 원본을 그대로 유지한다.
- 사용자 지정 예외: 요약 카드는 최신 요청대로 항목명 좌/숫자 우 한 줄로 표시한다. 일반 문자값은 우측 값 영역 내부에서 좌측 정렬하며 숫자는 우측 정렬한다. 원본 전체가 가로 요약 카드라고 주장하지 않는다.
- 대상 매핑: `shell.css`의 `deploy-metric`/`deploy-key-values`에 원본 양끝 배치와 12px 간격, 10px 행간을 적용한다. 배포 전용 화면의 중복 열 배치 CSS는 제거한다. 긴 경로·해시가 항목명을 밀지 않도록 값 너비를 65% 이하로 제한한다.
- 배포 기록 카드 제목은 실제 릴리스 파일 `products[].id`를 표시하고, 릴리스 번호는 본문 항목으로 이동한다. E2E에서 원본 릴리스 기록과 카드 제목을 대조한다.

## S08 배포 요청 상태 탭·정렬 참조 (2026-10-24)

범위: 배포 웹 `/deploy`의 요청 상태 카드만. 사용자가 소유한 동관리 원본 코드를 참고하도록 직접 지정했다. 아래는 **소스 코드에서 확인한 사실**이며 공개 체험 화면 `http://127.0.0.1:3620/demo`도 별도로 확인했다. 체험 화면의 실행 버전이 이 소스와 완전히 동일한지는 확인하지 않았다. 원본 입금/지출은 `DongLedgerScreen(kind=deposit|expense)`를 메뉴별로 열며, 그 화면 안에 입금/지출 전환 탭이 있다는 근거는 발견하지 못했다. 따라서 배포 상태의 `전체/개발/운영` 탭은 원본의 공통 가로 버튼 패턴을 해당 업무에 매핑한 것이다.

| 원본 | 코드 근거 | 배포 상태에 옮길 동작 |
|---|---|---|
| `src/features/billing/components/dong-ledger-screen.tsx` SHA256 `A8987517ECBE513AC7815E1AD7B3C1C01BC1DD5FCEDA6D54B397E68FC5D191DA` | 78행 정렬 초기값 `[]`; 115–121행 검색 후 `compareRecordSortChain` 정렬·페이지 키 갱신; 179행 월/동/(입금만 호)/금액/일자 버튼 | 상태 카드만 환경 필터 후 정렬한다. 목록의 스크롤 위치를 자동으로 처음으로 옮기는 동작은 확인되지 않았다 |
| 같은 파일 | 43–49행 기본 순서: 고지월 내림차순 → 동/호 자연순 → 사건일 내림차순 → ID 오름차순 | 배포에는 고지월/동/호 개념이 없으므로 `src/lib/deploy-job-list.ts:26-34`의 요청 시각 최신순·ID 오름차순을 기본값으로 사용 |
| `src/shared/components/card-sort-controls.tsx` SHA256 `EAEAFF66DDD7E32174C41916D4DCA48758276BC3F03D20DE83F4052F39885509` | 10–14행 버튼 1회 오름차순 → 2회 내림차순 → 3회 해제. 새 필드는 선택 배열 뒤에 추가; 기존 필드는 그 자리에서 방향만 전환. 18–20행 우선순위 설명·`aria-pressed`·화살표 | 날짜·시간·상태 등 각각 같은 3단계 토글, 다중 정렬 우선순위와 접근성 설명 유지 |
| `src/shared/domain/record-sort.ts` SHA256 `2A2C3E4472B359CB7EC59DB35A16B8DB7FE7EDB6DF7609B4EAB9FF4B497F3975` | 44–47행 null/빈 문자열/`—`를 양방향 모두 마지막에 둠; 60–75행 선택한 필드를 배열 순서대로 비교한 뒤 fallback 적용. 텍스트는 한국어 numeric collator, 숫자는 소수 자릿수 정규화 | 배포 요청 일시(`createdAt`)가 없으면 날짜·시간 오름/내림 모두 마지막; 같은 값은 기본 요청시각/ID로 안정화 |
| `src/styles/common/controls/horizontal-strips.css` SHA256 `6C39EF9C650ADF5F28CE5AC0A473DE87C7AEA36DC01082488131DB82758DB921` | 2–40행 `.master-tabs`/`.action-strip`/`.card-sort-controls`: 우측 정렬, 줄바꿈 없이 가로 스크롤, 스크롤바 숨김, 버튼 축소 방지·nowrap | 탭과 정렬 버튼을 작은 화면에서 가로 스크롤 가능한 한 줄로 유지 |
| `src/features/feedback/components/dong-feedback-screen.tsx` SHA256 `EFE3583244E02A960FC58B56075DAF46D9E1D44D693AAAFFF7BDA4B799D8F3F8` | 165행 `.master-tabs` 상태 버튼 그룹·선택한 버튼 primary/`aria-pressed` | 상태 탭의 선택 상태를 시각·접근성으로 표시할 때 참고. 이 원본 탭은 피드백 상태 변경용이며 입금/지출 탭은 아님 |

대상 `src/shared/components/card-sort-controls.tsx`와 `src/shared/domain/record-sort.ts`의 SHA256은 위 원본과 각각 동일하다. 배포 상태에만 기존 컴포넌트를 연결하고 메뉴·DB·다른 화면으로 범위를 넓히지 않는다. 체험 화면에서 동장 `입금 내역 등록/관리` 메뉴를 클릭해 `/demo?dong_view=deposit_entries`에서 월/동/호/금액/일자 정렬 버튼을 확인했다. 일자 버튼 3회 클릭은 접근성 이름 `오름차순 → 내림차순 → 정렬` 및 `aria-pressed true → true → false`로 동작했다. 화면 내부 `.master-tabs`는 0개였다. 참조 캡처: `replica/screens/status-sort-deposit-demo.png`. 브라우저 원시 결과: `C:/ForestDeploy/staging/replica-ledger-demo/result.json`. 개발 소스와 체험 서버 버전의 동일성은 미확인이다.
실제 대상 구현 연결: `src/app/deploy/page.tsx:38,59`에서 `listDeployJobs`와 공통 `CardSortControls`를 연결했다. 버튼 여섯 개는 **날짜·시간·배포 상태·프로젝트·요청 경로·진행률**이며 날짜와 시간은 모두 `createdAt`의 한국시간 부분을 사용한다(`src/lib/deploy-job-list.ts:21-24,45-50`). `전체/개발/운영`은 상태 목록의 환경 필터다. 기본 정렬은 `createdAt` 최신순, 동률은 ID 오름차순이고 결측 요청 시각은 뒤에 둔다(`src/lib/deploy-job-list.ts:26-34`). 가로 정렬 스트립은 기존 `.action-strip`/`.card-sort-controls`를 사용한다(`src/styles/deploy.css:6`, 원본 `horizontal-strips.css`). 이는 코드 관찰이며 이 절에서 대상 화면의 실제 브라우저 검증을 수행한 것은 아니다.