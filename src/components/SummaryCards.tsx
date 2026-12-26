'use client';

import type { SummaryCounts } from '@/engine/types';

interface Props {
  summary: SummaryCounts;
  fileName?: string;
}

export default function SummaryCards({ summary }: Props) {
  const gradeClass = summary.fail > 0 ? 'fail' : summary.warn > 0 ? 'warn' : 'pass';
  return (
    <div className="summary-grid">
      <div className="card score-card">
        <div className="score-value">
          {summary.score}
          <small> / 100</small>
        </div>
        <div className={`score-grade ${gradeClass}`}>{summary.grade}</div>
        <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>{summary.checks} cells checked</div>
      </div>

      <div>
        <div className="stat-row">
          <div className="stat-tile fail">
            <div className="num">{summary.flagCounts.fail}</div>
            <div className="lbl">Fail</div>
          </div>
          <div className="stat-tile warn">
            <div className="num">{summary.flagCounts.warn}</div>
            <div className="lbl">Warn</div>
          </div>
          <div className="stat-tile info">
            <div className="num">{summary.flagCounts.info}</div>
            <div className="lbl">Info</div>
          </div>
          <div className="stat-tile pass">
            <div className="num">{summary.pass}</div>
            <div className="lbl">Pass cells</div>
          </div>
        </div>
        <div className="engine-line">
          <span className="badge green">✓ Deterministic engine · LLM not used for checks</span>
          <span className="badge blue">🔒 Sheet parsed in this browser tab</span>
          <span className="badge">Rules U1–U8 · {summary.fail + summary.warn + summary.info} flags</span>
        </div>
      </div>
    </div>
  );
}
