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
# 2026-10-24 카드·상태·검색 비교

배포 카드 제목은 원본 카드의 옅은 제목 띠/하단 경계선으로 본문과 분리하고, 16~18px 안쪽 여백을 적용한다. 백업 일정은 `dong-query-card`를 재사용하며 저장된 값과 입력 영역을 구분한다. 제목 굵기는 브라우저 실측 700으로 확인했으며 공통 글꼴·로고·사이드바 원본을 교체하지 않았다.

진행률은 native progress(max=100)와 우측 숫자/단계/시간 설명으로 표시한다. 접근 가능한 이름을 제공하고 색만으로 완료·실패를 표현하지 않는다. 실제 단계만 반영하며 통신 장애에는 이전 데이터와 갱신 지연 문구를 함께 유지한다.

검색은 기존 SearchPanel/SearchDates의 퀵버튼→기간/분류→검색어/검색 순서를 그대로 사용한다. 백업 일정 입력은 PC/태블릿 한 줄, 모바일 1열이다. 검증 파일은 `docs/DESIGN_PROGRESS_QUICK_DEPLOY.md`에 연결한다.

## S08 배포 요청 상태 탭·정렬 매핑 (코드 관찰)

- 상태 탭: `전체/개발/운영` 3개 버튼을 한 줄의 `master-tabs` 패턴으로 배치한다. 선택은 `aria-pressed`와 기존 Button primary/secondary로 표시한다. 원본에서 실제 입금/지출 전환 탭은 확인되지 않았고, 공통 가로 버튼 스타일과 피드백 상태 버튼 그룹을 참조한다.
- 카드 정렬: 대상에 이미 원본과 SHA가 동일한 `CardSortControls`를 재사용한다. 날짜·시간·배포 상태·프로젝트·요청 경로·진행률 여섯 필드를 누를 때 미선택→오름→내림→해제, 여러 필드의 선택 순서가 우선순위다. `compareRecordSortChain`의 빈값 마지막 규칙과 안정적인 기본순서를 유지한다.
- 좁은 화면: 정렬 버튼은 원본 `horizontal-strips.css`처럼 줄바꿈 없이 가로 스크롤한다. 환경 버튼 3개는 우측 한 줄이며 글자 확대 등 공간 부족 시 줄바꿈을 허용한다. 포커스, 화살표, `aria-pressed`, 정렬 우선순위 설명을 유지한다. 대상 기존 Forest 색상·버튼·카드 토큰을 사용한다.
- 출처와 미확인 범위는 `replica/recon.md` S08에 기록했다. 원본 체험 화면의 입금 정렬 버튼 렌더링·3회 클릭은 검증했다. 대상 배포 화면 구현·렌더링은 이 분석 범위에서 검증하지 않았다.
- 대상 연결: `src/app/deploy/page.tsx:38,59`의 환경 버튼·`CardSortControls`와 `src/lib/deploy-job-list.ts:21-52`의 필터/비교를 사용한다. 날짜·시간은 `createdAt`의 한국시간 값이다. 기본순서는 요청 최신순→ID 오름차순이고 없는 요청 일시는 마지막이다. 정렬 스트립은 `src/styles/deploy.css:6`의 기존 공통 클래스를 사용한다. 자동 스크롤 초기화 동작은 구현 근거가 없다.

후속 구현·검증: 소스와 운영 릴리스에서 3탭·6정렬·자동 갱신·반응형을 확인했다. 분석 단계의 관찰과 후속 구현 결과를 구분하며 최종 원시 증거는 `docs/DEPLOY_STATUS_SORT_VERIFICATION_20261024.md`를 참조한다.
