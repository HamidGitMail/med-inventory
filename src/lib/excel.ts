import "server-only";

import ExcelJS from "exceljs";

type Cell = string | number | null | undefined;

/** Build an .xlsx workbook with one sheet and return it as a Uint8Array. */
export async function buildExcel(sheetName: string, header: string[], rows: Cell[][]): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);

  const headerRow = ws.addRow(header);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F0FE" } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFB0BEC5" } } };
  });

  for (const row of rows) ws.addRow(row);

  ws.columns.forEach((col, i) => {
    col.width = Math.min(40, Math.max(12, (header[i]?.length ?? 8) + 4));
  });

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Build an .xlsx template with a Data sheet (headers only) and an Instructions sheet. */
export async function buildTemplate(
  entity: string,
  columns: { header: string; required: boolean; note: string; example: string }[]
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();

  const data = wb.addWorksheet("Data");
  const headerRow = data.addRow(columns.map((c) => c.header));
  headerRow.font = { bold: true };
  headerRow.eachCell((cell, colNumber) => {
    const col = columns[colNumber - 1];
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: col.required ? "FFFFF3CD" : "FFE8F0FE" },
    };
    cell.border = { bottom: { style: "thin", color: { argb: "FFB0BEC5" } } };
  });
  data.columns.forEach((col, i) => {
    col.width = Math.min(40, Math.max(14, (columns[i]?.header.length ?? 8) + 6));
  });

  const instr = wb.addWorksheet("Instructions");
  instr.addRow(["Column", "Required", "Description", "Example"]).font = { bold: true };
  for (const col of columns) {
    instr.addRow([col.header, col.required ? "Yes" : "No", col.note, col.example]);
  }
  instr.columns.forEach((col, i) => {
    col.width = [20, 10, 50, 30][i] ?? 20;
  });

  const title = entity === "items" ? `HissaabBook ${entity} import template` : `HissaabBook ${entity} import template`;
  wb.creator = "HissaabBook";
  wb.created = new Date();
  wb.title = title;

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Parse the first sheet of an .xlsx buffer into records, same shape as recordsFromCsv. */
export async function parseExcelRecords(buffer: Uint8Array | ArrayBuffer): Promise<Record<string, string>[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as ArrayBuffer);
  const ws = wb.worksheets.find((s) => s.name !== "Instructions") ?? wb.worksheets[0];
  if (!ws || ws.rowCount < 2) return [];

  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber - 1] = String(cell.value ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
  });

  const records: Record<string, string>[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    if (!row.hasValues) continue;
    const record: Record<string, string> = {};
    let hasData = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = headers[colNumber - 1];
      if (!key) return;
      let value = "";
      if (cell.value instanceof Date) {
        value = cell.value.toISOString().slice(0, 10);
      } else {
        value = String(cell.value ?? "").trim();
      }
      record[key] = value;
      if (value) hasData = true;
    });
    if (hasData) records.push(record);
  }

  return records;
}
