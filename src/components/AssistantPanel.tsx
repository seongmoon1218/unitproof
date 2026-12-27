'use client';

import { useEffect, useState } from 'react';
import type { Report } from '@/engine/types';
import type { ExplainAdapter } from '@/lib/ai';

interface Props {
  report: Report;
  adapter: ExplainAdapter;
  llmEnabled: boolean;
  onOpenSettings: () => void;
}

type Mode = 'summary' | 'comment';

export default function AssistantPanel({ report, adapter, llmEnabled, onOpenSettings }: Props) {
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOutput('');
    setError(null);
  }, [report.generatedAt, adapter.kind]);

  async function run(mode: Mode) {
    setLoading(mode);
    setError(null);
    setOutput('');
    try {
      const text = mode === 'summary' ? await adapter.summarize(report) : await adapter.draftComment(report);
      setOutput(text);
    } catch (e: any) {
      setError(e?.message ?? 'The assistant request failed.');
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="card panel assistant" style={{ marginTop: 20 }}>
      <div className="assistant-head">
        <div className="assistant-title">
          <span>⚡ Quick explain (BYOK)</span>
          <span className={`badge ${llmEnabled ? 'blue' : 'green'}`}>
            {llmEnabled ? 'BYOK model · your key, this tab only' : 'Offline deterministic text'}
          </span>
        </div>
        <button type="button" className="btn btn-sm" onClick={onOpenSettings}>
          ⚙ AI model settings
        </button>
      </div>
      <div className="assistant-actions">
        <button type="button" className="btn btn-sm" onClick={() => run('summary')} disabled={loading !== null}>
          {loading === 'summary' ? 'Working…' : 'Summarize this review'}
        </button>
        <button type="button" className="btn btn-sm" onClick={() => run('comment')} disabled={loading !== null}>
          {loading === 'comment' ? 'Working…' : 'Draft a reviewer comment'}
        </button>
      </div>
      {error ? (
        <div className="assistant-output error">{error}</div>
      ) : output ? (
        <div className="assistant-output">{output}</div>
      ) : (
        <div className="assistant-output" style={{ color: 'var(--ink-faint)' }}>
          Get a short summary or a ready-to-send reviewer comment built from the engine verdicts. Works with no key
          (offline text); add your own OpenAI-compatible key to have a model phrase it — the prompt contains only the
          engine verdict, never your workbook.
        </div>
      )}
      <div className="assistant-note">
        {llmEnabled
          ? 'Requests go straight from this browser to the endpoint you configured. UnitProof has no server and stores no key.'
          : 'No model key configured: no network request is made. Add your own key (BYOK) to enable model-written explanations.'}
      </div>
    </div>
  );
}
