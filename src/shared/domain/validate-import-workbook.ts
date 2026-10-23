// Adapted from D:/vastForest-erp/packages/common-core/src/workbook-archive.ts.
// Check declared ZIP sizes and entries before ExcelJS expands an XLSX file.
export function validateImportWorkbook(buffer: ArrayBuffer) {
  if (buffer.byteLength < 22 || buffer.byteLength > 2_000_000) throw new Error("엑셀 파일 크기를 확인해 주세요.");
  const view = new DataView(buffer);
  let end = -1;
  for (let index = buffer.byteLength - 22; index >= Math.max(0, buffer.byteLength - 65557); index--) {
    if (view.getUint32(index, true) === 0x06054b50 && index + 22 + view.getUint16(index + 20, true) === buffer.byteLength) { end = index; break; }
  }
  if (end < 0 || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) throw new Error("엑셀 파일 형식을 확인해 주세요.");
  const count = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  if (!count || count > 100 || view.getUint16(end + 8, true) !== count || cursor + view.getUint32(end + 12, true) !== end) throw new Error("엑셀 파일 구성을 확인해 주세요.");
  const directoryStart = cursor;
  const names = new Set<string>();
  let expandedTotal = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("엑셀 파일 형식을 확인해 주세요.");
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressed = view.getUint32(cursor + 20, true);
    const expanded = view.getUint32(cursor + 24, true);
    const nameSize = view.getUint16(cursor + 28, true);
    const extraSize = view.getUint16(cursor + 30, true);
    const commentSize = view.getUint16(cursor + 32, true);
    const local = view.getUint32(cursor + 42, true);
    if (flags & 1 || ![0, 8].includes(method) || expanded === 0xffffffff || cursor + 46 + nameSize + extraSize + commentSize > end || local + 30 > directoryStart || view.getUint32(local, true) !== 0x04034b50) throw new Error("지원하지 않는 엑셀 파일입니다.");
    expandedTotal += expanded;
    if (expandedTotal > 12_000_000) throw new Error("압축을 푼 엑셀 파일이 너무 큽니다.");
    const name = new TextDecoder().decode(new Uint8Array(buffer, cursor + 46, nameSize));
    if (names.has(name) || /vbaProject\.bin$/i.test(name)) throw new Error("지원하지 않는 엑셀 파일입니다.");
    names.add(name);
    const localNameSize = view.getUint16(local + 26, true);
    const offset = local + 30 + localNameSize + view.getUint16(local + 28, true);
    if (offset + compressed > directoryStart || view.getUint16(local + 8, true) !== method || view.getUint16(local + 6, true) !== flags || new TextDecoder().decode(new Uint8Array(buffer, local + 30, localNameSize)) !== name) throw new Error("엑셀 파일 형식을 확인해 주세요.");
    cursor += 46 + nameSize + extraSize + commentSize;
  }
  if (cursor !== end) throw new Error("엑셀 파일 형식을 확인해 주세요.");
}
