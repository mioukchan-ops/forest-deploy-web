# 개발 EduAI 서버 제어 복구 — 2026-10-25

## 결과

- 화면 수정 IMPLEMENTED / VERIFIED PASS / 운영 반영 완료.
- 개발 EduAI 4개 웹의 실제 시작·재시작·중지: NOT_VERIFIED. 첫 배포본이 없으며 선행 DB 시작은 실제 개발 PC 메모리 검사에서 거절됐다. 전체 요청은 미완료다.
- 다른 운영 서버 8개는 작업 전후 모두 running.

## 수정 위치와 원인

- `src/components/service-management.tsx`: `DEV_FIRST_DEPLOY_REQUIRED`를 일반 연결 실패와 분리해 ‘최초 배포 필요’로 표시한다. 상태 정렬에도 같은 표시 함수를 사용한다. 필수 DB 서비스 누락 사유도 한글로 표시한다. 기존 서버 검증과 버튼 허용 조건은 유지한다.
- `docs/DESIGN_GUIDE.md`: 실제 UI 변경과 원본 검증 기록.
- 개발 PC `DESKTOP-67ORG8L / 192.168.0.2`, WSL `ForestLocalDev`의 EduAI 네 예약 작업은 존재하나 current 포인터와 배포 디렉터리가 없다. 상태 조회는 최신이며 이유는 `DEV_FIRST_DEPLOY_REQUIRED`다.
- 개발 프로필 `development/edu_ai/app.env`에서 environment=development, API=http://127.0.0.1:58300 확인. 비밀값은 출력·저장하지 않았다.

## 개발 서비스 복구와 중단 원인

고정 Compose와 기존 development override/resource limits로 누락된 auth/rest/api-gw/storage/imgproxy/realtime/functions 컨테이너만 생성했다. `up --no-start --no-deps --no-recreate --no-build --pull never`를 사용했고 기존 작업 잠금을 획득했다. 기존 DB는 재생성·복원·초기화하지 않았다.

- 기존 DB ID: `fea950b12f0886544bdd273f00fdfa6a85d29e204770f0cc64e7523c8482c859`
- 데이터 볼륨: `forest-development-edu-ai-database-data`
- 생성 전후 DB ID와 stopped 상태 일치 검증 PASS.
- 첫 시작 작업 `0a3cabab-2258-476a-ad58-b0ed6f4f70c0`: FAILED / `DEV_REQUIRED_SERVICE_MISSING`.
- 서비스 생성 후 작업 `924e6e23-6234-43cf-a220-7e7a8fb1ff7f`: FAILED / `DEV_MEMORY_INSUFFICIENT`.
- Windows 여유 메모리 관측 범위 약 1.9~3.0GiB. 해당 그룹 컨테이너 상한 합계 2048MiB + Windows 여유 1024MiB를 요구하는 기존 검사 미충족. 제한을 우회하거나 다른 사용자 프로세스를 종료하지 않았다.
- 마지막 실제 원격 제어 조회: `{"status":"ok","state":"stopped"}`. 실제 DB 로그인·읽기와 웹 제어는 NOT_VERIFIED.

## 검증 명령과 원시 결과

증거 루트: `C:/ForestDeploy/staging/dev-edu-controls`.

- 기존 빌드 실행기: typecheck, lint, test, Next production build 실행. `build.log`: tests 160 / pass 160 / fail 0 / skipped 0, compiled successfully. 전체 로그 보존.
- `verify-initial-server-controls.mjs`: 소스 및 배포된 실행본의 격리 브라우저 검사 모두 passed=true, errors=[], actualWrites=0. 1440×900, 820×1180, 390×844, 844×390 overflow 없음. 최초 배포 안내, 상태별 버튼, 새로고침 후 허용 전환, 조회 실패 시 오래된 버튼 차단과 재조회 복구 확인. 인증·목록은 fixture이며 실제 업무 DB 제어 성공의 증거로 사용하지 않는다.
- `verify-single-refresh-production.ps1 -JobId 58bda26a-3dbb-43c1-b8a9-e35a7a87818d -Revision a96cdc6560fbe88cf9c74bd3cd6ca637df2c42e9`: passed=true. 로컬·외부 로그인200, 익명 조회401, 실제 AI 인증 조회200, 운영 레지스트리·공개 JS 지문 일치.
- `service-request.ps1 -Resource servers -Target dev/prod`: 실제 인증된 상태 조회. 개발 EduAI 네 서버 unavailable/DEV_FIRST_DEPLOY_REQUIRED; 운영 8개 running. before/after JSON 보존.
- 생성한 검증 서버만 종료 완료. `fixture-cleanup.log`: Owned fixture stopped: 3228.

