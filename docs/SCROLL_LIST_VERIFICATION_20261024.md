# 2026-10-24 서버·DB 관련 목록 스크롤 검증

## 변경과 범위

- 기존 서버/DB는 페이지당 5개였으므로 개발 서버 7개 중 다음 페이지에 2개가 보였다. 페이지 이동을 제거하고 공통 `useScrollList`로 첫 3개 이후 끝 접근 시 3개씩 누적 표시한다.
- 서버 관리, DB 관리, DB 백업 프로젝트, 데이터 이관 프로젝트, 파일 관리, 대시보드 프로젝트 목록에 적용했다. 이미 받은 전체 소량 데이터에서 표시 범위를 늘리며 추가 목록 API나 중복 인증을 만들지 않는다. 기존 상태 폴링은 유지한다.
- 검색 조건이 있는 프로젝트·배포 기록은 수정하지 않았다. 원본 대비 SHA 동일 증거: `C:/ForestDeploy/staging/scroll-lists/search-pages-unchanged.json`.
- 공통 `src/styles/scroll-list.css`: 내부 스크롤 높이 65dvh, 세로 막대 숨김, 기존 마우스 안내, 키보드 초점 유지. 화면을 채우지 못하면 3개씩 추가해 스크롤 가능하게 한다. 환경 전환은 처음부터, 상태 갱신은 현재 위치를 유지한다.
- 사용처가 사라진 `record-pagination.tsx`, 각 페이지의 페이징 상태·CSS·공통 CSS 별칭을 제거했다. 검색 구성과 다른 페이지 버튼은 변경하지 않았다.

## 검증

- `node --test test/*.test.mjs`: 146 tests, 146 pass, 0 fail (`tests.log`).
- `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js src`: 각각 exit 0 (`typecheck.log`, `lint.log`).
- Browser plugin not available. 실제 Chrome/Playwright와 격리 관리자 세션, 모의 서버 목록을 사용한다. 업무 서버/DB 제어 POST는 실행하지 않는다. 브라우저 화면 크기 에뮬레이션이며 물리 기기 시험과 구분한다.
- 브라우저 6화면 PASS: `C:/ForestDeploy/staging/scroll-lists/scroll-lists-results.json`. 서버 개발7/운영8, DB 개발7/운영7, 대시보드·파일·DB백업·이관 각12항목으로 누적 표시·마지막 카드 접근·첫 카드 보존·중복 없음·페이지 버튼 없음·환경 전환 초기화·상태 갱신 후 스크롤 유지를 확인했다. 실제 제어 POST 0건, 페이지 오류 0건이다.
- 스크롤 직후 API 요청 수는 변하지 않았다. 서버/DB의 나중 측정 1→2회 증가는 기존 5초 정기 폴링 결과다. 목록을 더 보이기 위해 추가 인증이나 API를 호출하지 않았다.
- PC1440×900의 서버 카드3열, 휴대폰390×844의1열 PASS: `scroll-grid-results.json`, `servers-desktop-grid.png`, `servers-phone-grid.png`. 마우스 휠과 키보드 End 동작은 실제 실행했고 휴대폰은 화면 크기·터치 환경 에뮬레이션이다.
- 초기 검증 시 cold hydration 전 로그인 제출, 비동기로 바뀌는 카드 본문 전체 비교, 목록보다 큰 카드의 완전 포함 조건으로 검증 스크립트가 실패했다. 수화 대기·안정된 카드 ID 비교·실제 스크롤 끝과 카드 교차 확인으로 고친 뒤 통과했다. 제품 소스를 바꿔 검사를 회피하지 않았다. 중간 CLI 결과는 도구 기록에 있고 최종 JSON은 재검증 결과다.

## 운영 반영

- 구현 커밋 `bb5ae4d9c84ec1931f387ef361fb18a42ef06838`, 작업 `e81674b6-f949-4bce-b18d-8e284d1bd7ed`, AI 요청, 소스 보호 백업 선택/DB 백업 미선택.
- 릴리스 `20261024-232633`로 전환 완료: deployed/100%. 시작 2026-10-24 23:20:32 KST, 완료 23:27:39 KST. 운영 빌드의 회귀 검사도 146/146 PASS 및 Next.js 빌드 성공. 원시 `D:/ForestFiles/ForestDeploy/builds/e81674b6-f949-4bce-b18d-8e284d1bd7ed/build.log`.
- 최종 운영 API 및 컴파일 화면 검증은 아래에 기록한다.


- 운영 인증/API/배포 파일 일치/기존 서비스 검사: `C:/ForestDeploy/staging/scroll-lists/production-final/service-controls-results.json` passed true, 63 checks, exit 0. 운영 웹8/8 및 DB4/4 실행, 보호 소스 백업 해시 일치. 원시 `production-verification.log`.
- 최종 컴파일 화면: `C:/ForestDeploy/staging/scroll-lists/compiled-20261024-232633/scroll-lists-results.json` 6화면 PASS, actionPosts0, pageErrors0. `scroll-grid-results.json` PC3열/휴대폰1열 PASS. 두 CLI exit0, 원시 `scroll-lists-raw.log`, `scroll-grid-raw.log` 및 스크린샷 보존.
- 공개 사이트의 파일 일치는 운영 검사로, 합성 관리자 세션의 6화면 조작은 같은 배포 산출물을 실행한 격리 4632의 HTTPS origin 프록시로 검증했다. 운영 서비스 제어/이관/추가 백업을 실행했다고 주장하지 않는다.
- 검증 서버 4631·4632는 해당 작업의 프로세스 신원을 확인한 뒤 종료했다. IMPLEMENTED + VERIFIED PASS. 이번 요청의 남은 작업 없음.
