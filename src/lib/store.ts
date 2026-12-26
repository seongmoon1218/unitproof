/**
 * UnitProof — browser-local state helpers.
 *
 * Everything here stays in the visitor's browser (in-memory + sessionStorage /
 * localStorage). No server is involved.
 */
import type { Report, SummaryCounts } from '@/engine/types';

const CURRENT_KEY = 'unitproof.current-report.v1';

let memoryReport: Report | null = null;

export function setCurrentReport(report: Report): void {
  memoryReport = report;
  try {
    window.sessionStorage.setItem(CURRENT_KEY, JSON.stringify(report));
  } catch {
    /* storage may be unavailable (private mode) — memory copy still works */
  }
}

export function getCurrentReport(): Report | null {
  if (memoryReport) return memoryReport;
  try {
    const raw = window.sessionStorage.getItem(CURRENT_KEY);
    if (raw) {
      memoryReport = JSON.parse(raw) as Report;
      return memoryReport;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function clearCurrentReport(): void {
  memoryReport = null;
  try {
    window.sessionStorage.removeItem(CURRENT_KEY);
  } catch {
    /* ignore */
  }
}

/* ---- Saved review summaries (local browser only) ------------------ */

export interface SavedReview {
  id: string;
  fileName: string;
  savedAt: string;
  summary: SummaryCounts;
  report: Report;
}

const SAVED_KEY = 'unitproof.saved-reviews.v1';

export function listSavedReviews(): SavedReview[] {
  try {
    const raw = window.localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as SavedReview[]) : [];
  } catch {
    return [];
  }
}

export function saveReview(report: Report): SavedReview {
  const entry: SavedReview = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    fileName: report.fileName,
    savedAt: new Date().toISOString(),
    summary: report.summary,
    report,
  };
  const items = [entry, ...listSavedReviews()].slice(0, 30);
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(items));
  } catch {
    /* ignore quota errors */
  }
  return entry;
}

export function deleteSavedReview(id: string): void {
  const items = listSavedReviews().filter((r) => r.id !== id);
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}
