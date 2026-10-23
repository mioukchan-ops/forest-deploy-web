# 운영 배포 연결 기록

## 이번 변경

- 사용자 요청으로 운영 빌드의 8 GiB 여유 메모리 대기 조건을 제거했다. 한 번에 한 요청만 실행하며 다른 운영 서비스와 문제 생성 배치를 중지하지 않는다. 과거 `waiting_memory` 요청도 처리한다.
- `tools/build-worker.mjs`: 별도 실행기에서 커밋 고정 빌드, DB/소스 백업, Stage/Activate/Rollback을 처리한다. 실행 중 재시작된 요청은 실패와 중단 이유를 기록한다.
- `tools/operating-release.mjs`: 실제 운영 D: 백업의 경로·해시·크기·증명서·프로젝트·릴리스 일치를 검사한다. 기존 미사용 `deployment-backup.mjs`와 해당 테스트를 제거했다.
- `src/lib/admin-auth.ts`, `src/proxy.ts`, `src/app/api/auth/`, `src/app/login/`: 기존 Vast Forest 최고 관리자 로그인과 권한 확인을 재사용한다. 비밀번호를 복사하거나 별도 저장하지 않는다. 웹 세션은 암호화하고 AI는 서버의 별도 자격 증명을 사용한다.
- `src/app/deploy/`, `src/app/backups/`, `src/app/history/`: 비밀키 입력 제거, 배포 단계·요청 경로·오류·복구 요청 표시.
- `tools/install-operating-deploy.ps1`: 운영 웹과 독립 실행기 등록. 실제 설치 결과는 `C:/ForestDeploy/state/release-integration/install-result.json`, 8개 프로젝트 등록, 최초에는 작업을 비활성화한다.
- `docs/operating-release.patch`: 기존 운영 배포 도구에 운영 백업 검증 연결. 복구할 설정과 실행 중인 설정을 별도로 보존해 수동 복구 시 프로세스 식별 오류를 해결한다.

## 검사 결과

- `node --test test/*.test.mjs`: 36 tests, 36 pass, 0 fail.
- `tsc --noEmit`, `eslint src`: exit 0.
- 메모리 대기 요청이 다음 단계로 진행되고 중단 오류 기록을 유지하는 회귀 검사 2개 통과.
- 실제 여유 메모리 5.87 GiB에서 요청이 `building`으로 진행했다. 운영 PC 격리 소스의 정적 검사·36개 테스트·Next production build 성공.
- 실제 시험 웹의 Stage/Activate/수동 Rollback/건강 검사 실패 시 자동 복구 통과. 원래 운영 서비스는 이 시험에 사용하지 않았다.
- `Forest-Production-DatabaseBackup`: 동일 운영 로그인 계정으로 매일 03:00 KST 예약 등록. 다음 실행은 2026-10-24 03:00. 부팅 후 자동 로그인에 의존하며 로그아웃 중 실행을 보장하지 않는다.
- Git UNC 소유권 검사가 첫 요청을 차단해 이 프로젝트의 검증된 공유 및 `.git` 경로만 신뢰 목록에 추가했다. 두 번째 요청은 빌드 후 기존 패키지 정책이 백업 화면 경로를 백업 데이터로 오인해 차단했다. `docs/runtime-policy.patch`에서 Next 실행 결과에 한정해 수정했고 실제 파일 2,174개 및 차단 사례 8개 검사를 통과했다. 실패 기록은 보존했다.
- 실제 Chrome 로그인 화면 5개 화면 크기에서 가로 넘침·실행 오류 없음. 비로그인 API, 위조 세션, 다른 출처 요청 차단 및 AI 인증 조회 성공.
- 증거: `C:/ForestDeploy/staging/release-integration/`의 검사 로그와 JSON. 운영 배포 및 최고 관리자 실제 로그인 검증 결과는 추가 확인 후 기록한다.

## 현재 상태 구분

관리자 계정의 실제 로그인 성공, 운영 빌드·배포, 공개 도메인 연결, 새벽 3시 백업 예약의 최종 실행 검증은 아직 이 문서에서 완료로 표시하지 않는다. 이전 문서의 8 GiB 제한은 이 사용자 변경 요청으로 해제됐다.
