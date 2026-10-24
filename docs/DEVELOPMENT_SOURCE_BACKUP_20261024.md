# 개발 배포 소스 백업

- 변경 위치: `tools/development-receiver.mjs`, `tools/development-release.mjs`, `src/lib/deploy-runner.ts`, `src/app/deploy/page.tsx` 및 관련 테스트.
- 개발 배포에서 소스 백업을 선택하면 개발 PC 수신기가 전환 전의 실제 현재 런타임을 `D:/개발 백업/<projectId>/소스/<서울 날짜>/<시분초-jobUUID>/source.tgz`로 보관한다. SHA-256과 원본 BUILD_ID를 확인하고 메타데이터를 기록한 후에만 새 런타임으로 전환한다. 첫 배포처럼 이전 런타임이 없으면 보관할 파일도 없다.
- 미선택 시 백업을 만들지 않는다. 개발 DB 백업은 계속 선택할 수 없다. 백업에 실패하면 전환하지 않는다.
- 성공한 백업 이후 7일이 지난 기록은 파일명·메타데이터·크기·SHA-256이 모두 일치하는 `source.tgz`와 `metadata.json` 두 파일만 삭제한다. 임의 파일이나 프로젝트 폴더는 삭제하지 않는다.
- `development-receiver.mjs source-backups`는 고정 7개 프로젝트별 최근 100개의 메타데이터만 반환하며 경로와 비밀값을 반환하지 않는다. 각 기록의 `backupId`는 백업 실행 UUID로, 같은 날짜·같은 원본 릴리스의 여러 백업도 구분한다.
- 단위 검증: `node --test test/development-receiver.test.mjs test/development-release.test.mjs test/deploy-runner.test.mjs` 통과.
- 개발 PC 수신기 설치 SHA-256: `d729b7ad4f427fa31dfc9161fac35cfb5581ad8777a632d43db9b2aadf0489ae`. 이전 파일 백업과 설치 후 해시를 확인했다. 기존 개발 ERP 실행본을 실제로 두 번 백업해 같은 날짜의 별도 폴더·영수증·SHA-256을 검증했다. 웹·DB 재시작이나 새 배포 전환은 이 백업 검증에서 실행하지 않았다.
- 실제 조회 검증: `C:/ForestDeploy/staging/database-controls/file-management/development-backups-results.json`. 격리 관리자 세션으로 실제 개발 PC 백업 목록 API를 조회했고, 1440·390·844px 화면에서 서로 다른 두 백업의 시간 표시·가로 넘침 없음·오류 없음·변경 요청 0건을 확인했다. 새 배포의 활성화까지 포함하는 통합 흐름은 아직 별도 검증하지 않았다.
- EduAI 범위: 현재 배포 등록은 관리자·학생·학원·학부모 웹 네 개이며 앱 배포 대상은 등록되어 있지 않다. 이 기능의 소스 백업은 선택한 프로그램의 **기존 배포 실행본**이다. 개발 원본 저장소·공통 소스·모바일 앱 산출물 전체의 백업을 의미하지 않는다. EduAI 공통 DB는 DB 프로젝트 `edu-ai` 단위로 따로 백업한다.
