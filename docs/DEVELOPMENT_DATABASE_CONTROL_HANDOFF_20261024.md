# 개발 DB 웹 제어 작업 인계

이 문서는 다른 에이전트가 개발 중인 웹 시작·재시작·중지 기능의 실제 환경 정보다. 해당 기능의 소스는 이번 작업에서 추가하지 않았다.

## 대상

개발 PC `DESKTOP-67ORG8L / 192.168.0.2`, WSL 배포판 `ForestLocalDev`. 운영 PC/ForestLocalOps에는 적용하지 않는다.

| DB 프로필 ID | 컨테이너 접두어 | 내부 API | 연결 웹 |
| --- | --- | --- | --- |
| vastForest | forest-development-vastforest | 127.0.0.1:58000 | vastForest / 4700 |
| vastForest_ERP | forest-development-vastforest-erp | 127.0.0.1:58100 | vastForest-erp / 4710 |
| dongMng | forest-development-dongmng | 127.0.0.1:58200 | dongMng-web / 4720 |
| edu_ai | forest-development-edu-ai | 127.0.0.1:58300 | edu-ai-{admin,student,academy,parent}-web / 4730~4733 |

Realtime 컨테이너는 `realtime-dev.<접두어>-realtime` 이름이다. 접두어만 추측해 삭제/종료하지 말고 실제 `com.forest.environment=development`, `com.forest.project=<프로필 ID>` 레이블과 마운트를 확인한다. Edu 네 웹은 하나의 DB 그룹이다.

## 기존 설정·자료 보존

- 비밀 프로필: `D:/ForestDeploy/environments/profiles/development/<프로필>/app.env`, `stack/.env`. 웹 응답·소스·로그에 값을 출력하지 않는다.
- 고정 Compose 원본: `D:/ForestDeploy/environments/vendor/supabase/564eab8ad7840b13324f68b1bfac074ef8d51c21/docker/docker-compose.yml`
- 환경 override: 각 `stack/compose.override.yaml`, 기존 자원 상한: `resource-limits.override.yaml`.
- `restore.override`는 실행에 사용하지 않는다. 새 DB 생성·복원·reset·down -v·volume prune을 시작/중지 기능에 포함하지 않는다.
- 기존 `start-local-services.mjs`와 `start-local-databases.mjs`는 **local-production 하드코딩**이다. 개발 웹 제어에서 그대로 호출하지 않는다.
- 사용자는 검증 후 ERP만 실행 상태로 남기도록 요청했다. 나머지는 자료와 배포본을 유지해 필요할 때 시작한다.

## 실행·중지 순서

1. 고정 프로젝트 허용 목록, 현재 사용자 권한, 개발 PC/WSL/컨테이너 소유 범위를 서버에서 확인한다. 자유 셸 명령을 HTTP 입력으로 받지 않는다.
2. 같은 프로젝트의 시작·중지·재시작·배포가 동시에 실행되지 않게 기존 배포 작업과 조율한다. 상태 확인은 읽기 전용으로 한다.
3. 시작은 기존 DB 먼저 실행하고 pg_isready/health 성공 후 Auth·REST·gateway·필요한 Storage/Realtime/Functions를 시작한다. DB가 준비되기 전에 Auth를 시작하면 실제로 종료코드1이 발생했으며 DB healthy 후 Auth 재시작으로 정상화됐다.
4. 전체 필수 서비스 healthy 및 실제 읽기 조회 성공 후 해당 웹 예약 작업을 시작한다. 포트만 열렸다고 로그인 성공으로 판정하지 않는다.
5. 중지는 해당 웹을 먼저 중지하고 API 서비스를 중지한 뒤 DB를 정상 종료한다. 일반적인 프로젝트 중지에 WSL 전체 shutdown을 사용하지 않는다.
6. 상태·실패 이유·진행 중 표시를 UI에 남기고 완료 전 중복 클릭을 차단한다. 중지/재시작으로 해당 개발 프로젝트의 조회·저장이 잠시 끊긴다는 안내를 표시한다.

## 자원 검사와 실제 관측

- 사용자 승인으로 .wslconfig의 memory=5GB 항목만 제거했다. 이후 Docker MemTotal 8,297,410,560 bytes. CPU2 설정과 컨테이너별 메모리 상한은 유지했다.
- ERP 1,344MiB, Dong 1,664MiB, Vast 1,664MiB, Edu 1,664MiB의 컨테이너 상한 합계 + 엔진 여유256MiB를 확인한다. 실제 사용량과 상한은 별도 표시한다.
- Windows 여유 메모리도 별도 검사한다. WSL 상한만 늘려도 Windows·VS Code·브라우저 공간이 확보되는 것은 아니다.
- `resource-admission.mjs`의 기존 단일 작업 검사는 다른 Forest 컨테이너가 실행 중이면 거절한다. 다중 프로젝트 웹 제어에서는 기존 운영 서비스 시작기의 **합산 상한/실제 여유 검사 방식**을 development 범위에 맞게 적용해야 한다. 검사 없이 무조건 시작하지 않는다.
- Vast Storage/Realtime은 cold start 때 0.1 CPU에서 지연됐다. 기존 시작기 방식대로 일시적으로0.5 CPU를 허용하자 healthy가 되었고, finally에서0.1로 복원했다.
- 임시 검증 실행기/증거: `D:/TEMP/start-dev-vast-edu.mjs`, `D:/TEMP/dev-vast-edu-start-20261024.json`. 이것은 웹 API 구현이나 정식 공통 실행기 배포를 대신하지 않는다.

웹별 포트·예약 작업·재시작 예제는 `DEVELOPMENT_DOMAIN_HANDOFF_20261024.md`를 함께 읽는다.
