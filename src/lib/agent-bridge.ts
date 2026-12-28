/**
 * UnitProof — Open Agentic Web (OAW) site-action bridge.
 *
 * The browser runtime in `public/runtime/` runs the public `unitproof` agent
 * network and calls the site actions registered by `public/site-actions.js`.
 * That file is static JavaScript served from `public/`, so it cannot import the
 * TypeScript engine directly. Instead this module exposes the same engine to it
 * through `window.UnitProofBridge`, which `AgenticAssistant` installs when the
 * page hydrates.
 *
 * Everything here reuses the deterministic engine (`reviewWorkbook`) and the
 * tab-local store (`getCurrentReport` / `setCurrentReport`) that the page UI
 * already uses — the assistant and the page's own buttons share one set of
 * rules and one current review. Nothing in this file calls an LLM: the agent
 * model only receives the JSON these functions return.
 */
import { reviewWorkbook } from '@/engine';
import type { Flag, Report, Severity, SummaryCounts } from '@/engine/types';
import { offlineExplainFlag } from '@/lib/ai';
import { getCurrentReport, setCurrentReport } from '@/lib/store';
import { UNITATLAS_PARTNER, type PartnerLink } from '@/lib/atlas';

export const SAMPLE_IDS = ['insulated-cup', 'beam-check', 'circuit-power'] as const;
export type SampleId = (typeof SAMPLE_IDS)[number];

export const SAMPLE_FILES: Record<SampleId, string> = {
  'insulated-cup': 'insulated-cup.xlsx',
  'beam-check': 'beam-check.xlsx',
  'circuit-power': 'circuit-power.xlsx',
};

export const SEVERITY_FILTERS = ['all', 'fail', 'warn', 'info'] as const;
export type SeverityFilter = (typeof SEVERITY_FILTERS)[number];

export const REPORT_CHANGED_EVENT = 'unitproof:report-changed';

/** The compact form of one flag returned to the model by website_current_review / website_list_flags. */
export interface FlagSummary {
  id: string;
  rule: string;
  ruleName: string;
  severity: Severity;
  sheet: string;
  cell: string;
  label?: string;
  message: string;
  fix?: string;
}

/** The fuller form returned by website_get_flag_detail / website_explain_flag. */
export interface FlagDetail extends FlagSummary {
  symbol?: string;
  formula?: string;
  valueText?: string;
  declaredUnit?: string;
  computedUnit?: string;
  detail?: string;
  relatedCells?: string[];
}

export interface BridgeRefusal {
  ok: false;
  reason: string;
}

export interface ReviewSummary {
  ok: true;
  loaded: boolean;
  fileName: string | null;
  summary: SummaryCounts | null;
  flags: FlagSummary[];
  flagCount: number;
  sampleIds: string[];
  note?: string;
  /** The partner site UnitAtlas: link and network URL for unit definitions and conversions. */
  partner: PartnerLink;
}

export type ReviewResult = ReviewSummary | BridgeRefusal;

export type ListFlagsResult =
  | { ok: true; fileName: string; severity: SeverityFilter; count: number; flags: FlagSummary[] }
  | BridgeRefusal;

export type FlagDetailResult = { ok: true; flag: FlagDetail } | BridgeRefusal;

export type FlagExplainResult =
  | { ok: true; flagId: string; verdict: FlagDetail; explanation: string; source: 'offline-deterministic' }
  | BridgeRefusal;

export const NO_REVIEW_REASON =
  'No review is loaded in this tab yet. Call website_load_sample with a sample id first.';

/* ------------------------------------------------------------------ */
/* Pure helpers (safe to call in Node tests)                           */
/* ------------------------------------------------------------------ */

export function isSampleId(value: string): value is SampleId {
  return (SAMPLE_IDS as readonly string[]).includes(value);
}

export function summarizeFlag(flag: Flag): FlagSummary {
  return {
    id: flag.id,
    rule: flag.rule,
    ruleName: flag.ruleName,
    severity: flag.severity,
    sheet: flag.sheet,
    cell: flag.cell,
    ...(flag.label ? { label: flag.label } : {}),
    message: flag.message,
    ...(flag.fix ? { fix: flag.fix } : {}),
  };
}