운영 배포 작업: `58bda26a-3dbb-43c1-b8a9-e35a7a87818d`, release `20261025-095245`, commit `a96cdc6560fbe88cf9c74bd3cd6ca637df2c42e9`, deployed/100%. 소스 백업 검증 PASS, DB 백업 선택 off.

## 남은 작업

개발 PC 여유 메모리 확보 후 기존 API로 EduAI DB를 시작하고 health/실제 읽기를 확인한다. 네 웹의 승인된 커밋을 기존 순차 배포 실행기로 최초 배포한 뒤 실제 시작·재시작·중지와 도메인을 검증한다. 현재 네 웹 제어 버튼이 사용 가능하다고 보고하면 안 된다.

확인한 깨끗한 커밋: admin `500db6bfd8cc2ec091bacd1a80a0a0b8d4677ca4`, student `91410386753d39967cd81e082246cdfec466c707`, academy `d7c7082c59a77713ac8d189b21269bb7d65e450c`, parent `07d1782eb2251db55725b5692d3c32181e4d535a`. 재개 시 현재 변경·작업 충돌 여부를 다시 확인한다.

## 13시 재확인 및 추가 복구

사용자의 ‘확인해봐’ 요청 후 메모리 3154MiB를 확인하고 공통 API로 재개했다. 네 소스 커밋은 위와 동일하고 작업 트리는 모두 clean이었다.

1. `bae95334-8f8a-4443-860f-fd2012dbd156`: 메모리 검사는 통과했으나 로그인 서비스가 `lookup db ... server misbehaving`으로 종료했다. 실제 DB는 `none` 네트워크에 분리되어 있었다. 작업 복구가 끝난 뒤 공통 잠금 안에서 기존 DB를 정상 기동하고 `none`을 해제, `forest-development-edu-ai-network`에 `db` 별칭으로 연결했다. `pg_isready -h db` 통과, 기존 DB ID·데이터 볼륨 동일, 다시 정상 중지했다. `network-repair.log` passed=true.
2. `8827a5b5-c0fb-4a05-b336-a0c1840e4e84`: 재시작 후 DB/Auth/REST/gateway/Storage/imgproxy/Realtime 모두 실제 healthy 확인. Functions는 JSR 라이브러리 DNS 조회 실패로 종료했다. 실행기 제한시간 초과로 작업에는 DEV_CONTROL_TIMEOUT이 기록됐으며 원격 복구 절차가 끝날 때까지 기다렸다.
3. WSL 기본 DNS `172.22.80.1`에 직접 질의하면 timeout. Windows에 구성된 DNS `210.220.163.82`, `219.250.36.130`은 WSL에서 동일 질의에 정상 응답했다. `dns-probe.jsonl`: 두 서버 rcode=0, answers=2.
4. 개발 EduAI의 `D:/ForestDeploy/environments/profiles/development/edu_ai/stack/compose.override.yaml`에서 functions 서비스에만 검증한 두 DNS를 지정했다. 원본 백업은 `D:/ForestDeploy/environments/backups/20261025-edu-functions-dns/compose.override.yaml`. Functions 컨테이너만 같은 고정 이미지·기존 캐시 볼륨으로 재생성했으며 DB는 동일한 ID·볼륨을 유지했다. 전역 DNS·다른 프로젝트 설정은 변경하지 않았다.
5. `verify-edu-functions-dns.mjs`: 공통 잠금과 메모리 검사 후 Functions를 실제 시작, `main function started` 확인, 검증 후 정상 중지. `functions-dns-verification.json`: passed=true, databasePreserved=true, mainFunctionStarted=true. 캐시와 데이터 볼륨을 삭제하지 않았다.
6. 전체 시작 재시도 `9e6d5286-5973-40bc-9a8b-5deee9adfbe4`는 Windows 여유 메모리 감소로 DEV_MEMORY_INSUFFICIENT. 최종 재확인 2396MiB, DB stopped. `continue-edu-deploy.ps1`는 실패를 감지하고 종료했으며 웹 배포 요청은 발행하지 않았다. 대기 실행기나 검증 서비스를 남기지 않았다.

