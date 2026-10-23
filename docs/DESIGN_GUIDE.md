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
- `src/styles/shell.css`: 프로필 상세와 경로 표시만 보완. 옛 forest-shell/sidebar/가로 모바일 메뉴 제거.
- `src/app/api/auth/profile/route.ts`, `src/lib/admin-auth.ts`: 기존 로그인 세션과 기존 관리자 확인 API로 표시 이름/이메일만 반환. 관리자 전체 정보나 비밀값은 반환하지 않음. DB/인증 방식 변경 없음.
- `src/proxy.ts`: 공개 로고/모니터 이미지가 로그인 화면에서도 보이도록 `/brand/` 정적 자산 제외. API·업무 화면 보호 유지.

## 반응형과 표시 원칙

원본 1280px/터치 조건에 따라 좌우 사이드바를 전체 폭 패널로 전환한다. PC 접기 상태와 모바일 열기 상태는 분리한다. 좌우 패널 전환과 모니터 확대는 입력 값을 유지한다. 우측은 관리자 프로필만 표시한다. 사진이 없는 상태는 사용자 아이콘으로 표시한다.

공통 rem/clamp 글자 토큰, 44px 이상 버튼/입력과 원본 터치 기준을 사용한다. 메뉴의 전체 화면 축소로 글자를 줄이지 않는다. 주요 배포/커밋은 primary, 조회는 secondary다. 작업 버튼은 우측 정렬한다. 본문 내부에서 스크롤하며 긴 파일 경로와 오류 코드를 줄바꿈한다. 상태가 없으면 실행 성공으로 표시하지 않는다.

## 검증

검증 기록은 `DONG_TEMPLATE_VERIFICATION_20261023.md`, 원시 로그와 화면은 `C:/ForestDeploy/staging/dong-template`에 보존한다. 실제 브라우저 테스트는 Browser plugin이 없어 Chrome/Playwright로 수행했다. 로그인 제공자만 별도 테스트 프로세스에서 대체한 검증용 관리자 세션으로 전체 6개 메뉴를 확인한다. 이것을 실제 운영 계정 검증이라고 표현하지 않는다. 운영 도메인의 로그인/정적 자산/익명 접근 차단은 배포 후 별도로 검증한다.
