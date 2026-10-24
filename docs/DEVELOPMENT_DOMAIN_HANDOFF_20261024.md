# 개발 고정 주소·재시작 인계 (2026-10-24)

운영 담당자: DNS/터널 연결. 개발 담당자: receiver 주소 및 LAN 접근 설정.
운영 서비스·DB는 변경하지 않는다. 아래 명령은 **개발 PC DESKTOP-67ORG8L (192.168.0.2)의 관리자 PowerShell**에서 실행한다.

| 프로젝트 ID | HTTPS 호스트 | 포트 | 예약 작업 이름 |
| --- | --- | --- | --- |
| vastForest | dev-vast.vast-forest.com | 4700 | Forest-DevRuntime-vastForest |
| vastForest-erp | dev-erp.vast-forest.com | 4710 | Forest-DevRuntime-vastForest-erp |
| dongMng-web | dev-dong.vast-forest.com | 4720 | Forest-DevRuntime-dongMng-web |
| edu-ai-admin-web | dev-edu-admin.vast-forest.com | 4730 | Forest-DevRuntime-edu-ai-admin-web |
| edu-ai-student-web | dev-edu-student.vast-forest.com | 4731 | Forest-DevRuntime-edu-ai-student-web |
| edu-ai-academy-web | dev-edu-academy.vast-forest.com | 4732 | Forest-DevRuntime-edu-ai-academy-web |
| edu-ai-parent-web | dev-edu-parent.vast-forest.com | 4733 | Forest-DevRuntime-edu-ai-parent-web |

운영 터널의 대상은 `http://192.168.0.2:<포트>`다. 운영 PC의 127.0.0.1이 아니다.

## 적용 위치와 새 배포

- 원본: `D:/forest-deploy-web/tools/development-receiver.mjs`
- 설치본: `D:/ForestDeploy/deployed/tools/development-receiver.mjs`
- 설치/방화벽: `D:/forest-deploy-web/tools/install-development-runtime.ps1 -Apply`
- receiver의 고정 프로젝트 표에서 APP_ORIGIN과 Edu 앱 간 주소를 함께 관리한다. HOSTNAME은 0.0.0.0이며 localhost 상태 검사를 유지한다.
- 방화벽 규칙 `Forest-Development-Web-OperatingPC`: 개발 IP 192.168.0.2의 표에 있는 TCP 포트, 지정 Node 실행 파일, 운영 PC 192.168.0.11만 허용한다. 개발 DB 주소/키/포트는 변경하지 않는다.
- 공개 환경 digest가 달라졌다. 이전 패키지 manifest를 수정하거나 이전 빌드를 새 주소 빌드로 간주하지 않는다. 기존 웹/AI 공통 `POST /api/deploy/run` 경로로 **target=dev** 새 빌드를 요청한다. 운영 build-worker는 설치된 receiver의 public-env를 조회하므로 별도 운영 도구 복사는 필요하지 않다.
- 새 패키지는 기존 activate 경로가 검증·기존 작업 중지·적용·시작·상태 확인·실패 시 복구한다. 정상 배포 뒤에는 수동 재시작을 추가 실행할 필요가 없다.

## 이미 배포된 앱만 수동 재시작

새 도메인 설정으로 재빌드·배포한 후, 단순 재시작이 필요할 때 사용한다. `$projectId`와 `$port`만 위 표에서 함께 선택한다. 아래는 ERP 예다. 최초 배포 포인터가 없는 프로젝트는 시작 명령으로 설치되지 않는다.

```powershell
$ErrorActionPreference='Stop'
if ($env:COMPUTERNAME -ne 'DESKTOP-67ORG8L') { throw 'DEVELOPMENT_HOST_REQUIRED' }
$projectId='vastForest-erp'
$port=4710
$taskName="Forest-DevRuntime-$projectId"
$receiver='D:\ForestDeploy\deployed\tools\development-receiver.mjs'
$node='D:\ForestDeploy\runtime\node-v24.21.0-win-x64\node.exe'
if (-not (Test-Path -LiteralPath "D:\ForestDeploy\deployed\current\$projectId.json")) { throw 'FIRST_DEPLOY_REQUIRED' }
$task=Get-ScheduledTask -TaskName $taskName
if ($task.Actions.Count -ne 1 -or $task.Actions[0].Execute -ine $node -or $task.Actions[0].Arguments -ine "$receiver serve $projectId") { throw 'TASK_NOT_OWNED' }
Stop-ScheduledTask -TaskName $taskName
$deadline=(Get-Date).AddSeconds(20)
while (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
  if ((Get-Date) -gt $deadline) { throw 'PORT_STILL_OWNED_DO_NOT_KILL_OTHER_PROCESSES' }
  Start-Sleep -Milliseconds 500
}
Start-ScheduledTask -TaskName $taskName
```

