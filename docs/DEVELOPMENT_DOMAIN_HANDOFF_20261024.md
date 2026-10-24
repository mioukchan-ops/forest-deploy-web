# 개발 고정 주소·재시작 인계 (2026-10-24)

사용자의 직접 작업 승인으로 DNS 7개와 개발 전용 터널 연결을 완료했다. receiver 주소 및 LAN 접근 설정도 개발 PC에 적용했다. 앱별 빌드·로그인은 아래 검증 상태로 구분한다.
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

- 최초 조사에서는 ERP 4710만 실행 중이었다. 현재 앱별 진행은 아래 직접 개발 배포 기록을 따른다. 터널 연결이 다른 앱의 빌드·로그인 완료를 의미하지 않는다.
- Edu 4개는 사용자가 기존 주소와 개별 로그인을 선택했다. 개발에서 Domain 없는 전용 __Host 쿠키를 사용하도록 수정했고 각 웹 단위 검사 22개씩 통과했다. 운영 쿠키 정책은 유지한다. 실제 배포 로그인은 별도 검증한다.
- 동관리 개발 DB/공개 주소/첨부 표시 분리 수정은 `a42bc3c`에 커밋했고 타입·린트·환경 및 rewrite 검사를 통과했다. 해당 빌드의 실제 HTTPS 로그인·프로필·공지·공개 첨부 조회·로그아웃도 통과했다. 검증 후 사용자 요청으로 동관리 개발 웹과 DB 스택을 중지했다. 운영 동작은 유지한다.
- Receiver 테스트 5/5 통과. development-release 포함 8/9 통과: 실패 1개는 이 PC에 없는 운영 전용 `C:/ForestServer/scripts/verify-package.mjs` 호출이 필요한 archive reuse 검사다.
- ERP는 실제 HTTPS 계정 로그인·회사 목록·회사 선택·거래처 조회·로그아웃 및 6개 브라우저 화면 크기 검증을 완료했다. 동관리는 실제 HTTPS API 검증을 완료했다. 다른 앱과 소셜 로그인은 각각의 검증 기록·미완료 항목을 따르며 ERP/Dong 결과를 다른 앱의 완료 근거로 사용하지 않는다.
- 설치 완료: `D:/ForestDeploy/deployed/installation/20261024-155844/result.json`. 7개 기존 예약 작업을 보존했다. 변경 전 receiver는 `installation/development-domains-20261024/development-receiver.before.mjs`에 보관했다.
- LAN 검증: 동일 Node 실행 파일의 임시 HTTP 검사 서버를 비어 있던 4700에 열어 운영 PC SSH에서 `http://192.168.0.2:4700/` 응답 `FOREST_DEV_LAN_CHECK`를 확인했다. 임시 서버는 45초 후 자동 종료하며 앱 실행/로그인 검증을 대신하지 않는다.

## 직접 개발 배포 진행 기록

