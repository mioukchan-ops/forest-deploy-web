# 개발 배포 한 번 클릭으로 자동 커밋

## 요구와 완료 기준

개발 PC에서 파일을 저장한 후 배포 웹의 해당 프로젝트 `개발 배포` 버튼 한 번으로 자동 커밋, 운영 PC 빌드, 개발 서버 배포·재시작을 진행한다. 수동 파일 선택/커밋 메시지/SHA 입력을 요구하지 않는다. 기존 운영 배포 검토와 백업 선택은 유지한다.

## 구현 위치와 처리

- `src/app/deploy/page.tsx`: 개발 버튼/재시도는 공통 `/api/deploy/run`에 `autoCommit:true`와 백업 선택을 전달한다. 페이지 링크를 여는 것만으로 실행하지 않는다. 활성 프로젝트 중복 클릭을 차단한다.
- `src/lib/deploy-runner.ts`, `src/app/api/deploy/run/route.ts`: 자동 커밋은 개발 대상에만 허용하고 외부 SHA와 동시 지정하지 못하게 한다. 요청은 Git 처리 없이 즉시 큐에 저장한다. 자동 작업과 같은 프로젝트의 다른 활성 배포를 함께 접수하지 않는다. 요청 출처는 인증 프록시가 결정한다.
- `tools/build-worker.mjs`: 승인된 대상과 기존 공통 실행 잠금을 확인한 후 `committing` 상태를 저장한다. 자동 커밋 결과 SHA를 큐에 저장하고 기존 exact-SHA checkout/build/개발 수신기 경로로 이어진다. 커밋 오류 또는 재시작으로 중단되면 마지막 단계와 한글 이유를 남긴다.
- `src/lib/git-changes.ts`: 기존 선택 커밋을 공통 임시 인덱스 처리로 재사용한다. 자동 커밋은 등록된 해당 저장소의 현재 작업 파일을 대상으로 하며 staged/unstaged/신규/삭제/이름 변경을 포함한다. Git ignore 및 비밀 파일명 제외, 실제 index 잠금, HEAD/브랜치/내용 snapshot 확인, 범위를 제한한 명시적 파일 목록을 사용한다. 다른 저장소를 커밋하지 않는다. 비밀 경로 staging은 보존한다. Git 충돌·링크·하위 저장소·비밀 경계를 넘는 rename은 중단한다. 변경이 없으면 빈 커밋을 만들지 않는다.
- `src/lib/deploy-progress.ts`, `src/components/card-job-progress.tsx`: 자동 커밋 5%, 빌드 10%, 검증된 완료 100%. 기존 예상 시간 계산을 유지한다.
- `tools/deployctl.mjs`: AI도 `run <project> dev auto --source-backup=on|off --db-backup=off`로 같은 큐/실행기를 사용한다.

자동 커밋 대상은 큐 작업이 실행될 때의 저장된 파일이다. 커밋 중 파일이나 staging이 바뀌면 중단한다. Git 원격 push는 하지 않는다. 개발 PC의 공유 Git 저장소에서 확정한 SHA를 운영 PC가 직접 가져온다.

## 검증

원시 증거: `C:/ForestDeploy/staging/auto-commit-deploy/`, Git 추가 검사: `C:/ForestDeploy/staging/auto-commit-git/`.

