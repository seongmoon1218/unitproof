/**
 * UnitProof — browser-local workbook parsing (SheetJS).
 *
 * The .xlsx bytes are read with SheetJS in the current JavaScript context.
 * Nothing is uploaded: this module has no network code.
 */
import * as XLSX from 'xlsx';
import {
  extractUnitFromText,
  parseInlineQuantity,
  parseUnitToken,
  type ExtractedUnit,
} from './units';
import type { ResolvedUnit, Unit, UnitSource } from './types';

export interface RawCell {
  address: string;
  row: number; // 1-based
  col: number; // 1-based
  type: 'number' | 'formula' | 'text' | 'bool' | 'error' | 'empty';
  formula?: string;
  /** Literal numeric value (or parsed inline quantity). */
  value?: number;
  text: string;
  /** Inline quantity parsed from text such as "0.9 m". */
  inlineValue?: number;
  inlineUnit?: ExtractedUnit;
  errorText?: string;
}

export interface KVRow {
  tableIndex: number;
  row: number;
  labelCell: string;
  label: string;
  symbol?: string;
  notesCell?: string;
  notes: string;
  valueCell: string; // address of the value cell
  declared?: ResolvedUnit;
  headerUnit?: ResolvedUnit;
  labelUnit?: ResolvedUnit;
  unitColumnUnit?: ResolvedUnit;
}

export interface KVTable {
  kind: 'kv';
  headerRow: number;
  labelCol: number;
  symbolCol?: number;
  valueCol: number;
  unitCol?: number;
  notesCol?: number;
  headerUnits: Map<number, ResolvedUnit>;
  rows: KVRow[];
}

export interface ColumnTableColumn {
  col: number;
  headerCell: string;
  text: string;
  label: string;
  unit?: ExtractedUnit;
}

export interface ColumnTable {
  kind: 'column';
  headerRow: number;
  columns: ColumnTableColumn[];
  dataRows: number[];
}

export type SheetTable = KVTable | ColumnTable;

export interface ParsedSheet {
  name: string;
  maxRow: number;
  maxCol: number;
  cells: Map<string, RawCell>;
  tables: SheetTable[];
}

const HEADER_PATTERNS = {
  label: /^(parameter|parameter name|parameter name|item|quantity|description|variable|property|name|항목|구분|항목명)$/i,
  symbol: /^(symbol|sym|기호)$/i,
  value: /^(value|val|값|수치|input|result)$/i,
  unit: /^(unit|units|단위)$/i,
  notes: /^(notes?|comment|comments|remark|remarks|formula|notes\/remarks|비고|메모)$/i,
};

function stripParentheticals(text: string): string {
  return text.replace(/\([^()]*\)/g, '').replace(/\[[^\[\]]*\]/g, '').replace(/,.*$/, '').trim();
}

function classifyHeader(text: string): keyof typeof HEADER_PATTERNS | null {
  const base = stripParentheticals(text).toLowerCase();
  if (!base) return null;
  for (const key of Object.keys(HEADER_PATTERNS) as Array<keyof typeof HEADER_PATTERNS>) {
    if (HEADER_PATTERNS[key].test(base)) return key;
  }
  return null;
}

/** SheetJS workbook -> neutral cells. Pure, offline. */
export function parseXlsxBuffer(data: ArrayBuffer | Uint8Array, _fileName = 'workbook.xlsx'): ParsedSheet[] {
  const wb = XLSX.read(data, {
    type: 'array',
    cellFormula: true,
    cellHTML: false,
    cellDates: false,
    cellStyles: false,
    cellNF: false,
    sheetStubs: true,
  });
  const sheets: ParsedSheet[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws['!ref']) continue;
    const range = XLSX.utils.decode_range(ws['!ref']);
    const cells = new Map<string, RawCell>();
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const address = XLSX.utils.encode_cell({ r, c });
        const cell = ws[address] as XLSX.CellObject | undefined;
        if (!cell) continue;
        const raw = toRawCell(address, r + 1, c + 1, cell);
        if (raw) cells.set(address, raw);
      }
    }
    const sheet: ParsedSheet = {
      name,
      maxRow: range.e.r + 1,
      maxCol: range.e.c + 1,
      cells,
      tables: [],
    };
    detectTables(sheet);
    sheets.push(sheet);
  }
  return sheets;
}

