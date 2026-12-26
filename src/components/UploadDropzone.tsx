'use client';

import { useRef, useState } from 'react';

interface Props {
  onFile: (file: File) => void;
  onPasteText: (text: string) => void;
  busy?: boolean;
}

const PASTE_PLACEHOLDER = `Parameter\tSymbol\tValue\tUnit\tNotes
Hot-water temperature\tT_hot\t90\t°C\tInitial fill
Ambient temperature\tT_amb\t298\tK\tRoom air
Temperature difference\tdT\t90-25\tK\tΔT`;

export default function UploadDropzone({ onFile, onPasteText, busy }: Props) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [dragging, setDragging] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function pick(files: FileList | null) {
    if (files && files.length > 0) onFile(files[0]);
  }

  return (
    <div>
      <div className="mode-tabs" role="tablist" aria-label="Input mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'file'}
          className={`mode-tab ${mode === 'file' ? 'active' : ''}`}
          onClick={() => setMode('file')}
        >
          Drop .xlsx
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'paste'}
          className={`mode-tab ${mode === 'paste' ? 'active' : ''}`}
          onClick={() => setMode('paste')}
        >
          Paste table
        </button>
      </div>

      {mode === 'file' ? (
        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Drop an Excel workbook here or click to browse"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files);
          }}
        >
          <div className="big-icon" aria-hidden="true">
            📄
          </div>
          <div className="dz-title">{busy ? 'Reviewing in your browser…' : 'Drop an .xlsx calculation sheet'}</div>
          <div className="dz-sub">
            or click to browse · parsed locally with SheetJS · nothing is uploaded
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.xlsm"
            style={{ display: 'none' }}
            onChange={(e) => {
              pick(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      ) : (
        <div>
          <textarea
            className="paste-area"
            aria-label="Paste a table"
            placeholder={PASTE_PLACEHOLDER}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || pasteText.trim().length === 0}
              onClick={() => onPasteText(pasteText)}
            >
              Review pasted table
            </button>
            <span style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>
              Tab-separated rows with headers: Parameter · Symbol · Value · Unit · Notes
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
