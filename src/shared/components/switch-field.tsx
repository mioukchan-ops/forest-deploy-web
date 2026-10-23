/**
 * @file vastForest-erp/src/shared/components/switch-field.tsx
 * 역할: 단일 켜기/끄기 값을 모든 업무에서 같은 스위치로 표시한다.
 * 입력: 이름·선택값·변경 콜백·비활성/필수 여부. 출력: 키보드와 접근성 도구를 지원하는 스위치.
 * 실패·수정 주의: 저장은 부모의 공통 폼에 맡긴다. 업무 카드의 개별·전체 선택에도 같은 스위치를 사용할 수 있다.
 */
import { ui } from "@/constants/strings/application-strings";
import type { ReactNode } from "react";
/** 네이티브 체크 입력을 사용해 라벨 클릭과 Space 키 동작을 보존한다. */
export function SwitchField({
  label,
  checked,
  onChange,
  disabled = false,
  required = false,
  className = "",
  ariaLabel,
  description,
  leading,
}: {
  /** 스위치가 제어하는 기능 이름이다. */ label: string;
  /** 현재 켜짐 여부다. */ checked: boolean;
  /** 입력 변경을 부모의 편집 상태에 전달한다. */ onChange: (
    checked: boolean,
  ) => void;
  /** 저장/처리 중 조작을 막는다. */ disabled?: boolean;
  /** 동의처럼 반드시 켜야 하는 입력이다. */ required?: boolean;
  /** 설정 목록 등 부모 화면의 배치를 연결한다. */ className?: string;
  /** 반복 카드에서는 해당 항목 이름까지 읽는다. */ ariaLabel?: string;
  /** 사용 가능·필수 등 선택을 돕는 짧은 안내다. */ description?: string;
  /** 선택 손잡이와 문구 사이에 표시할 장식 요소다. */ leading?: ReactNode;
}) {
  return (
    <label
      className={`switch-field ${className}`}
      data-ui-tooltip={required || undefined}
      data-tooltip-label={required ? `${label} · ${ui.required}` : undefined}
    >
      <span>
        {label}
        {description && <small>{description}</small>}
      </span>
      {leading}
      <span className="switch-control">
        <input
          type="checkbox"
          role="switch"
          aria-label={ariaLabel}
          checked={checked}
          disabled={disabled}
          required={required}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="switch-track" aria-hidden="true" />
      </span>
    </label>
  );
}