- 사용자 요청으로 기존 API를 통해 ERP 개발 작업 `09bcec7a-e735-4d4f-ab11-873393d6a054`(b9a993e), 동관리 개발 작업 `73871c3f-9ca7-43fe-b5ec-8008ca71d311`(a42bc3c)을 요청했다. 큐 등록은 배포 성공을 뜻하지 않는다.
- ERP 작업은 2026-10-24 16:25:13 KST에 `deployed`가 되었고 current 포인터의 release·revision 일치와 `0.0.0.0:4710` 리스너를 확인했다. 이후 `https://dev-erp.vast-forest.com`에서 실제 Chrome headless로 임시 관리자 로그인 → 회사 관리 6개 → 삼성전자 선택 → 거래처 3건 조회 → 로그아웃 → 로그인 화면 복귀를 검증했다. TLS 오류 무시·쿠키 변경·Origin 대체·CSS 주입 없이 통과했으며 pageerror는 0개다.
- ERP 화면 크기는 1440×1000, 1920×1080, 390×844, 844×390, 768×1024, 1024×768에서 확인했고 회사 목록 가로 넘침이 없었다. 1440 화면에서 회사명 279px, 계약 기간 186px, 관리 189px(버튼 약 172px + 여백)로 실제 배포 CSS가 적용됐다. 증거: 개발 PC `D:/TEMP/erp-https-company-columns.png`, 재현 도구 `D:/TEMP/erp-https-ui-check.mjs`. 브라우저 크기 에뮬레이션이며 물리 모바일 기기 검증은 아니다. 업무 신규 저장·수정 전체 흐름은 이번 배포 확인 범위가 아니다.
- DNS 연결 전 별도 LAN API 검사에서는 잘못된 Origin 403, 정상 로그인·bootstrap·거래처 조회·로그아웃 200, 로그아웃 후 401과 Secure/HttpOnly/SameSite=Lax 쿠키를 확인했다. 이는 위 실제 HTTPS 브라우저 결과와 구분한다.
- 동관리 current 포인터는 release `73871c3f-9ca7-43fe-b5ec-8008ca71d311`, revision `a42bc3c4d8b2dfb55dae4f3e1908dd22a4775eab`로 확인했다. 실제 `https://dev-dong.vast-forest.com` API에서 로그인 페이지·로그인·본인 프로필·공지·기존 공개 첨부 rewrite·로그아웃 200, 로그아웃 후 프로필 401 및 Secure/HttpOnly/SameSite=Lax 쿠키를 검증했다. 재현 도구: `D:/TEMP/dong-development-origin-check.mjs`. 동관리 전체 화면·반응형 브라우저·초대 이메일 수신 검증을 완료했다는 뜻은 아니다.
- ERP/Dong 검증에 생성한 임시 인증 계정과 부여 권한은 모두 정리했다. 검증 후 사용자의 ‘ERP만 실행’ 요청에 따라 주 담당자가 동관리 개발 웹 실행기 및 개발 DB 스택 컨테이너 7개 중지를 확인했다. 동관리 도메인·배포본은 보존되어 있지만 현재 실행 중인 서비스로 안내하지 않는다. 재사용 시 개발 DB 스택을 먼저 정상 기동한 뒤 웹 예약 작업을 시작하고 HTTPS 상태를 다시 확인한다.
- 사용자 승인으로 개발 WSL `.wslconfig`의 memory=5GB 항목만 제거했다. 기본 정책 적용 후 Docker MemTotal=8,297,410,560 bytes. CPU 설정은 유지했다. 기존 12개 ERP/Dong 컨테이너를 정상 종료하고 같은 컨테이너를 다시 시작했다. 데이터·볼륨 초기화 없음.
- 4개 DB의 서비스 메모리 상한 합계 6,336MiB + 엔진 여유 256MiB. 엔진 용량과 별도로 Windows 여유 메모리 검사도 적용한다. 상한 제거는 물리 메모리 증가가 아니다.
- DNS 미등록 상태는 해소했다. 2026-10-24 16:41 KST 이후 개발 전용 터널을 통해 ERP /login HTTPS 200을 확인했다.

## DNS·개발 전용 터널 연결 완료 — 2026-10-24

