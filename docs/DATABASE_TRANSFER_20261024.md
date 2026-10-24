# 운영 DB를 개발 DB로 이관

- 수정 위치: `src/lib/database-transfer.ts`, `src/app/api/database-transfer/`, `tools/database-transfer-worker.mjs`, `tools/database-operation-gate.mjs`, `tools/database-backup.mjs`, `tools/database-backup-docker.mjs` 및 관련 테스트.
- 웹과 AI는 같은 관리자 인증 경로와 작업 큐를 사용한다. 프로젝트는 운영 백업 설정에 등록된 DB 4개만 선택한다. 기존 백업은 등록된 `D:/운영 백업/<project>/DB/<날짜>/`의 manifest/크기/SHA-256을 다시 확인한다.
- 새 백업은 기존 운영 백업 도구를 호출한다. 데이터만 이관 시 새 백업은 `pg_dump --data-only`로 작성하고 manifest에 `scope:data`를 기록한다. 기존 scope 없는 백업은 전체로 해석한다. 전체 백업 파일을 선택해 데이터만 추출하는 이관은 허용한다.
- 전체 DB 교체는 현재 실행할 수 없다. GET은 `fullTransferAvailable:false`와 `TRANSFER_FULL_REPLACEMENT_UNAVAILABLE` 사유를 반환하고, POST `scope:full`은 409로 거부한다. 작업자도 기존 또는 직접 생성된 full 작업을 실행하지 않는다. 전체 DB 교체의 원상복구 절차와 검증이 완료되기 전에는 활성화하지 않는다.
- 오케스트레이터는 SHA-256을 검사한 불변 복사본과 제한된 manifest만 고정 개발 PC 수신기 경로로 전송한다. 수신기는 실행 전 현재 개발 DB를 보호하고 범위에 맞게 복원·검증한다. 원격 최종 성공을 확인해야 작업을 완료로 표시한다.
- 원격 실행 후 결과가 불확실하거나 실패하면 `TRANSFER_NEEDS_OPERATOR`와 durable 잠금을 유지한다. 공통 gate는 이 잠금이 있는 동안 다른 배포·백업·DB·서버 작업을 거부한다. 임의 재시도나 자동 잠금 해제는 하지 않는다.
- 작업자 구성 오류는 작업을 실패로 기록한다. 재부팅 등으로 작업자가 중단되면 원격 복원 전에만 잠금 부재와 프로세스 종료를 확인해 중단 기록으로 전환한다. 원격 복원 잠금이 남으면 상태를 수동 확인 대상으로 표시하고 잠금은 보존한다. 원격 응답은 최대 6시간 기다리며 시간 초과도 수동 확인 대상으로 남긴다.
- 운영 PC의 임시 DB 보관 폴더는 파일을 복사하기 전에 현재 실행 계정·SYSTEM·Administrators만 접근하도록 ACL 상속을 제거한다.
- 검증: `node --test test/database-transfer.test.mjs test/database-operation-gate.test.mjs test/database-backup.test.mjs`, TypeScript와 ESLint. 실제 DB 복원·운영 설치는 별도 검증이 필요하다.
