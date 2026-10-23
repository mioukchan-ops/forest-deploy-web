/**
 * @file src/shared/components/dialog-scroll-cue.tsx
 * 역할: 공통 대화상자 또는 전달받은 목록의 스크롤 영역에 마우스 안내를 표시한다.
 * 입력: 안내 문구와 선택적인 대상 ref. 출력: 내용이 넘칠 때만 나타나는 기존 안내와 숨겨진 스크롤바.
 * 수정 주의: 휠·터치·키보드 스크롤은 막지 않으며 대상 바깥의 스크롤을 건드리지 않는다.
 */
"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ChevronDown, ChevronUp, Mouse } from "lucide-react";

type Direction = "none" | "down" | "up";

export function DialogScrollCue({ label, targetRef }: { label: string; targetRef?: RefObject<HTMLElement | null> }) {
  const cue = useRef<HTMLSpanElement>(null);
  const [direction, setDirection] = useState<Direction>("none");

  useEffect(() => {
    const root = targetRef?.current ?? cue.current?.closest<HTMLElement>(
      '[data-dialog-panel], [data-slot="dialog-content"]',
    );
    if (!root) return;
    let target: HTMLElement | null = null;
    let frame = 0;
    const resize = new ResizeObserver(schedule);

    function measure() {
      const candidates = targetRef ? [root!] : [
        root!,
        ...root!.querySelectorAll<HTMLElement>("*"),
      ];
      const found = candidates.find((element) => {
        if (
          element === cue.current ||
          cue.current?.contains(element) ||
          /^(TEXTAREA|SELECT)$/.test(element.tagName) ||
          !element.getClientRects().length
        )
          return false;
        const overflow = getComputedStyle(element).overflowY;
        return (
          (overflow === "auto" || overflow === "scroll") &&
          element.scrollHeight > element.clientHeight + 2
        );
      });
      const next =
        found ??
        (target &&
        root!.contains(target) &&
        ["auto", "scroll"].includes(getComputedStyle(target).overflowY)
          ? target
          : null);
      if (target !== next) {
        if (target) {
          target.removeAttribute("data-dialog-scroll-target");
          resize.unobserve(target);
        }
        target = next;
        if (target) {
          target.setAttribute("data-dialog-scroll-target", "");
          if (target !== root) resize.observe(target);
        }
      }
      const hasOverflow =
        !!target && target.scrollHeight > target.clientHeight + 2;
      const remaining = target
        ? target.scrollHeight - target.clientHeight - target.scrollTop
        : 0;
      const nextDirection: Direction = !hasOverflow
        ? "none"
        : remaining <= 2 && !!target && target.scrollTop > 1
          ? "up"
          : "down";
      setDirection((current) =>
        current === nextDirection ? current : nextDirection,
      );
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }

    resize.observe(root);
    const mutations = new MutationObserver(schedule);
    mutations.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    root.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      target?.removeAttribute("data-dialog-scroll-target");
      resize.disconnect();
      mutations.disconnect();
      root.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [targetRef]);

  return (
    <span
      ref={cue}
      className="dialog-scroll-cue"
      data-direction={direction}
      role="img"
      aria-label={label}
      title={label}
    >
      <Mouse aria-hidden="true" />
      {direction === "up" ? (
        <ChevronUp aria-hidden="true" />
      ) : (
        <ChevronDown aria-hidden="true" />
      )}
    </span>
  );
}
