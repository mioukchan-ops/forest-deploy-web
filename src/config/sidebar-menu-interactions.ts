/**
 * @file vastForest-erp/src/config/sidebar-menu-interactions.ts
 * 역할: 양쪽 관리자 메뉴의 말풍선 대상과 표시 간격을 한 곳에서 관리한다.
 * 입력: 없음. 출력: 공통 메뉴 선택자·지연·여백.
 * 실패·수정 주의: 권한이나 이동 주소를 정의하지 않는다. 실제 메뉴 이름은 DB와 접근성 이름을 사용한다.
 */
import { tooltipSettings } from "./tooltip-settings";
/** 회사 메뉴·명시된 헤더·편집 도구를 같은 지연/간격으로 안내한다. */
export const sidebarMenuInteractions = {
  selector:
    ".admin-workspace .nav-item, .admin-workspace .sidebar-menu-control, .topbar-actions .icon-button, [data-ui-tooltip]",
  ...tooltipSettings,
} as const;
