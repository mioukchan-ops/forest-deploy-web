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

선택 질문의 추천 기본값인 배포·백업·배치 결과를 사용한다. 원본 알림 설정 UI의 transport를 기존 상태 API와 계정별 브라우저 설정에 연결한다. 다른 회사 계정의 알림 설정/DB는 변경하지 않는다. 알림은 이 웹이 열려 있을 때의 공통 안내 카드이며 원격 푸시나 메일로 표시하지 않는다.
