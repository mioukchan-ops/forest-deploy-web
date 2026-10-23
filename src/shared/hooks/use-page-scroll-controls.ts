/** 경로: src/shared/hooks/use-page-scroll-controls.ts. 역할: 위/아래 이동·진행률을 업무 본문에 연결한다. 모달에서는 도구를 숨기고 기본 휠·터치·키보드 스크롤을 유지한다. */
"use client";
import { useEffect, useRef, useState } from "react";
export function usePageScrollControls() {
  const controlsRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const [position, setPosition] = useState({
    visible: false,
    canScrollUp: false,
    canScrollDown: false,
    progress: 0,
    bottom: 16,
    right: 0,
    center: 0,
    travel: 0,
  });
  useEffect(() => {
    const root = controlsRef.current?.closest<HTMLElement>(
      "[data-monitor-scroll]",
    );
    const screen = root?.closest<HTMLElement>(".monitor-screen");
    if (!root || !screen) return;
    let frame = 0;
    let observed: HTMLElement | null = null;
    const resize = new ResizeObserver(schedule);
    function measure() {
      frame = 0;
      const dialogs = screen!.querySelectorAll<HTMLElement>(".modal-overlay");
      const dialog = dialogs.item(dialogs.length - 1);
      const target = dialog ? null : root!.querySelector<HTMLElement>("[data-page-scroll]");
      if (observed !== target) {
        if (observed) {
          observed.removeAttribute("data-scroll-controls-target");
          resize.unobserve(observed);
        }
        observed = target;
        if (target) resize.observe(target);
      }
      targetRef.current = target;
      const visible = Boolean(
        target &&
          target.getClientRects().length &&
          target.scrollHeight > target.clientHeight + 2,
      );
      target?.toggleAttribute("data-scroll-controls-target", visible);
      const outer = screen!.getBoundingClientRect();
      const inset =
        parseFloat(
          getComputedStyle(root!).getPropertyValue(
            "--scroll-controls-rail-inset",
          ),
        ) || 0;
      const bounds = target?.getBoundingClientRect();
      const scaleX = outer.width / screen!.clientWidth || 1,
        scaleY = outer.height / screen!.clientHeight || 1;
      const progress = target
        ? Math.max(
            0,
            Math.min(
              1,
              target.scrollTop /
                Math.max(1, target.scrollHeight - target.clientHeight),
            ),
          )
        : 0;
      setPosition({
        visible,
        progress,
        canScrollUp: visible && progress > 0.002,
        canScrollDown: visible && progress < 0.998,
        bottom: bounds
          ? Math.max(16, (outer.bottom - bounds.bottom) / scaleY + 16)
          : 16,
        right:
          bounds && target
            ? Math.max(
                inset,
                (outer.right - bounds.left) / scaleX -
                  target.clientWidth -
                  target.clientLeft +
                  inset,
              )
            : inset,
        center: bounds
          ? (bounds.left + bounds.width / 2 - outer.left) / scaleX
          : 0,
        travel: target ? Math.max(0, target.clientHeight - 160) : 0,
      });
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    const mutation = new MutationObserver(schedule);
    mutation.observe(screen, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    resize.observe(root);
    resize.observe(screen);
    screen.addEventListener("scroll", schedule, { capture: true, passive: true });
    screen.addEventListener("load", schedule, true);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      mutation.disconnect();
      resize.disconnect();
      observed?.removeAttribute("data-scroll-controls-target");
      screen.removeEventListener("scroll", schedule, true);
      screen.removeEventListener("load", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  function scrollToEdge(edge: "top" | "bottom") {
    const target = targetRef.current;
    if (!target) return;
    target.scrollTo({
      top: edge === "top" ? 0 : target.scrollHeight,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    target.focus({ preventScroll: true });
  }
  return { controlsRef, position, scrollToEdge };
}
