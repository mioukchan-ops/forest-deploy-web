/**
 * @file vastForest-erp/src/shared/components/sidebar-toggle-button.tsx
 * 역할: 좌우 사이드바 접기/펼치기 버튼의 아이콘과 접근성 이름을 통일한다.
 * 입력: 방향·열림 상태·대상 ID·변경 함수. 출력: 설명이 있는 아이콘 버튼.
 * 실패·수정 주의: 열림 상태는 부모에서 관리하고 업무 내용은 이 버튼이 변경하지 않는다.
 */
import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { ui } from "@/constants/strings/application-strings";
/** 마우스 설명과 보조 기술 이름이 실제 동작과 같도록 만든다. */
export function SidebarToggleButton({
  side,
  expanded,
  controls,
  onToggle,
  className = "",
  customLabel,
}: {
  /** 패널 방향이다. */ side: "left" | "right";
  /** 현재 펼쳐진 상태다. */ expanded: boolean;
  /** 제어하는 패널 ID다. */ controls: string;
  /** 방향별 열기/닫기 동작이다. */ onToggle: () => void;
  /** PC와 모바일 표시 위치를 정하는 추가 클래스다. */ className?: string;
  /** 편집기 등 다른 업무의 접근성 이름을 전달한다. */ customLabel?: string;
}) {
  /** 좌우와 현재 상태에 맞는 중앙 문구다. */
  const label =
    customLabel ||
    (side === "left"
      ? expanded
        ? ui.collapseMenu
        : ui.expandMenu
      : expanded
        ? ui.collapseTasks
        : ui.expandTasks);
  /** 표시 상태와 일치하는 패널 아이콘이다. */
  const Icon =
    side === "left"
      ? expanded
        ? PanelLeftClose
        : PanelLeftOpen
      : expanded
        ? PanelRightClose
        : PanelRightOpen;
  return (
    <button
      type="button"
      className={`icon-button sidebar-toggle ${className}`}
      data-ui-tooltip
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onToggle}
    >
      <Icon size={19} aria-hidden="true" />
    </button>
  );
}
