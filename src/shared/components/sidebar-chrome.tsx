/**
 * @file vastForest-erp/src/shared/components/sidebar-chrome.tsx
 * 역할: 좌우 사이드바의 Mac 스타일 표시와 가장자리에 붙는 접기 버튼을 공유한다.
 * 입력: 방향·접힘 상태·패널 ID·보기 변경 함수. 출력: 정렬 가능한 세 색 표시와 접근성 버튼.
 * 실패·수정 주의: 색 표시는 장식이며 패널 조작은 이름이 있는 버튼이 담당한다.
 */
import { SidebarToggleButton } from "@/shared/components/sidebar-toggle-button";
import type { ReactNode } from "react";
import { UserRound, X } from "lucide-react";
import { ui } from "@/constants/strings/application-strings";
/** PC와 작은 화면의 버튼은 같은 가장자리에서 해당 상태에 맞춰 표시한다. */
export function SidebarChrome({
  side,
  collapsed,
  controls,
  onToggle,
  onCloseOverlay,
  collapsedContent,
  children,
}: {
  /** 패널이 놓인 방향이다. */ side: "left" | "right";
  /** PC에서 아이콘 모음으로 접혔는지 나타낸다. */ collapsed: boolean;
  /** 실제 제어하는 사이드바 ID다. */ controls: string;
  /** PC 접기·펼치기 동작이다. */ onToggle: () => void;
  /** 작은 화면의 패널을 닫는다. */ onCloseOverlay: () => void;
  /** 접힌 오른쪽 패널에 같은 프로필 사진을 표시한다. */ collapsedContent?: ReactNode;
  /** 구분선 위의 로고 또는 프로필이다. */ children: ReactNode;
}) {
  return (
    <div className={`sidebar-identity-section sidebar-identity-${side}`}>
      <header className={`sidebar-chrome sidebar-chrome-${side}`}>
        <div className="sidebar-window-lights" aria-hidden="true">
          <span className="sidebar-window-light red" />
          <span className="sidebar-window-light yellow" />
          <span className="sidebar-window-light green" />
        </div>
        <SidebarToggleButton
          side={side}
          expanded={!collapsed}
          controls={controls}
          onToggle={onToggle}
          className={`sidebar-edge-toggle ${side === "left" ? "desktop-menu-toggle" : "desktop-tasks-toggle"}`}
          customLabel={side === "right" ? collapsed ? "프로필 펼치기" : "프로필 접기" : undefined}
        />
        <button
          type="button"
          className={`icon-button sidebar-overlay-close ${side}-overlay-close`}
          aria-label={side === "left" ? ui.closeMenu : "프로필 닫기"}
          aria-controls={controls}
          onClick={onCloseOverlay}
          data-ui-tooltip
        >
          <X size={22} aria-hidden="true" />
        </button>
      </header>
      <button
        className="sidebar-collapsed-identity icon-button"
        type="button"
        aria-label={side === "left" ? ui.expandMenu : "프로필 펼치기"}
        aria-expanded={!collapsed}
        aria-controls={controls}
        onClick={onToggle}
        data-ui-tooltip
      >
        {side === "left" ? (
          <img
            src="/brand/vastForest/company-logo.png"
            alt=""
            width="44"
            height="44"
          />
        ) : (
          collapsedContent ?? <UserRound size={23} aria-hidden="true" />
        )}
      </button>
      <div className="sidebar-expanded-identity">{children}</div>
    </div>
  );
}