function toRawCell(address: string, row: number, col: number, cell: XLSX.CellObject): RawCell | null {
  const hasFormula = typeof cell.f === 'string' && cell.f.length > 0;
  if (hasFormula) {
    const formula = cell.f!.replace(/^=/, '').replace(/_xlfn\./g, '');
    return { address, row, col, type: 'formula', formula, text: '', value: undefined };
  }
  if (cell.t === 'n' && typeof cell.v === 'number' && Number.isFinite(cell.v)) {
    return { address, row, col, type: 'number', value: cell.v, text: String(cell.v) };
  }
  if (cell.t === 's') {
    const text = String(cell.v ?? '').trim();
    if (!text) return null;
    const inline = parseInlineQuantity(text);
    if (inline) {
      return {
        address,
        row,
        col,
        type: 'number',
        value: inline.value,
        inlineValue: inline.value,
        inlineUnit: { unit: inline.unit, token: inline.unitText, source: 'exact' },
        text,
      };
    }
    return { address, row, col, type: 'text', text };
  }
  if (cell.t === 'b') {
    return { address, row, col, type: 'bool', text: String(cell.v) };
  }
  if (cell.t === 'e') {
    return { address, row, col, type: 'error', text: String(cell.w ?? cell.v ?? '#ERR'), errorText: String(cell.v ?? '#ERR') };
  }
  // stubs ('z') without formula carry no information
  return null;
}

function cellAt(sheet: ParsedSheet, row: number, col: number): RawCell | undefined {
  return sheet.cells.get(XLSX.utils.encode_cell({ r: row - 1, c: col - 1 }));
}

function isTextCell(c: RawCell | undefined): c is RawCell {
  return !!c && c.type === 'text';
}

function resolveHeaderUnits(sheet: ParsedSheet, headerRow: number, maxCol: number): Map<number, ResolvedUnit> {
  const map = new Map<number, ResolvedUnit>();
  for (let col = 1; col <= maxCol; col++) {
    const cell = cellAt(sheet, headerRow, col);
    if (!isTextCell(cell)) continue;
    const extracted = extractUnitFromText(cell.text);
    if (extracted && extracted.source !== 'exact') {
      map.set(col, { unit: extracted.unit, text: extracted.token, source: 'header', cell: cell.address });
    }
  }
  return map;
}

function findKVHeader(sheet: ParsedSheet): (KVTable) | null {
  for (let r = 1; r <= sheet.maxRow; r++) {
    const hits: Partial<Record<keyof typeof HEADER_PATTERNS, { col: number; cell: RawCell; text: string }>> = {};
    for (let c = 1; c <= sheet.maxCol; c++) {
      const cell = cellAt(sheet, r, c);
      if (!isTextCell(cell)) continue;
      const kind = classifyHeader(cell.text);
      if (kind && !hits[kind]) hits[kind] = { col: c, cell, text: cell.text };
    }
    if (hits.label && hits.value && (hits.unit || hits.notes)) {
      const headerUnits = resolveHeaderUnits(sheet, r, sheet.maxCol);
      const table: KVTable = {
        kind: 'kv',
        headerRow: r,
        labelCol: hits.label.col,
        symbolCol: hits.symbol?.col,
        valueCol: hits.value.col,
        unitCol: hits.unit?.col,
        notesCol: hits.notes?.col,
        headerUnits,
        rows: [],
      };
      // Data rows: value cell is numeric, formula, inline quantity; label non-empty.
      for (let rr = r + 1; rr <= sheet.maxRow; rr++) {
        const labelCell = cellAt(sheet, rr, table.labelCol);
        const valueCell = cellAt(sheet, rr, table.valueCol);
        if (!labelCell && !valueCell) {
          continue;
        }
        if (!valueCell) {
          continue;
        }
        const isValueLike =
          valueCell.type === 'number' || valueCell.type === 'formula' || valueCell.type === 'error';
        if (!isValueLike) continue;
        const label = isTextCell(labelCell) ? labelCell.text.replace(/\s+/g, ' ').trim() : '';
        if (!label) continue;
        const symbolCell = table.symbolCol ? cellAt(sheet, rr, table.symbolCol) : undefined;
        const notesCell = table.notesCol ? cellAt(sheet, rr, table.notesCol) : undefined;
        const unitCell = table.unitCol ? cellAt(sheet, rr, table.unitCol) : undefined;

        let inlineUnit: ResolvedUnit | undefined;
        if (valueCell.inlineUnit) {
          inlineUnit = {
            unit: valueCell.inlineUnit.unit,
            text: valueCell.inlineUnit.token,
            source: 'inline',
            cell: valueCell.address,
          };
        }
        let unitColumnUnit: ResolvedUnit | undefined;
        if (isTextCell(unitCell)) {
          const ex = extractUnitFromText(unitCell.text);
          if (ex) {
            unitColumnUnit = { unit: ex.unit, text: unitCell.text.trim(), source: 'unit-column', cell: unitCell.address };
          } else if (parseUnitToken(unitCell.text.trim())) {
            unitColumnUnit = {
              unit: parseUnitToken(unitCell.text.trim())!,
              text: unitCell.text.trim(),
              source: 'unit-column',
              cell: unitCell.address,
            };
          }
        }
        let labelUnit: ResolvedUnit | undefined;
        const labelExtracted = label ? extractUnitFromText(label) : null;
        if (labelExtracted) {
          labelUnit = { unit: labelExtracted.unit, text: labelExtracted.token, source: 'label', cell: labelCell?.address };
        }
        const headerUnit = table.headerUnits.get(table.valueCol);

        const declared = inlineUnit ?? unitColumnUnit ?? labelUnit ?? headerUnit;
        table.rows.push({
          tableIndex: 0,
          row: rr,
          labelCell: labelCell?.address ?? '',
          label,
          symbol: isTextCell(symbolCell) ? symbolCell.text.trim() : undefined,
          notesCell: notesCell?.address,
          notes: isTextCell(notesCell) ? notesCell.text.trim() : '',
          valueCell: valueCell.address,
          declared,
          headerUnit,
          labelUnit,
          unitColumnUnit,
        });
      }
      return table;
    }
  }
  return null;
}

