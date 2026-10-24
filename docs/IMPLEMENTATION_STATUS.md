# 구현·검증 기록

2026-10-23, 한국 시간 기준.

최신 운영 배포·메모리 제한 해제·로그인·도메인·03:00 예약 실행 결과는 `RELEASE_INTEGRATION_20261023.md`를 기준으로 한다. 아래 검증 항목은 각 작업 당시의 이력이다.

## 확정된 운영 방식

- 개발 PC는 소스 개발, 운영 PC는 격리 폴더에서 빌드한다.
- 문제 생성 배치를 중단하지 않는다. 사용자 요청에 따라 빌드의 여유 메모리 제한을 해제하고 요청을 순차 실행한다.
- 웹·AI 요청은 동일 API를 사용한다. 요청 경로, 버전, 시작/종료, 실패 이유, 재시도 원본을 기록한다.
- 변경 목록을 조회한 후 선택 파일만 Git에 커밋한다. 기존 스테이징과 비밀 파일은 보호한다.
- 운영 DB만 프로젝트별로 순차 백업한다. 정기 백업의 기본값은 매일 03:00 KST이며 화면에서 시간·주기를 변경한다. 배포 직전 백업은 관리자가 선택한 DB·소스 항목만 실행한다. 상세 검증은 `BACKUP_CONTROLS_DEVELOPMENT_DEPLOY.md`를 참조한다.
- 운영 PC `D:/운영 백업/<프로젝트>/DB/YYYY-MM-DD`, `소스/YYYY-MM-DD`에 저장한다. 사용자 요청으로 개발 PC 저장소에서 이전했다. 새 백업 검증 성공 후 오늘을 포함한 최근 7일 이전의 이 도구가 만든 백업만 정리한다.

## 실제 반영 위치

- `src/app/deploy/page.tsx`, `src/styles/deploy.css`: Git 검토·커밋, 빌드 요청, 이유 및 재요청 화면. 기존 사전계획 전용 UI와 미사용 스타일 제거.
- `src/lib/git-changes.ts`, `src/app/api/git/`: 선택 커밋과 검토 상태 검증.
- `src/lib/deploy-runner.ts`, `tools/build-worker.mjs`: 영속 요청 목록, 순차 처리, 버전 고정 빌드.
- `src/app/backups/`, `src/lib/backup-status.ts`: 운영 웹별 소스와 공유 DB 백업 상태.
- `tools/database-backup.mjs`, `tools/file-backup.mjs`, `tools/operating-release.mjs`: 백업 생성·검증·보관 및 배포 전 백업 조건.

## 검증 근거

운영 PC 로컬 복사본 `C:/ForestDeployWork`에서 수행했다. 공유 폴더의 불완전한 node_modules로 검증하지 않았다.

- `npm run typecheck`: exit 0.
- `npm run lint`: exit 0.
- `node --test test/*.test.mjs`: tests 31, pass 31, fail 0. WSL 운영 DB 어댑터와 동시 실행 차단을 포함한다.
- `npm run build`: exit 0, Next.js webpack production build 성공.
- Edge 실제 브라우저: 임시 Git 저장소에서 선택 파일 커밋, 웹 요청 접수, 실행 설정 누락 사유 및 종료 시각 표시 PASS. 인증 없는 상태 API 401. 390px 화면 가로 넘침 false, pageerror 없음.
- 운영 PC D: 실제 폴더 10개와 각 DB/소스 하위 폴더 생성. 개발 PC의 기존 11파일 322,826,963바이트를 복사하고 SHA-256 전체 일치 확인. 이전 증거는 `C:/ForestDeploy/state/backup-location-migration.json`.
- 실제 운영 DB 4개 순차 백업 성공: vastForest 3,123,160B, vastForest-erp 3,042,070B, dongMng-web 1,621,463B, edu-ai 204,603,893B. 압축 백업 목록·파일 크기·SHA 검증. 실제 복원 시험은 하지 않았다.
- 실제 dongMng-web 운영 소스 109,715,541B를 새 D: 경로에 백업 성공(20261023-175938). archive/receipt/해시 일치. 실행 증거는 `C:/ForestDeploy/state/source-local-backup-verification.json`.
- 운영 D: 전환 후 DB 4개 새 순차 백업·운영 프로필 identity·TOC·SHA 재검증 PASS. 원시 결과는 `C:/ForestDeploy/state/db-local-backup-verification.json`. 이전 정상 파일 10개는 개발 PC에서 제거했으며 `backup-location-cleanup.json`에 기록했다.
- 최종 영향 범위 회귀 `node --test test/database-backup.test.mjs test/file-backup.test.mjs test/deployment-backup.test.mjs test/backup-status.test.mjs`: tests 23, pass 23, fail 0, exit 0. 로그 `C:/ForestDeploy/state/backup-local-regression.log`.
- 새 UI Edge 실제 실행 PASS: DB 성공 4개, 소스 operating-local/localVerified 확인, 8개 프로젝트 카드, 무인증 401. PC·태블릿·휴대폰 가로/세로 1440×900/820×1180/1180×820/390×844/844×390 가로 넘침 없음. 첫 시도는 실제 DB 백업 진행 중이어서 성공 건수 3으로 실패했고, 백업 완료 후 동일 검사를 다시 실행하여 4개 성공 확인했다. 127.0.0.1:4631의 임시 Next 개발 서버를 사용하고 종료했다. 새 경로 변경 후 배포용 전체 빌드는 재실행하지 않았다.
- 기존 문제 생성 배치 상태는 `BLOCKED`, `PDF_QUESTION_BOUNDARY_AMBIGUOUS`. 이 작업에서 배치를 중단하지 않았다. 대시보드에 원인 설명을 추가했다.

## 초기 검사 당시 미완료 연결 (최신 상태는 위 기록 참조)

운영 Stage/Activate 연결, 관리자 접근 보호와 도메인 공개, 실제 복원 검증은 완료되지 않았다. 기존 Stage의 개발 백업 경로 계약은 새 운영 D: 경로와 일치하지 않아 차단한다. 빌드 성공을 운영 배포 성공으로 표시하지 않는다. 매일 03:00 KST 예약 등록은 Windows AccessDenied (0x80070005)로 실패해 미등록이다. 준비된 `C:/ForestDeploy/tools/install-database-backup-task.ps1`을 관리자 PowerShell에서 실행하고 예약 계정으로 WSL 실행을 검증해야 한다.

개발 PC 진단 파일 `//192.168.0.2/ForestOperatingBackups/vastForest/DB/forest-schema-test.dump` 삭제는 자동 명령 검토에서 `blocked by policy`로 거부됐다. 우회 삭제하지 않았으며 자동 보관 정리 대상에도 포함하지 않았다. 운영 D:로 검증 복사한 사본도 보존했다.
