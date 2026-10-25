# 백업 상태·예약·파일 조회 개선 — 2026-10-26

## 적용 범위

- `tools/database-backup-scheduler.mjs`, `tools/database-backup.mjs`, `src/lib/backup-schedule.ts`: 다른 작업 때문에 시작하지 못한 정기 백업을 `waiting` 회차로 보존한다. 다음 점검에서는 해당 회차의 성공·확정 실패 프로젝트를 제외하고 대기 프로젝트만 기존 순서대로 실행한다. 일정 수정/비활성화 시 이전 대기 회차를 임의로 재실행하지 않는다. 실행 중 중단·확정 실패는 자동 복구 완료로 간주하지 않으며 운영자 확인이 필요하다. 다음 정상 정기 회차는 전체를 실행한다.
- `src/lib/backup-status.ts`: 백업 상태 파일 없음과 실행 설정 없음을 구분한다. 기존 `registeredDatabases` 검증을 통과한 DB의 최초 상태는 `not_run`이며 웹 첫 백업을 허용한다. DB 접속·dump 명령은 조회에서 실행하지 않는다.
- `src/lib/file-backup-list.ts`: 운영 최신 백업 상태와 현재 유효한 receipt/archive 목록을 대조한다. 파일이 없으면 과거 verified 상태를 그대로 표시하지 않는다. 운영 경로는 실제 확인한 archive, 개발 경로는 검증한 프로젝트·날짜·시각·backupId로 고정 백업 루트 아래에 구성한다.
- `src/components/manual-backup-action.tsx`: 현재 탭에서 요청한 작업뿐 아니라 다른 탭/AI에서 끝낸 작업도 감지해 카드 정보를 갱신한다.
- `src/app/backups/page.tsx`: 보이는 탭에서 15초마다 가벼운 상태·일정을 갱신한다. 작성 중인 일정은 자동 덮어쓰지 않는다. 외부 일정 revision 변경 시 기존 기준값을 유지하고 새로고침 안내를 보여준다.
- `src/app/files/page.tsx`, `src/styles/files.css`: 기존 Forest 카드와 공통 버튼을 유지한다. 백업 목록에 파일 위치와 복사 버튼을 추가한다. 작은 상태 JSON을 15초마다 확인하며 변경 없는 archive 폴더는 반복 스캔하지 않는다. 환경 전환 중 늦게 도착한 이전 응답을 무시한다. 복사 실패 시 표시 경로를 직접 복사할 수 있다.

## 검증

- 격리 fixture 회귀: `node --test test/backup-schedule.test.mjs test/backup-status.test.mjs test/file-backup-list.test.mjs test/database-backup.test.mjs test/manual-backup.test.mjs` — **32/32 PASS**.
- 대상 ESLint — **PASS**. `tsc --noEmit` — **PASS**.
- 원시 로그: `C:/ForestDeploy/staging/product-improvements-20261026/backups/regression.log`, `lint.log`, `typecheck.log`.
- 통합 빌드의 격리 4632 fixture + 실제 Chrome/Playwright 검증 — **PASS**. 최초 백업 버튼, 외부 AI 완료 갱신, 일정 초안/revision 충돌 보존, 실제 클립보드 복사, 변경 없는 archive 재조회 방지, 외부 소스 백업 완료 갱신, 누락 archive 안내의 7개 흐름을 확인했다. 업무 API는 합성 응답으로 차단했으며 실제 DB/백업 실행은 0회다. 실제 운영 관리자 로그인 검증으로 간주하지 않는다.
- 화면 크기: 1440×1000, 1024×768, 768×1024, 390×844, 844×390 브라우저 viewport. 문서 가로 넘침 없음, 카드/복사 버튼 및 긴 파일 경로 줄바꿈을 확인했다. 실제 모바일 기기·터치 제스처 검증은 이 범위에 포함하지 않는다.
- UI 원시 결과/스크린샷: 같은 증거 폴더의 `ui-results.json`, `ui-command.log`, `files-*.png`. 검증 스크립트는 `verify-backups-ui.mjs`이다.

## 운영 설치 의존성

웹 release 외에 아래 3개를 같은 검증본으로 설치해야 한다.

1. `C:/ForestDeploy/tools/database-backup-scheduler.mjs`
2. `C:/ForestDeploy/tools/database-backup.mjs`
3. `C:/ForestDeploy/src/lib/backup-schedule.ts`

기존 `update-operating-backup-controls.ps1`의 목록에는 `database-backup.mjs`가 없으므로 통합 설치 시 반드시 포함한다. 이 작업에서는 설치기를 실행하지 않았다.
