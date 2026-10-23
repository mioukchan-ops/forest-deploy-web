/**
 * @file vastForest-erp/src/shared/hooks/use-brand-cursor.ts
 * 역할: 사용자·관리자 화면의 마우스 위치를 모니터 내부 브랜드 장식 좌표로 변환한다.
 * 입력: 모니터 팝업 컨테이너·현재 경로·공통 동작 설정. 출력: 장식 요소에 연결할 ref.
 * 실패·수정 주의: 업무 입력과 기본 커서를 변경하지 않는다. 멈춤·숨김·화면 이탈 시 프레임과 이벤트를 정리한다.
 */
"use client";
import { useEffect, useRef } from "react";
import { brandCursorSettings } from "@/config/brand-cursor-settings";

/** 좌표 갱신은 DOM 장식에만 적용해 마우스 이동으로 홈페이지 전체를 다시 렌더링하지 않는다. */
export function useBrandCursor(
  /** 스크롤과 무관하게 모니터 안에 장식을 표시할 컨테이너다. */ container:
    | HTMLElement
    | null
    | undefined,
  /** 페이지를 바꾸면 이전 위치의 장식을 숨긴다. */ route: string,
) {
  /** React는 표시 내용, 이 훅은 장식의 위치와 표시 여부만 담당한다. */
  const elementRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    /** 포털이 준비되기 전에는 브라우저 본문에 임시 장식을 만들지 않는다. */
    const element = elementRef.current;
    if (!container || !element) return;
    /** 터치·동작 줄이기 변경을 실행 중에도 반영한다. */
    const settings = brandCursorSettings;
    /** 환경 설정 변경은 다음 마우스 이동부터 적용한다. */
    const media = window.matchMedia(settings.mediaQuery);
    /** 한 번에 하나의 애니메이션 프레임만 예약한다. */
    let frame = 0;
    /** 고주사율 모니터에서도 같은 속도로 따라오기 위한 이전 시각이다. */
    let previousTime = 0;
    /** 화면에 표시된 현재 좌표와 사용자가 이동한 목적 좌표다. */
    let x = 0,
      y = 0,
      targetX = 0,
      targetY = 0;
    /** 숨긴 위치에서 처음 나타날 때는 불필요한 가로지르기 효과를 만들지 않는다. */
    let visible = false;

    /** 배지의 좌표만 변경하며 레이아웃 크기나 스크롤에는 영향을 주지 않는다. */
    function paint() {
      element!.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
    /** 숨긴 장식에 CPU를 쓰지 않고 다음 표시도 새 위치에서 시작한다. */
    function hide() {
      visible = false;
      element!.dataset.visible = "false";
      cancelAnimationFrame(frame);
      frame = 0;
    }
    /** 목적지에 도착할 때까지만 프레임을 이어 부드럽게 따라간다. */
    function animate(time: number) {
      /** 경과 시간에 비례하는 감쇠로 다른 주사율의 속도 차이를 없앤다. */
      const progress =
        1 - Math.exp(-(time - previousTime) / settings.followDuration);
      previousTime = time;
      x += (targetX - x) * progress;
      y += (targetY - y) * progress;
      /** 충분히 가까워지면 정확히 맞추고 정지한다. */
      const settled =
        Math.abs(targetX - x) + Math.abs(targetY - y) < settings.settleDistance;
      if (settled) {
        x = targetX;
        y = targetY;
      }
      paint();
      frame = settled ? 0 : requestAnimationFrame(animate);
    }
    /** 읽기·입력·iframe·팝업을 방해하지 않는 홈페이지의 마우스 이동만 따른다. */
    function move(event: PointerEvent) {
      /** 이벤트를 보낸 실제 화면 요소다. */
      const target = event.target instanceof Element ? event.target : null;
      if (
        !media.matches ||
        event.pointerType !== "mouse" ||
        event.buttons !== 0 ||
        !target?.closest("[data-brand-cursor-scope]") ||
        target.closest(
          "input, textarea, select, [contenteditable], iframe, [data-effect-stage], [data-template-editor]",
        ) ||
        document.activeElement?.matches(
          "input, textarea, select, [contenteditable]",
        ) ||
        container!.querySelector('[role="dialog"]')
      ) {
        hide();
        return;
      }
      /** 모니터 확대·브라우저 크기 변경 뒤의 실제 경계다. */
      const bounds = container!.getBoundingClientRect();
      if (!bounds.width || !bounds.height) {
        hide();
        return;
      }
      /** 브라우저 좌표를 모니터 안쪽의 좌표로 바꾼다. */
      const pointerX =
        ((event.clientX - bounds.left) * container!.clientWidth) / bounds.width;
      /** 스크롤 위치와 무관한 모니터 안쪽 세로 좌표다. */
      const pointerY =
        ((event.clientY - bounds.top) * container!.clientHeight) /
        bounds.height;
      /** 원본 로고와 글자를 포함한 배지 크기다. */
      const width = element!.offsetWidth,
        height = element!.offsetHeight;
      /** 화면 끝에서는 배지를 마우스 반대편으로 배치하고 경계 안에 둔다. */
      const right = container!.clientWidth - width - settings.edgePadding;
      /** 모니터 아래로 배지가 잘리지 않도록 제한할 위치다. */
      const bottom = container!.clientHeight - height - settings.edgePadding;
      targetX = Math.max(
        settings.edgePadding,
        Math.min(
          right,
          pointerX + width + settings.pointerOffset >
            container!.clientWidth - settings.edgePadding
            ? pointerX - width - settings.pointerOffset
            : pointerX + settings.pointerOffset,
        ),
      );
      targetY = Math.max(
        settings.edgePadding,
        Math.min(
          bottom,
          pointerY + height + settings.pointerOffset >
            container!.clientHeight - settings.edgePadding
            ? pointerY - height - settings.pointerOffset
            : pointerY + settings.pointerOffset,
        ),
      );
      if (!visible) {
        x = targetX;
        y = targetY;
        paint();
        visible = true;
        element!.dataset.visible = "true";
      }
      if (!frame) {
        previousTime = performance.now();
        frame = requestAnimationFrame(animate);
      }
    }
    /** iframe·브라우저 밖으로 이동하면 부모 문서에 마지막 배지를 남기지 않는다. */
    function leave(event: PointerEvent) {
      if (
        !event.relatedTarget ||
        event.relatedTarget instanceof HTMLIFrameElement
      )
        hide();
    }
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", leave, { passive: true });
    document.addEventListener("pointerdown", hide, { passive: true });
    document.addEventListener("keydown", hide);
    document.addEventListener("focusin", hide);
    document.addEventListener("scroll", hide, { passive: true, capture: true });
    window.addEventListener("blur", hide);
    window.addEventListener("resize", hide);
    media.addEventListener("change", hide);
    return () => {
      hide();
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("keydown", hide);
      document.removeEventListener("focusin", hide);
      document.removeEventListener("scroll", hide, true);
      window.removeEventListener("blur", hide);
      window.removeEventListener("resize", hide);
      media.removeEventListener("change", hide);
    };
  }, [container, route]);
  return elementRef;
}
