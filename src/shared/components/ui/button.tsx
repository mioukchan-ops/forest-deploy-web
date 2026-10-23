/** 경로: src/shared/components/ui/button.tsx. 역할: 버튼 종류·크기·기본 제출 여부를 공통화한다. 입력: variant/size와 button 속성. 출력: Forest 공통 동작/정렬을 사용하는 버튼. 주의: 폼 제출은 type=submit을 명시한다. shadcn 구성 출처: docs/SHADCN_UI.md. */
import {
  Children,
  Fragment,
  isValidElement,
  type ComponentProps,
  type ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import { buttonActionIcon } from "./button-icon";
function labelOf(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) =>
      typeof child === "string" || typeof child === "number"
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? labelOf(child.props.children)
          : "",
    )
    .join("");
}
function hasAdornment(children: ReactNode): boolean {
  return Children.toArray(children).some(
    (child) =>
      isValidElement<{ children?: ReactNode }>(child) &&
      (child.type === "svg" ||
        (typeof child.type !== "string" && child.type !== Fragment) ||
        hasAdornment(child.props.children)),
  );
}
function buttonContent(children: ReactNode): ReactNode[] {
  const content: ReactNode[] = [];
  let text = "";
  const flush = () => {
    if (text) content.push(<span className="button-label" key={`label-${content.length}`}>{text}</span>);
    text = "";
  };
  for (const child of Children.toArray(children)) {
    if (typeof child === "string" || typeof child === "number") text += String(child);
    else {
      flush();
      content.push(child);
    }
  }
  flush();
  return content;
}
export function Button({
  variant,
  size = "default",
  type = "button",
  className = "",
  children,
  icon,
  iconPosition = "start",
  ...props
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary";
  size?: "default" | "icon";
  /** 자동 문구 아이콘을 교체하거나 null로 생략한다. 기존 자식 아이콘은 중복하지 않는다. */
  icon?: LucideIcon | null;
  /** 다음 페이지처럼 이동 방향이 있는 버튼은 문구 뒤에 아이콘을 둔다. */
  iconPosition?: "start" | "end";
}) {
  const Icon =
    icon === undefined
      ? size !== "icon" && !hasAdornment(children)
        ? buttonActionIcon(props["aria-label"] ?? labelOf(children))
        : undefined
      : icon;
  const tone =
    variant ?? (/\b(primary|secondary)\b/.test(className) ? "" : "secondary");
  return (
    <button
      data-slot="button"
      type={type}
      className={`${size === "icon" ? "icon-button" : "button"} ${tone} ${className}`}
      {...props}
    >
      {Icon && iconPosition === "start" && (
        <Icon size={16} aria-hidden="true" />
      )}
      {size === "icon" ? children : buttonContent(children)}
      {Icon && iconPosition === "end" && <Icon size={16} aria-hidden="true" />}
    </button>
  );
}
