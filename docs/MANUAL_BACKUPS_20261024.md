# 프로젝트별 백업

- `POST /api/manual-backups`는 최고 관리자 웹 세션 또는 같은 서버 API 토큰을 요구한다. 본문은 정확히 `{kind,target,projectId}`만 받는다. `source`는 등록 웹의 `dev|prod`, `database`는 등록 운영 DB의 `prod`만 허용한다. 요청 경로 `web|ai`는 프록시가 결정해 job에 기록한다. 임의 파일 경로·명령·프로필은 HTTP에서 받을 수 없다.
- `GET /api/manual-backups`는 최근 50건 job과 개발 소스의 `unavailableTargets`를 반환한다. 개발 current 릴리스 유무는 고정 SSH receiver의 `source-backup-availability`로 1회 조회하고 15초 공유한다. 조회 실패는 `DEV_BACKUP_AVAILABILITY_UNKNOWN`이다. `?jobId=<UUID>`는 개별 job을 반환한다. 인증된 목록·개별 상태 조회는 요청 mutex 아래 종료된 worker PID나 60초 이상 시작되지 않은 queued job을 `BACKUP_INTERRUPTED`로 기록해 재요청할 수 있게 한다. 실행 중 PID와 최근 queued는 유지한다. job은 queued→validating→executing→checking→succeeded이며, 실패 시 마지막 진행 단계와 안전한 이유 코드를 남긴다. 실행 중 job은 전체 종류에서 한 개만 접수한다.
- 운영 소스는 `C:/ForestServer/config/projects.json`에 등록된 현재 릴리스를 읽고 기존 `backupOperatingFiles`를 재사용한다. 백업 ID는 KST `YYYYMMDD-HHMMSS`로 현재 릴리스 ID와 별개다. C 임시 아카이브와 `D:/운영 백업/<projectId>/소스/<date>`에 같은 ID가 있으면 다음 초를 선택하고 기존 파일을 덮어쓰지 않는다. 기존 배포 Stage 호출의 기본 `release` 계약은 그대로다.
- 개발 소스는 고정 SSH의 receiver `source-backup <projectId> <jobUUID>`를 호출한다. receiver는 현재 pointer와 `.next/BUILD_ID`를 확인한 후 기존 `backupCurrentRelease`를 재사용하며, 개발 resource work lock을 획득한다. 첫 배포 전 current가 없으면 `DEV_CURRENT_RELEASE_MISSING`으로 실패한다. 실제 서비스·DB·작업 상태는 변경하지 않는다. 활성화도 같은 개발 lock을 써 수동 백업과 겹치지 않는다.
- 운영 DB는 기존 `database-backup.mjs`의 `backup(config,id,{trigger:'manual',requestSource})`를 호출한다. 원래의 DB 전역 lock 및 `database-operation-gate`를 재사용하고 full custom archive, SHA, manifest, 7일 보존 계약을 유지한다. source worker는 같은 operating gate의 backup 예약을 사용한다. 다른 배포·DB·서버 작업과 충돌하면 성공으로 표시하지 않는다.
- 운영 설치 대상: `C:/ForestDeploy/tools/manual-backup-worker.mjs`, 갱신 `file-backup.mjs`, `database-backup.mjs`, `database-operation-gate.mjs`(기존 그대로), 개발 PC `D:/ForestDeploy/deployed/tools/development-receiver.mjs`. 웹 산출물에는 `src/lib/manual-backup.ts`와 API route가 포함된다. 설치·실백업은 별도 운영 검증 단계다.
- 검증: `node --test test/manual-backup.test.mjs test/development-receiver.test.mjs test/file-backup.test.mjs test/database-backup.test.mjs`; `tsc --noEmit`. fixture 기반 성공·대상 거부·중복·충돌·실패·worker 중단 기록을 확인한다.

## 설치 및 실제 백업 검증

- 운영 설치는 `C:/ForestDeploy/staging/manual-backups/install-without-restart.log`의 `INSTALLED`, `workersKeptRunning:true`로 확인했다. 현재 계정의 기존 Modify 권한과 공통 작업 잠금을 사용해 도구 3개를 백업·해시 대조 후 교체했으며, ACL·예약 작업 설정·실행 중 서비스는 변경하지 않았다. 새 수동 작업자는 매 요청 새 프로세스이므로 최신 모듈을 읽는다. 기존 상주 배포 작업자의 기본 호출과 호환됨을 확인했다. 앞선 관리자 창 설치 요청은 취소됐고 이 방식에는 UAC 승인이 필요하지 않았다.
- 개발 수신기 설치 해시 `d33c161772c30f30d949f08c276ee1e5ddc2ecedc3297e1d5b2599dc22db18e8`와 이전 파일 백업을 검증했다. `development-receiver-install.log`에 원시 결과를 보관했다.
- 실제 버튼 검증은 격리 로그인 세션의 UI와 실제 운영 API/실행기를 연결했다. 대상은 `vastForest-erp` 한 프로젝트다. 운영 소스 작업 `c7058ecc-ac11-4dde-8e81-888d081e7ee5`(21,309,118 bytes), 개발 소스 `47c2b316-a769-4873-a1d3-1554de38a9db`(21,293,216 bytes), 운영 DB `017116f8-8780-4d71-b9a6-9850d22fdcae`(3,042,068 bytes)가 모두 succeeded/100%/web로 기록됐다. 개발 소스는 수신기 검증 및 실제 목록의 작업 UUID·해시를 대조했고 운영 소스/DB는 실제 아카이브 SHA를 추가 대조했다.
- 세 작업 모두 처리 중 동일 요청을 다시 보내면 HTTP 409였으며, UI의 100% 완료 표시와 실제 목록 갱신을 확인했다. 운영 프로필 `.env` 신원 4개와 DB 4개의 healthy 상태·StartedAt이 전후 동일함을 확인했다. DB 복원·서비스 재시작은 수행하지 않았다.
- 증거: `C:/ForestDeploy/staging/manual-backups/live/results.json`, `live-backup-verification-retry.log`, `environment-before.json`. 초기 검증 스크립트가 두 번째 페이지의 ERP 카드를 찾지 못해 요청 전에 멈춘 기록은 `live/attempt1-no-request.json`으로 보존했으며, 페이지 이동을 포함해 재검증했다. 실제 사용자 비밀번호를 사용한 로그인 시험과 격리 인증 시험은 구분한다.
