/**
 * Test helpers: build small in-memory .xlsx workbooks with SheetJS and run the
 * same browser-local engine entry point (reviewWorkbook) on them.
 */
import * as XLSX from 'xlsx';
import { reviewWorkbook } from '../src/engine';

export type CellInput = string | number | null | undefined | { f: string };

/** Convert a 2D array (with "=..." formula strings) into xlsx bytes. */
export function aoaToXlsx(aoa: CellInput[][], sheetName = 'Sheet1'): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(
    aoa.map((row) => row.map((c) => (c && typeof c === 'object' ? '' : c ?? ''))),
  );
  // Replace "=..." strings with real formula cells.
  aoa.forEach((row, r) => {
    row.forEach((c, col) => {
      const isFormulaString = typeof c === 'string' && c.startsWith('=');
      const isFormulaObj = c && typeof c === 'object' && 'f' in c;
      if (!isFormulaString && !isFormulaObj) return;
      const addr = XLSX.utils.encode_cell({ r, c: col });
      ws[addr] = { t: 'n', f: isFormulaString ? (c as string).slice(1) : (c as { f: string }).f };
    });
  });
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export interface KVRowSpec {
  label: string;
  symbol?: string;
  value: CellInput;
  unit?: string;
  notes?: string;
}

/** Build a standard "Parameter | Symbol | Value | Unit | Notes" sheet. */
export function kvAoa(rows: KVRowSpec[], title = 'Synthetic check'): CellInput[][] {
  const aoa: CellInput[][] = [[title], ['Test fixture'], [], ['Parameter', 'Symbol', 'Value', 'Unit', 'Notes']];
  for (const r of rows) {
    aoa.push([r.label, r.symbol ?? '', r.value, r.unit ?? '', r.notes ?? '']);
  }
  return aoa;
}

export function reviewKv(rows: KVRowSpec[], title?: string) {
  const buf = aoaToXlsx(kvAoa(rows, title), 'Test');
  return reviewWorkbook(buf, 'synthetic.xlsx');
}

export function reviewAoa(aoa: CellInput[][], sheetName = 'Sheet1') {
  const buf = aoaToXlsx(aoa, sheetName);
  return reviewWorkbook(buf, 'synthetic.xlsx');
}

export function flagsOf(report: ReturnType<typeof reviewWorkbook>) {
  return report.flags.map((f) => `${f.rule}:${f.cell}:${f.kind}`);
}
