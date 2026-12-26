/**
 * UnitProof — "Paste table" helper: convert TSV/CSV clipboard text into an
 * in-memory .xlsx so the exact same local parser/engine runs on it.
 */
import * as XLSX from 'xlsx';

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parseDelimitedToXlsx(text: string): { data: ArrayBuffer; rows: number } {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) throw new Error('Pasted text is empty.');
  const delimiter = lines.some((l) => l.includes('\t')) ? '\t' : ',';
  const aoa: Array<Array<string | number>> = lines.map((line) => {
    const cells = delimiter === '\t' ? line.split('\t') : splitCsvLine(line);
    return cells.map((c) => {
      const t = c.trim();
      if (/^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(t)) return Number(t);
      return t;
    });
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, 'Pasted Table');
  const data = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return { data, rows: aoa.length };
}
