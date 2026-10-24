# 대시보드 새로고침 중복 제거 — 2026-10-25

사용자가 지적한 중복 새로고침 버튼을 제거했다. 기존 화면 상단 버튼 하나로 프로젝트·배치·서버·DB 상태 조회를 갱신한다. 서버·DB 응답이 끝날 때까지 상단 버튼을 비활성화하며, 실패 후 재시도도 같은 버튼을 사용한다. 상태 영역에는 최근 확인 시각만 남긴다.

- 변경: `src/app/page.tsx`, `src/components/dashboard-services.tsx`, `src/styles/dashboard.css`, `docs/DESIGN_GUIDE.md`.
- 삭제: 상태 영역의 별도 Button/RefreshCw import, 전용 수동 갱신 상태, 버튼 도구막대 스타일. 실제 호출처는 대시보드 한 곳으로 확인했다. 서버/API/DB 동작은 이번 변경에서 수정하지 않았다.
- 코드 커밋: `51b5409342c98b35bb4a744b44d4f4bc875c1288`. 기존 `b1f777f`의 개발 시작 대기 보완 작업은 보존했다. 수정한 4개 파일만 복사·스테이징했고 SHA-256 일치를 확인했다.
- 운영 배포 작업: `176bf27f-2b19-4318-9dfa-d64d76023979`. 소스 백업 선택, DB 백업 미선택. 앞선 ERP 배포를 취소하거나 순서를 바꾸지 않았다.

## 소스 검증

증거: `C:/ForestDeploy/staging/single-refresh`.

- `node node_modules/typescript/bin/tsc --noEmit`: exit 0 (`typecheck.log`). 변경 TSX 2개 ESLint: exit 0 (명령 결과 245d7e).
- `verify-single-refresh.mjs`: 8개 검사 PASS, exit 0 (`source-ui/results.json`, `source-ui.log`). 상단 새로고침 1개, 단일 클릭의 강제 상태 조회 1회, 프로젝트/배치 동시 갱신, 지연된 서버·DB 응답 완료까지 비활성 유지, 실패 후 같은 버튼으로 재시도.
- 1440×900, 820×1180, 1180×820, 390×844, 844×390에서 버튼 1개와 가로 넘침 없음. 휴대폰 캡처를 직접 확인했다. Browser 플러그인이 없어 Playwright/설치 Chrome을 사용했으며 브라우저 크기 에뮬레이션이다.
- 합성 관리자/응답으로 UI 흐름을 검사했다. 업무 실행 요청 0, 페이지 오류 0. 의도적으로 반환한 조회 오류 503에서 오래된 정상 건수가 비워지고 재시도되는 것도 확인했다.
- 테스트 서버 PID 13988/9700은 명령·부모 관계를 확인한 뒤 종료했다. 사용자 업무 서비스를 중지하지 않았다.

## 운영 검증

릴리스 `20261025-061319`, 2026-10-25 06:14:14 KST에 deployed/100% 확인. `final-job.json`, `build.log`, `review.patch`, `source-manifest.json`, `commit.log`에 원시 결과를 보존했다. 최종 Git 소스의 빌드 과정에서 전체 158/158 테스트, 타입·린트·Next.js 빌드를 통과했다.

- `verify-single-refresh-production.ps1 -JobId 176bf27f-2b19-4318-9dfa-d64d76023979 -Revision 51b5409342c98b35bb4a744b44d4f4bc875c1288`: exit 0, 9개 검사 PASS (`production/results.json`, `production.log`). 배포 revision/진행률/등록 릴리스 일치, 내부·공개 로그인 페이지 200, 익명 상태 조회 401, 실제 프로젝트·배치·서버/DB 강제 조회 200, 공개 대시보드 JS SHA-256 일치를 확인했다. 업무 실행 요청 0.
- 해당 릴리스의 `server.js`를 별도 검증 포트에서 실행한 `verify-single-refresh.mjs`: exit 0, 8개 검사 PASS (`compiled-ui/results.json`, `compiled-ui.log`). 5개 화면 크기에서 버튼 1개, 클릭 후 전체 조회와 대기·재시도를 검증했고 휴대폰 캡처를 직접 확인했다. 합성 관리자/응답을 사용했으며 페이지 오류 0, 업무 실행 요청 0이다.
- 소유 명령·포트를 확인하고 검증 PID 12956을 종료했다 (`fixture-cleanup.log`). 포트 4631/4632 잔여 리스너 없음. 실제 사용자 로그인 세션/물리 휴대폰 검사는 수행하지 않았으며 위 브라우저 검증과 구분한다.

판정: IMPLEMENTED + VERIFIED PASS. 중복 버튼 제거 작업의 남은 항목 없음. 기존 상단 새로고침만 사용하며 최근 확인 시각은 유지한다.
