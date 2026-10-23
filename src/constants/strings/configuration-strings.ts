/** 경로: src/constants/strings/configuration-strings.ts. 역할: 관리자/업체 설정 화면의 공통 문구. 운영자가 바꾸는 코드·메뉴 이름은 DB에서 읽는다. */
import { common } from "./common-strings";
export const configuration = {
  ...common,
  edit: common.update,
  codes: "공통코드",
  menus: "메뉴 관리",
  group: "코드 그룹",
  newGroup: "그룹 등록",
  editGroup: "그룹 수정",
  newCode: "코드 등록",
  editCode: "코드 수정",
  key: "식별자",
  label: "표시 이름",
  code: "코드",
  parent: "상위 항목",
  root: "최상위",
  order: "표시 순서",
  usage: "사용 여부",
  audience: "사용 대상",
  platform: "서비스 운영",
  tenant: "업체",
  shared: "운영·업체 공통",
  groupHelp:
    "업무별 코드 묶음입니다. 등록한 식별자는 업무 자료에서 사용하므로 변경하지 않습니다.",
  codeHelp:
    "기본 코드는 이름을 바꿀 수 있습니다. 추가 코드는 등록·수정·사용 해제를 할 수 있으며 대·중·소 3단계를 지원합니다.",
  companyCodeHelp:
    "이 회사에서만 사용하는 코드입니다. 수정하지 않은 기본값은 상속하며 회사에서 바꾼 값은 유지합니다.",
  platformCodeHelp:
    "서비스 운영 코드와 업체에 제공할 기본 코드를 관리합니다. 업체가 따로 설정한 값은 덮어쓰지 않습니다.",
  keyword: "이름·식별자 검색",
  protected: "기본 항목",
  custom: "추가 항목",
  empty: common.emptyResults,
  up: "위로 이동",
  down: "아래로 이동",
  drag: "순서 이동",
  reorder: "표시 순서를 변경할까요?",
  orderingHelp:
    "순서는 같은 부모 아래에서 숫자·위아래 버튼·드래그로 변경합니다. 검색 중에는 순서 버튼을 잠급니다.",
  newMenu: "메뉴 등록",
  editMenu: "메뉴 수정",
  menuScreen: "연결할 화면",
  folder: "분류 폴더",
  defaultMenus: "업체 기본 메뉴",
  personalMenus: "개인 설정 메뉴",
  personalMenuHelp:
    "모든 사용자의 설정 메뉴를 관리합니다. 이름·계층·순서·사용 여부를 바꾸거나 항목을 추가·삭제할 수 있습니다. 각 화면의 설정값은 사용자 본인에게 저장됩니다.",
  menuHelp:
    "메뉴 이름·계층·순서·사용 여부를 관리합니다. 업체의 실제 사용은 계약·등급·직원 권한을 모두 만족해야 합니다.",
  defaultsHelp: "아직 메뉴를 따로 설정하지 않은 업체에 제공할 기본 메뉴입니다.",
  licensed: "계약 포함",
  unlicensed: "계약 미포함",
  planned: "개발 예정",
  roles: "등급별 메뉴 권한",
  editRole: "등급 권한 수정",
  role: "등급",
  allLicensed: "등급에서 허용한 전체 메뉴",
  roleHelp:
    "회사 최고 관리자만 등급 권한을 변경할 수 있습니다. 직원 개인 권한은 직원·권한에서 지정합니다.",
  openMembers: "직원별 권한 관리",
  protectedMenu:
    "관리 화면으로 돌아오기 위한 기본 메뉴와 상위 폴더는 유지됩니다.",
  hierarchy: "코드·메뉴 구조",
  select: "항목 선택",
  level: ["대분류", "중분류", "소분류"],
  reload: "최신 내용 조회",
  validation: "식별자·중복·상위 항목·3단계 계층을 확인해 주세요.",
  closedGroup:
    "업무 처리에 사용하는 기본 그룹은 항목을 추가하지 않고 표시 이름만 관리합니다.",
  ownerRecovery:
    "최고 관리자는 대시보드·직원·메뉴 권한 관리에 항상 접근합니다. 다른 업무 메뉴는 아래 설정을 따릅니다.",
};