function detectColumnTables(sheet: ParsedSheet, kv: KVTable | null): ColumnTable[] {
  const tables: ColumnTable[] = [];
  const consumed = new Set<number>();
  if (kv) {
    consumed.add(kv.headerRow);
    for (const row of kv.rows) consumed.add(row.row);
  }
  for (let r = 1; r <= sheet.maxRow; r++) {
    if (consumed.has(r)) continue;
    // candidate header row: has at least one cell with a parenthetical/bracket unit
    const columns: ColumnTableColumn[] = [];
    let hasUnitColumn = false;
    for (let c = 1; c <= sheet.maxCol; c++) {
      const cell = cellAt(sheet, r, c);
      if (!isTextCell(cell)) continue;
      const ex = extractUnitFromText(cell.text);
      const isUnitHeader = !!ex && (ex.source === 'paren' || ex.source === 'bracket' || ex.source === 'comma');
      columns.push({
        col: c,
        headerCell: cell.address,
        text: cell.text,
        label: stripParentheticals(cell.text) || cell.text,
        unit: isUnitHeader ? ex : undefined,
      });
      if (isUnitHeader) hasUnitColumn = true;
    }
    if (!hasUnitColumn || columns.length < 2) continue;
    // next row must contain at least one numeric cell under a unit column
    const nextRow = r + 1;
    const nextHasNumber = columns.some((col) => {
      if (!col.unit) return false;
      const cell = cellAt(sheet, nextRow, col.col);
      return !!cell && cell.type === 'number';
    });
    if (!nextHasNumber) continue;

    const dataRows: number[] = [];
    for (let rr = nextRow; rr <= sheet.maxRow; rr++) {
      let anyValue = false;
      let allEmpty = true;
      for (const col of columns) {
        const cell = cellAt(sheet, rr, col.col);
        if (cell) allEmpty = false;
        if (cell && cell.type === 'number') anyValue = true;
      }
      if (allEmpty) break;
      if (!anyValue) break;
      dataRows.push(rr);
      consumed.add(rr);
    }
    if (dataRows.length === 0) continue;
    consumed.add(r);
    tables.push({ kind: 'column', headerRow: r, columns, dataRows });
  }
  return tables;
}

function detectTables(sheet: ParsedSheet): void {
  const kv = findKVHeader(sheet);
  const tables: SheetTable[] = [];
  if (kv) tables.push(kv);
  const columnTables = detectColumnTables(sheet, kv);
  tables.push(...columnTables);
  sheet.tables.push(...tables);
}

/** Union type guard helper used by the checks module. */
export function isKVTable(t: SheetTable): t is KVTable {
  return t.kind === 'kv';
}

export function isColumnTable(t: SheetTable): t is ColumnTable {
  return t.kind === 'column';
}
