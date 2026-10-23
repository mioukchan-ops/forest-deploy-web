export type SpreadsheetColumn<T> = { header: string; value: (row: T) => string | number | null | undefined };

export async function downloadSpreadsheet<T>(filename: string, rows: T[], columns: SpreadsheetColumn<T>[], format: "xlsx" | "csv", complete = false) {
  if (!complete && rows.length >= 1000) throw new Error("조회 결과가 1,000건 이상입니다. 전체 결과를 확인할 수 없어 일부만 다운로드하지 않습니다. 기간이나 검색 조건을 좁혀 주세요.");
  if (rows.length > 3000) throw new Error("3,000건을 초과하는 결과는 다운로드할 수 없습니다.");
  const values = rows.map((row) => columns.map((column) => column.value(row) ?? ""));
  let blob: Blob;
  if (format === "csv") {
    const quote = (value: string | number) => {
      const text = String(value);
      const safe = typeof value === "string" && /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    blob = new Blob(["\uFEFF", [columns.map((column) => column.header), ...values].map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  } else {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("조회 결과");
    sheet.columns = columns.map((column) => ({ header: column.header, key: column.header, width: Math.max(16, Math.min(32, column.header.length * 2 + 12)) }));
    values.forEach((row) => sheet.addRow(row));
    sheet.getRow(1).font = { bold: true };
    const buffer = await workbook.xlsx.writeBuffer();
    blob = new Blob([buffer as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filename}.${format}`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
