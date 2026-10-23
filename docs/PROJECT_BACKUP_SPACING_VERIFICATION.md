# 프로젝트 카드 정렬·백업 버튼 간격 검증

## 범위 — 2026-10-24

1. 프로젝트 `dong_mng`, `edu-ai`를 포함한 모든 프로젝트 카드: 항목명 좌측, 데이터 우측, 본문은 공통 카드 여백을 제외한 전체 폭.
2. 운영 백업 상태 조회 버튼과 목록 사이 공통 간격 16px.

실제 코드 변경은 `src/styles/projects.css`, `src/styles/backups.css` 두 파일이다. 원본 공통 CSS, 동관리 소스, DB, 인증, 배치 코드는 변경하지 않았다.

## 원인 및 수정

원본 `.dong-card-grid .erp-card`는 flex column이지만 배포 프로젝트 카드에 옛 `align-items:center`가 남아 짧은 본문만 가운데로 축소됐다. 충돌한 grid/가운데 정렬과 무효 미디어 규칙을 제거하고 프로젝트 dd를 right로 맞췄다. 백업 폼에는 `margin-bottom:var(--content-block-gap)`을 적용했다.

## 개발 검증

- `node node_modules/typescript/bin/tsc --noEmit`: exit 0.
- `node node_modules/eslint/bin/eslint.js src`: exit 0.
- Chrome Playwright `verify-two-fixes.mjs`: **PASS**, viewports 5, projectCards 10, backupGap `[16,16,16,16,16]`.
- PC 1440×900, 태블릿 820×1180/1180×820, 휴대폰 390×844/844×390에서 모든 프로젝트 카드 본문 좌우 16px, 항목명 왼쪽/데이터 오른쪽 끝점 오차 1px 이하, 데이터 text-align right, 겹침·가로 넘침 없음. 두 신고 프로젝트가 실제 목록에 존재하는지도 검사했다.
- 실제 상태 조회 버튼을 눌러 백업 목록을 불러온 뒤 버튼/목록 간격과 우측 끝점 정렬을 검사했다. 실제 배포/백업/배치 변경 요청은 하지 않았다.
- PC 스크린샷을 직접 확인했다. 검증용 4631 프로세스는 종료했다.

원시 증거: `C:/ForestDeploy/staging/project-backup-spacing/{types.log,lint.log,browser.log,results.json}` 및 PNG. 검사 스크립트: `C:/ForestDeploy/verification/dong-template/verify-two-fixes.mjs`.

인증 화면은 격리된 시험 제공자 세션을 사용했다. 실제 관리자 자격증명·물리 기기는 NOT_VERIFIED. Browser plugin이 없어 Chrome Playwright로 화면 크기를 재현했다.

## 운영 검증

- **IMPLEMENTED / VERIFIED PASS.** 커밋 `558cae8d932eb996019b8b49a33a9d2c39204c25`, 작업 `1c93922c-4531-4d4f-8d3a-0e800ecc1a7e`, 릴리스 `20261024-013934`. 요청 주체 `ai`, 상태 `deployed`, 완료 시각 2026-10-24 01:40:23 KST.
- 실행기의 타입/린트/회귀 테스트 37개 PASS, 빌드 성공. 배포 전 소스 백업 `verified`, 운영 D 드라이브 검증 `localVerified: true`.
- 배포한 동일 실행 파일을 별도 4632에서 실행하고 `verify-two-fixes.mjs`를 재실행: exit 0, `passed:true`, `viewports:5`, `projectCards:10`, `backupGap:[16,16,16,16,16]`. PC 프로젝트/휴대폰 백업 스크린샷 직접 확인.
- `verify-production.ps1`: exit 0. 공개 도메인·내부 주소 접근 보호와 로고, 기존 운영 웹 7개, 공개 로그인 5개 화면 크기 PASS. 웹/실행기/터널 예약 작업 `Running`.
- 검증용 4632 프로세스는 종료했다. 원시 결과는 `C:/ForestDeploy/staging/project-backup-spacing/production/`의 `results.json`, `production-results.json`, `deploy-job.json`, `build.log`, `scheduled-tasks.json`, CLI 로그와 PNG.
- 이번 두 UI 수정의 남은 작업 없음. 물리 기기·실제 관리자 자격증명 검증은 위 범위대로 NOT_VERIFIED이며, 화면 검증은 Chrome 화면 크기/터치 재현과 격리 시험 세션으로 수행했다.
