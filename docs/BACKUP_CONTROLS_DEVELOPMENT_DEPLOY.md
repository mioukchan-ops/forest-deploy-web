# 백업 선택·예약과 개발 PC 배포 검증 (2026-10-24)

## 요청과 구현

- 배포마다 소스/운영 DB 백업을 관리자가 명시적으로 선택한다. 기본값은 모두 OFF이며 웹·AI가 동일 API/큐를 사용한다. 기존 큐 기록만 이전 정책을 유지한다.
- 운영 백업 화면에서 정기 DB 백업 ON/OFF, 매일/매주/매월, 시각과 요일/일자를 변경한다. 기본 매일 03:00, 한국 시간. 없는 월 일자는 말일로 실행한다. 프로젝트별 DB는 기존 backupAll로 순차 실행한다.
- 개발 대상은 운영 PC에서 지정 Git 커밋을 검증·빌드한 다음 SSH로 개발 PC의 별도 실행본에 전달한다. 소스 작업 폴더와 기존 4610 개발 세션을 변경하지 않는다.
- 개발 실행 위치: D:/ForestDeploy/deployed/releases/<project>/<job-id>. 개발 PC 로컬 접속 포트: Vast 4700, ERP 4710, 동관리 웹 4720, Edu 관리자/학생/학원/학부모 4730~4733. 기존 개발 DB의 127.0.0.1 계약을 유지한다.
- Forest Deploy 자체는 별도 개발용 관리자 인증 환경이 없어 개발 대상에서 차단하며 운영 배포를 유지한다. 업무 웹 7개의 개발 배포에서는 개발 DB가 준비되지 않으면 빌드 전에 원인을 기록하고 중단한다.
- 개발 런타임은 기존 development 프로필을 사용한다. 운영 비밀은 전송하지 않는다. 공개 빌드 설정과 압축 파일 해시, 버전 및 BUILD_ID를 대조하고 실행 확인 실패 시 기존 실행본을 재시작한다.

## 실제 수정 위치

- src/lib/backup-selection.ts, deploy-runner.ts, backup-status.ts, operations-overview.ts: 공통 선택 계약과 이력.
- src/app/deploy/page.tsx, history/page.tsx, backups/page.tsx 및 해당 CSS: 기존 SwitchField·카드·콤보박스 사용.
- src/lib/backup-schedule.ts, src/app/api/backups/schedule/route.ts: 시간 계산, 원자 저장, 동시 수정 충돌 및 인증된 API.
- tools/database-backup-scheduler.mjs: Windows 1분 간격 확인, 한 회차 중복 실행 차단, 실패/중단 기록. 설정 저장 시 지난 시각을 즉시 실행하지 않는다.
- tools/operating-release.mjs, build-worker.mjs, deployctl.mjs: 선택한 백업만 생성·검증하고 웹/AI 공통 실행.
- tools/development-release.mjs, development-receiver.mjs, install-development-runtime.ps1: 고정 개발 대상 전송·실행·재부팅 등록.
- tools/update-operating-backup-controls.ps1: 기존 도구/예약 작업 백업, Stage 선택 백업 계약과 공개 개발 빌드 변수의 제한적 수정.
- src/lib/deploy-plan.ts: 실제 대상 enabled/activate/실행기 확인, 미설정 대상 차단.

## 현재 검증

- Node 전체 단위/통합 검사: tests 65, pass 65, fail 0, exit 0. 원시 로그 C:/ForestDeploy/staging/backup-controls/unit-tests-final.log.
- TypeScript --noEmit --incremental false / ESLint src: exit 0. static-result.json.
- 격리 브라우저: 백업 선택 4조합의 UI → 실제 API → 격리 큐 저장, 요청 출처 web, 프로젝트/대상 변경 초기화, 잘못된 요청 400, 익명 401.
- 일정 매일/매주/매월31일/OFF 저장·재조회, 동시 수정409 시 입력 보존. PC/태블릿/휴대폰 가로·세로 10화면, overflow/pageerror 0. 실제 운영 DB 덤프는 이 검사에서 실행하지 않았다.
- 개발 미설정 대상의 계획/버튼 차단과 개발 PC 로컬 주소 안내를 검증했다.

- 최신 화면 회귀: verify-ui 46 결과, verify-backup-controls 12 검사/10화면, verify-notifications, verify-two-fixes 모두 PASS. 근거: development/regression-* 폴더.

## 운영·개발 설치/실제 배포

