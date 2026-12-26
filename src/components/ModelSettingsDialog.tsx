'use client';

import { useEffect, useState } from 'react';
import { PROVIDER_PRESETS, type LlmConfig } from '@/lib/ai';

interface Props {
  open: boolean;
  config: LlmConfig | null;
  onClose: () => void;
  onSave: (config: LlmConfig | null) => void;
}

export default function ModelSettingsDialog({ open, config, onClose, onSave }: Props) {
  const [presetId, setPresetId] = useState('openai');
  const [baseUrl, setBaseUrl] = useState(PROVIDER_PRESETS[0].baseUrl);
  const [model, setModel] = useState(PROVIDER_PRESETS[0].model);
  const [apiKey, setApiKey] = useState('');

  useEffect(() => {
    if (!open) return;
    if (config) {
      setBaseUrl(config.baseUrl);
      setModel(config.model);
      setApiKey(config.apiKey);
      const match = PROVIDER_PRESETS.find((p) => p.baseUrl === config.baseUrl);
      setPresetId(match ? match.id : 'custom');
    } else {
      setPresetId('openai');
      setBaseUrl(PROVIDER_PRESETS[0].baseUrl);
      setModel(PROVIDER_PRESETS[0].model);
      setApiKey('');
    }
  }, [open, config]);

  if (!open) return null;

  const canSave = baseUrl.trim().length > 0 && model.trim().length > 0 && apiKey.trim().length > 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="AI model settings" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>AI model settings (BYOK)</h2>
        <p className="sub">
          Bring your own OpenAI-compatible endpoint. UnitProof uses the model only to explain the deterministic engine
          verdicts — it never asks the model to compute or check anything.
        </p>

        <label className="field">
          <span>Provider preset</span>
          <select
            value={presetId}
            onChange={(e) => {
              const id = e.target.value;
              setPresetId(id);
              const p = PROVIDER_PRESETS.find((x) => x.id === id);
              if (p && id !== 'custom') {
                setBaseUrl(p.baseUrl);
                setModel(p.model);
              }
            }}
          >
            {PROVIDER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Base URL (OpenAI-compatible)</span>
          <input
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <label className="field">
          <span>Model</span>
          <input
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="gpt-4o-mini"
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <label className="field">
          <span>API key</span>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-…"
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <div className="modal-note">
          🔒 The key is kept in this tab&apos;s memory only (React state). It is not written to localStorage, cookies
          or any UnitProof server — there is no server. Requests go directly from your browser to the endpoint above.
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onSave(null);
              onClose();
            }}
          >
            Use offline explainer
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSave}
            onClick={() => {
              onSave({ baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim() });
              onClose();
            }}
          >
            Use this model
          </button>
        </div>
      </div>
    </div>
  );
}
