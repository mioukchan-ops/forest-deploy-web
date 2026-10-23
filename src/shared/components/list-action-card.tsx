import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "./ui/button";

export type ListAction = { id: string; label: string; icon: LucideIcon; onClick: () => void; visible?: boolean; disabled?: boolean; hint?: string; variant?: "primary" | "secondary" };

export function ListActionCard({ actions, leading, children, label = "목록 작업" }: { actions: ListAction[]; leading?: ReactNode; children?: ReactNode; label?: string }) {
  const visible = actions.filter((action) => action.visible !== false);
  if (!visible.length && !leading && !children) return null;
  return <div className="list-action-card" role="group" aria-label={label}>
    {leading}{children}
    {visible.length > 0 && <div className="list-action-buttons">{visible.map((action) => <Button key={action.id} icon={action.icon} variant={action.variant} disabled={action.disabled} onClick={action.onClick} data-ui-tooltip={action.hint ? true : undefined} data-tooltip-label={action.hint}>{action.label}</Button>)}</div>}
  </div>;
}
