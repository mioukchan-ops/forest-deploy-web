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

- Node 전체 단위/통합 검사: tests 63, pass 63, fail 0, exit 0. 원시 로그 C:/ForestDeploy/staging/backup-controls/unit-tests.log.
- TypeScript --noEmit --incremental false / ESLint src: exit 0. static-result.json.
- 격리 브라우저: 백업 선택 4조합의 UI → 실제 API → 격리 큐 저장, 요청 출처 web, 프로젝트/대상 변경 초기화, 잘못된 요청 400, 익명 401.
- 일정 매일/매주/매월31일/OFF 저장·재조회, 동시 수정409 시 입력 보존. PC/태블릿/휴대폰 가로·세로 10화면, overflow/pageerror 0. 실제 운영 DB 덤프는 이 검사에서 실행하지 않았다.
- 개발 미설정 대상의 계획/버튼 차단과 개발 PC 로컬 주소 안내를 검증했다.

- 최신 화면 회귀: verify-ui 46 결과, verify-backup-controls 12 검사/10화면, verify-notifications, verify-two-fixes 모두 PASS. 근거: development/regression-* 폴더.

## 운영·개발 설치/실제 배포

진행 중. 최종 배포·실행·회귀 근거를 이 절에 추가한다. 코드 구현만으로 완료 판정하지 않는다.
