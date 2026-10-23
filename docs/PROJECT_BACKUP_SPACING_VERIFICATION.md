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

운영 배포 완료 후 실제 작업 ID·릴리스·실행 파일 검증 결과를 기록한다.
