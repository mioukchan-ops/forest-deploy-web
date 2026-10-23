/**
 * @file vastForest-erp/src/shared/hooks/use-sidebar-menu-tooltip.ts
 * 역할: 메뉴·공통 도구·스크롤 버튼의 마우스/키보드 풍선말을 모니터 안에 배치한다.
 * 입력: 모니터 포털과 현재 경로·말풍선 ID. 출력: 표시 내용과 위치를 관리하는 DOM 참조.
 * 실패·수정 주의: 클릭·이동·스크롤·ESC에 오래된 안내를 닫는다. 명시한 패널의 풍선말만 포인터를 통과시키며 업무 이벤트와 권한을 대신 처리하지 않는다.
 */
"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { sidebarMenuInteractions as settings } from "@/config/sidebar-menu-interactions";
/** 화면의 메뉴와 같은 이름을 표시하는 한 개의 말풍선이다. */
type SidebarHint = {
  /** 실제 고정된 클릭 대상이다. */ anchor: HTMLElement;
  /** 명시한 풍선말 또는 DB 메뉴명·공통 도구의 접근성 이름이다. */ label: string;
};
/** 같은 표시기를 사용해 접힘/펼침 여부와 무관하게 두 패널의 안내를 처리한다. */
export function useSidebarMenuTooltip(
  container: HTMLElement | null | undefined,
  route: string,
  tooltipId: string,
) {
  /** 현재 표시하는 메뉴만 React에 전달한다. 마우스 좌표마다 화면을 다시 그리지 않는다. */
  const [hint, setHint] = useState<SidebarHint | null>(null);
  /** 측정과 접근성 연결을 담당할 표시 요소다. */
  const tooltip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!container) return;
    /** 포털 밖으로 이벤트를 확장하지 않고 같은 모니터의 관리자만 찾는다. */
    const scope = container.parentElement;
    if (!scope) return;
    /** 표시를 기다리거나 현재 표시한 고정 메뉴다. */
    let current: HTMLElement | null = null;
    /** 메뉴 이름이 DB에서 바뀌면 이전 안내를 닫기 위한 기준이다. */
    let currentLabel = "";
    /** 빠른 메뉴 이동에 말풍선이 여러 개 뜨지 않게 지연을 취소한다. */
    let opening: ReturnType<typeof setTimeout> | undefined;
    /** 메뉴와 말풍선 사이의 작은 틈을 건널 시간을 준다. */
    let closing: ReturnType<typeof setTimeout> | undefined;
    /** 자동 초점은 입력 규칙을 바로 띄워 다음 필드를 가리지 않는다. Tab 탐색은 안내한다. */
    let tabNavigation = false;
    /** 비활성 버튼·다른 업무·움직이는 SVG 내부를 실제 메뉴와 구분한다. */
    function menuAt(target: EventTarget | null) {
      if (!(target instanceof Element)) return null;
      /** 같은 관리자 안의 링크/버튼만 선택한다. */
      const menu = target.closest<HTMLElement>(settings.selector);
      return menu &&
        scope!.contains(menu) &&
        !menu.matches(":disabled, [aria-disabled=true]")
        ? menu
        : null;
    }
    /** SVG와 뒤집힌 글자는 고정 메뉴 안의 이동으로 취급한다. */
    function contains(element: Element | null, target: EventTarget | null) {
      return target instanceof Node && Boolean(element?.contains(target));
    }
    /** 안내를 닫아도 메뉴의 현재 선택·키보드 초점을 변경하지 않는다. */
    function hide() {
      clearTimeout(opening);
      clearTimeout(closing);
      current = null;
      currentLabel = "";
      setHint(null);
    }
    /** 키보드는 즉시, 마우스는 잠깐 머물렀을 때 안내를 연다. */
    function show(anchor: HTMLElement, immediate = false) {
      clearTimeout(closing);
      if (current === anchor) return;
      clearTimeout(opening);
      current = anchor;
      // 영문 버튼과 한글 안내를 분리할 때 입력의 접근성 이름을 중복시키지 않는다.
      currentLabel =
        anchor.getAttribute("data-tooltip-label") ||
        anchor.getAttribute("aria-label") ||
        anchor.textContent?.trim() ||
        "";
      setHint(null);
      opening = setTimeout(
        () => {
          if (
            !anchor.isConnected ||
            !anchor.getClientRects().length ||
            !currentLabel
          )
            return hide();
          setHint({ anchor, label: currentLabel });
        },
        immediate ? 0 : settings.openDelay,
      );
    }
    /** 말풍선 위로 이동해 이름을 읽는 동안은 닫지 않는다. */
    function pointerOver(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      if (contains(tooltip.current, event.target)) {
        clearTimeout(closing);
        return;
      }
      /** 안쪽 아이콘의 회전 때문에 같은 메뉴를 다시 열지 않는다. */
      const menu = menuAt(event.target);
      if (menu && !contains(menu, event.relatedTarget)) show(menu);
    }
    /** 마우스가 메뉴와 말풍선에서 모두 벗어나면 닫는다. */
    function pointerOut(event: PointerEvent) {
      if (
        !current ||
        contains(current, event.relatedTarget) ||
        contains(tooltip.current, event.relatedTarget)
      )
        return;
      if (
        contains(current, event.target) ||
        contains(tooltip.current, event.target)
      ) {
        clearTimeout(closing);
        closing = setTimeout(hide, settings.closeDelay);
      }
    }
    /** Tab으로 선택한 메뉴도 같은 안내를 읽을 수 있다. */
    function focusIn(event: FocusEvent) {
      /** 마우스 클릭으로 생긴 초점은 새 말풍선을 열지 않는다. */
      const menu = menuAt(event.target);
      if (menu?.matches("input, textarea, select") && !tabNavigation) return;
      if (menu?.matches(":focus-visible")) show(menu, true);
    }
    /** 다른 입력으로 이동하면 숨겨진 메뉴 안내를 남기지 않는다. */
    function focusOut(event: FocusEvent) {
      if (
        current &&
        contains(current, event.target) &&
        !contains(current, event.relatedTarget) &&
        !current.matches(":hover")
      )
        hide();
    }
    /** ESC는 말풍선만 닫고 기존 사이드바·모달 키보드 동작은 막지 않는다. */
    function keydown(event: KeyboardEvent) {
      tabNavigation = event.key === "Tab";
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ")
        hide();
    }
    function pointerDown() {
      tabNavigation = false;
      hide();
    }
    /** 다른 패널의 지연된 자동 스크롤은 현재 키보드 버튼의 안내를 닫지 않는다. */
    function scroll(event: Event) {
      if (
        current?.matches(":focus-visible") &&
        event.target instanceof Element &&
        !event.target.contains(current)
      )
        return;
      hide();
    }
    /** DB에서 삭제/이름 변경된 메뉴의 오래된 말풍선을 제거한다. */
    const observer = new MutationObserver(() => {
      if (
        current &&
        (!current.isConnected ||
          current.matches(":disabled, [aria-disabled=true]") ||
          current.closest("[hidden]") ||
          (current.getAttribute("data-tooltip-label") ||
            current.getAttribute("aria-label") ||
            current.textContent?.trim() ||
            "") !== currentLabel)
      )
        hide();
    });
    observer.observe(scope, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "data-tooltip-label",
        "aria-label",
        "disabled",
        "aria-disabled",
        "hidden",
      ],
    });
    scope.addEventListener("pointerover", pointerOver);
    scope.addEventListener("pointerout", pointerOut);
    scope.addEventListener("focusin", focusIn);
    scope.addEventListener("focusout", focusOut);
    scope.addEventListener("pointerdown", pointerDown, true);
    scope.addEventListener("input", hide, true);
    scope.addEventListener("change", hide, true);
    scope.addEventListener("scroll", scroll, true);
    document.addEventListener("keydown", keydown);
    window.addEventListener("resize", hide);
    return () => {
      clearTimeout(opening);
      clearTimeout(closing);
      observer.disconnect();
      setHint(null);
      scope.removeEventListener("pointerover", pointerOver);
      scope.removeEventListener("pointerout", pointerOut);
      scope.removeEventListener("focusin", focusIn);
      scope.removeEventListener("focusout", focusOut);
      scope.removeEventListener("pointerdown", pointerDown, true);
      scope.removeEventListener("input", hide, true);
      scope.removeEventListener("change", hide, true);
      scope.removeEventListener("scroll", scroll, true);
      document.removeEventListener("keydown", keydown);
      window.removeEventListener("resize", hide);
    };
  }, [container, route]);
  useLayoutEffect(() => {
    if (!container || !hint || !tooltip.current) return;
    /** 콘텐츠 폭을 측정한 뒤 같은 모니터 내부 좌표로 변환한다. */
    const element = tooltip.current;
    /** 펼친 도구의 설명은 아래쪽 버튼을 가로막지 않는다. 지정하지 않은 화면의 기존 호버는 유지한다. */
    element.style.pointerEvents =
      hint.anchor.closest<HTMLElement>("[data-tooltip-pass-through]")?.dataset
        .tooltipPassThrough === "true"
        ? "none"
        : "";
    /** 기존 설명 ID를 보존하고 이번 말풍선만 연결한다. */
    const description = hint.anchor.getAttribute("aria-describedby") || "";
    hint.anchor.setAttribute(
      "aria-describedby",
      [description, tooltipId].filter(Boolean).join(" "),
    );
    /** 사이드바 위치와 경계 여백을 기준으로 긴 이름도 안쪽에 배치한다. */
    function place() {
      /** 실제 모니터와 고정 메뉴의 화면상 경계다. */
      const bounds = container!.getBoundingClientRect();
      /** 회전하지 않는 메뉴 버튼의 위치를 사용한다. */
      const anchor = hint!.anchor.getBoundingClientRect();
      /** 모니터 켜짐 애니메이션 등 표시 배율도 같은 좌표계로 맞춘다. */
      const scaleX = bounds.width / container!.clientWidth || 1;
      /** 세로 배율은 가로와 독립적으로 환산한다. */
      const scaleY = bounds.height / container!.clientHeight || 1;
      /** 포털 안의 메뉴 왼쪽 좌표다. */
      const left = (anchor.left - bounds.left) / scaleX;
      /** 포털 안의 메뉴 오른쪽 좌표다. */
      const right = (anchor.right - bounds.left) / scaleX;
      /** 화살표가 가리킬 메뉴 높이의 중심이다. */
      const center = (anchor.top + anchor.height / 2 - bounds.top) / scaleY;
      /** 왼쪽 패널은 오른쪽으로, 오른쪽 패널은 왼쪽으로 안내한다. */
      let side = hint!.anchor.closest(
        "[data-sidebar-side=left], .navigation-sidebar, .admin-desktop-sidebar, .academy-sidebar, .academy-desktop-sidebar, .student-sidebar-panels, .learning-sidebar, [data-navigation-sheet]",
      )
        ? "right"
        : "left";
      /** 긴 이름을 줄바꿈한 실제 카드 너비다. */
      const width = element.offsetWidth;
      /** 줄바꿈을 반영한 실제 카드 높이다. */
      const height = element.offsetHeight;
      /** 모니터 경계와 화살표 사이의 최소 여백이다. */
      const padding = settings.boundaryPadding;
      if (
        side === "right" &&
        right + settings.gap + width > container!.clientWidth - padding &&
        left - settings.gap - width >= padding
      )
        side = "left";
      else if (
        side === "left" &&
        left - settings.gap - width < padding &&
        right + settings.gap + width <= container!.clientWidth - padding
      )
        side = "right";
      /** 사이드바만 좌우 방향을 유지한다. 일반 도구는 아래를 기본으로 표시한다. */
      const inSidebar = hint!.anchor.closest(
        "[data-sidebar-side], .navigation-sidebar, .task-sidebar, [data-navigation-sheet]",
      );
      const below =
        !inSidebar ||
        hint!.anchor.closest<HTMLElement>("[data-tooltip-placement]")?.dataset
          .tooltipPlacement === "bottom";
      if (below) side = "bottom";
      const belowY = (anchor.bottom - bounds.top) / scaleY + settings.gap;
      const aboveY = (anchor.top - bounds.top) / scaleY - settings.gap - height;
      // 화면 끝에서 버튼을 가리지 않도록 아래 공간이 없을 때만 위쪽으로 피한다.
      if (
        below &&
        belowY + height > container!.clientHeight - padding &&
        aboveY >= padding
      )
        side = "top";
      /** 선택한 방향에서 메뉴 옆 또는 바로 아래의 가운데에 놓는다. */
      const desiredX = below
        ? (left + right - width) / 2
        : side === "right"
          ? right + settings.gap
          : left - width - settings.gap;
      /** 좁은 화면에서도 카드 전체가 보이도록 가로 위치를 제한한다. */
      const x = Math.max(
        padding,
        Math.min(desiredX, container!.clientWidth - width - padding),
      );
      /** 위아래 끝의 메뉴에서도 카드가 모니터 밖으로 나가지 않게 한다. */
      const y = Math.max(
        padding,
        Math.min(
          below ? (side === "top" ? aboveY : belowY) : center - height / 2,
          container!.clientHeight - height - padding,
        ),
      );
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.setProperty(
        "--tooltip-arrow-top",
        `${Math.max(10, Math.min(center - y, height - 10))}px`,
      );
      element.style.setProperty(
        "--tooltip-arrow-left",
        `${Math.max(10, Math.min((left + right) / 2 - x, width - 10))}px`,
      );
      element.dataset.side = side;
      element.dataset.ready = "true";
    }
    place();
    /** 긴 이름·폰트·모니터 크기가 바뀌면 다시 측정한다. */
    const observer = new ResizeObserver(place);
    observer.observe(element);
    observer.observe(container);
    return () => {
      observer.disconnect();
      /** 나중에 추가된 다른 설명은 남기고 이 안내 연결만 제거한다. */
      const remaining = (hint.anchor.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== tooltipId)
        .join(" ");
      if (remaining) hint.anchor.setAttribute("aria-describedby", remaining);
      else hint.anchor.removeAttribute("aria-describedby");
    };
  }, [container, hint, tooltipId]);
  return { hint, tooltip };
}
