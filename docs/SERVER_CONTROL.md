# 웹서버 관리 실행 계약

이 기능은 기존에 등록된 Next.js 웹 실행 작업만 조회하고 제어한다. DB, 터널, 임의 프로세스, 임의 명령은 대상이 아니다.

## 대상과 응답

- 운영 목록은 `C:/ForestServer/config/projects.json`의 8개 고정 프로젝트 ID·포트·예약 작업을 다시 대조한다. 실행 파일은 해당 릴리스의 `server.js`여야 한다.
- 개발 목록은 같은 프로젝트 중 7개만 노출한다. `forest-deploy-web` 개발 서버는 등록된 대상이 아니다. 개발 주소는 4700, 4710, 4720, 4730~4733이다.
- `GET /api/servers?target=dev|prod`는 각 웹의 실행 상태, 허용 동작, 최근 작업과 진행률을 반환한다. 조회 실패는 실행 가능 상태로 해석하지 않는다.
- `POST /api/servers/actions`는 `{target,id,action}`만 받는다. action은 `start|stop|restart`이고 성공 시 202와 지속 작업 ID를 반환한다. 실제 작업은 독립 실행기가 수행하므로 브라우저 연결이 끊겨도 상태 파일로 재조회한다.
- 운영 관리 웹 `forest-deploy-web`과 로그인 의존 웹 `vastForest`는 웹/AI 모두 운영 중지를 거부한다. 독립 실행기를 통한 재시작은 허용한다.

## 작업 흐름과 설치

1. 운영 PC의 관리자 권한으로 `tools/server-control-install.ps1`의 설치 전 검사를 통과한 뒤 같은 빌드의 `tools/server-control-worker.mjs`, `tools/server-control-operating.mjs`, `tools/database-operation-gate.mjs`를 `C:/ForestDeploy/tools/`에 설치한다. `-Apply`는 현재 사용자 Highest 예약 작업 `Forest-ServerControl-Worker`를 부팅 시 실행하도록 등록·시작하고 운영 8개 상태를 검증한다. 기본 실행은 읽기 전용 사전 검사다. 이후 worker 교체는 기존 작업과 파일 해시를 확인하는 `server-control-update.ps1`을 사용한다.
2. 개발 PC의 기존 `D:/ForestDeploy/deployed/database-control-development.mjs`에 `web-status|web-start|web-stop|web-restart <고정 프로젝트 ID>` 계약이 설치되어야 개발 웹 제어가 가능하다. 기존 SSH 별칭 `forest-development-history`만 사용한다.
3. 권한을 가진 단일 실행기는 `C:/ForestDeploy/state/server-control-jobs/<작업ID>.json`에 queued → validating(10%) → executing(35%) → checking(75%) → succeeded(100%) 또는 failed를 원자적으로 저장한다. 100%는 작업 후 실행 상태와 HTTP 준비 상태를 확인한 뒤에만 기록한다. 실행기는 `C:/ForestDeploy/state/server-control-status.json`에 상태·확인 시각만 기록한다. 웹 API는 45초 이내 스냅샷만 신뢰하고, 만료·누락 시 버튼을 비활성화하며 새 작업을 거부한다. 앱 서버가 권한 높은 작업을 직접 시작하지 않는다.
4. `C:/ForestDeploy/state/database-operation-gate`의 `server` 잠금은 배포·DB 작업·DB 백업 잠금과 상호 배제된다. 잠긴 동안 요청은 실패 코드 `SERVER_OPERATION_BUSY`를 기록한다.
5. 운영 중지는 등록 작업과 해당 포트의 `server.js --forest-port` 소유자를 확인한 뒤에만 수행하고 작업을 비활성화해 재부팅 후 자동 재시작을 막는다. 시작은 다시 활성화한다. 정상 종료를 최대 20초 기다린다. 그 뒤에도 남은 경우 동일 PID·실행 경로·포트 표시를 다시 확인한 Node 자식만 종료한다. 다른 소유자가 보이면 작업을 거부한다.
6. 운영 재시작이 실패하면 같은 등록 작업의 원래 `running` 상태를 복구한다. 복구 확인에 실패하면 `SERVER_RECOVERY_REQUIRES_OPERATOR`를 기록하고 성공으로 표시하지 않는다.
7. 실행기가 재시작할 때 이전 `validating`·`executing`·`checking` 작업은 재실행하지 않는다. 살아 있는 다른 작업 잠금이 없을 때만 `SERVER_WORKER_INTERRUPTED` 실패로 기록하고 일치하는 요청 예약 표시를 정리한다.

## 검증 범위

`node --test test/server-control.test.mjs`: 입력 allowlist, 등록 작업·포트 불일치 거부, 관리/인증 웹 중지 차단, 모의 작업 단계·완료 상태, 잠금 중 중복 실행 거부, 예상 시간 계산을 확인한다. 실제 시작·중지·재시작은 운영 도구 설치와 별도 검증 승인 전에는 실행하지 않는다.

2026-10-24 일반 권한에서는 운영 예약 작업 7개 조회가 `Access is denied`로 거부됐다. 관리자 권한 설치 사전 검사에서 8개 작업·포트 소유자·실행 파일을 검증한 후 전용 실행기를 설치했다. 실행기가 기록한 운영 8개 상태는 모두 `running`이다. 기존 웹 예약 작업을 다시 등록하거나 웹 프로세스를 중지하지 않았다. 원시 설치·조회 증거는 `SERVICE_CONTROLS_VERIFICATION_20261024.md`를 참조한다.
