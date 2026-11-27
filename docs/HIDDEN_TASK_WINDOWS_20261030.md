# 운영 콘솔 창 숨김 — 2026-10-30

## 요청 및 범위

운영 PC `DESKTOP-R8QJCL9`에서 반복 표시되는 콘솔 창을 숨긴다. 작업 주기, 계정, 권한, 백업 설정과 실행 중인 서비스를 보존한다.

## 실제 원인 및 변경

- Win32 가시 창 관찰에서 매분 DB 백업 예약 확인 작업의 Node 콘솔(PID17488)과 배포 실행기 콘솔(PID9344)을 확인했다.
- `Forest-Production-DatabaseBackup`, `Forest-DeployWorker`의 실행 Action을 `wscript.exe` 및 기존 `C:/ForestDevelopment/editor-setup/run-hidden.js`로 변경했다. 이 공통 런처는 자식을 숨겨 실행하고 종료까지 기다리며 종료 코드를 전달한다.
- 두 예약 작업의 Principals, Triggers, Settings는 변경 전후 동일하다.
- 배포 실행기는 재시작하지 않고 해당 작업의 EnginePID에 속한 콘솔 창만 숨겼다.
- 재설치 시에도 같은 방식을 사용하도록 `tools/install-operating-deploy.ps1`, `tools/update-operating-backup-controls.ps1`, `tools/install-database-backup-task.ps1`을 수정했다. 공통 런처가 없으면 등록 전에 명시적으로 실패한다.
- 운영 편집본과 같은 프로젝트의 Git 작업 폴더 `P:/`에 위 세 파일만 반영했다. 커밋·푸시·웹 재배포는 수행하지 않았다.

## 검증

| 상태 | 확인 | 실제 결과 |
|---|---|---|
| PRODUCTION PASS | observe.ps1 -Seconds 60 -Phase after | visibleConsoleWindows: 0 |
| PRODUCTION PASS | 예약 작업 XML 전후 비교 | Action 외 계정·주기·설정 동일 |
| PRODUCTION PASS | 자연 발생한 백업 예약 확인 작업 | 02:14:14 KST, LastTaskResult: 0 |
| PRODUCTION PASS | 기존 배포 실행기 | PID9344 유지, Running |
| PRODUCTION PASS | GET http://127.0.0.1:4630/login | HTTP 200 |
| TEST PASS | 숨김 런처에 1.5초 대기 후 exit(7) 입력 | 2140ms 대기, 종료 코드7 보존 |
| TEST PASS | node --test test/backup-schedule.test.mjs test/build-worker.test.mjs | tests13, pass13, fail0 |
| LOCAL PASS | PowerShell Parser.ParseFile, 세 설치 파일 | 오류0 |
| LOCAL PASS | git -C P:/ diff --check | 종료0 |

실제 DB 백업이나 배포를 새로 강제 실행하지 않았다. 운영 PC 재부팅 및 배포 실행기 재시작은 수행하지 않았으며, 현재 실행 상태와 다음 실행에 적용될 예약 설정을 검증했다.

## 원시 증거 및 복구

`C:/ForestDeploy/staging/console-hidden-20261030/`:

- `before-windows.json`: 변경 전 가시 콘솔과 프로세스 체인.
- `after-windows.json`: 변경 후 가시 콘솔 목록(없음).
- `apply-result.json`: 두 작업 적용 결과, 기존 창1개 숨김, workerRestarted=false.
- `Forest-*.before.xml`, `Forest-*.after.xml`: 변경 전후 예약 작업, 선언과 동일한 UTF-16 저장.
- `launcher-check.json`, `runtime-check.json`, `regression.txt`: 실행 계약, 운영 상태, 회귀 검사 원시 결과.

초기 일반 권한 실행에서는 배포 실행기 작업 변경 및 창 숨김이 거부됐다. Windows 관리자 실행으로 재적용하고 설치된 Action을 다시 조회해 성공을 확인했다. 최초 실패는 `apply-error.json`에 보존한다.

복구가 필요하면 관리자 권한에서 대상 작업의 before.xml 중 Actions만 기존 값으로 돌릴 수 있다. 실행 중인 서비스나 DB를 중지할 필요는 없다.
