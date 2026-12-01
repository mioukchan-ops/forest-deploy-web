# Forest Deploy

개발 PC의 프로젝트를 발견하고 개발/운영 배포를 같은 실행 절차로 관리하는 별도 웹 프로젝트입니다. 동관리 웹의 디자인 토큰과 공통 CSS만 복사했습니다. 제품 업무 소스·DB·인증은 복사하지 않았습니다.

운영 배포는 기존 `C:/ForestServer/scripts/deploy-release.ps1`의 Stage/Activate/Rollback 계약을 우회하지 않습니다. 설정과 실사용 검증 전에는 배포를 실행하지 않습니다.

## 현재 실행 구조

- 로컬 수정 확인은 `npm run dev`로 `http://127.0.0.1:4640`에서 한다. 운영 실행 포트와 배포 API 주소는 기존 4630을 유지한다.
- 개발 원본은 `\\192.168.0.2\ForestSource-forest-deploy-web`, 운영 작업본은 `D:/ForestFiles/ForestDeploy/source`이다. 확정한 Git 커밋을 운영 D:의 요청별 격리 폴더에서 빌드한다.
- 웹 로그인은 기존 Vast Forest 운영 `/api/auth/login`과 `/api/admin/context`를 사용한다. 비밀번호를 복제하지 않으며, 매 요청마다 최고 관리자 및 비밀번호 변경 완료 상태를 확인한다. 로그인 세션은 암호화된 HttpOnly 쿠키이고 변경 요청은 같은 출처만 허용한다.
- AI는 `tools/deployctl.ps1`로 암호화된 운영 인증 값을 자식 프로세스에만 전달한다. 웹과 같은 `/api/deploy/run`, `/api/deploy/rollback`을 호출하며 요청 경로는 서버가 웹/AI로 구분한다.
- 독립된 `tools/build-worker.mjs`가 `C:/ForestDeploy/queue`를 순서대로 처리한다. 사용자 요청에 따라 여유 메모리 기준 없이 한 건씩 실행하며 기존 서비스와 배치는 유지한다. 빌드 폴더는 `D:/ForestFiles/ForestDeploy/builds/<요청 ID>`이다.
- 승인된 운영 설정에 `activate:true`인 프로젝트는 빌드 → 패키지 검증 → 운영 DB/소스 백업 → 기존 Stage/Activate 도구 순서로 처리한다. 배포 관리 웹은 자체 DB가 없으므로 소스만 백업한다. 최초 설치 예외는 아직 실행 폴더가 없는 배포 관리 웹 한 곳으로 한정한다.
- `tools/operating-release.mjs`가 실제 백업 파일의 경로, 크기, SHA-256, 프로젝트, 버전, 레지스트리 지문과 생성 시각을 검증한다. 기존 운영 도구는 이 증빙이 있는 배포에만 새 D: 백업 계약을 적용한다. 기존 방식의 배포 계약은 유지한다.
- 실패 시 기존 Activate의 복구 동작을 사용한다. 사용자의 이전 버전 복구 요청도 별도 실행기가 처리하므로 배포 웹 자신이 재시작되어도 요청을 계속 처리할 수 있다. 작업 상태와 오류 코드는 영속 파일에 저장한다.
- 프로젝트 목록은 연결된 공유 원본과 운영 source-drives.json을 사용한다. 별도 공유를 추가한 프로젝트는 source map 등록이 필요하다. Flutter 등 등록하지 않은 실행 방식은 설정 필요로 표시한다.
- 운영 DB는 `D:/운영 백업/<프로젝트>/DB/YYYY-MM-DD`, 소스는 같은 프로젝트의 `소스/YYYY-MM-DD`에 저장한다. 백업 성공 후 오늘을 포함한 7일 보관 정책을 적용한다.
- 개발 환경 실행과 운영 환경 전환은 구분한다. 현재 운영 설정을 등록하기 전에는 요청을 실행하지 않는다. 코드 구현·실제 운영 설치·도메인 공개·실제 복구 검증은 각각의 증거로 확인한다.

### 현재 검증 상태

