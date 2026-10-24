# 운영 DB 백업의 개발 DB 이관 화면

- 화면: `src/app/database-transfer/page.tsx`, 스타일: `src/styles/database-transfer.css`. 공통 진행률 `src/components/card-job-progress.tsx`에는 백업 파일 전송·개발 DB 보호·복원 단계의 한글 표시를 추가했다.
- 프로젝트를 선택해 새 운영 DB 백업을 만든 뒤 이관하거나, 서버 백업 날짜 폴더에서 기존 `.dump`를 고른다. 로컬 파일 업로드는 제공하지 않는다.
- 확인 창에서 이관 범위는 `data`(개발 DB의 테이블 구조·함수 보존, 데이터 교체)이다. 백업 목록에는 데이터만/전체 종류를 표시한다. 전체 백업 파일을 선택해도 현재는 데이터만 이관할 수 있다. `full`(구조·함수·데이터 교체)은 실제 실행 계약이 준비되지 않아 화면에서 비활성화하고 이유를 안내한다. 서버도 `TRANSFER_FULL_REPLACEMENT_UNAVAILABLE`로 거부한다. 프로젝트 ID를 정확히 입력해야 POST 버튼이 활성화된다.
- `GET /api/database-transfer?projectId=<id>`로 목록과 최근 작업을 읽고, `POST /api/database-transfer/actions`에 `{projectId,mode,backupId,scope,confirmation}`을 전달한다. 화면의 작업 상태는 5초 간격으로 조회한다. `TRANSFER_NEEDS_OPERATOR` 실패 기록은 추가 요청이 잠겼음을 한글로 알리고 안전한 원인 코드(`remoteReason`)를 함께 보여준다. API 오류 시 마지막 조회 결과를 표시하고 새 요청은 막는다.
- 브라우저 검증: 격리 fixture `http://localhost:4631`, 1440×900·390×844·844×390. 새 백업/기존 백업 두 모드의 데이터만 이관, 전체 이관 비활성화, 이관 결과 미확정 오류와 원인 코드 및 추가 요청 차단을 모의 API로 검증했다. `C:/ForestDeploy/staging/database-transfer/ui/results.json`에 `passed:true`, `errors:[]`, 가로 넘침 없음. 실제 DB 이관/복원은 수행하지 않았다.
- 실제 읽기 전용 API 확인: fixture 관리자 세션에서 `GET /api/database-transfer?projectId=dongMng-web`는 HTTP 200, 프로젝트 4개, 백업 4개, `available:false`를 반환했다. 운영 이관 실행기는 아직 설치되지 않아 POST는 실제 서버로 보내지 않았다.

## 프로젝트 카드 선택 화면

- `src/app/database-transfer/page.tsx`의 이관 대상은 기존 운영 DB 등록 목록 4개를 카드로 표시한다. Edu 공유 DB는 서버 등록 ID 하나로만 표시한다. 카드 헤더는 공통 서버 아이콘·프로젝트명, 본문은 실제 최근 이관 결과·마지막 요청 시각, 푸터는 우측의 `데이터 이관`·`선택 데이터 이관` 버튼이다. 최근 기록이 없으면 값은 빈칸으로 둔다.
- `src/styles/database-transfer.css`는 기존 `dong-query-card`, `deploy-key-values`, Forest 글자 토큰과 서버·DB 관리 카드의 22rem 최소 폭·16px 간격·우측 푸터 규칙을 재사용한다.
- 선택한 카드의 프로젝트 ID로 백업 목록을 다시 조회하며 이전 조회 응답은 다른 카드 데이터에 반영되지 않는다. 조회 중과 다른 프로젝트 이관 작업 중에는 요청을 막는다. 기존 백업 선택, 확인창, 데이터만 이관, 실패 보호 규칙은 유지한다.