- 운영 웹 1차: ae15cbe / release 20261024-140331 / job 4e5f689e. Next 빌드 및 실제 Stage/Activate 성공. 소스 백업 v2 검증, DB proof null.
- 운영 사이트와 기존 웹 7개 HTTP 200, 익명 API401/위조세션401/외부 Origin403, 원본 로고·아이콘 해시 확인. 관리자 UI는 실제 컴파일 결과의 격리 인증 세션으로 검사했다.
- 실제 AI 인증으로 스케줄 PUT→GET 저장 일치 및 scheduler --preview의 같은 revision을 확인했다. 설정은 daily 03:00을 유지하며 실제 DB 덤프는 실행하지 않았다. Windows 예약 작업의 분 단위 실행 LastTaskResult=0을 확인했다.
- 개발 PC에 Forest-DevRuntime-* 7개를 등록했다. 기존 계정 bigforest/S4U, 부팅·로그온 트리거. 비어 있는 프로젝트는 실행본이 없으면 종료하며 원래 소스를 변경하지 않는다.
- ERP 개발 배포: Git b6dc4c202b314c1c8a5e3b10db987537a944eb02, Build ID MRhuhwf5mdapYu6r3cYZX. ERP 자체 typecheck/lint 및 111 tests PASS, 운영 PC에서 실제 production build 성공.
- 첫 개발 요청 1e57b9a6은 공유 Git 소유권 검사에서 중단했다. 승인된 7개 source/.git 정확한 경로만 사용자 Git 신뢰 목록에 추가했다. 와일드카드는 추가하지 않았다. 별도 진단 clone은 불필요한 중복 네트워크 작업을 막기 위해 중단했으며 작업 실행기의 재시도는 유지했다.
- 다음 요청 5b308d70은 DEV_HEALTH_FAILED. 수신기 설정·권한 확인이 약21초였고 기존 연결 실패 시 대기는 약20초였다. 120초 절대 마감으로 수정했다. 수동 진단 실행으로 실제 앱이 정상 시작하는 것을 확인했다.
- 최종 공통 API 재시도 47b8c80f-d01e-49d3-bda7-8fa5d3352b52는 2026-10-24 14:28:53 KST deployed. actor=ai, backupSelection=false/false, retryOf=5b308d70 기록을 실제 상태 API로 확인했다. 이전 실패 기록은 보존했다. 검증된 동일 버전/설정/해시 패키지를 재사용해 실행시간 약105초.
- 재사용은 개발 배포의 실행 확인 실패에만 적용한다. 버전/소스/환경이 바뀌면 새 빌드를 실행하고, 해시나 검증 자료가 손상된 경우에는 중단한다. 기존 패키지 검사도 다시 수행한다.
- ERP 실제 브라우저 5개 화면 크기 로그인 HTTP200, 이미지·콘솔·가로 넘침 정상, 익명 보호 경로의 로그인 이동 확인. 최종 재시작 후 재조회도 PASS.
- 의도적인 실패 실행본 주입으로 DEV_HEALTH_FAILED 후 current=47b8c80f 복원, 4710 HTTP200 확인. 전용 예약 작업 stop/start 후 같은 current와 HTTP200 복귀. 원래 4610 프로세스1744는 유지했다. 물리 PC 재부팅은 수행하지 않았다.
- receiver state JSON은 마지막 실패 기록이다. 실패 주입 시험의 기록이 남아 있어도 current/작업/실제 HTTP 상태로 실행 상태를 판단한다. 웹 배포 상태는 공통 큐의 job 기록을 사용한다.
- 검증용 웹 서버와 ERP 접근용 SSH 터널은 소유 프로세스를 확인하여 종료했다. 실제 서비스는 유지했다.

