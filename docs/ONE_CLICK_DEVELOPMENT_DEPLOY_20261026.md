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

실행기와 웹의 운영 반영 및 활성 릴리스 검증 결과는 아래에 추가 기록한다.
