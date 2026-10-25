# 데이터 이관 조회 개선 — 2026-10-26

## 적용 위치

- `src/app/api/database-transfer/route.ts`: 5초 상태 조회에서 백업 파일 전체 검색을 제거한다. 프로젝트/작업/실행기 상태만 반환한다.
- `src/app/api/database-transfer/backups/route.ts`: 관리자 인증과 고정 프로젝트 허용 목록 검사 후 선택한 프로젝트의 백업 목록만 반환한다.
- `src/app/database-transfer/page.tsx`: 백업 선택창을 열거나 `목록 새로고침`을 누를 때만 백업 목록을 읽는다. 공통 조회 저장소의 중복 요청 합치기/시간 제한을 재사용한다. 다른 프로젝트 선택 후 도착한 이전 응답은 버린다. 조회 실패와 실제 빈 목록을 구분한다.
- `src/styles/database-transfer.css`: 이관 이력이 없는 카드에는 가운데 정렬한 `이관 기록이 없습니다.`를 표시한다. 기존 카드 헤더/푸터와 디자인 토큰은 유지한다.

## 전체 이관 상태

전체 이관은 여전히 비활성이다. 기존 실행기는 대상에만 있는 객체를 거부하며 `pg_restore --clean`만으로는 전체 교체와 실패 후 원상 복구를 보장할 수 없다.

보호 백업 이후 단일 트랜잭션으로 대상 DB의 백업 대상 객체를 교체하는 코드 추가를 시도했으나, EduAI `PreToolUse` 자동 검사가 거부했다. 원시 사유: `Destructive command blocked by EduAI Codex hook. Request explicit approval and use a scoped, reversible operation.` 해당 패치는 적용되지 않았다. 검사를 우회하지 않았으며 실행기/지원 플래그/업무 DB는 변경하지 않았다.

개발 환경 읽기 확인에서 호스트 `DESKTOP-67ORG8L`, `FOREST_ENVIRONMENT=development`, Compose `forest-development-vastforest-erp`, 컨테이너 레이블 `development/vastForest_ERP`의 일치를 확인했다. 확인 시점 DB health는 `unhealthy`였으며 이를 수정하거나 업무 DB에 연결/복원하지 않았다. 별도 시험 DB/컨테이너도 만들지 않았다.

## 검증

- 변경 화면/라우트 ESLint: PASS.
- TypeScript `tsc --noEmit`: PASS.
- 기존 데이터 이관/개발 실행기 회귀: 16 PASS, 0 FAIL.
- 실제 통합 빌드 브라우저: PASS. 합성 관리자 로그인과 실제 읽기 전용 API를 사용했다. 첫 조회와 5초 폴링에서 백업 목록 호출 0회, 선택창 열기 1회, 추가 5초 폴링에서도 1회 유지, 명시적 목록 새로고침 후 2회를 확인했다.
- 백업 목록 HTTP 503 합성 응답: 빈 목록으로 표시하지 않고 오류와 다시 조회할 버튼을 제공했다. 페이지 JavaScript 오류 0, 업무 변경 요청 0.
- PC 1440×1000 및 브라우저 크기 390×844, 844×390, 820×1180, 1180×820, 320×740: 문서 가로 넘침 없음. 화면과 모달을 직접 확인했다. 물리 기기 터치 검증은 수행하지 않았다.
- 실제 새 GET 라우트: 익명 요청 401, 없는 프로젝트/경로 탐색/프로젝트 누락 404. 상태 응답에는 백업 목록이 없고 전체 이관 지원은 비활성임을 확인했다.
- API 검증 스크립트 초기 두 실행은 검사 도구의 종료 처리와 `Response.status` 접근 오타로 실패했다. 도구를 수정한 최종 실행은 exit 0 / PASS이다. 이 실패 때문에 제품 소스를 변경하지 않았다.
- 전체 이관: NOT IMPLEMENTED / NOT VERIFIED. 업무 DB 복원 실행 없음.

원시 결과: `C:/ForestDeploy/staging/product-improvements-20261026/transfer/`의 `regression-initial.log`, `static-results.json`, `full-transfer-blocked.json`, `browser.log`, `ui-results.json`, `api-final.log`, `api-results.json` 및 화면 PNG.
