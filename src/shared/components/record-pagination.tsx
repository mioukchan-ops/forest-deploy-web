import { Button } from "./ui/button";

export function RecordPagination({ page, total, pageSize, change, busy = false, label }: { page: number; total: number; pageSize: number; change: (page: number) => void; busy?: boolean; label: string }) {
  return <nav className="record-pagination" aria-label={`${label} 페이지`}>
    <Button disabled={busy || page <= 1} onClick={() => change(page - 1)}>이전</Button>
    <span>{page.toLocaleString("ko-KR")} / {Math.max(1, Math.ceil(total / pageSize)).toLocaleString("ko-KR")} 페이지</span>
    <Button disabled={busy || page * pageSize >= total} onClick={() => change(page + 1)} iconPosition="end">다음</Button>
  </nav>;
}
