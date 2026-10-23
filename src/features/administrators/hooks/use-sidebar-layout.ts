/**
 * @file vastForest-erp/src/features/administrators/hooks/use-sidebar-layout.ts
 * 역할: PC의 아이콘 접기와 작은 화면의 사이드바 열기를 업무 화면과 독립적으로 관리한다.
 * 입력: 관리자 식별자. 출력: 좌우 표시 상태·토글·작은 화면 닫기 동작.
 * 실패·수정 주의: 업무 자식을 재생성하지 않는다. 브라우저 저장이 막혀도 토글은 동작한다.
 */
"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { administratorNavigationSettings } from "@/config/administrator-navigation-settings";
/** PC와 달리 터치 기기는 방향을 바꿔도 오버레이 메뉴를 사용한다. */
function compactSnapshot() {
  return window.matchMedia(administratorNavigationSettings.compactQuery)
    .matches;
}
/** 서버와 첫 hydration은 같은 상태를 사용하며 초기 화면 배치는 같은 조건의 CSS가 담당한다. */
function compactServerSnapshot() {
  return false;
}
/** 한 미디어 조건의 변경만 구독한다. */
function subscribeCompact(listener: () => void) {
  /** 입력 환경 변경을 감지할 단일 미디어 쿼리다. */
  const media = window.matchMedia(administratorNavigationSettings.compactQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
/** 현재 브라우저의 관리자별 보기 선호이며 DB 권한·업무 설정과 분리한다. */
type CollapsedSides = {
  /** 왼쪽 메뉴를 아이콘으로 표시한다. */ left: boolean;
  /** 오른쪽 도구를 아이콘으로 표시한다. */ right: boolean;
};
/** 작은 화면 열기는 일시 상태, PC 접기는 개인 브라우저 선호로 관리한다. */
export function useSidebarLayout(administratorId: string) {
  /** 화면 폭뿐 아니라 실제 터치 입력 기준을 공유한다. */
  const compact = useSyncExternalStore(
    subscribeCompact,
    compactSnapshot,
    compactServerSnapshot,
  );
  /** SSR 첫 화면과 같은 기본값으로 시작한다. */
  const [collapsed, setCollapsed] = useState<CollapsedSides>({
    left: false,
    right: false,
  });
  /** 화면 크기가 바뀌어도 PC 선호를 덮어쓰지 않는 오버레이 상태다. */
  const [overlay, setOverlay] = useState<"left" | "right" | null>(null);
  /** 저장값을 읽기 전에 기본값으로 덮어쓰지 않게 한다. */
  const loadedKey = useRef("");
  /** 계정을 바꾸면 이전 계정의 보기 선호를 사용하지 않는다. */
  const storageKey = `forest-deploy:sidebars:${administratorId}`;
  useEffect(() => {
    try {
      /** 필요한 불리언 필드만 사용해 오래되거나 잘못된 저장값을 무시한다. */
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<CollapsedSides> | null;
      setCollapsed({
        left: saved?.left === true,
        right: saved?.right === true,
      });
    } catch {
      setCollapsed({ left: false, right: false });
    }
    loadedKey.current = storageKey;
  }, [storageKey]);
  /** 토글 시점에만 저장해 화면 크기 변경이나 재조회가 사용자 선호를 바꾸지 않게 한다. */
  function toggleCollapsed(side: keyof CollapsedSides) {
    setCollapsed((current) => {
      /** 좌우 중 선택한 쪽만 변경한다. */
      const next = { ...current, [side]: !current[side] };
      if (loadedKey.current === storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* 저장 불가 환경에서도 현재 화면의 조작은 유지한다. */
        }
      }
      return next;
    });
  }
  /** CSS와 같은 반응형 기준으로 PC 접기와 작은 화면 열기를 구분한다. */
  function toggle(side: keyof CollapsedSides) {
    if (compactSnapshot())
      setOverlay((current) => (current === side ? null : side));
    else toggleCollapsed(side);
  }
  useEffect(() => {
    /** ESC는 열려 있는 오버레이만 닫으며 업무 입력은 그대로 둔다. */
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector('[role="dialog"]'))
        setOverlay(null);
    }
    /** 데스크톱으로 돌아갈 때 이전 모바일 패널을 다시 열지 않는다. */
    function resized() {
      if (
        !window.matchMedia(administratorNavigationSettings.compactQuery).matches
      )
        setOverlay(null);
    }
    document.addEventListener("keydown", dismiss);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", resized);
    };
  }, []);
  /** 메뉴 이동·배경 클릭에서 작은 화면 패널만 닫는다. */
  function closeOverlay() {
    setOverlay(null);
  }
  return {
    // PC 선호는 원래 상태에 보존하고 모바일 서랍에는 항상 이름과 전체 도구를 표시한다.
    collapsed: compact ? { left: false, right: false } : collapsed,
    overlay: compact ? overlay : null,
    compact,
    toggle,
    closeOverlay,
  };
}
