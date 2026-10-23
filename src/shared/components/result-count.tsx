import type { ReactNode } from "react";
import { ListFilter } from "lucide-react";

export function ResultCount({ total, children }: { total: number; children?: ReactNode }) {
  return <p className="result-count" role="status"><ListFilter size={18} aria-hidden="true" /><span>전체 <strong>{total.toLocaleString("ko-KR")}</strong>건</span>{children && <span className="result-count-detail">{children}</span>}</p>;
}
