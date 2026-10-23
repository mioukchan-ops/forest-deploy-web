import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function DashboardTitle({ icon: Icon, month, children }: { icon: LucideIcon; month?: string; children: ReactNode }) {
  return <h2 className="dong-dashboard-title"><Icon size={18} aria-hidden="true" />{month && <span className="dong-dashboard-month">{month}</span>}<span>{children}</span></h2>;
}
