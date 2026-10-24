# 파일 관리와 소스 백업 조회

- `/files` 메뉴는 개발·운영 소스 백업을 분리해서 조회한다. 프로젝트 카드 5개씩 표시하며 각 카드에서 보관 기록을 펼칠 수 있다. 화면은 `src/app/files/page.tsx`, `src/styles/files.css`, 공통 환경 전환과 페이지 이동을 재사용한다.
- 운영 목록은 `src/lib/file-backup-list.ts`가 등록 프로젝트만 대상으로 `D:/운영 백업/<projectId>/소스/YYYY-MM-DD/`의 도구 영수증과 아카이브 존재·크기를 읽는다. API는 버전·날짜·크기·영수증의 SHA-256만 반환하며 실제 경로나 파일 내용은 반환하지 않는다. 목록 조회 때 전체 아카이브 해시를 다시 계산하지 않으므로 표시된 SHA는 **백업 생성 당시 검증 기록**이다.
- 개발 목록은 고정 SSH 대상의 receiver `source-backups` 명령 하나로 읽는다. 개발 PC가 응답하지 않거나 계약이 다르면 `unavailable`로 표시한다. `archiveKind`가 `original-source`면 등록된 개발 원본 소스 수동 백업, `deployed-runtime`이면 이전 배포 파일 백업이다. 과거 기록의 필드 누락은 배포 파일 백업으로 읽는다. 실패 기록은 수동 백업 작업 또는 배포 작업에서 확인한다.
- `/backups`는 DB 백업과 정기 일정만 보여 준다. 프로젝트명 검색 입력은 작은 고정 목록에서 필요하지 않아 제거했고, 수동 상태 조회와 일정 편집은 유지했다.
- `/api/files?target=dev|prod`는 기존 관리자 인증을 요구하며 임의 프로젝트·파일 경로나 명령은 받지 않는다. `/database-transfer` 메뉴는 DB 관리 하위 링크이며 이 문서의 소스 백업 목록과 별개의 기능이다.

검증: `node --test test/file-backup-list.test.mjs test/backup-status.test.mjs` 3/3 통과, `tsc --noEmit` 통과. 실제 개발 receiver 신규 명령과 화면 브라우저 검증은 설치·통합 뒤 별도로 확인한다.
