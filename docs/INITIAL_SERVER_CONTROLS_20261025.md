# 개발 EduAI 서버 제어 복구 — 2026-10-25

## 결과

- 화면 수정 IMPLEMENTED / VERIFIED PASS / 운영 반영 완료.
- 개발 EduAI 4개 웹의 실제 시작·재시작·중지: NOT_VERIFIED. 첫 배포본이 없으며 선행 DB 시작은 실제 개발 PC 메모리 검사에서 거절됐다. 전체 요청은 미완료다.
- 다른 운영 서버 8개는 작업 전후 모두 running.

## 수정 위치와 원인

- `src/components/service-management.tsx`: `DEV_FIRST_DEPLOY_REQUIRED`를 일반 연결 실패와 분리해 ‘최초 배포 필요’로 표시한다. 상태 정렬에도 같은 표시 함수를 사용한다. 필수 DB 서비스 누락 사유도 한글로 표시한다. 기존 서버 검증과 버튼 허용 조건은 유지한다.
- `docs/DESIGN_GUIDE.md`: 실제 UI 변경과 원본 검증 기록.
- 개발 PC `DESKTOP-67ORG8L / 192.168.0.2`, WSL `ForestLocalDev`의 EduAI 네 예약 작업은 존재하나 current 포인터와 배포 디렉터리가 없다. 상태 조회는 최신이며 이유는 `DEV_FIRST_DEPLOY_REQUIRED`다.
- 개발 프로필 `development/edu_ai/app.env`에서 environment=development, API=http://127.0.0.1:58300 확인. 비밀값은 출력·저장하지 않았다.

## 개발 서비스 복구와 중단 원인

고정 Compose와 기존 development override/resource limits로 누락된 auth/rest/api-gw/storage/imgproxy/realtime/functions 컨테이너만 생성했다. `up --no-start --no-deps --no-recreate --no-build --pull never`를 사용했고 기존 작업 잠금을 획득했다. 기존 DB는 재생성·복원·초기화하지 않았다.

- 기존 DB ID: `fea950b12f0886544bdd273f00fdfa6a85d29e204770f0cc64e7523c8482c859`
- 데이터 볼륨: `forest-development-edu-ai-database-data`
- 생성 전후 DB ID와 stopped 상태 일치 검증 PASS.
- 첫 시작 작업 `0a3cabab-2258-476a-ad58-b0ed6f4f70c0`: FAILED / `DEV_REQUIRED_SERVICE_MISSING`.
- 서비스 생성 후 작업 `924e6e23-6234-43cf-a220-7e7a8fb1ff7f`: FAILED / `DEV_MEMORY_INSUFFICIENT`.
- Windows 여유 메모리 관측 범위 약 1.9~3.0GiB. 해당 그룹 컨테이너 상한 합계 2048MiB + Windows 여유 1024MiB를 요구하는 기존 검사 미충족. 제한을 우회하거나 다른 사용자 프로세스를 종료하지 않았다.
- 마지막 실제 원격 제어 조회: `{"status":"ok","state":"stopped"}`. 실제 DB 로그인·읽기와 웹 제어는 NOT_VERIFIED.

## 검증 명령과 원시 결과

증거 루트: `C:/ForestDeploy/staging/dev-edu-controls`.

- 기존 빌드 실행기: typecheck, lint, test, Next production build 실행. `build.log`: tests 160 / pass 160 / fail 0 / skipped 0, compiled successfully. 전체 로그 보존.
- `verify-initial-server-controls.mjs`: 소스 및 배포된 실행본의 격리 브라우저 검사 모두 passed=true, errors=[], actualWrites=0. 1440×900, 820×1180, 390×844, 844×390 overflow 없음. 최초 배포 안내, 상태별 버튼, 새로고침 후 허용 전환, 조회 실패 시 오래된 버튼 차단과 재조회 복구 확인. 인증·목록은 fixture이며 실제 업무 DB 제어 성공의 증거로 사용하지 않는다.
- `verify-single-refresh-production.ps1 -JobId 58bda26a-3dbb-43c1-b8a9-e35a7a87818d -Revision a96cdc6560fbe88cf9c74bd3cd6ca637df2c42e9`: passed=true. 로컬·외부 로그인200, 익명 조회401, 실제 AI 인증 조회200, 운영 레지스트리·공개 JS 지문 일치.
- `service-request.ps1 -Resource servers -Target dev/prod`: 실제 인증된 상태 조회. 개발 EduAI 네 서버 unavailable/DEV_FIRST_DEPLOY_REQUIRED; 운영 8개 running. before/after JSON 보존.
- 생성한 검증 서버만 종료 완료. `fixture-cleanup.log`: Owned fixture stopped: 3228.

운영 배포 작업: `58bda26a-3dbb-43c1-b8a9-e35a7a87818d`, release `20261025-095245`, commit `a96cdc6560fbe88cf9c74bd3cd6ca637df2c42e9`, deployed/100%. 소스 백업 검증 PASS, DB 백업 선택 off.

## 남은 작업

개발 PC 여유 메모리 확보 후 기존 API로 EduAI DB를 시작하고 health/실제 읽기를 확인한다. 네 웹의 승인된 커밋을 기존 순차 배포 실행기로 최초 배포한 뒤 실제 시작·재시작·중지와 도메인을 검증한다. 현재 네 웹 제어 버튼이 사용 가능하다고 보고하면 안 된다.

확인한 깨끗한 커밋: admin `500db6bfd8cc2ec091bacd1a80a0a0b8d4677ca4`, student `91410386753d39967cd81e082246cdfec466c707`, academy `d7c7082c59a77713ac8d189b21269bb7d65e450c`, parent `07d1782eb2251db55725b5692d3c32181e4d535a`. 재개 시 현재 변경·작업 충돌 여부를 다시 확인한다.
