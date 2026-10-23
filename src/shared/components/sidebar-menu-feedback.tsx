/**
 * @file vastForest-erp/src/shared/components/sidebar-menu-feedback.tsx
 * 역할: 양쪽 관리자 메뉴의 이름을 공통 말풍선 카드로 표시한다.
 * 입력: 현재 관리자 경로. 출력: 모니터 내부의 접근 가능한 메뉴 설명.
 * 실패·수정 주의: 메뉴 동작·링크를 복제하지 않는다. 접힌 메뉴의 제목도 같은 DB 접근성 이름에서 읽는다.
 */
"use client";
import { useId } from "react";
import { createPortal } from "react-dom";
import { useMonitorPortalContainer } from "@/components/layout/monitor-portal-provider";
import { useSidebarMenuTooltip } from "@/shared/hooks/use-sidebar-menu-tooltip";
/** 스크롤 영역 밖의 같은 모니터에 하나의 안내만 띄운다. */
export function SidebarMenuFeedback({
  route,
}: {
  /** 이동 시 이전 메뉴 안내를 닫는다. */ route: string;
}) {
  /** 브라우저 body 대신 기존 공통 포털을 사용한다. */
  const container = useMonitorPortalContainer();
  /** 같은 화면의 다른 설명과 충돌하지 않는 식별자다. */
  const id = useId();
  /** 이벤트·위치·지연은 화면과 분리해 공통으로 처리한다. */
  const { hint, tooltip } = useSidebarMenuTooltip(container, route, id);
  return container && hint
    ? createPortal(
        <div
          ref={tooltip}
          id={id}
          role="tooltip"
          className="ui-tooltip sidebar-menu-tooltip"
        >
          {hint.label}
        </div>,
        container,
      )
    : null;
}
