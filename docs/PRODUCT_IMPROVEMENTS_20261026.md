# 배포 웹 사용성·조회·백업 개선

## 범위와 기준

- 사용자가 전체 점검 후 병렬 수정을 요청했다. 기존 동관리 디자인과 공통 조회/실행 경로를 재사용한다.
- 편집 원본: `D:/ForestFiles/ForestDeploy/source`. 운영 적용 여부와 실제 검증은 아래 증거에 별도로 기록한다.
- 실제 업무 DB 이관, 업무 서비스 재시작, 관리자 인증 변경은 이 개선 검증에 포함하지 않는다.

## 공통 조회·프로젝트

- `src/lib/projects.ts`: 독립 공유 폴더 검사를 병렬 처리한다. 등록된 프로젝트는 소스 공유가 끊겨도 목록에 남기고 `sourceAvailable=false`와 연결 확인 상태를 반환한다. 등록 여부와 실제 배포 준비 완료를 혼동하지 않도록 “배포 대상 등록됨”으로 표시한다.
- `src/app/projects/page.tsx`: 같은 등록/연결 상태를 표시하며 연결이 끊긴 소스의 작업을 차단한다.
- `src/lib/deploy-runner.ts`, `src/app/api/deploy/run/route.ts`: 오프라인 소스를 웹/AI 모두 서버에서도 거부한다. 화면 비활성화만으로 보호하지 않는다.
- `src/lib/query-repository.ts`: 개발 SSH 조회 최대 15초와 선행 관리자 확인 최대 10초를 감안해 서버·DB 상태 조회 제한을 30초로 맞춘다. 인증·조회 캐시를 새로 만들거나 검사를 제거하지 않는다.
- 회귀: `test/projects.test.mjs`, `test/query-repository.test.mjs`, `test/deploy-runner.test.mjs`.

## 로그인

- `src/styles/shell.css`: 원본 숲 애니메이션·로고·색상·로그인 기능은 유지한다. 숲을 모니터 전체 폭으로 표시하고 폼은 오른쪽 아래에 둔다. 좁은 세로 화면에서는 숲 아래에 폼을 배치한다. 낮은 가로 화면에서는 문구 영역이 폼과 겹치지 않게 한다.
- PC·태블릿·휴대폰 가로/세로와 320px에서 폼·입력·마지막 버튼이 잘리지 않는지 실제 브라우저로 확인한다.

## 증거

- 기본 폴더: `C:/ForestDeploy/staging/product-improvements-20261026`.
- 공통 회귀: `parent/query-projects.log` (7 PASS).
- 로그인 미리보기: `parent/login-preview.json`과 PNG. 운영 로그인에 수정 CSS만 주입한 배치 확인이므로 운영 반영 증거와 구분한다.
- 통합 타입/린트 exit 0, 전체 회귀 `node --test test/*.test.mjs` 179/179 PASS (`regression.log`), `next build --webpack` 최종 exit 0 (`build-final.log`).
- 실제 빌드 화면: 백업 7흐름, 이관 상태/선택목록 분리·오류·접근차단, 배포/기록/검색/재요청, 로그인 6크기 PASS. `parent/runtime-results.json`, `backups/ui-results.json`, `transfer/{ui-results,api-results}.json`, `history/ui/results.json`에 원시 결과를 보존한다.
- 브라우저 검증은 Playwright/Chrome, 합성 관리자 인증과 업무 요청 가로채기를 사용했다. 실제 개인 관리자 세션 및 실제 DB 백업/복원 실행 검증과 구분한다.
- 운영 백업 실행기 3파일 설치/해시·독립 프로세스 import 검증 PASS (`install/results.json`). 이전 파일 보존, DB 실행 0건·예약 변경 0건. `--preview`에서 매일 03:00, 마지막 정기 4프로젝트 성공, 현재 실행 예정 없음 확인.
- 최초 installer 사전 문법 검사는 `.ts`에 `node --check`를 사용해 실패했고 파일 변경 0건이었다. TS는 별도 Node import 검사로 바로잡은 뒤 설치 성공했다 (`install/preflight-failed.json`, `install-command-final.log`).

## 전체 DB 이관 제한

- 전체 교체 코드는 자동 승인 검사에서 기존 테이블·함수 제거에 해당하는 변경으로 차단됐다. 이 단계에서는 기존 지원 제한을 해제하지 않는다.
- 업무 DB는 변경하지 않았으며, 전체 이관 실행을 검증했다고 보고하지 않는다.

## 운영 반영 및 최종 검증

- 코드 커밋 `c2590f622b768218d14bcb25b0a0ac4bcf4b162e`, 릴리스 `20261026-043314`, 요청 `32230965-f3da-454a-824b-7dc169c602ae`.
- 운영의 기존 공통 배포 경로로 AI 요청, 소스 백업 선택/DB 백업 미선택. 2026-10-26 04:34:09 KST 배포 완료 100%, 실행 6분 52초. 이전 버전 백업 및 Stage/Activate 검증 통과.
- 실제 배포 Git 원본의 타입/린트/회귀 184개 및 빌드 PASS. 개발 원본에 있던 기존 health 테스트 등도 보존했다. 원시 로그 `production-build.log`, `production-release.log`.
- 공개 도메인과 localhost 로그인 200, 비로그인 API 접근 401. 공개 화면 JS 해시와 설치본 일치. 신규 백업 목록 API 및 경량 상태 API 정상 응답. `production/results.json`.
- 운영 웹 8개/운영 DB 4개 실행 중 확인. 개발 환경은 상태 조회만 수행했고 제어 명령은 실행하지 않았다.
- 설치본을 별도 검증 포트에서 실행해 로그인 6크기와 배포 기록 11흐름/6크기 재검증 PASS. 실제 기록은 74개 요청 모두 포함, 총 230개 표시. `live-login/runtime-results.json`, `live-history/{results,history-get}.json`.
- 본 작업의 검증 서버만 종료했으며 실제 서비스는 유지한다. `runtime/{first-cleanup,final-cleanup}.json`, `live-runtime/cleanup.json`.
- 전체 DB 교체는 자동 승인 검사 차단으로 미완료. 실제 개인 관리자 세션 및 실제 업무 DB 이관은 이번 검증 대상에서 실행하지 않았다. 다른 수정의 운영 반영/검증과 이 미완료 항목을 구분한다.