- 최종 운영 웹: 7f15a921eef102970bde052d0c93624d2398c8fb / release 20261024-143749 / job 3dc6293e-6812-4849-969a-e6430418865c. 실제 상태 API와 운영 registry가 같은 release임을 대조했다. source=true/database=false가 요청·검증 자료에 기록됐다.
- 최종 컴파일 UI에서 개발 배포에는 미지원 수동 복구 버튼을 숨기고 운영 배포에는 유지했다. 확인창 취소 시 요청0, 전환 단계의 문구는 대상 공통으로 표시했다. 백업12검사/10화면 재검증 PASS, 공개 사이트 로그인5화면 및 기존 서비스7개 HTTP200 재검증 PASS.
- 운영 빌드 실행기는 배포 웹 자체의 package-lock이 일치할 때 기존 운영 편집 폴더의 라이브러리를 격리 빌드 폴더로 복사한다. 빌드·타입·테스트는 다시 수행하고 lock이 다르면 기존 npm ci 경로를 사용한다.
- 동관리 개발 프로필은 SUPABASE_URL/ANON_KEY이고 Next 웹은 NEXT_PUBLIC_SUPABASE_URL/ANON_KEY를 요구한다. 수신기에서 동관리 웹에만 검증된 공개 값의 이름을 연결했다. 실제 public-env의 필수 공개 필드와 개발 DB URL58200을 확인했다. 원래 프로필과 업무 소스는 변경하지 않았다.
- Vast/Edu 프로필의 필수 공개 변수 이름이 존재함을 값 출력 없이 확인했다. 현재 DB58000/58300이 준비되지 않아 이 다섯 웹의 실제 실행 검증은 하지 않았고 실행 전 검사가 차단한다. 동관리 웹의 실제 빌드·로그인도 이번 ERP 검증을 대신해 통과로 판단하지 않는다.

## 증거 위치와 확인 범위

- 전체 원시 근거: C:/ForestDeploy/staging/backup-controls.
- development/regression-*: 6메뉴·5화면 크기·알림·백업 선택/일정·카드 정렬.
- production-final/{production-results.json,fixture-backup,fixture-target-status}: 최종 운영 상태와 화면 검증.
- production/fixture-*: 실제 컴파일 결과의 격리 UI 검증. production/production-results.json: 공개 사이트·실제 AI API·기존 서비스.
- production/schedule-persistence.json, scheduler-after-save.json: 실제 설정 저장과 실행기의 일치.
- development-final-job.json, development-runtime/{results,final-results,ssh-cleanup}.json: 실제 개발 배포·브라우저·검증 터널 종료.
- development-recovery/{recovery-e2e,boot-equivalent}.json: 실제 실패 복구와 예약 계정 재시작.
- 설치·변경 이전 파일과 작업 XML은 install/와 readiness-hotfix/에 보존했다. 운영·개발 소스 변경과 비밀값 변경은 다른 프로젝트에 동기화하지 않았다.
- NOT_VERIFIED: 실제 관리자 계정으로 ERP 업무 수행, 물리 PC 재부팅, 다른 6개 개발 웹의 실제 빌드·실행, 변경 후 정기 시각의 실제 DB 덤프. 기존 DB 백업 도구는 이번 작업에서 교체하지 않았다.
- 참고로 문제 생성 배치는 이번 배포 시작보다 앞선 2026-10-24 13:26 KST에 QUEUE_CAMPAIGN_EXIT_FAILURE / Invalid UTF-8 byte 오류로 중지돼 있었다. 이 작업에서는 해당 배치·DB를 재시작하거나 변경하지 않았다. 실패한 네트워크 응답의 출처는 별도 조사 대상이다.

## DB 제어·배포·백업 작업 잠금 소스 변경

- `tools/database-operation-gate.mjs`의 `reserveOperation`을 배포·백업·DB 제어·같은 호스트 서버 제어의 공통 짧은 원자 예약으로 사용한다. 상시 실행되는 `worker.lock`은 이 충돌 판단에 사용하지 않는다. 작업은 `C:/ForestDeploy/state/database-operation-gate`의 활성 기록을 확인하고, 실제 작업 종료 시에만 소유 토큰을 확인해 해제한다.
- 운영 배포 안의 DB 백업은 별도 실행 파일이 아니라 같은 Node 프로세스의 `backup()` 호출이다. 배포 작업 ID와 임의 생성한 256비트 토큰을 `prepareOperatingRelease` 호출 동안만 내부 환경 변수로 전달해 재진입을 허용한다. 백업의 `releaseId`는 시간 형식이어서 배포 작업 ID와 다르다. 예약 백업·수동 백업과 DB 시작/중지/재시작은 활성 배포 중 진입할 수 없다.
- 종료된 프로세스의 활성 기록은 짧은 예약 잠금을 잡은 다음 정리한다. 살아 있는 PID, 변조된 토큰·기록, 종료된 예약 잠금은 안전하게 거부하거나 운영자 검토 오류로 남긴다. 실제 운영 파일에 이 소스 변경을 설치하거나 DB 제어를 실행하지 않았다.
- 로컬 검증: `node --test test/database-operation-gate.test.mjs test/database-backup.test.mjs test/operating-release.test.mjs test/database-control.test.mjs`에서 26/26 통과. 이후 잘못된 잠금 시 전역 DB 잠금 해제 및 내부 토큰으로 백업 재진입을 검사하는 통합 테스트를 추가했다.