`C:/ForestDeploy/staging/release-integration/`에 정적 검사, 단위 검사, 실제 브라우저 로그인 접근 차단 결과를 기록한다. 관리자 계정의 실제 로그인과 운영 전환/복구, 도메인 접속은 설치 후 별도 검증해야 한다. Windows 관리자 승인 요청은 취소되어 재승인 답변을 기다리고 있다. 아직 공개하지 않았다.

## 운영 DB 백업 준비 상태

`tools/database-backup.mjs`는 **운영 DB만** 명시적으로 등록해 백업하는 실행기입니다. 예제는 `tools/database-backup.config.example.json`에 있으며 비밀값은 없습니다. 현재 운영 설정은 `ForestLocalOps` WSL의 고정된 PostgreSQL 컨테이너 4개를 로컬 `postgres` 계정으로 읽습니다. 실행 전 운영 프로필, 컨테이너, DB 이름과 이미지를 확인합니다. 개발 DB 설정은 `scope: "production"` 검사에서 거부합니다.

백업은 운영 PC `D:/운영 백업/<projectId>/DB/<YYYY-MM-DD>/<KST timestamp>-<고유값>.dump`에 PostgreSQL custom 형식으로 저장하고, `pg_restore --list`와 SHA-256 검사가 성공하면 완료로 기록합니다. `pg_restore --list`는 백업 목록의 읽기 검사이며 실제 복원 성공을 증명하지는 않습니다. 새 백업 성공 후 같은 프로젝트에서 프로그램이 만든 증거 파일이 일치하는 오래된 사본만 정리해 한국 시간 기준 오늘 포함 최근 7일을 남깁니다. 오래된 폴더에 출처를 확인할 수 없는 파일이 남거나 정리에 실패하면 백업 성공과 별도로 `retentionWarning`을 기록하고 파일은 보존합니다.

화면용 상태는 `C:/ForestDeploy/state/database-backups/<projectId>.json`에 비밀값 없이 기록합니다. 대상 ID는 `dongMng-web`, `edu-ai`, `vastForest`, `vastForest-erp`이고, `edu-ai`는 여러 Edu 웹이 공유하는 DB를 뜻합니다. `--all --trigger scheduled`는 등록된 DB를 차례대로 처리하며, AI 수동 실행은 `--project <id> --trigger manual`로 기록합니다. 전역 잠금으로 다른 DB 백업과 겹치지 않으며, 오래 대기하면 `DB_BACKUP_BUSY`를 반환합니다. 배포 직전 호출은 `backup(config, projectId, { trigger: 'deployment', releaseId })`로 같은 검사와 기록을 사용합니다.

`tools/install-database-backup-task.ps1`은 운영 PC 현재 계정의 **매일 03:00 KST** 예약 작업 설치용입니다. 2026-10-23에 운영 DB 4개를 각각 실제 백업했고 파일 크기, SHA-256, `pg_restore --list`를 검증했습니다. 각 상태의 `trigger`는 `manual`입니다. 복원 실행은 하지 않았습니다. 현재 `Forest-Production-DatabaseBackup` 예약 작업은 매일 03:00 KST로 등록했습니다. 운영 PC가 부팅 후 사용하는 동일한 로그인 계정으로 WSL에 접근하며, 로그아웃 상태에서는 실행되지 않습니다. 놓친 예약은 해당 계정으로 로그인한 뒤 실행합니다. 개발 PC 공유 폴더는 새 백업 저장에 사용하지 않습니다.

2026-12-01 운영 점검: 03:00 배치는 `vastForest`, `vastForest-erp`, `dongMng-web`의 `DB` 디렉터리가 없어 실패했고 `edu-ai`만 성공했습니다. 운영 PC에 누락된 세 디렉터리를 복구하고 `D:/운영 백업`의 접근 권한을 운영 계정·Administrators·SYSTEM으로 제한했습니다. 같은 날 4개 DB를 수동으로 다시 백업해 각 상태 `success`, 덤프 크기, 매니페스트 SHA-256 및 실제 파일 SHA-256 일치를 확인했습니다. 권한 변경 후 `dongMng-web` 재백업도 성공했습니다. 다음 자동 회차는 2026-12-02 03:00 KST이며 아직 실행되지 않았습니다. 이 배치는 PostgreSQL DB만 다루며 각 프로젝트의 Supabase Storage 파일과 웹 실행 소스는 포함하지 않습니다.
