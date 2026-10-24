# 2026-10-24 카드 디자인 통일 및 백업 화면 최종 검증

## 변경 결과

- Forest/Dong 공통 카드의 헤더, 제목 아이콘, 글자 토큰, 본문 정렬, 우측 푸터 버튼을 적용했다. 항목명 왼쪽/값 오른쪽 규칙은 `src/styles/shell.css`에서 공유한다.
- 배포 요청과 DB 백업은 PC 3열, 태블릿 2열, 휴대폰 1열이다. 데이터 이관은 프로젝트별 카드 및 데이터 이관/선택 데이터 이관 버튼을 제공한다.
- 값이 없는 경우 장식용 대시를 제거하고 실제 숫자 0과 오류 안내를 보존했다. DB 백업의 SHA 검증값은 화면에서만 숨기고 내부 검사·메타데이터는 유지했다.
- 대시보드 배포 기록 보기는 공통 버튼이며 페이지 이동은 가운데 정렬이다. 개발 서버의 확인 필요 5개는 Vast 및 Edu 웹 4개의 최초 배포 미완료를 뜻한다. 해당 서비스는 임의로 배포·시작하지 않았다.
- 개발 원본 소스 백업은 최초 배포 없이 가능하다. 실제 Vast 원본 479,829,539 bytes 백업과 해시 검증은 기존 원시 기록에 보존했다.

## 코드 및 검증 근거

- 구현 커밋: `1669dcb49687a109d3a9920c47a57f3565aa3a55`. 앞선 원본 백업 구현 커밋 `234159e2ce7f33c9ff1719c49487a7179f6d6da5`도 함께 포함한다.
- 변경 목록·SHA: `C:/ForestDeploy/staging/manual-backups/unified-source-manifest.json`; 실제 diff: `unified-commit.patch`; 커밋 결과: `unified-commit.log`.
- `node --test test/*.test.mjs`: 146 tests / 146 pass / 0 fail. 원시 `unified-final-tests.log`.
- `node node_modules/typescript/bin/tsc --noEmit`: exit 0. 원시 `unified-final-typecheck.log`.
- `node node_modules/eslint/bin/eslint.js src`: exit 0. 원시 `unified-final-lint.log`.
- 운영 빌드도 같은 회귀 146/146 통과. 원시 `D:/ForestFiles/ForestDeploy/builds/0a29ec19-3d51-41b3-af85-d018bc4cc831/build.log`.
- 브라우저 플러그인이 없어 실제 Chrome/Playwright를 사용했다. 합성 관리자 세션과 모의 업무 응답에 대한 브라우저 크기 에뮬레이션이며 물리 휴대폰 시험과 구분한다.
- 소스 UI: `C:/ForestDeploy/staging/backup-three-columns/results.json` 8개 화면/밝기 조합, `manual-backups/transfer-project-cards-aligned/results.json` 4개 화면 크기와 2개 모의 POST, `empty-values-ui/results.json`, `manual-backup-ui/results.json` PASS. 실제 백업/이관 POST 0건.
- 실제 백업 근거: `manual-backups/live/results.json`(ERP 운영 소스/개발 배포 파일/운영 DB), `manual-backups/original-source-live-local/results.json` 및 `original-source-remote-proof.json`(Vast 개발 원본). 이관/복원 실행 시험이 아니다.

## 운영 적용

- 요청 작업 `0a29ec19-3d51-41b3-af85-d018bc4cc831`, AI 요청, 배포 전 소스 백업 선택/DB 백업 미선택.
- 운영 릴리스 `20261024-213812`로 전환 완료. `deployed/100%`, 시작 2026-10-24 21:32:20 KST, 완료 21:39:10 KST.
- 운영 인증/API/공개 파일/서비스 검사: VERIFIED PASS, 63 checks, exit 0. `C:/ForestDeploy/staging/manual-backups/unified-production-final/service-controls-results.json`; 원시 `unified-production-final-verification.log`. 결과 SHA256 `CC13C46B80D74A7F00C8BC699AC32A29BFABA5853418F90CF5869E6B5FD8D23F`.
- 실제 운영 웹 8/8 실행, 운영 DB 4/4 실행. 개발 ERP 실행, 동관리 중지, 나머지 개발 웹 5개 최초 배포 필요 상태다. 기존 운영 소스 보호 백업의 실제 파일 해시도 일치한다.
- 최종 배포 산출물을 별도 4632 검증 서버에서 실행했다. 공개 도메인 origin과 격리 서버 프록시로 실제 운영 HTTPS 쿠키 조건을 유지하고 합성 관리자/업무 응답으로 UI를 검사했다. 공개 사이트의 정적 파일 SHA는 위 운영 검사에서 배포본과 일치했다.
- 컴파일 화면 원시 폴더: `C:/ForestDeploy/staging/unified-cards/compiled-20261024-213812/`. `transfer-cards-proxy/results.json`, `deploy-cards-current/results.json`, `dashboard-services/results.json`, `dashboard-cards/results.json`, `backup-three-columns/results.json`, `empty-values/results.json` 모두 passed true.
- 이관 카드4개/대상별 모의 요청2개, 배포3/2/1/2열, DB백업 밝기모드 8조합과 제목·헤더·버튼 실측, 대시보드 12화면·5개페이징·터치·키보드·환경별바로가기·새로고침 유지, 빈값/0/오류 구분을 확인했다. 실제 업무 변경 POST는 0건이다.
- 첫 compiled 검사는 localhost origin에서 로그인 후 공개 도메인 이동을 기다리다 실패했고, 기존 배포 검사 스크립트가 제거된 이관 select를 찾다가 실패했다. 각 원시 실패 `transfer-cards/results.json`, `deploy-cards/results.json`은 보존했다. 프록시/현행 카드 selector로 수정한 재검증이 위 PASS 결과다. 제품 소스를 추가 변경하지 않았다.


- 수동 원본 백업 UI 최종 회귀 `manual-original/results.json` PASS: 모의 버튼 요청 3건, 실제 백업 요청 0건. 실제 아카이브 생성/해시 증거는 앞선 실백업 검사와 구분한다.
- 7개 최종 UI 검사 결과의 SHA 목록은 `C:/ForestDeploy/staging/manual-backups/unified-compiled-evidence.json`에 보관한다. 사용한 검증 서버 4631/4632만 종료했다.
- 이번 UI/원본 백업 요청 범위: IMPLEMENTED + VERIFIED PASS. 남은 작업 없음. 물리 휴대폰 및 실제 업무 DB 이관 실행은 이번 UI 검증 범위가 아니며 수행했다고 주장하지 않는다.
