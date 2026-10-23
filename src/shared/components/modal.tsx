/**
 * @file vastForest-erp/src/shared/components/modal.tsx
 * 역할: 모든 대화상자를 모니터 내부에 배치하고 키보드 초점을 관리한다.
 * 입력: 제목·내용·닫기 처리. 출력: 프레임 안의 접근 가능한 모달.
 * 실패·수정 주의: body로 포털을 보내지 않는다. 중첩 확인창은 가장 위의 창만 ESC를 처리한다.
 */
"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useMonitorPortalContainer } from "@/components/layout/monitor-portal-provider";
import { ui } from "@/constants/strings/application-strings";
import { DialogScrollCue } from "./dialog-scroll-cue";
/** 모니터 컨테이너가 준비된 뒤에만 대화상자를 그린다. */
export function Modal({
  title,
  headerContent,
  children,
  onClose,
  small = false,
  wide = false,
  fullScreen = false,
  variant = "default",
  initialFocusSelector,
  anchor,
  id,
  detail = false,
}: {
  /** 창 제목이다. */ title: string;
  /** 조회 상세에만 공통 카드 표면/간격을 연결한다. 편집 폼·달력에는 적용하지 않는다. */ detail?: boolean;
  /** 달력의 선택적 기준이며 여유 공간에 따라 위/아래로 배치하고 모니터 경계를 지킨다. */ anchor?: RefObject<HTMLElement | null>;
  /** 열기 버튼과 대화상자를 연결할 식별자다. */ id?: string;
  /** 제목의 접근성 이름을 유지하면서 특정 창에서만 바꿀 머리글 내용이다. */ headerContent?: ReactNode;
  /** 창 내용이다. */ children: ReactNode;
  /** 취소/닫기 처리다. */ onClose: () => void;
  /** 간단한 확인창 폭이다. */ small?: boolean;
  /** 표·전표처럼 여러 열을 읽는 업무의 넓은 창이며 모니터 경계를 지킨다. */ wide?: boolean;
  /** 브라우저가 아닌 현재 모니터 내부를 채우며 기존 창 크기는 바꾸지 않는다. */ fullScreen?: boolean;
  /** 달력 등 복합 입력의 시작 초점이며 생략하면 기존 첫 조작 요소를 사용한다. */ initialFocusSelector?: string;
  /** 공통 알림 카드가 제목과 닫기까지 제공하는 경우 기본 머리글을 생략한다. */ variant?:
    | "default"
    | "feedback";
}) {
  /** 업무 화면과 같은 프레임의 포털이다. */
  const container = useMonitorPortalContainer();
  /** 이 모달의 키보드 초점 범위다. */
  const panel = useRef<HTMLDivElement>(null);
  /** 효과 재등록 없이 최신 닫기 동작을 쓴다. */
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    if (!anchor?.current || !container || !panel.current) return;
    const element = panel.current;
    // 압축 후 ResizeObserver가 다시 호출돼도 축소된 높이를 원래 높이로 오인하지 않는다.
    let expandedHeight = 0;
    function place() {
      const bounds = container!.getBoundingClientRect();
      const input = anchor!.current!.getBoundingClientRect();
      const scaleX = bounds.width / container!.clientWidth || 1;
      const scaleY = bounds.height / container!.clientHeight || 1;
      const width = Math.min(
        container!.clientWidth - 16,
        Math.max(280, input.width / scaleX),
      );
      element.style.width = `${width}px`;
      element.style.left = `${Math.max(8, Math.min((input.left - bounds.left) / scaleX, container!.clientWidth - width - 8))}px`;
      const viewport = window.visualViewport;
      const top = Math.max(
        8,
        ((viewport?.offsetTop ?? 0) - bounds.top) / scaleY + 8,
      );
      const bottom = Math.min(
        container!.clientHeight - 8,
        ((viewport?.offsetTop ?? 0) +
          (viewport?.height ?? innerHeight) -
          bounds.top) /
          scaleY -
          8,
      );
      // 휴일 문구·글꼴·키보드에 따라 실제 높이가 달라지므로 임의의 430px 기준으로 자르지 않는다.
      const available = Math.max(32, bottom - top);
      element.style.maxHeight = "none";
      element.dataset.compactCalendar = "false";
      // flex 본문은 화면 높이로 줄어들 수 있어 패널 높이만으로 넘침을 판단하지 않는다.
      const calendar = element.querySelector<HTMLElement>(
        ".date-picker-dialog",
      );
      const naturalHeight =
        element.offsetHeight +
        (calendar ? calendar.scrollHeight - calendar.clientHeight : 0);
      expandedHeight = Math.max(expandedHeight, naturalHeight);
      element.dataset.compactCalendar = String(expandedHeight > available);
      element.style.maxHeight = `${available}px`;
      const height = element.offsetHeight;
      const below = (input.bottom - bounds.top) / scaleY + 6;
      const above = (input.top - bounds.top) / scaleY - height - 6;
      const preferred =
        below + height <= bottom
          ? below
          : above >= top
            ? above
            : top + (available - height) / 2;
      element.style.top = `${Math.max(top, Math.min(preferred, bottom - height))}px`;
    }
    place();
    const resize = new ResizeObserver(place);
    resize.observe(container);
    resize.observe(anchor.current);
    resize.observe(element);
    container.parentElement?.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      resize.disconnect();
      container.parentElement?.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [anchor, container]);
  useEffect(() => {
    if (!container) return;
    const currentPanel = panel.current;
    const focusable = (element: HTMLElement | null) =>
      Array.from(
        element?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"],[contenteditable="true"]',
        ) ?? [],
      ).filter(
        (control) => control.getClientRects().length && control.tabIndex >= 0,
      );
    /** 닫은 뒤 돌아갈 기존 입력 요소다. */
    const previous = document.activeElement as HTMLElement | null;
    /** 첫 입력/버튼으로 초점을 이동한다. */
    const timer = setTimeout(() => {
      /** 지정한 대상이 없으면 기존 공통 초점 규칙을 유지한다. */
      const target =
        (initialFocusSelector
          ? panel.current?.querySelector<HTMLElement>(initialFocusSelector)
          : null) ??
        focusable(panel.current)[0];
      target?.focus({ preventScroll: true });
    }, 0);
    /** 가장 위의 대화상자에서만 초점과 ESC를 관리한다. */
    function keydown(event: KeyboardEvent) {
      if (
        Array.from(container!.querySelectorAll("[data-dialog-panel]")).at(
          -1,
        ) !== panel.current
      )
        return;
      if (event.key === "Escape") {
        // 테마 선택기의 Escape는 먼저 목록만 닫는다. 작성창의 미저장 확인까지 열지 않는다.
        if (
          CSS.supports("selector(select:open)") &&
          panel.current?.querySelector("select:open")
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        close.current();
      }
      if (event.key === "Tab") {
        /** 비활성/숨김 요소는 초점 순서에서 제외한다. */
        const controls = focusable(panel.current);
        /** Tab 순환의 첫 포커스 대상이다. */
        const first = controls[0];
        /** 역방향 Tab 순환의 마지막 포커스 대상이다. */
        const last = controls.at(-1);
        if (!panel.current?.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", keydown);
      // 확인창의 실행 버튼이 비활성 상태여도 남아 있는 편집창 안으로 복귀한다.
      queueMicrotask(() => {
        const remaining = Array.from(
          container.querySelectorAll<HTMLElement>("[data-dialog-panel]"),
        ).filter((element) => element !== currentPanel).at(-1);
        if (previous?.isConnected && (!remaining || remaining.contains(previous))) {
          previous.focus({ preventScroll: true });
        }
        if (remaining && !remaining.contains(document.activeElement)) {
          focusable(remaining)[0]?.focus({ preventScroll: true });
        }
      });
    };
  }, [container, initialFocusSelector]);
  if (!container) return null;
  return createPortal(
    <div
      className={`modal-overlay ${fullScreen ? "modal-overlay-fullscreen" : ""} ${anchor ? "modal-overlay-anchored" : ""}`}
      onPointerDown={(event) => {
        if (anchor && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`modal-panel ${small ? "modal-small" : ""} ${wide ? "modal-wide" : ""} ${fullScreen ? "modal-fullscreen" : ""} ${variant === "feedback" ? "modal-feedback" : ""}`}
        ref={panel}
        id={id}
        data-dialog-panel
        data-detail-view={detail || undefined}
        data-tooltip-placement="bottom"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {variant === "default" && (
          <header className="modal-header">
            <h2>{headerContent ?? title}</h2>
            {!anchor && <DialogScrollCue label={ui.dialogScrollHint} />}
            <button
              type="button"
              className="icon-button dialog-dismiss-control"
              aria-label={ui.close}
              data-ui-tooltip
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </header>
        )}
        {children}
      </div>
    </div>,
    container,
  );
}