export function detailFlag(flag: Flag): FlagDetail {
  return {
    ...summarizeFlag(flag),
    ...(flag.symbol ? { symbol: flag.symbol } : {}),
    ...(flag.formula ? { formula: flag.formula } : {}),
    ...(flag.valueText ? { valueText: flag.valueText } : {}),
    ...(flag.declaredUnit ? { declaredUnit: flag.declaredUnit } : {}),
    ...(flag.computedUnit ? { computedUnit: flag.computedUnit } : {}),
    ...(flag.detail ? { detail: flag.detail } : {}),
    ...(flag.relatedCells && flag.relatedCells.length ? { relatedCells: [...flag.relatedCells] } : {}),
  };
}

/** Summarise a report (or the empty state) for the model. Never returns undefined. */
export function summarizeReview(report: Report | null): ReviewSummary {
  if (!report) {
    return {
      ok: true,
      loaded: false,
      fileName: null,
      summary: null,
      flags: [],
      flagCount: 0,
      sampleIds: [...SAMPLE_IDS],
      note: 'No review is loaded in this tab yet. Call website_load_sample to load a public sample and review it.',
      partner: UNITATLAS_PARTNER,
    };
  }
  return {
    ok: true,
    loaded: true,
    fileName: report.fileName,
    summary: report.summary,
    flags: report.flags.map(summarizeFlag),
    flagCount: report.flags.length,
    sampleIds: [...SAMPLE_IDS],
    partner: UNITATLAS_PARTNER,
  };
}

export function filterFlags(report: Report, severity: SeverityFilter): FlagSummary[] {
  const flags = severity === 'all' ? report.flags : report.flags.filter((f) => f.severity === severity);
  return flags.map(summarizeFlag);
}

const SEVERITY_RANK: Record<Severity, number> = { fail: 0, warn: 1, info: 2 };

/** The most severe flag of a report (fail before warn before info; report order within a severity). */
export function topFlag(report: Report): Flag | null {
  let best: Flag | null = null;
  for (const flag of report.flags) {
    if (best === null || SEVERITY_RANK[flag.severity] < SEVERITY_RANK[best.severity]) {
      best = flag;
    }
  }
  return best;
}

/**
 * Resolve a flag reference to one flag of the report.
 * No id → the most severe flag. Otherwise an exact id ("U1-C13", case-insensitive)
 * or a rule id ("U1") → the first matching flag.
 */
export function resolveFlag(report: Report, id: string | undefined): Flag | null {
  const wanted = (id ?? '').trim();
  if (!wanted) return topFlag(report);
  const lower = wanted.toLowerCase();
  return (
    report.flags.find((f) => f.id.toLowerCase() === lower) ??
    report.flags.find((f) => f.rule.toLowerCase() === lower) ??
    null
  );
}

function noFlagReason(report: Report, id: string | undefined): string {
  if (!report.flags.length) {
    return `The current review of ${report.fileName} has no flags to explain.`;
  }
  return `No flag with id "${String(id)}" in the current review of ${report.fileName}. Valid flag ids: ${report.flags
    .map((f) => f.id)
    .join(', ')}.`;
}

/** Review the raw workbook bytes with the deterministic engine and make the result the current review. */
export function reviewFromBytes(data: ArrayBuffer | Uint8Array, fileName: string, notify = true): Report {
  const report = reviewWorkbook(data, fileName);
  setCurrentReport(report);
  if (notify && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent(REPORT_CHANGED_EVENT, { detail: { fileName: report.fileName } }));
  }
  return report;
}

/* ------------------------------------------------------------------ */
/* Stateful operations shared by the page UI and site-actions.js       */
/* ------------------------------------------------------------------ */

/** Bytes of the last public sample loaded through the bridge, so run_review can re-run it offline. */
let lastSample: { id: SampleId; data: Uint8Array; fileName: string } | null = null;

/** website_current_review — the review that is loaded in this tab right now (or the empty state). */
export function currentReview(): ReviewSummary {
  return summarizeReview(getCurrentReport());
}

/** website_list_flags — flags of the current review, optionally filtered by severity. */
export function listFlags(severity: SeverityFilter = 'all'): ListFlagsResult {
  const report = getCurrentReport();
  if (!report) return { ok: false, reason: NO_REVIEW_REASON };
  if (!(SEVERITY_FILTERS as readonly string[]).includes(severity)) {
    return { ok: false, reason: `Unknown severity "${String(severity)}". Use one of: all, fail, warn, info.` };
  }
  const flags = filterFlags(report, severity);
  return { ok: true, fileName: report.fileName, severity, count: flags.length, flags };
}