- `node --test test/*.test.mjs`: 173 PASS / 0 FAIL (`regression.log`). API 입력, 동시 요청 5건 중 1건만 접수, 실패 재시도, 중단 단계, 기존 배포/백업/서버 처리 회귀 포함.
- 실제 Git 15개 검사: 100개 초과 새 파일, staged/unstaged, rename/delete, 비밀 경로 staging 보존, clean/no-op, 잠금, 충돌, 링크, 하위 저장소, 브랜치 및 staged-only 변경 감지.
- `tsc --noEmit`, `eslint src`, `next build --webpack`: exit 0. 최종 운영 빌드에서도 다시 검사한다.
- 실제 빌드 런타임 브라우저 → 실제 인증 프록시/API → 격리된 큐 → 실제 작업자의 커밋 단계 → 확정 SHA clone/checkout PASS (`runtime/integration-results.json`). 인증 제공자는 합성 관리자이며 업무 저장소/DB를 변경하지 않았다. 실제 개발 서버 활성화는 이 격리 시험에 포함하지 않는다.
- 실제 브라우저의 개발 원클릭, 5→10→100%, 예상 시간, 실패 이유/재시도, 중복 요청 오류, 운영 선택 커밋 회귀 PASS (`ui/results.json`). 단계 응답은 합성 데이터이다.
- PC/태블릿/휴대폰 가로·세로 포함 6개 브라우저 크기, 넘침/겹침/오류 0. Browser plugin이 없어 설치된 Playwright/Chrome을 사용했다. 물리 기기 검증은 아니다.

## 운영 반영

- **VERIFIED PASS**: 코드 `c033f26d8c7e6efc785959acf12f910a103e7ac2`, 요청 `f9ffd433-f7a3-4328-b700-3fde289054c2`, 릴리스 `20261026-035707`.
- 2026-10-26 03:58:00 KST `deployed / 100%`. 소스 백업 검증, `RELEASE_READY`, `RELEASE_ACTIVE` 확인. 실행 시간 약 7분 29초.
- 운영용 고정 커밋 빌드: **176 PASS / 0 FAIL**, 타입/린트/Next 빌드 성공. canonical 저장소의 기존 추가 검사 3개도 보존했다. `production-build.log`, `production-release.log`에 원시 명령 결과를 보존했다.
- `production/results.json`: 로컬/공개 로그인 HTTP 200, 비로그인 상태/자동 배포 요청 401, 잘못된 자동 커밋 입력 400, 활성 런타임과 공개 JS 해시 일치, 실제 3개 프로젝트 Git 읽기 및 6개 환경 준비 검사 PASS. 업무 소스/DB 쓰기 0건.
- `live-ui/results.json`: 실제 설치된 standalone 릴리스에서도 개발 한 번 클릭/진행률/실패/재시도/운영 수동 커밋 회귀와 6개 크기 PASS. 합성 관리자/단계 응답임을 구분한다. 브라우저 및 자신이 만든 4632 검증 프로세스 종료 확인.
- 실행기 설치 첫 import 검사에서 새 Git 모듈의 `runtime-path.ts` 의존 파일 누락을 발견했다. 파일을 함께 설치한 뒤 import PASS, 5개 설치 파일 해시 일치, `Forest-DeployWorker` Running을 확인하고 운영 요청을 시작했다. 기존 실행기 파일 백업과 수정 전 실패 로그도 `install/`, `install.log`에 보존했다.
- 설치 실행기와 검사 사용자는 모두 `DESKTOP-R8QJCL9/user`이다. 실제 개발 PC Git 저장소에 이번 배포 프로그램의 명시적 변경 파일 커밋도 성공했다.
- `cli-results.json`: 설치된 AI CLI의 `dev auto` 요청 계약, 운영 auto 금지, 기존 SHA 방식 유지 PASS.

## 완료와 검증 범위

- IMPLEMENTED / VERIFIED PASS: 요청한 개발 자동 커밋 큐·실행기·화면, 테스트, 운영 웹/실행기 반영. 필수 남은 작업 없음.
- NOT VERIFIED: 개인 관리자 계정으로 로그인한 수동 사용자 검사, 실제 업무 프로젝트의 자동 커밋부터 개발 서버 활성화까지 추가 배포. 이번 작업은 시험 저장소에서 실제 커밋·API·확정 SHA checkout을 검증했고, 기존 개발 수신기 실행 경로는 회귀 검사했다. 업무 프로젝트에 시험용 소스 변경/커밋/DB 쓰기는 만들지 않았다.
- 최종 문서 보완은 운영 배포 후 문서만 기록하며, 실행 코드는 위 코드 커밋이다.
