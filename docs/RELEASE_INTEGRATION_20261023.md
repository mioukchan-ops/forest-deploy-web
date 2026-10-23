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

## 최종 운영 확인

- VERIFIED PASS: 메모리 대기 제한 해제, 실제 8 GiB 미만에서 빌드 및 운영 배포 성공. 요청 `f1ca1afe-490c-4b54-b055-b2d258c6d80a`, 코드 커밋 `f277397591fc232eb41cf759cbb157fd651c07d2`, 릴리스 `20261023-213304`, 상태 `deployed`, 요청 경로 `ai`.
- 운영 실행 경로: `D:/ForestFiles/ForestServer/releases/20261023-213304/projects/forest-deploy-web`. 작업본은 `D:/ForestFiles/ForestDeploy/source`이다.
- VERIFIED PASS: `https://deploy.vast-forest.com/login` HTTP 200, 비로그인 보호 API 401, 처음 접속 시 로그인으로 307 이동, 실제 Chrome 로그인 화면 표시. 운영 로컬에서도 위조 세션 401, 다른 출처 403, 과대 로그인 본문 413, 인증된 AI 프로젝트/Git/요청 조회 200 확인.
- VERIFIED PASS: 운영 웹 로그인 화면 PC·태블릿·휴대폰 가로/세로 5개 크기, 가로 넘침·브라우저 실행 오류 없음. 기존 운영 웹 7개 HTTP 200 유지.
- USER CONFIRMED: 사용자가 기존 관리자 계정 로그인 성공을 확인했다. 관리자 암호를 채팅/파일/저장소로 수집하지 않았다.
- VERIFIED PASS: 새벽 03:00 예약과 같은 Windows 작업을 수동 기동해 `vastForest → vastForest-erp → dongMng-web → edu-ai` 순차 백업 완료, `trigger=scheduled`, Windows `LastTaskResult=0`. 각 프로젝트의 시작은 앞 프로젝트 종료 뒤이며 파일 크기·SHA·백업 목록 검사를 통과했다.
- VERIFIED PASS: 최초 배포 웹 실행 파일 19,270,680바이트를 D: 소스 백업에 보관하고 증빙을 다시 검증해 백업 화면용 상태를 기록했다. 자체 DB는 없다.
- 운영 웹/실행기/도메인 연결에 로그인 후 자동 시작 예약이 등록됐다. 시험용 4631 웹은 종료했다.
- 증거: `operating-runtime-result.json`, `public-runtime-result.json`, `scheduled-backup-runtime-result.json`, `stage-runtime-result.json`, `administrator-login-confirmation.json`, `bootstrap-backup-verification.json` 및 동일 폴더의 원시 로그.

## 확인 범위

- NOT VERIFIED: 새 설정 이후 실제 재부팅, 공개 도메인의 관리자 세션으로 배포 버튼을 누르는 전체 흐름, DB 백업의 실제 데이터 복원. 부팅 예약은 운영 계정 자동 로그인에 의존한다.
- 개발 PC 대상 실행 설정은 기존처럼 미등록이다. 운영 대상으로 등록된 8개 웹과 구분하며 개발 배포 완료로 표시하지 않는다.
- 문제 생성 배치의 기존 PDF 문제 경계 오류는 이 배포 연결 작업에서 수정하거나 강제로 재실행하지 않았다. 상태와 원인은 조회한다.
- 이전 문서의 8 GiB 대기 제한은 최신 사용자 요청으로 해제됐다.
