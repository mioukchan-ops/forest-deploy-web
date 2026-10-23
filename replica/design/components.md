# 원본 공통 구성 연결표

| 공통 요소 | 실제 재사용 위치 | 수정 허용 범위 |
|---|---|---|
| 모니터 / 숲 로그인 | components/layout, features/authentication, features/website | 배포 제품명과 한 줄 안내만 |
| 사이드바 / 로고 / 커서 / 효과 | SidebarChrome, useSidebarLayout, ScreenTemplateTools | 메뉴·프로필 데이터, 저장 키 |
| 기본 프로필 사진 | public/brand/default-profile.png, DongProfileImage | 기존 Vast 사진 URL 판별, 실패 시 원본 사진 |
| 프로필 정보 창 | dong-profile-editor.tsx의 Modal/Input/record-media 구조 | 이름·이메일·사진 조회, Dong 수정 API 제외 |
| 개인 설정 | app-shell 원본 personal-settings-menu | 내 프로필·테마 설정·알림 설정 |
| 테마 | features/preferences 전체 | 브라우저 저장 키·범위 문구 |
| 선택창 | erp-field, common/forms/select-menu.css | 옵션과 선택 이벤트 |
| 입력 / 버튼 / 확인창 | Input / Button / InteractionProvider | 업무 데이터·클릭 동작 |
| 카드 | erp-card, dong-card-surfaces.css, dong-card-grid | 카드 안의 배포·백업 데이터 |

원본 CSS 토큰을 단일 기준으로 사용한다. 별도 버튼/선택창/카드 컴포넌트를 새로 구현하지 않는다. 원본과 다른 업무 화면의 전체 이미지 점수를 공통 UI 일치율로 오인하지 않는다. 캡처와 계산 스타일, 원본 파일 해시를 함께 기록한다.
## 카드 항목명/값 정렬 — 2026-10-24 재분석

원본 `dong-bill-management.css:21-25`의 dl grid gap 10px / 행 flex space-between gap 12px를 공통 `deploy-key-values`로 매핑한다. 제목 띠/3px 강조선/표면색은 이미 복사된 `dong-card-surfaces.css` 그대로다. 원본 대시보드는 세로 요약이지만 최신 사용자 요청으로 `deploy-metric`은 한 줄 항목명/숫자다. 숫자는 오른쪽, 문자는 왼쪽; 상세 값 영역은 행의 오른쪽에 놓는다. 긴 값은 최대 65% 너비에서 줄바꿈한다. 실제 DOM 측정으로 항목명과 값의 겹침, 숫자/문자 정렬, 5개 화면 크기의 넘침을 검사한다.
