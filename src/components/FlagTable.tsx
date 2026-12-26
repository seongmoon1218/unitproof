'use client';

import type { Flag } from '@/engine/types';

interface Props {
  flags: Flag[];
  selectedId: string | null;
  onSelect: (flag: Flag) => void;
  showSheet?: boolean;
}

export default function FlagTable({ flags, selectedId, onSelect, showSheet }: Props) {
  if (flags.length === 0) {
    return <div className="empty-state">No flags in this view. 🎉 Filter or open another sheet.</div>;
  }
  return (
    <div className="flag-list" role="list">
      {flags.map((f) => (
        <button
          key={f.id}
          type="button"
          role="listitem"
          className={`flag-row ${selectedId === f.id ? 'selected' : ''}`}
          onClick={() => onSelect(f)}
        >
          <span className={`sev-pill ${f.severity}`}>{f.severity.toUpperCase()}</span>
          <span className="flag-rule">
            {f.rule}
            <div style={{ fontWeight: 500, color: 'var(--ink-faint)', fontSize: 11 }}>{f.ruleName}</div>
          </span>
          <span className="flag-cell">
            {f.cell}
            {showSheet ? (
              <div style={{ fontWeight: 500, color: 'var(--ink-faint)', fontSize: 11 }}>{f.sheet}</div>
            ) : null}
          </span>
          <span className="flag-msg">
            <strong>{f.label ?? 'Cell ' + f.cell}</strong> — {f.message}
          </span>
        </button>
      ))}
    </div>
  );
}
