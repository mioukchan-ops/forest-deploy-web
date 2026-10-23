# 동관리 공통 템플릿 수정 검증

## 범위

원본 좌우 사이드바, 기본 프로필 이미지와 클릭 창, 개인 설정(프로필/테마/알림), 배포 설정 메뉴명, 한 줄 로그인 안내, 공통 선택창·카드·제목 간격을 적용했다. 원본 UI 및 CSS는 복사하고 배포 데이터 연결만 조정했다. `replica/recon.md`에 분석과 예외를 기록했다.

## 원본 비교

- 원본 파일 175개 중 CSS 63개 전부 SHA-256 동일. `replica/source-audit.json`, `docs/DONG_TEMPLATE_FILES.json` 참조.
- 운영 동관리 공개 체험 화면 1440×900/390×844 총 10장 관찰. 실제 계정/업무 DB 변경 없음. 개발 4620 포트는 중지되어 최신 개발 소스는 해시와 코드로 대조했다.
- Replica `contrast.py`: 실제 브라우저 기본 테마의 글자/바탕 4쌍 모두 AA, 실패 0. 비율 6.32/6.73/5.04/5.70.
- Replica `imgdiff.py` 로그인 구조 비교 83.1(close). 제품명·짧은 로그인 안내·가입/체험 진입 제외·숲 애니메이션 시점 차이가 있어 픽셀 동일로 보고하지 않는다.
- 기능표 점수는 명시한 공통 UI 10개 항목에 한정한다. Dong 업무 전체, 계정 수정, 실제 운영 사용자 세션까지 검증했다는 의미가 아니다.

## 로컬 검증

원시 로그: `C:/ForestDeploy/staging/template-correction`.

| 명령 / 검사 | 결과 |
|---|---|
| `node node_modules/typescript/bin/tsc --noEmit` | exit 0 |
| `node node_modules/eslint/bin/eslint.js src` | exit 0 |
| `node --test test/*.test.mjs` | tests 37, pass 37, fail 0 |
| `verify-ui.mjs` | 6개 메뉴 × PC/태블릿 가로세로/휴대폰 가로세로, 46 결과 PASS |
| `verify-correction.mjs` | 로그인 한 줄, 사진 클릭/이름/이메일/기본 사진, 사용자 사진/실패 fallback, 하단 설정, 테마 9종/저장/재조회, 알림 3종 UI, 선택창, 카드 3px 강조선, 제목 간격 PASS |
| `verify-notifications.mjs` | 첫 조회 과거 알림 억제, 중복 억제, 활성/비활성, 설정 재조회, 배포/백업/배치 이벤트, 복구 취소 시 변경 요청 0 PASS |

검사 스크립트는 `C:/ForestDeploy/verification/dong-template`에 보존한다. Chrome Playwright 사용 이유: Browser plugin not available. 테스트의 관리자 제공자·알림 상태는 격리된 브라우저/별도 프로세스의 시험 응답이다. 운영 코드에 시험 로그인이나 인증 우회를 추가하지 않았다.

## 확인 범위

- 실제 운영 관리자 계정 이름·사진: NOT_VERIFIED. 실제 비밀번호/브라우저 세션을 가져오지 않았다.
- 물리 휴대폰/태블릿: NOT_VERIFIED. 실제 Chrome의 기기 화면 크기/터치 에뮬레이션이다.
- 개인 테마·알림 설정은 계정별 이 브라우저에 저장한다. 알림은 웹이 열려 있을 때 30초마다 기존 상태 API를 확인해 원본 공통 안내 카드로 표시한다. 웹 종료 후 알림·메일·OS 푸시는 이 구현에 포함되지 않는다.
- 기존 문제 생성 배치의 오류 자체를 수정하지 않았으며 그 상태와 사유를 그대로 표시한다.

## 운영 반영

검증한 Git 커밋을 기존 배포 실행기에 전달하고 빌드/백업/Stage/Activate 후 운영 도메인과 실행 산출물을 확인한다. 결과는 아래에 실제 실행 후 기록한다.
