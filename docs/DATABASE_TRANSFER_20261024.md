# 운영 DB를 개발 DB로 이관

- 수정 위치: `src/lib/database-transfer.ts`, `src/app/api/database-transfer/`, `tools/database-transfer-worker.mjs`, `tools/database-operation-gate.mjs`, `tools/database-backup.mjs`, `tools/database-backup-docker.mjs` 및 관련 테스트.
- 웹과 AI는 같은 관리자 인증 경로와 작업 큐를 사용한다. 프로젝트는 운영 백업 설정에 등록된 DB 4개만 선택한다. 기존 백업은 등록된 `D:/운영 백업/<project>/DB/<날짜>/`의 manifest/크기/SHA-256을 다시 확인한다.
- 새 백업은 기존 운영 백업 도구를 호출한다. 데이터만 이관 시 새 백업은 `pg_dump --data-only`로 작성하고 manifest에 `scope:data`를 기록한다. 기존 scope 없는 백업은 전체로 해석한다. 전체 백업 파일을 선택해 데이터만 추출하는 이관은 허용한다.
- 전체 DB 교체는 현재 실행할 수 없다. GET은 `fullTransferAvailable:false`와 `TRANSFER_FULL_REPLACEMENT_UNAVAILABLE` 사유를 반환하고, POST `scope:full`은 409로 거부한다. 작업자도 기존 또는 직접 생성된 full 작업을 실행하지 않는다. 전체 DB 교체의 원상복구 절차와 검증이 완료되기 전에는 활성화하지 않는다.
- 오케스트레이터는 SHA-256을 검사한 불변 복사본과 제한된 manifest만 고정 개발 PC 수신기 경로로 전송한다. 수신기는 실행 전 현재 개발 DB를 보호하고 범위에 맞게 복원·검증한다. 원격 최종 성공을 확인해야 작업을 완료로 표시한다.
- 원격 실행 후 결과가 불확실하거나 실패하면 `TRANSFER_NEEDS_OPERATOR`와 durable 잠금을 유지한다. 공통 gate는 이 잠금이 있는 동안 다른 배포·백업·DB·서버 작업을 거부한다. 임의 재시도나 자동 잠금 해제는 하지 않는다.
- 작업자 구성 오류는 작업을 실패로 기록한다. 재부팅 등으로 작업자가 중단되면 원격 복원 전에만 잠금 부재와 프로세스 종료를 확인해 중단 기록으로 전환한다. 원격 복원 잠금이 남으면 상태를 수동 확인 대상으로 표시하고 잠금은 보존한다. 원격 응답은 최대 6시간 기다리며 시간 초과도 수동 확인 대상으로 남긴다.
- 운영 PC의 임시 DB 보관 폴더는 파일을 복사하기 전에 현재 실행 계정·SYSTEM·Administrators만 접근하도록 ACL 상속을 제거한다.
- 검증: `node --test test/*.test.mjs` 134/134 통과, TypeScript·ESLint·Next 운영 빌드 통과. 실제 개발 ERP 컨테이너의 고정 임시 DB 두 개에서 데이터만 이관·필수 사전 백업·권한/함수 보존을 확인했다. 실제 업무 DB 이관은 실행하지 않았다.

## 운영 반영 및 검증 기록

- 커밋 `be83ba3e2e1e2d1a972376a611a5233ede8e8789`, 릴리스 `20261024-193509`, 배포 작업 `c9a3421b-f563-48bc-9412-9c47e354fce8`: `deployed`, 진행률 100%. 요청 출처 AI, 소스 백업 선택·DB 백업 미선택. 이전 배포본 백업과 실제 SHA를 검증했다.
- 운영 도구 5개를 이전 파일·예약 작업 설정 백업 후 설치했고 배포/서버 조회 작업자 두 개의 Running 상태를 확인했다. 개발 DB 제어·이관 실행기도 설치 후 SHA 대조를 완료했다. 업무 웹·DB의 중지나 데이터 복원은 이 설치에 포함하지 않았다.
- 공개 주소 `https://deploy.vast-forest.com`의 새 화면 파일 SHA가 릴리스와 일치했다. 운영 웹 8개·DB 4개 실행, 기존 웹 포트 7개와 개발 ERP 로그인 응답 HTTP 200을 확인했다. 파일 관리 개발/운영 조회와 이관 목록의 실제 AI 인증 요청은 HTTP 200, 익명 요청은 401/403이었다. 인증된 전체 이관 POST는 409이며 작업 생성 0건을 확인했다.
- 브라우저는 배포된 동일 실행본을 4632번의 격리 인증 서버에서 실행해 대시보드·배포 기록 필터·데이터 이관·실제 개발 소스 백업 조회를 PC/모바일 크기로 검증했다. 네 보고서 모두 PASS, 페이지 오류 없음. 이관 POST는 모의 응답이며 실제 업무 DB 요청은 보내지 않았다. 실제 사용자 비밀번호를 이용한 로그인 시험을 대신한 결과로 해석하지 않는다.
- 원시 증거: `C:/ForestDeploy/staging/database-transfer/production-verification.log`, `production-final/service-controls-results.json`, `pg-fixture-pass.log`, `pg-fixture-results.json`, `regression-after-path-fix.log`, `compiled-20261024-193509/{dashboard,history,transfer,files}/`. 배포 중 실행한 검증 원본은 `D:/ForestFiles/ForestDeploy/builds/c9a3421b-f563-48bc-9412-9c47e354fce8/build.log`와 `release.log`다.
- 남은 작업: 개발 전용 객체까지 제거하는 **전체 이관** 구현·통합 검증. 자동 승인 검토가 해당 삭제 코드 추가를 거절해 UI/API/작업자 차단을 유지한다. 데이터만 이관은 임시 실제 DB에서 검증했으며, 실제 업무 데이터의 운영→개발 전체 경로 실행은 하지 않았다. 임시 DB 두 개는 검토를 위해 보존했다.
