# Dong 공통 템플릿 적용 검증 — 2026-10-23

## 구현

로그인, 모니터 프레임, 큰숲 원본 로고, 메인 화면, 좌측 메뉴, 우측 프로필, 공통 버튼/입력/CSS를 적용했다. 현재 관리자 세션으로 이름·이메일을 읽는다. 메모 연동은 없다. 배포/백업/문제 생성 처리 코드는 변경하지 않았다.

## VERIFIED PASS — 로컬

- `npm run typecheck`: 오류 없음.
- `npm run lint`: 오류 없음.
- `npm test`: 37 tests, 37 pass, 0 fail. 기존 배포·백업·Git·인증 회귀와 프로필 최소 정보/권한 거부 검사 포함.
- `node C:/ForestDeploy/verification/dong-template/verify-ui.mjs`: PC 1440×900, 태블릿 820×1180/1180×820, 휴대폰 390×844/844×390. 실제 Chrome 브라우저, 터치 조건 포함.
- 로그인 → 비밀번호 보기/숨기기 → 로그인 → 대시보드 → 좌우 사이드바 접기/열기 → 6개 메뉴 이동 → 백업 상태 조회. 본문/페이지 가로 넘침, 누락 이미지, 런타임 오류, 프레임워크 오류 창 검사.
- 확대/축소 시 비밀번호 값 보존, ESC 패널 닫기, 글자 200% 확대 확인.
- 익명 API 401, 위조 세션 401, 외부 Origin 로그인 403.

위 로그인과 프로필은 검증 프로세스에만 적용한 기존 제공자 응답 fixture로 검증했다. 운영 소스에 테스트 인증 우회나 테스트 계정은 추가하지 않았다. 읽기 화면의 배포/배치/백업 데이터는 기존 로컬 읽기 경로로 조회했으며 배포 버튼을 누르거나 배치를 실행하지 않았다.

## 출처 비교

- 원본 참고: Dong `docs/manual/screenshots/2026-10-23-light/public-login-desktop.png`.
- 모니터·로그인 카드·큰숲 로고·버튼·좌우 패널은 복사 원본 사용.
- 차이: 제품명 Forest Deploy, 배포 메뉴, 우측 프로필만 표시, 공개 가입/체험 제거. 모두 제품 목적/사용자 요청에 따른 변경.
- 숲 장면은 같은 원본 애니메이션이므로 촬영 시점에 따라 성장 장면이 다름.
- 원본 공통 라이브러리 중 Dong 업무/권한/DB 모듈 제외. 전체 목록은 디자인 가이드와 manifest 참고.

## 원시 증거

`C:/ForestDeploy/staging/dong-template/{typecheck.log,lint.log,tests.log,ui-results.json}` 및 메뉴별 5개 크기 PNG. 스크립트: `C:/ForestDeploy/verification/dong-template/`.

## 배포/운영 확인

- VERIFIED PASS: 운영 배포 완료. https://deploy.vast-forest.com
- 최종 실행 코드: 91a6ca35092015c9c34bb62c103719cf74505a57, 릴리스 20261023-223242, AI 요청 2d355393-e9cb-42a2-bc5c-adca371538ce.
- 최초 템플릿 릴리스 20261023-221254의 운영 파일을 별도 4632 포트에서 실행해 제공자 응답만 검증 계정으로 대체하고, 실제 배포 파일의 6개 메뉴/5개 크기/좌우 패널/프로필 표시/조회 동작을 다시 확인했다. 결과 46개 기록 PASS. 이 프로세스는 검사 후 종료했다.
- 공개 브라우저 검사에서 기존 favicon.ico 404를 발견했다. Dong 원본 icon.svg를 공개 브랜드 경로에 복사하고 metadata에 연결한 위 최종 릴리스로 재배포했다. 최초 실패 원시 로그도 보존한다.
- 최종 공개 도메인 5개 크기의 로그인, 비밀번호 표시/숨김, 확대/축소, PC 전체화면, 로고/탭 아이콘 원본 SHA-256 일치 확인 PASS. 콘솔 오류 0, 가로 넘침/누락 이미지 없음.
- 익명 API/위조 세션 401, 외부 Origin 403. AI 토큰만으로 사용자 프로필 조회도 401. AI 프로젝트/배치/백업/배포 기록 읽기 PASS.
- 배포 전 소스 백업 status=verified, 운영 D 파일 검증=true. 기존 운영 7개 웹 포트 모두 HTTP 200.
- 마지막 문제 생성 배치 상태: error; 오류 PDF_QUESTION_BOUNDARY_AMBIGUOUS. 이 오류는 이번 UI 작업에서 해결하지 않았다.
- NOT_VERIFIED: 실제 운영 관리자 계정의 신규 프로필 내용. 기존 로그인 성공은 이전 사용자 확인이며, 이번 자동 프로필 검증은 테스트 제공자 응답 기반이다. 실제 운영 비밀번호/세션을 수집하지 않았다.
- 증거: production-results.json, production-ui/ui-results.json, public-login-*.png, final-production-build.log, final-deployment-complete.json. 실제 운영 CSS/JS와 원본 브랜드 자산으로 확인했다.

## 빌드 출력 참고

Next standalone 추적에서 외부 운영 상태 경로(C:/ForestServer/state 등)를 복사하지 못했다는 경고 6건이 빌드들에 동일하게 남았다. 빌드는 성공했으며 외부 운영 파일은 실행 시 기존 절대 경로로 읽는다. 실제 운영 API 조회와 운영 파일 기반 6개 메뉴 검사로 이 경계의 동작을 확인했다. 경고 원문은 production-build.log 및 final-production-build.log에 보존한다.

## 모바일 우측 프로필 최종 보완

최종 시각 점검에서 우측 프로필의 모바일 본문 여백 누락을 발견했다. AppShell의 프로필 section에 원본 erp-task-sidebar-body 클래스를 연결했다. 마지막 운영용 파일을 별도 검증 프로세스로 실행해 휴대폰/태블릿 가로·세로 4개 크기에서 좌우 여백과 제목 시작점 16px, 가로 넘침 없음, 닫기 동작을 확인했다. profile-spacing-results.json의 mode=production artifact with provider fixture, passed=true이며 profile-spacing-*.png에 실제 화면을 보존한다. 제공자 응답은 검증 계정이다.
