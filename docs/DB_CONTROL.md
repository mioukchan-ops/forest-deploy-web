# DB 관리 구현 및 설치 경계

## 등록 목록과 화면 계약

`GET /api/databases?target=prod|dev`는 보호된 `C:/ForestDeploy/config/database-control.json`이 있으면 그 등록 목록을, 없으면 기존 `database-backup.json`의 등록 목록을 나열한다. Docker 전체 컨테이너를 자동 제어하지 않는다. Edu 관리자·학생·학원·학부모 웹은 `edu-ai` DB 한 그룹에 묶인다. 신규 DB는 운영자가 보호된 제어 등록 파일에 `{id,profile,container,projects}`를 등록한 뒤 이미지, 이름, label, 데이터 볼륨 신원 검사를 통과해야 카드에 나타난다. `container`는 `forest-local-production-<profile 소문자와 _를 ->-db` 규칙을 따른다. 백업 도구의 자체 등록 규칙도 별도 갱신해야 새 DB 백업을 사용할 수 있다.

응답은 `{target,databases:[{id,name,state,projects,actions:{start,stop,restart},reason?}],jobs:[{id,databaseId,target,action,requestSource,status,progressPercent,progressStage,estimatedDurationSeconds,createdAt,startedAt?,finishedAt?,reason?}]}`이다. 상태는 `running`, `stopped`, `unknown`, `unavailable`; 작업은 `queued`, `validating`, `executing`, `checking`, `succeeded`, `failed`, `blocked_configuration`이다. 성공 작업만 100%이며 ETA는 같은 DB·환경·동작의 최근 성공 최대 5건 중앙값, 이력이 없으면 `null`이다.

`POST /api/databases/actions` 입력은 정확히 `{target,id,action}`이고 `action`은 `start|stop|restart`만 허용한다. 웹 요청은 기존 최고관리자 세션과 동일 출처 확인을 거쳐야 하며 AI는 서버 관리자 토큰을 사용한다. `requestSource`는 proxy가 지정한 요청 경로 표시값이다. 운영 `vastForest` DB의 웹 중지는 웹 인증을 끊으므로 차단한다. 작업 요청과 결과는 `C:/ForestDeploy/state/database-control-jobs`에 보존한다.

## 실행기

운영 실행기는 `tools/database-control-worker.mjs`다. 기존 WSL `ForestLocalOps`의 등록 DB 컨테이너만 검사한 뒤 `docker start|stop|restart`를 실행한다. 볼륨 삭제, DB 복원, 재생성, `compose up`은 수행하지 않는다. 시작·재시작 성공은 컨테이너 건강 상태와 읽기 전용 SQL로 확인한다. 개발 실행기는 `tools/database-control-development.mjs`를 **개발 PC** `D:/ForestDeploy/deployed/database-control-development.mjs`에 검토 후 설치해야 한다. 개발 `ForestLocalDev`의 등록 프로필과 기존 컨테이너, task action, 현재 배포 포인터 해시, 메모리 용량을 확인한다. 시작 순서는 DB→기존 Auth/REST/API gateway·해당 프로필의 기존 Storage/Realtime/Functions→기존 웹 task이고 중지는 역순이다. 냉시작 Storage/Realtime은 기존 CPU 상한이 0.5보다 낮을 때만 0.5로 잠시 올리고 건강 확인 후 성공·실패 모두 원래값으로 복원한다. 부분 실패 시 원래 DB/서비스/웹 task 상태로 되돌리고 복구 불가를 별도 사유로 기록한다. 처음 배포된 웹 파일이 없으면 DB 시작 결과와 함께 `DEV_FIRST_DEPLOY_REQUIRED`를 기록하고 해당 웹 task는 시작하지 않는다. 개발 실행기와 receiver/프로필은 별개 파일이다.