- 운영 PC `192.168.0.11`에서 기존 인증서로 `forest-development` 전용 터널을 생성했다. ID: `e5aaf462-6025-49cf-8dab-908a87d8396f`.
- 위 표의 7개 개발 DNS를 모두 이 터널로 등록했다. 기존 DNS 덮어쓰기 옵션을 사용하지 않았다.
- 설정: `C:/ForestDeploy/config/development-tunnel.yml`. 7개 ingress를 `http://192.168.0.2:<표의 포트>`로 연결하고 나머지 경로는 404로 처리한다. metrics는 운영 PC의 `127.0.0.1:20344`만 사용한다.
- 실행기: `C:/ForestDeploy/tools/run-development-tunnel.ps1`. 숨김 실행, 종료 시 5초 후 재시작. 예약 작업 `Forest-DevelopmentTunnel`은 사용자 user 로그인 시 시작하며 현재 Running이다. 기존 개발 앱 배포와 별도로 유지되므로 앱 재배포에 터널을 재시작할 필요가 없다.
- 기존 `Forest-ProductionTunnel`, `Forest-ErpTunnel`, `Forest-DeployTunnel`은 중지·수정하지 않았다. 세 기존 설정 파일의 전후 SHA256 일치 및 작업 Running을 확인했다.
- 증거: 운영 PC `C:/ForestDeploy/state/development-domains-20261024/`. `tunnel.json`, `dns-routes.json`, `ingress-validation.txt`, `task.xml`, `development-tunnel.yml`, `run-development-tunnel.ps1`, `production-config-before.json`, `production-config-after.json`, `https-checks.json`.
- 최초 터널 점검에서는 ERP `/login` 응답 200, HTML 87,355bytes를 확인했다. 이후 실제 HTTPS 인증·업무 조회·로그아웃 검증까지 완료했으며 세부 결과는 위 직접 개발 배포 기록을 따른다.
- 다른 6개 주소는 최초 8초 HTTPS 검사에서 응답을 얻지 못했다(status 0). 이는 당시의 기록이다. 동관리는 이후 실제 HTTPS API 검증을 통과한 뒤 사용자 요청으로 중지했으며, 나머지 앱의 현재 상태는 각각의 배포 검증 결과로 판단한다.
- 이 작업에서 운영 서비스 코드·DB·기존 터널 설정은 변경하지 않았다. 개발 Auth의 소셜 제공자 callback 설정은 별도 점검 대상이다.
## 소셜 로그인 미완료 항목 — 읽기 전용 점검

- 개발 Vast Auth(58000)의 `/auth/v1/settings` 응답은 카카오 비활성이다. Edu Auth(58300)는 점검 당시 응답하지 않았다. 두 개발 stack 환경에는 카카오·네이버 제공자 설정이 없었다.
- 개발 Auth의 SITE_URL/ADDITIONAL_REDIRECT_URLS는 아직 기존 loopback 앱 주소(큰숲 4600, Edu 4630~4633)다. 실제 개발 HTTPS callback을 정확한 경로로 등록해야 한다. 기존 로컬 복귀 주소는 필요한 경우 보존한다.
- 두 stack의 API_EXTERNAL_URL/SUPABASE_PUBLIC_URL도 loopback DB 주소다. 외부 브라우저에서 접근할 개발 Auth 경로를 별도로 결정하고, 설치된 Auth 버전의 `/auth/v1` 기준 API_EXTERNAL_URL/redirect URI를 검증해야 한다. 현재 개발 터널은 앱 포트만 연결하며 DB 전체를 외부 공개하지 않는다.
- 큰숲은 `SUPABASE_AUTH_PUBLIC_URL`을 지원하지만 개발 설정은 비어 있다. Edu 네 웹은 SDK가 만든 서버 Supabase URL을 검증한 뒤 그대로 브라우저에 반환하므로, 공통 공개 OAuth URL 변환이 추가로 필요하다. 서버 데이터 연결 주소 127.0.0.1:58300을 공개 주소로 바꾸는 방식은 사용하지 않는다.
- 카카오·네이버 개발자 콘솔의 승인된 개발 callback 등록과 실제 로그인·동의·복귀는 미검증이다. 현재 인증된 콘솔 접근 수단도 확인되지 않았다. 제공자 키/등록 검증 없이 HOMEPAGE_MEMBER_OAUTH_READY/PARENT_MEMBER_OAUTH_READY를 임의 활성화하지 않는다.
- 이번 단계의 학생·강사·학부모 SDK 세션 검증은 소셜 제공자 브라우저 로그인의 성공 증거가 아니다. 관리자 이메일 로그인 및 로그인 후 세션/조회/로그아웃을 별도로 검증한다. 운영 제공자·키·callback 설정은 변경하지 않았다.
