'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Report } from '@/engine/types';
import { compactReport, toJson, toMarkdown } from '@/engine/report';
import { buildShareUrl } from '@/lib/share-codec';
import { saveReview } from '@/lib/store';
import { makeAdapter, type LlmConfig } from '@/lib/ai';
import SummaryCards from './SummaryCards';
import FlagTable from './FlagTable';
import FlagDetail from './FlagDetail';
import AssistantPanel from './AssistantPanel';
import ModelSettingsDialog from './ModelSettingsDialog';

interface Props {
  report: Report;
  shared?: boolean;
}

type SeverityFilter = 'all' | 'fail' | 'warn' | 'info';

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function safeBaseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '-') || 'workbook';
}

export default function ReportView({ report, shared = false }: Props) {
  const [sheetFilter, setSheetFilter] = useState<string>('all');
  const [severity, setSeverity] = useState<SeverityFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // BYOK config lives ONLY in React state (tab memory). Never persisted.
  const [llmConfig, setLlmConfig] = useState<LlmConfig | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [toast, setToast] = useState('');

  const adapter = useMemo(() => makeAdapter(llmConfig), [llmConfig]);

  const filteredFlags = useMemo(
    () =>
      report.flags.filter(
        (f) => (sheetFilter === 'all' || f.sheet === sheetFilter) && (severity === 'all' || f.severity === severity),
      ),
    [report, sheetFilter, severity],
  );
  const selectedFlag = filteredFlags.find((f) => f.id === selectedId) ?? filteredFlags[0] ?? null;

  const visibleChecks = useMemo(
    () => report.checks.filter((c) => sheetFilter === 'all' || c.sheet === sheetFilter),
    [report, sheetFilter],
  );

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? '' : t)), 2800);
  }

  async function copyShareLink() {
    const url = buildShareUrl(window.location.origin, compactReport(report));
    setShareUrl(url);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Share link copied — the report travels in the URL fragment (#)');
    } catch {
      showToast('Clipboard unavailable — copy the link from the field below');
    }
  }

  async function copyShareUrlField() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copied');
    } catch {
      showToast('Select the link and copy it manually');
    }
  }

  function onSaveLocal() {
    saveReview(report);
    showToast('Saved in this browser — see "Saved reviews"');
  }

  const generatedLabel = report.generatedAt
    ? new Date(report.generatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : '';

  return (
    <div className="container">
      <div className="report-head">
        <div className="report-title-row">
          <div>
            <div className="report-meta">
              {shared ? 'Shared snapshot (read-only)' : 'Review'} · {generatedLabel} · {report.sheets.length} sheet
              {report.sheets.length === 1 ? '' : 's'}
            </div>
            <h1>{report.fileName}</h1>
            <div className="report-meta">
              {report.engine.name} v{report.engine.version} · deterministic · LLM used for checks: no
            </div>
          </div>
          <div className="toolbar">
            {!shared ? (
              <>
                <Link className="btn" href="/">
                  ↺ New review
                </Link>
                <button type="button" className="btn" onClick={onSaveLocal}>
                  💾 Save review
                </button>
              </>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={copyShareLink}>
              🔗 Copy share link
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => downloadFile(`${safeBaseName(report.fileName)}.unitproof.json`, toJson(report), 'application/json')}
            >
              ⬇ JSON
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => downloadFile(`${safeBaseName(report.fileName)}.unitproof.md`, toMarkdown(report), 'text/markdown')}
            >
              ⬇ Markdown
            </button>
          </div>
        </div>

        {shared ? (
          <div className="notice-banner">
            <span aria-hidden="true">🔗</span>
            <span>
              This is a read-only snapshot. The workbook stayed in the reviewer&apos;s browser — only the verification
              report travels in the URL fragment (<code>#r=…</code>), which browsers never send to a server.
            </span>
          </div>
        ) : null}

        {shareUrl ? (
          <div className="share-link-row">
            <input
              readOnly
              aria-label="Share link"
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button type="button" className="btn btn-sm" onClick={copyShareUrlField}>
              Copy
            </button>
          </div>
        ) : null}
      </div>

      <SummaryCards summary={report.summary} fileName={report.fileName} />

      <div className="report-grid">
        <div className="card panel">
          <div className="panel-head">
            <div className="panel-title">
              Flags ({filteredFlags.length}
              {filteredFlags.length !== report.flags.length ? ` of ${report.flags.length}` : ''})
            </div>
            <div className="chip-row" role="group" aria-label="Filter by severity">
              {(['all', 'fail', 'warn', 'info'] as SeverityFilter[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${severity === s ? 'active' : ''}`}
                  onClick={() => setSeverity(s)}
                >
                  {s === 'all' ? 'All' : s.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {report.sheets.length > 1 ? (
            <div className="panel-head" style={{ paddingTop: 10, paddingBottom: 10 }}>
              <div className="chip-row" role="group" aria-label="Filter by sheet">
                <button
                  type="button"
                  className={`chip ${sheetFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setSheetFilter('all')}
                >
                  All sheets
                </button>
                {report.sheets.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    className={`chip ${sheetFilter === s.name ? 'active' : ''}`}
                    onClick={() => setSheetFilter(s.name)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <FlagTable
            flags={filteredFlags}
            selectedId={selectedFlag?.id ?? null}
            onSelect={(f) => setSelectedId(f.id)}
            showSheet={report.sheets.length > 1 && sheetFilter === 'all'}
          />
        </div>

        <div>
          <FlagDetail flag={selectedFlag} adapter={adapter} />
          <AssistantPanel
            report={report}
            adapter={adapter}
            llmEnabled={adapter.kind === 'byok'}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div>
      </div>

      {visibleChecks.length > 0 ? (
        <div className="card panel cells-panel">
          <div className="panel-head">
            <div className="panel-title">
              All checked cells ({visibleChecks.length}) — every row is a deterministic unit check
            </div>
            <div className="report-meta">Click a flagged row to open its detail</div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="cells-table">
              <thead>
                <tr>
                  {report.sheets.length > 1 ? <th>Sheet</th> : null}
                  <th>Cell</th>
                  <th>Parameter</th>
                  <th className="num-col">Value</th>
                  <th>Unit</th>
                  <th>Formula</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleChecks.map((c) => {
                  const firstFlag = c.flagIds.length > 0 ? report.flags.find((f) => f.id === c.flagIds[0]) : undefined;
                  return (
                    <tr
                      key={`${c.sheet}-${c.cell}`}
                      className={`status-${c.status}`}
                      style={firstFlag ? { cursor: 'pointer' } : undefined}
                      onClick={() => {
                        if (!firstFlag) return;
                        setSeverity('all');
                        setSelectedId(firstFlag.id);
                        if (sheetFilter !== 'all' && firstFlag.sheet !== sheetFilter) setSheetFilter(firstFlag.sheet);
                        window.scrollTo({ top: 240, behavior: 'smooth' });
                      }}
                    >
                      {report.sheets.length > 1 ? <td>{c.sheet}</td> : null}
                      <td className="cell-addr">{c.cell}</td>
                      <td>
                        {c.label}
                        {c.symbol ? <span style={{ color: 'var(--ink-faint)' }}> · {c.symbol}</span> : null}
                      </td>
                      <td className="num-col">{c.valueText ?? '—'}</td>
                      <td>{c.declaredUnit ?? '—'}</td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {c.formula ? `=${c.formula}` : '—'}
                      </td>
                      <td>
                        <span className={`sev-pill ${c.status}`}>{c.status.toUpperCase()}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <ModelSettingsDialog
        open={settingsOpen}
        config={llmConfig}
        onClose={() => setSettingsOpen(false)}
        onSave={(cfg) => {
          setLlmConfig(cfg);
          showToast(cfg ? `BYOK enabled (${cfg.model}) — key kept in this tab's memory only` : 'Offline explainer enabled');
        }}
      />

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
