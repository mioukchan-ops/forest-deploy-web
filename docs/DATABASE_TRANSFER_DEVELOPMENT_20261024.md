# 운영 백업의 개발 DB 이관 실행기

- `tools/database-transfer-development.mjs`는 **개발 PC 전용**이다. CLI 입력은 `prepare <job UUID>` 또는 `<job UUID>`만 받는다. 실제 복원 입력은 고정 폴더 `D:/ForestDeploy/deployed/database-transfers/<UUID>/input.dump`와 `manifest.json`이다. 웹 요청이 원격 명령, DB명, 파일 경로를 지정할 수 없다.
- manifest는 버전 1, 동일 jobId, 등록 DB 프로젝트 4개 중 하나, `data|full`, SHA-256, 크기, `source:operating-backup`, 생성시각의 정확한 필드만 허용한다. input dump는 실행 전과 컨테이너 복사 후 각각 해시를 검증한다. `full`은 custom archive에 스키마 객체가 있어야 한다. `data`는 custom archive의 COPY 테이블·컬럼이 개발 DB와 정확히 맞아야 한다.
- 실행 전 기존 `database-control-development.mjs`의 컨테이너/프로필/작업 신원 검사와 공유 자원 잠금을 사용한다. 일관된 사전 백업을 위해 해당 프로젝트의 웹 작업과 API 컨테이너를 먼저 중지하고 DB 컨테이너는 계속 실행한다. **개발 DB 사전 백업이 영수증·양측 SHA 검증까지 성공하기 전에는 DB 복원을 시작하지 않는다.** 백업 실패 시 기존 웹/API 상태를 복구한다. 사전 백업은 `D:/개발 백업/<projectId>/DB/<KST YYYY-MM-DD>/<HHmmss-UUID>/database-before.dump`와 receipt에 보관한다.
- `full`은 PostgreSQL의 단일 트랜잭션 복원으로 원본 owner와 ACL도 재적용한다. 사전에 `supabase_admin`이 superuser인지 확인한다. `data`는 아카이브에서 생성한 COPY SQL의 테이블·컬럼을 비교하고 ALWAYS/REPLICA trigger가 있으면 중단한다. `SET LOCAL session_replication_role=replica`와 `TRUNCATE ... RESTART IDENTITY`, COPY/sequence 설정을 한 `psql --single-transaction` 세션에서 실행한다. CASCADE는 사용하지 않는다. sequence의 `setval`은 트랜잭션 밖 효과가 있을 수 있어 실패 시 개발 DB 사전 백업 전체를 복원하고 sequence snapshot을 확인한다. 복구가 완전히 확인되지 않으면 `TRANSFER_RECOVERY_REQUIRES_OPERATOR`로 끝낸다.
- 성공 판정은 원래 실행 중이던 API·웹 작업의 상태 복원, gateway 응답, DB 건강 상태와 릴리스 포인터 동일성 확인 뒤에만 반환한다. 원격 helper 실패는 운영 오케스트레이터의 operator lock을 자동 해제하지 않는다.
- 입력 아카이브는 최대 2GiB다. 개발 PC staging 작업 폴더와 `D:/개발 백업/<projectId>/DB` 이하에는 관리자·SYSTEM·현재 실행 계정만 접근하도록 ACL을 지정한다. 컨테이너 임시 파일은 mode 600이고 성공 시 고정 UUID 이름만 정리한다. 실패 시 검토용 사전 백업과 staging은 보존한다.
- 실제 프로젝트 DB에는 복원하지 않았다. `test/database-transfer-development.test.mjs`는 격리 fake runtime에서 입력 거부, 두 scope, 필수 백업 실패 시 무변경, 복원 실패 후 rollback을 검증한다. `test/database-transfer-pg-fixture.mjs`는 개발 ERP 컨테이너 안의 **고정 이름 임시 DB 두 개만** 사용해 data-only, 필수 사전 백업, 데이터·함수·owner/ACL·규칙/정책/트리거·시퀀스를 확인한다. 테스트 재개 시 원래 임시 데이터와 빈 backup 폴더를 검사한다. 임시 DB는 자동 삭제하지 않는다. full은 이 통합 시험에서 실행하지 않는다.

## 2026-10-24 임시 DB 시험 상태

- `forest_transfer_fixture_57eb676d`와 `forest_transfer_fixture_b6c01ad4` 두 임시 DB에서 **data-only 실제 통합 시험 PASS**. 첫 실행의 `docker cp` Windows 경로 오류는 WSL 경로 변환으로 수정했다. 자원 검사 `DEV_MEMORY_INSUFFICIENT`는 Windows 여유 1071 MiB로 최소 1024 MiB에 가까운 시점에 한 번 발생했으며, 기준 변경이나 다른 프로세스 종료 없이 다음 실행에서 통과했다. 사전 백업 SHA·receipt 검증, 대상 행 1→2·audit 1→2·시퀀스 9→2, owner/anon 권한/RLS/트리거/룰 보존, 대상 전용 테이블·함수 보존이 확인됐다. 격리된 원격 원시 로그는 `D:/TEMP/forest-transfer-test-code-20261024/fixture-run5.log`, 결과 보고서는 `D:/TEMP/forest-db-transfer-fixture-20261024/result.json`이다. 실제 업무 DB 이관은 수행하지 않았고 두 임시 DB는 보존 중이다. full 통합 검증은 `NOT_VERIFIED`다.

## 현재 전체 범위의 제한

기존 전체 복원 방식은 원본 백업에 없는 개발 DB 전용 테이블·함수를 제거하지 못한다. 실행기는 그런 추가 객체를 발견하면 `TRANSFER_FULL_EXTRA_OBJECTS`로 복원 시작 전에 차단한다. 따라서 개발 전용 객체까지 제거하는 완전한 전체 이관은 아직 구현·검증되지 않았다. 실제 업무 DB 전체 이관을 완료 기능으로 안내하거나 실행하지 않는다. 안전한 단일 트랜잭션 전체 교체 코드의 추가 시도는 EduAI Codex 자동 검토에 의해 반복 거부되었으며, 다른 방식으로 우회하지 않았다.
