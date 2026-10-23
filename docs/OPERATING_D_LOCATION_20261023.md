# 배포 웹 운영 D 드라이브 구성 및 PDF 자동 시작

2026-10-23, 한국 시간 기준.

## 위치와 적용 범위

- 개발 원본: `\\192.168.0.2\ForestSource-forest-deploy-web` (운영 PC P:).
- 운영 PC 작업본: `D:/ForestFiles/ForestDeploy/source`.
- 격리 빌드 출력: `D:/ForestFiles/ForestDeploy/builds/<요청 ID>`.
- 상태, 요청 대기열, 운영 설정: 기존 `C:/ForestDeploy` 유지.
- 이전 `C:/ForestDeployWork`는 보존했고, 이번 검증은 D: 작업본에서 실행했다.
- 운영 source-drives.json에 `forest-deploy-web: P`를 추가했다. 웹 목록에 소스가 표시되지만 운영 실행 등록을 완료했다는 의미는 아니다.
- build-worker는 승인 설정의 프로젝트 ID와 정확히 일치하는 공유만 허용한다. 웹 HTTP 프로세스와 별도로 동작하며 사용자 요청에 따라 메모리 대기 제한 없이 순차 실행한다.

## PDF 자동 시작

- `EduAI-PDF-Autostart`를 기존 PDF 작업과 같은 user / Interactive / Limited 계정으로 등록했다.
- 로그인 2분 후 기존 `EduAI-PDF-Queue`의 설정, SHA, 중단 상태, 복구 근거를 검사한다. 이 PC의 자동 로그인을 전제로 재부팅 뒤 실행된다. 로그인 전 실행을 검증한 것은 아니다.
- 기존 PDF 작업과 고정 소스는 변경하지 않았다. 실행 전후 기존 작업 XML SHA가 일치했다.
- 현재 `PDF_QUESTION_BOUNDARY_AMBIGUOUS`는 오류를 고치기 전까지 STOPPED로 유지한다. 실제 새 예약 작업 수동 실행의 종료 코드 0, start_requested=false, 기존 큐의 최종 실행 시각 불변을 확인했다.
- 실행기 `C:/ForestDeploy/tools/pdf-autostart.mjs`, 상태 `C:/ForestDeploy/state/pdf-autostart-status.json`.
- 배포 웹은 활성 실행 포인터를 읽어 중지, 한국어 사유, 오류 코드, 기록 시각, 마지막 작업을 표시한다.

## 검증

원시 결과: `C:/ForestDeploy/state/deploy-web-d-location/`.

- D: 작업본 `node node_modules/typescript/bin/tsc --noEmit`: exit 0.
- D: 작업본 `node node_modules/eslint/bin/eslint.js src`: exit 0.
- D: 작업본 `node --test test/*.test.mjs`: 36 passed, 0 failed.
- PDF guard `node --test C:/ForestDeploy/staging/pdf-autostart/pdf-autostart.test.mjs`: 5 passed, 0 failed.
- 개발 원본과 D: 작업본 65개 파일 SHA-256 일치(후속 기록 및 운영 도구 복사 전 manifest).
- 기존 운영 웹 7개 포트 3100/3200/3300/3400/3500/3600/3620: 모두 HTTP 200.
- D:의 Next 개발 서버 localhost 4630에서 실제 Chrome으로 PC/태블릿/휴대폰 5개 화면을 검증했다. 중지 사유, 오류 코드, 중단 시각, 마지막 작업, 새로고침 및 forest-deploy-web 목록 표시 PASS. 가로 넘침 없음, 페이지 실행 오류 없음. favicon.ico 404 한 건은 기록했다. 검증용 서버와 Chrome은 종료했다. 운영 배포 완료를 뜻하지 않는다.

## 아직 완료되지 않은 작업

- 자기 배포를 포함한 Stage/Activate/Rollback 연결과 최초 운영 실행 등록.
- 최신 코드의 운영용 전체 빌드: 검사 당시 여유 메모리가 8 GiB 미만이므로 시작하지 않았다. 기존 배치는 중단하지 않았다.
- 관리자 접근 보호 및 deploy.vast-forest.com 공개 연결.
- PDF 원본 문항 경계 오류 해결은 이번 자동 시작 변경에 포함되지 않았다.

## 확인 필요

새 자동 시작 작업 등록 이후 실제 재부팅 시험은 수행하지 않았다. 작업 스케줄러에서 실제 실행한 결과와 재부팅 시험을 구분한다.