잠시 다른 개발 Vast Forest 복원 작업이 공통 잠금을 점유했으며, 해당 작업 종료 후에만 DNS 수정을 진행했다. 다른 작업의 잠금·프로세스를 해제하지 않았다.

### 추가 검증 및 남은 작업

- 실제 원격 네트워크 연결·DNS·함수 시작 검증 PASS. 원시 결과는 앞의 증거 루트에 보존했다.
- 운영 서버 재조회: 8/8 running (`production-servers-after-db-repairs.json`).
- 개별 DB 서비스 healthy와 Functions 시작은 확인했으나 전체 그룹의 최종 동시 기동, 실제 업무 사용자 로그인, 네 웹 최초 배포와 버튼 동작은 아직 NOT_VERIFIED.
- 현재 차단 조건은 개발 PC 여유 메모리다. 시작 중 변동을 감안해 3.5~4GiB 정도 확보 후 공통 API로 재개한다. 기존 메모리 보호를 우회하지 않았다.
- 이번 추가 작업은 원격 환경 설정 복구이며 제품 UI/실행기 코드 변경은 없다. 앞선 타입/린트/160개 회귀 검사 결과와 구분한다.
- 네트워크 조작은 Docker의 [connect](https://docs.docker.com/reference/cli/docker/network/connect/) / [disconnect](https://docs.docker.com/reference/cli/docker/network/disconnect/) 계약을 확인하고 실제 DB 식별자·별칭·연결로 검증했다.

## 16시 메모리 재확인과 캐시 회수

- 재개 시 Windows 여유 2279MiB, DB stopped, 작업 잠금 없음. 개발 profile/58300 대상 재확인.
- WSL Cached 2182752KiB, Buffers 167496KiB. `sync` 후 Linux의 일회성 clean cache 회수 및 free memory compaction 실행. 원시 결과 `cache-reclaim.log`: CLEAN_CACHE_RECLAIMED, `memory-compaction.log`: FREE_MEMORY_COMPACTED. 프로세스 종료·디스크 파일 삭제·영구 설정 변경은 하지 않았다.
- 캐시 회수 후 Cached 694592KiB, Windows 여유 2460MiB. Compaction 이후 2676MiB, 이후 관측 2889~2931MiB. [Linux 커널 문서](https://docs.kernel.org/admin-guide/sysctl/vm.html)와 [Microsoft WSL 메모리 회수 문서](https://devblogs.microsoft.com/commandline/memory-reclaim-in-the-windows-subsystem-for-linux-2/)를 확인한 일회성 진단이며 주기 작업으로 등록하지 않았다.
- 공통 실행기의 실제 시작 전 검사 `eef39176-86ca-4024-8314-042b668689f1`: FAILED / DEV_MEMORY_INSUFFICIENT. 배포 연계 스크립트는 실패를 감지해 종료, 웹 배포 요청 없음.
- 네 웹 커밋은 이전과 동일, 작업 트리 모두 clean 재확인.
- Chrome 26개 프로세스의 working set 합계 4273MiB, Code 20개 2321MiB. 공유 페이지가 포함되는 합계이며 독점 물리 메모리 수치가 아니다. 일반 Chrome과 자동화용 Chrome이 함께 있었고 소유 작업을 확정하지 못해 임의 종료하지 않았다. 사용자에게 직접 탭 정리 또는 저장 후 Chrome 종료 여부를 요청했다.
- 원시 결과: resume-check.log, resume-memory-detail.log, memory-after-cache.jsonl, memory-after-compaction.json, application-memory.jsonl 및 시작 작업 JSON. 메모리 기준 우회 없음. 전체 시작·첫 웹 배포·버튼 검증은 여전히 미완료.
