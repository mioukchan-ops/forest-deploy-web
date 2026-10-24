# ERP 개발 활성화 대기 시간 보정 — 2026-10-25

- 증상: ERP fad0f18 빌드/122 테스트 성공 후 기존 120초 readiness 제한으로 자동 복구됨. 이전 버전 역시 실제 시작에 5분 이상 걸렸고 복구 후 HTTP 200 확인됨.
- 원인 범위: 저메모리 Windows에서 프로필 ACL 검사와 cold module 읽기를 포함한 서버 시작이 기존 제한을 초과했다. 개별 OS 지연 원인은 확정하지 않았다.
- 변경: tools/development-receiver.mjs health 대기 최대10분, 요청 최대30초(전체 남은 시간 이내). 실제 HTTP 2xx/3xx만 준비 완료로 인정하며 기존 백업/프로젝트/환경/hash/복구 검사 유지.
- 설치: 원래 배포된 receiver SHA256 5228645AB4FC36E06AAF55855CCC4C6876697224109F8C15D53570FC81D33E41 일치 확인 후 개발 PC receiver만 갱신. 운영 서버 실행기 미변경.
- 검사: development-health.test.mjs 2개 통과(기존800ms보다 느린 정상 응답/503 제한시간 실패), 기존 receiver 검증10개 통과. development-release.test.mjs 재사용 검사는 개발PC에 C:/ForestServer/scripts/verify-package.mjs가 없어 DEVELOPMENT_REUSE_INVALID로 실패; 해당 함수 미변경.
- 재적용: 실패한 e70be262 release 디렉터리가 현재 실행본이 아님을 확인하고 같은 releases/vastForest-erp 내부 .failed-health 디렉터리로 보존. 공식 receiver activate 명령으로 기존 archive/hash/env/백업 검사를 다시 실행. 배포 큐의 이전 실패 기록은 덮어쓰지 않는다.
