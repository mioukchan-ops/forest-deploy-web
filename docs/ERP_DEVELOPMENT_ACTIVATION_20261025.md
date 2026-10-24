# ERP 개발 활성화 대기 시간 보정 — 2026-10-25

- 증상: ERP fad0f18 빌드/122 테스트 성공 후 기존 120초 readiness 제한으로 자동 복구됨. 이전 버전 역시 실제 시작에 5분 이상 걸렸고 복구 후 HTTP 200 확인됨.
- 원인 범위: 저메모리 Windows에서 프로필 ACL 검사와 cold module 읽기를 포함한 서버 시작이 기존 제한을 초과했다. 개별 OS 지연 원인은 확정하지 않았다.
- 변경: tools/development-receiver.mjs health 대기 최대10분, 요청 최대30초(전체 남은 시간 이내). 실제 HTTP 2xx/3xx만 준비 완료로 인정하며 기존 백업/프로젝트/환경/hash/복구 검사 유지.
- 설치: 원래 배포된 receiver SHA256 5228645AB4FC36E06AAF55855CCC4C6876697224109F8C15D53570FC81D33E41 일치 확인 후 개발 PC receiver만 갱신. 운영 서버 실행기 미변경.
- 검사: development-health.test.mjs 2개 통과(기존800ms보다 느린 정상 응답/503 제한시간 실패), 기존 receiver 검증10개 통과. development-release.test.mjs 재사용 검사는 개발PC에 C:/ForestServer/scripts/verify-package.mjs가 없어 DEVELOPMENT_REUSE_INVALID로 실패; 해당 함수 미변경.
- 재적용: 실패한 e70be262 release 디렉터리가 현재 실행본이 아님을 확인하고 같은 releases/vastForest-erp 내부 .failed-health 디렉터리로 보존. 공식 receiver activate 명령으로 기존 archive/hash/env/백업 검사를 다시 실행. 배포 큐의 이전 실패 기록은 덮어쓰지 않는다.

## 기존 포트 해제 대기 보정 — 2026-10-25

- 작업 `22a25425-83b6-4eb4-bb7f-c0935ab12d13`은 빌드/125 테스트 성공 후 `DEV_PORT_STILL_OWNED`로 실패했다. 2026-10-24 20:52:16 UTC 상태 기록과 원격 큐 오류가 일치한다. 이전 release `a71fb96f` 자동 복구 후 HTTP 200 및 0.032초 응답을 확인했다.
- 원본 `D:/forest-deploy-web/tools/development-receiver.mjs`의 공통 `awaitStopped`를 약 5초 반복 횟수에서 60초 실제 시간 제한으로 변경했다. 실제 포트 해제 확인과 `DEV_PORT_STILL_OWNED` 실패를 유지하며, health/DB/예약 작업/프로세스 종료 정책은 변경하지 않았다.
- `test/development-health.test.mjs`에 가상 시간으로 12초 뒤 포트 해제 성공과 60초 내 미해제 실패를 검증했다. 배포 런타임 Node 24.21.0으로 health/receiver 테스트 총 13개 통과 및 원본/설치본 문법 검사를 완료했다. 기본 PATH Node로 실행한 기존 백업 검사는 `DEV_SOURCE_ARCHIVE_INCOMPLETE`로 실패했고 수정 전 원본에서도 재현됐다. 실제 배포 Node에서는 동일 검사까지 통과했다.
- 설치본 `D:/ForestDeploy/deployed/tools/development-receiver.mjs`의 이전 SHA256 `7d06d3482a878833a760b6699f423d0d1bcbec15989bca73fd465717c846cc57`을 변경 직전 다시 확인하고 원본과 동일한 파일을 원자 교체했다. 새 SHA256 `06cb558f6b217fb033424c53e2607861f9f66533746b5d52280db9a4ebc1b206`. 현재 배포 경로는 이 receiver를 호출하며 덮어쓰지 않는다. 운영 서버 파일과 다른 프로젝트 프로세스는 변경하지 않았다.
- 실제 새 ERP 배포의 활성화 결과는 이 기록 시점 `NOT_VERIFIED`; 다음 활성화 프로세스부터 적용된다.
