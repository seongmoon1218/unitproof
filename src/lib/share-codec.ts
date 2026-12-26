/**
 * UnitProof — share link codec.
 *
 * The report travels in the URL fragment (#r=<lz-string>), which browsers never
 * send to the server. A shared link therefore reveals nothing to any host — the
 * workbook itself never left the reviewer's browser in the first place.
 */
import * as LZString from 'lz-string';
import type { CompactReport } from '@/engine/report';
import type { Report, SheetReport } from '@/engine/types';

export function encodeCompactReport(report: CompactReport): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(report));
}

export function decodeCompactReport(encoded: string): CompactReport | null {
  if (!encoded) return null;
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const obj = JSON.parse(json);
    if (obj && obj.v === 1 && obj.summary && Array.isArray(obj.flags)) return obj as CompactReport;
    return null;
  } catch {
    return null;
  }
}

export function buildShareUrl(origin: string, report: CompactReport): string {
  const base = origin.replace(/\/$/, '');
  return `${base}/share/#r=${encodeCompactReport(report)}`;
}

/** Rebuild a read-only Report-shaped object from a compact share payload. */
export function compactToReport(compact: CompactReport): Report {
  const sheets: SheetReport[] = compact.sheets.map((name) => ({
    name,
    checks: [],
    flags: compact.flags.filter((f) => f.sheet === name),
    summary: compact.summary,
  }));
  return {
    schema: 'unitproof.report.v1',
    generatedAt: compact.generatedAt,
    fileName: compact.fileName,
    engine: {
      name: 'UnitProof deterministic engine',
      version: '0.1.0',
      llmUsed: false,
      deterministic: true,
    },
    summary: compact.summary,
    sheets,
    flags: compact.flags,
    checks: [],
  };
}
