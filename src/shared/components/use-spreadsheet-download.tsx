"use client";
import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { useExclusiveAction } from "@/shared/hooks/use-exclusive-action";
import { Modal } from "./modal";
import { Button } from "./ui/button";
import type { ListAction } from "./list-action-card";
import { useInteraction } from "./interaction-provider";

export function useSpreadsheetDownload(download: (format: "xlsx" | "csv") => Promise<void>, disabled = false, description = "현재 검색 조건의 전체 결과를 다운로드합니다.") {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<"xlsx" | "csv">("xlsx");
  const { busy, run } = useExclusiveAction();
  const { confirm } = useInteraction();
  async function cancel() {
    if (!busy && await confirm("엑셀 다운로드를 취소할까요?")) setOpen(false);
  }
  const action: ListAction = { id: "excel-download", label: "엑셀 다운로드", icon: FileSpreadsheet, hint: description, disabled: disabled || busy, onClick: () => setOpen(true) };
  return { action, dialog: open && <Modal small title="엑셀 다운로드" onClose={() => { void cancel(); }}>
    <div className="modal-body"><label className="erp-field"><span className="sr-only">파일 형식</span><select aria-label="파일 형식" value={format} disabled={busy} onChange={(event) => setFormat(event.target.value as typeof format)}><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV (.csv)</option></select></label><p className="form-hint">{description}</p></div>
    <footer className="modal-footer"><Button disabled={busy} onClick={() => void cancel()}>취소</Button><Button icon={FileSpreadsheet} variant="primary" disabled={busy || disabled} onClick={() => { void run(async () => { await download(format); setOpen(false); }); }}>{busy ? "다운로드 중" : "다운로드"}</Button></footer>
  </Modal> };
}