/** website_get_flag_detail — the engine's verdict for one flag (all fields). */
export function getFlagDetail(id?: string): FlagDetailResult {
  const report = getCurrentReport();
  if (!report) return { ok: false, reason: NO_REVIEW_REASON };
  const flag = resolveFlag(report, id);
  if (!flag) return { ok: false, reason: noFlagReason(report, id) };
  return { ok: true, flag: detailFlag(flag) };
}

/** website_explain_flag — the deterministic offline explanation for one flag (no model call). */
export function explainFlag(id?: string): FlagExplainResult {
  const report = getCurrentReport();
  if (!report) return { ok: false, reason: NO_REVIEW_REASON };
  const flag = resolveFlag(report, id);
  if (!flag) return { ok: false, reason: noFlagReason(report, id) };
  return {
    ok: true,
    flagId: flag.id,
    verdict: detailFlag(flag),
    explanation: offlineExplainFlag(flag),
    source: 'offline-deterministic',
  };
}

/** website_load_sample — fetch a public sample, review it in this tab and make it the current review. */
export async function loadSample(sample: string = 'insulated-cup'): Promise<ReviewResult> {
  const wanted = String(sample ?? '').trim() || 'insulated-cup';
  if (!isSampleId(wanted)) {
    return { ok: false, reason: `Unknown sample "${wanted}". Choose one of: ${SAMPLE_IDS.join(', ')}.` };
  }
  const fileName = SAMPLE_FILES[wanted];
  let res: Response;
  try {
    res = await fetch(`/samples/${fileName}`);
  } catch (error: any) {
    return { ok: false, reason: `Could not fetch the sample ${fileName} (${error?.message ?? 'network error'}).` };
  }
  if (!res.ok) {
    return { ok: false, reason: `Could not fetch the sample ${fileName} (HTTP ${res.status}).` };
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  try {
    const report = reviewFromBytes(bytes, fileName);
    lastSample = { id: wanted, data: bytes, fileName };
    return summarizeReview(report);
  } catch (error: any) {
    return { ok: false, reason: `Could not analyse the sample ${fileName}: ${error?.message ?? 'unknown error'}.` };
  }
}

/**
 * website_run_review — re-run the review. With a sample id it behaves like load_sample;
 * without one it re-runs the sample last loaded through the bridge. When nothing was
 * loaded yet it loads the default public sample (insulated-cup).
 */
export async function runReview(sample?: string): Promise<ReviewResult> {
  const wanted = sample === undefined || sample === null ? '' : String(sample).trim();
  if (wanted) return loadSample(wanted);
  if (lastSample) {
    try {
      const report = reviewFromBytes(lastSample.data, lastSample.fileName);
      return summarizeReview(report);
    } catch (error: any) {
      return { ok: false, reason: `Could not re-run the review: ${error?.message ?? 'unknown error'}.` };
    }
  }
  const current = getCurrentReport();
  if (current) {
    return {
      ok: false,
      reason: `The current review (${current.fileName}) was loaded on the page, not through the assistant, and its workbook bytes are not kept in memory, so it cannot be re-run from here. Use the page's own upload control to review that file again, or call website_load_sample to load a public sample.`,
    };
  }
  return loadSample('insulated-cup');
}

/* ------------------------------------------------------------------ */
/* window.UnitProofBridge                                              */
/* ------------------------------------------------------------------ */

export interface UnitProofBridgeApi {
  readonly sampleIds: readonly string[];
  currentReview(): ReviewSummary;
  loadSample(id?: string): Promise<ReviewResult>;
  runReview(id?: string): Promise<ReviewResult>;
  listFlags(severity?: SeverityFilter): ListFlagsResult;
  getFlagDetail(id?: string): FlagDetailResult;
  explainFlag(id?: string): FlagExplainResult;
}

declare global {
  interface Window {
    UnitProofBridge?: UnitProofBridgeApi;
  }
}

export function installUnitProofBridge(): UnitProofBridgeApi {
  const api: UnitProofBridgeApi = {
    sampleIds: [...SAMPLE_IDS],
    currentReview,
    loadSample,
    runReview,
    listFlags,
    getFlagDetail,
    explainFlag,
  };
  if (typeof window !== 'undefined') window.UnitProofBridge = api;
  return api;
}
