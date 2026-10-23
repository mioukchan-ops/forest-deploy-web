import type { CellValue } from "exceljs";
import { validateImportWorkbook } from "./validate-import-workbook";

export type ImportTable = { headings: string[]; rows: { number: number; values: string[] }[] };

export async function readImportWorkbook(file: File, headings: string[], maxRows = 200): Promise<ImportTable> {
  if (!file.name.toLowerCase().endsWith(".xlsx") || !file.size || file.size > 2_000_000) throw new Error("2MB 이하의 .xlsx 파일을 선택해 주세요.");
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const buffer = await file.arrayBuffer();
  validateImportWorkbook(buffer);
  try { await workbook.xlsx.load(buffer); } catch { throw new Error("엑셀 파일을 읽지 못했습니다."); }
  if (workbook.worksheets.length !== 1) throw new Error("시트가 하나인 파일만 업로드할 수 있습니다.");
  const sheet = workbook.worksheets[0];
  if (sheet.rowCount > maxRows + 1 || sheet.columnCount > headings.length) throw new Error(`한 번에 ${maxRows}행까지 업로드할 수 있습니다.`);
  const text = (value: CellValue): string => {
    if (value == null) return "";
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
    if (typeof value === "string") return value.trim();
    if (typeof value === "object" && "text" in value && typeof value.text === "string") return value.text.trim();
    throw new Error("수식이나 지원하지 않는 셀 형식이 있습니다. 값을 붙여 넣어 주세요.");
  };
  const actual = headings.map((_, index) => text(sheet.getRow(1).getCell(index + 1).value));
  if (actual.some((item, index) => item !== headings[index])) throw new Error(`첫 줄 항목은 ${headings.join(" · ")} 순서여야 합니다.`);
  const rows = Array.from({ length: sheet.rowCount - 1 }, (_, index) => ({ number: index + 2, values: headings.map((_, column) => text(sheet.getRow(index + 2).getCell(column + 1).value)) }))
    .filter((row) => row.values.some(Boolean));
  if (!rows.length) throw new Error("업로드할 행이 없습니다.");
  return { headings, rows };
}