배포·백업·DB·서버 실행의 공통 예약은 `tools/database-operation-gate.mjs`를 모든 관련 실행기에 함께 설치해야 유효하다. 일부만 설치하면 교차 실행 안전성을 보장할 수 없으므로 **DB 제어 worker만 단독 설치하지 않는다.** 설치 전 API는 `CONTROL_ADAPTER_REQUIRED` 또는 `DEV_CONTROL_ADAPTER_REQUIRED`를 표시한다. DB worker `control.lock` 소유자가 종료됐을 때 `database-control-worker.mjs --repair-stale`는 공통 예약이 남아 있으면 복구를 거부하며, 예약이 없는 경우만 진행 중 작업을 `WORKER_INTERRUPTED`로 기록하고 lock을 정리한다. 공통 예약 파일이 남으면 실제 DB 상태와 소유 PID를 확인한 운영자가 복구해야 한다.

## 검증 현황

- 코드와 모의 Docker 실행으로 입력 거부, 고정 신원 검증, 단계별 진행률, 충돌 차단, ETA를 검사했다.
- 운영 4개 DB 실제 조회는 모두 `running`이며 이미지·label·데이터 볼륨이 일치했다. 상태조회는 읽기 전용이다.
- 운영 C 도구 4개와 개발 helper를 설치하고 해시·영수증·개발 4개 DB 상태 읽기를 확인했다. **실제 DB 시작·중지·재시작은 수행하지 않았다.** 조회 성공과 실제 조작 검증은 구분한다. 설치·검증 증거는 `SERVICE_CONTROLS_VERIFICATION_20261024.md`를 참조한다.

## 최소 설치 순서와 읽기 전용 검증

1. 운영 배포 worker의 진행 중 작업과 DB 백업이 없는지 확인한다. 오직 운영 배포 worker에 해당하는 **기존 작업**만 안전하게 대기·중지하고 다른 웹·배치·DB task는 중지하지 않는다. `database-operation-gate`의 active owner가 없음을 확인한다.
2. 운영 `C:/ForestDeploy/tools`의 기존 `build-worker.mjs`, `database-backup.mjs`, `database-operation-gate.mjs`(있으면)를 고유 시각의 `C:/ForestDeploy/staging/database-control/install/<시각>/`로 복사하고 SHA256을 기록한다. 검토된 D 원본의 같은 파일 세 개와 `database-control-worker.mjs`를 C의 같은 이름으로 복사해 각각 SHA256을 대조한다. DB worker만 단독 설치하지 않는다. 기존 배포 worker task를 원래 상태로 복구한다.
3. 개발 PC에서 `D:/ForestDeploy/deployed/installation/database-control/<시각>/` 아래 기존 `D:/ForestDeploy/deployed/database-control-development.mjs`를 백업하고 SHA256을 검증한다. 검토된 helper를 고정 설치 위치로 복사해 SHA256을 대조한다. 작업·컨테이너를 건드리지 않는다. `installation/database-control/latest.json` 영수증을 원자적으로 저장한다: `{ "installedSha256": "<검토 SHA256>", "previousPath": "<설치 폴더의 백업 절대경로 또는 null>", "previousSha256": "<백업 SHA256 또는 null>" }`. 이전 파일이 없다면 두 previous 필드는 `null`이다.
4. 운영 PC D source에서 `node tools/database-control-verify.mjs`를 실행한다. 이 스크립트는 네 C 도구 해시, 개발 helper 설치·백업 해시, 네 개발 DB의 **읽기 전용 `status`** 결과만 검사한다. 정상 결과는 `status:"PASS"`; 그 전에는 `NOT_VERIFIED`가 예상된다. 실제 DB 조작은 별도 검증 단계다.

운영 웹 앱은 위 도구와 별도로 새 소스 빌드·배포가 필요하다. 브라우저는 운영 `deploy.vast-forest.com`의 기존 최고관리자 인증을 사용하고 AI는 기존 서버 토큰을 사용한다.

개발 웹 상태는 개발 helper의 읽기 전용 `web-status-all` 한 번으로 고정 7개 task action과 현재 release pointer를 확인한 다음 7개 `/login` HTTP를 병렬 검사한다. 결과는 `{status:"ok",servers:[{id,state,reason?}]}`이며 기존 단일 `web-status <id>`도 같은 계산을 사용한다. Task 또는 웹 서버를 시작·중지하지 않는다.
