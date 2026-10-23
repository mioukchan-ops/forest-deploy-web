/** 경로: src/shared/components/screen-template-tools.tsx. 역할: 모든 화면이 말풍선과 본문 스크롤 도구를 기본 사용하게 한다. 입력: 현재 경로·실제 본문 표식. 출력: 모니터당 말풍선/레일 한 벌. 로그인처럼 본문 스크롤 표식이 없으면 레일을 숨긴다. */
"use client";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp } from "lucide-react";
import { SidebarMenuFeedback } from "./sidebar-menu-feedback";
import { usePageScrollControls } from "@/shared/hooks/use-page-scroll-controls";
import { searchStrings as text } from "@/constants/strings/search-strings";
import { useMonitorPortalContainer } from "@/components/layout/monitor-portal-provider";
import { useBrandCursor } from "@/shared/hooks/use-brand-cursor";
import { brandName } from "@/constants/strings/brand-strings";
import { CompanyBrandText } from "./company-brand-text";
import { PageScrollGuide } from "./page-scroll-guide";
export function ScreenTemplateTools() {
  const route = usePathname();
  const container = useMonitorPortalContainer();
  const cursor = useBrandCursor(container, route);
  const { controlsRef, position, scrollToEdge } = usePageScrollControls();
  return (
    <>
      <SidebarMenuFeedback route={route} />
      {position.canScrollDown && (
        <PageScrollGuide bottom={position.bottom} center={position.center} />
      )}
      {container &&
        createPortal(
          <div
            ref={cursor}
            className="brand-cursor"
            aria-hidden="true"
            data-visible="false"
          >
            <img
              src="/brand/vastForest/company-logo.png"
              width="28"
              height="22"
              alt=""
            />
            <span>
              <CompanyBrandText value={brandName} />
            </span>
          </div>,
          container,
        )}
      <div
        ref={controlsRef}
        className="page-scroll-controls"
        role="group"
        aria-label={text.scrollControls}
        hidden={!position.visible}
        style={{ bottom: position.bottom, right: position.right }}
      >
        <span
          className="page-scroll-logo"
          aria-hidden="true"
          style={
            {
              "--scroll-logo-progress": position.progress,
              "--scroll-logo-shift": `${-position.travel}px`,
            } as CSSProperties
          }
        >
          <span className="page-scroll-brand" />
        </span>
        <button
          type="button"
          className="page-scroll-button"
          disabled={!position.canScrollUp}
          aria-label={text.top}
          data-ui-tooltip
          onClick={() => scrollToEdge("top")}
        >
          <ArrowUp aria-hidden="true" />
        </button>
        <button
          type="button"
          className="page-scroll-button"
          disabled={!position.canScrollDown}
          aria-label={text.bottom}
          data-ui-tooltip
          onClick={() => scrollToEdge("bottom")}
        >
          <ArrowDown aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
