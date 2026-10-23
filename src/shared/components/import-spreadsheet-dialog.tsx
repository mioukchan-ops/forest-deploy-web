"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { Modal } from "./modal";
import { Button } from "./ui/button";
import { downloadSpreadsheet } from "@/shared/domain/download-spreadsheet";
import { readImportWorkbook, type ImportTable } from "@/shared/domain/read-import-workbook";
import { useInteraction } from "@/shared/components/interaction-provider";

export function ImportSpreadsheetDialog<T>({ title, headings, example, parse, save, onClose, maxRows = 200, hint, numericHeadings = [] }: {
  title: string; headings: string[]; example: string[];
  parse: (values: string[], line: number) => T;
  save: (rows: T[]) => Promise<void | boolean>; onClose: () => void; maxRows?: number; hint?: string; numericHeadings?: string[];
}) {
  const { confirm } = useInteraction();
  const [table, setTable] = useState<ImportTable | null>(null);
  const [fileName, setFileName] = useState("");
  const [valid, setValid] = useState<T[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function select(file?: File) {
    setTable(null); setValid([]); setErrors([]);
    if (!file) return;
    try {
      const next = await readImportWorkbook(file, headings, maxRows);
      const accepted: T[] = []; const rejected: string[] = [];
      for (const row of next.rows) {
        try { accepted.push(parse(row.values, row.number)); }
        catch (cause) { rejected.push(`${row.number}행: ${cause instanceof Error ? cause.message : "값을 확인해 주세요."}`); }
      }
      setTable(next); setValid(accepted); setErrors(rejected);
    } catch (cause) { setErrors([cause instanceof Error ? cause.message : "파일을 확인해 주세요."]); }
  }
  async function submit() {
    if (busy || !valid.length || errors.length) return;
    setBusy(true);
    try { if (await save(valid) !== false) onClose(); }
    catch (cause) { setErrors([cause instanceof Error ? cause.message : "업로드에 실패했습니다. 다시 조회해 주세요."]); }
    finally { setBusy(false); }
  }
  async function cancel() {
    if (busy) return;
    if (await confirm(`${title} 엑셀 업로드를 취소할까요?`, fileName ? `선택한 ${fileName} 파일의 검증 결과가 사라집니다.` : "")) onClose();
  }
  return <Modal wide title={`${title} 엑셀 업로드`} onClose={() => { void cancel(); }}><div className="modal-body dong-import-dialog">
    <p className="form-hint">서식을 내려받아 값을 입력한 뒤 .xlsx 파일을 선택해 주세요. 한 번에 최대 {maxRows}행을 확인합니다.</p>
    {hint && <p className="form-hint">{hint}</p>}
    <div className="action-strip"><Button onClick={() => void downloadSpreadsheet(`${title}-업로드-서식`, [example], headings.map((header, index) => ({ header, value: (row) => row[index] })), "xlsx", true)}>서식 다운로드</Button></div>
    <label className="dong-import-file"><input className="sr-only" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="엑셀 파일 선택" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; setFileName(file?.name || ""); void select(file); event.target.value = ""; }} /><span className="button secondary"><Upload size={16} aria-hidden="true" />파일 선택</span><span className="dong-import-file-name">{fileName || "선택한 파일 없음"}</span></label>
    {table && <><p className="form-hint">{table.rows.length.toLocaleString("ko-KR")}행 중 {valid.length.toLocaleString("ko-KR")}행 검증 완료</p><div className="dong-import-preview"><table><thead><tr><th>행</th>{headings.map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{table.rows.slice(0, 20).map((row) => <tr key={row.number}><td>{row.number}</td>{row.values.map((value, index) => <td key={index} className={numericHeadings.includes(headings[index]) ? "numeric-cell" : undefined}>{value}</td>)}</tr>)}</tbody></table></div>{table.rows.length > 20 && <p className="form-hint">미리보기는 처음 20행입니다. 모든 행을 검증해 저장합니다.</p>}</>}
    {!!errors.length && <div className="erp-error" role="alert">{errors.slice(0, 20).map((error) => <p key={error}>{error}</p>)}{errors.length > 20 && <p>추가 오류 {errors.length - 20}건</p>}</div>}
    <div className="form-actions"><Button disabled={busy} onClick={() => void cancel()}>취소</Button><Button variant="primary" disabled={busy || !valid.length || !!errors.length} onClick={() => void submit()}>{busy ? "저장 중" : `${valid.length}건 저장`}</Button></div>
  </div></Modal>;
}
