'use client';

import { useEffect, useState } from 'react';
import type { Flag } from '@/engine/types';
import type { ExplainAdapter } from '@/lib/ai';
import { UNITATLAS_SITE_URL, atlasUnitUrl, flagAtlasUnits } from '@/lib/atlas';

interface Props {
  flag: Flag | null;
  adapter: ExplainAdapter;
}

export default function FlagDetail({ flag, adapter }: Props) {
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOutput('');
    setError(null);
    setCopied(false);
  }, [flag?.id, adapter.kind]);

  if (!flag) {
    return (
      <div className="card panel">
        <div className="empty-state">Select a flag to see the cell, formula, unit check and suggested fix.</div>
      </div>
    );
  }

  async function explain() {
    if (!flag) return;
    setLoading(true);
    setError(null);
    setOutput('');
    try {
      const text = await adapter.explainFlag(flag);
      setOutput(text);
    } catch (e: any) {
      setError(e?.message ?? 'The explanation request failed.');
    } finally {
      setLoading(false);
    }
  }

  async function copyFix() {
    if (!flag?.fix) return;
    try {
      await navigator.clipboard.writeText(flag.fix);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const atlasUnits = flagAtlasUnits(flag);

  return (
    <div className="card panel">
      <div className="detail-body">
        <div className="detail-head">
          <span className={`sev-pill ${flag.severity}`}>{flag.severity.toUpperCase()}</span>
          <span className="badge blue">
            {flag.rule} · {flag.ruleName}
          </span>
        </div>
        <h2 className="detail-title">
          {flag.cell}
          {flag.label ? ` — ${flag.label}` : ''}
        </h2>
        <div className="detail-sub">
          Sheet: {flag.sheet}
          {flag.symbol ? ` · Symbol: ${flag.symbol}` : ''}
          {flag.id ? ` · Flag ${flag.id}` : ''}
        </div>

        <div className="kv-grid">
          <div className="kv">
            <div className="k">Value</div>
            <div className="v">{flag.valueText ?? (flag.value !== undefined ? String(flag.value) : '—')}</div>
          </div>
          <div className="kv">
            <div className="k">Formula</div>
            <div className="v mono">{flag.formula ? `=${flag.formula}` : '— (input value)'}</div>
          </div>
          <div className="kv">
            <div className="k">Declared unit</div>
            <div className="v">{flag.declaredUnit ?? '—'}</div>
          </div>
          <div className="kv">
            <div className="k">Computed unit</div>
            <div className="v mono">{flag.computedUnit ?? '—'}</div>
          </div>
        </div>

        <p className="detail-message">{flag.message}</p>
        {flag.detail ? <p className="detail-text">{flag.detail}</p> : null}

        {flag.fix ? (
          <div className="fix-box">
            <div className="k">Suggested fix (deterministic)</div>
            <div className="v">{flag.fix}</div>
            <div style={{ marginTop: 8 }}>
              <button type="button" className="btn btn-sm" onClick={copyFix}>
                {copied ? 'Copied ✓' : 'Copy suggestion'}
              </button>
            </div>
          </div>
        ) : null}

        {flag.relatedCells && flag.relatedCells.length > 0 ? (
          <p className="detail-text">
            <strong>Related cells:</strong> {flag.relatedCells.join(', ')}
          </p>
        ) : null}

        {atlasUnits.length > 0 ? (
          <div className="atlas-ref">
            <div className="atlas-ref-head">
              <span className="atlas-ref-badge">UnitAtlas Reference</span>
              <span className="atlas-ref-sub">
                Partner site — standard definition, dimension and exact conversion factor
              </span>
            </div>
            <div className="atlas-ref-links">
              {atlasUnits.map((unit) => (
                <a
                  key={unit}
                  href={atlasUnitUrl(unit)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="atlas-ref-link"
                >
                  <span className="mono">{unit}</span> definition ↗
                </a>
              ))}
              <a
                href={UNITATLAS_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="atlas-ref-link atlas-ref-all"
              >
                Open UnitAtlas ↗
              </a>
            </div>
          </div>
        ) : null}
      </div>

      <div className="assistant">
        <div className="assistant-head">
          <div className="assistant-title">
            <span>✨ Explain this flag</span>
            <span className={`badge ${adapter.kind === 'byok' ? 'blue' : 'green'}`}>
              {adapter.kind === 'byok' ? 'BYOK model' : 'Offline explainer'}
            </span>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={explain} disabled={loading}>
            {loading ? 'Thinking…' : adapter.kind === 'byok' ? 'Explain with my model' : 'Explain (offline)'}
          </button>
        </div>
        {error ? (
          <div className="assistant-output error">{error}</div>
        ) : output ? (
          <div className="assistant-output">{output}</div>
        ) : (
          <div className="assistant-output" style={{ color: 'var(--ink-faint)' }}>
            The deterministic engine already knows what is wrong. Press Explain to get a plain-language write-up of this
            verdict — offline from the engine data, or with your own model key (the model only explains; it never does
            the math).
          </div>
        )}
      </div>
    </div>
  );
}