예약 작업은 위 receiver의 `serve <프로젝트 ID>`를 실행한다. `npm run dev`, 소스 폴더의 next dev, server.js 직접 실행을 추가하지 않는다. 재시작 직후 즉시 성공으로 간주하지 말고 아래 상태 검사로 확인한다.

## 확인

개발 PC: `Get-NetTCPConnection -State Listen -LocalPort 4710` 및 `curl.exe -I http://127.0.0.1:4710/login`.
운영 PC: `curl.exe -I http://192.168.0.2:4710/login`.
외부: `https://dev-erp.vast-forest.com/login`에서 로그인→조회→저장→로그아웃을 확인한다. 다른 프로젝트는 해당 포트/로그인 경로를 사용한다.
로그: `D:/ForestDeploy/deployed/logs/<프로젝트 ID>.stdout.log`, `.error.log`; 현재 배포: `current/<프로젝트 ID>.json`.

## 남은 앱별 검증과 제한

- 조사 시점 ERP 4710만 기존 배포본이 실행 중이다. 다른 6개는 최초 배포가 필요하다. 큰숲/에듀 개발 DB는 실행도 확인되지 않았다.
- Edu 4개는 사용자가 기존 주소와 개별 로그인을 선택했다. 개발에서 Domain 없는 전용 __Host 쿠키를 사용하도록 수정했고 각 웹 단위 검사 22개씩 통과했다. 운영 쿠키 정책은 유지한다. 실제 배포 로그인은 별도 검증한다.
- 동관리 개발 DB/공개 주소/첨부 표시 분리 수정은 `a42bc3c`에 커밋했고 타입·린트·환경 및 rewrite 검사를 통과했다. 운영 동작은 유지한다.
- Receiver 테스트 5/5 통과. development-release 포함 8/9 통과: 실패 1개는 이 PC에 없는 운영 전용 `C:/ForestServer/scripts/verify-package.mjs` 호출이 필요한 archive reuse 검사다.
- 새 패키지 빌드·7개 HTTPS 로그인·앱 간 인증은 아직 검증하지 않았다. 기존 ERP 세션은 이번 설정 설치에서 중지하지 않는다.
- 설치 완료: `D:/ForestDeploy/deployed/installation/20261024-155844/result.json`. 7개 기존 예약 작업을 보존했다. 변경 전 receiver는 `installation/development-domains-20261024/development-receiver.before.mjs`에 보관했다.
- LAN 검증: 동일 Node 실행 파일의 임시 HTTP 검사 서버를 비어 있던 4700에 열어 운영 PC SSH에서 `http://192.168.0.2:4700/` 응답 `FOREST_DEV_LAN_CHECK`를 확인했다. 임시 서버는 45초 후 자동 종료하며 앱 실행/로그인 검증을 대신하지 않는다.

## 직접 개발 배포 진행 기록

- 사용자 요청으로 기존 API를 통해 ERP 개발 작업 `09bcec7a-e735-4d4f-ab11-873393d6a054`(b9a993e), 동관리 개발 작업 `73871c3f-9ca7-43fe-b5ec-8008ca71d311`(a42bc3c)을 요청했다. 큐 등록은 배포 성공을 뜻하지 않는다.
- 사용자 승인으로 개발 WSL `.wslconfig`의 memory=5GB 항목만 제거했다. 기본 정책 적용 후 Docker MemTotal=8,297,410,560 bytes. CPU 설정은 유지했다. 기존 12개 ERP/Dong 컨테이너를 정상 종료하고 같은 컨테이너를 다시 시작했다. 데이터·볼륨 초기화 없음.
- 4개 DB의 서비스 메모리 상한 합계 6,336MiB + 엔진 여유 256MiB. 엔진 용량과 별도로 Windows 여유 메모리 검사도 적용한다. 상한 제거는 물리 메모리 증가가 아니다.
- 외부 dev-erp 주소는 확인 시 DNS 미등록(curl6)이므로 HTTPS 검증을 완료했다고 판단하지 않는다. DNS/터널은 운영 담당자 범위다.
