'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { deleteSavedReview, listSavedReviews, setCurrentReport, type SavedReview } from '@/lib/store';

export default function ReviewsPage() {
  const router = useRouter();
  const [items, setItems] = useState<SavedReview[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setItems(listSavedReviews());
    setLoaded(true);
  }, []);

  function open(item: SavedReview) {
    setCurrentReport(item.report);
    router.push('/review/');
  }

  function remove(id: string) {
    deleteSavedReview(id);
    setItems(listSavedReviews());
  }

  return (
    <div className="container">
      <div className="report-head">
        <div className="report-title-row">
          <div>
            <h1>Saved reviews</h1>
            <div className="report-meta">
              Stored in this browser only (localStorage) — the sheet itself is never stored or uploaded.
            </div>
          </div>
          <div className="toolbar">
            <Link className="btn btn-primary" href="/">
              + New review
            </Link>
          </div>
        </div>
        <div className="notice-banner">
          <span aria-hidden="true">🗄️</span>
          <span>
            In this local/static build, saved reviews live in your browser. The Amplify Gen 3 deployment maps them to
            PostgreSQL 17 with row-level security (<code>migrations/0001_init.sql</code>) — see{' '}
            <code>docs/architecture.md</code>.
          </span>
        </div>
      </div>

      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : items.length === 0 ? (
        <div className="card panel" style={{ marginTop: 24 }}>
          <div className="empty-state">
            <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)', marginBottom: 6 }}>No saved reviews yet</p>
            <p style={{ marginTop: 0 }}>Open a sheet, then press “Save review” on the report page.</p>
            <Link className="btn btn-primary" href="/">
              Review a sheet
            </Link>
          </div>
        </div>
      ) : (
        <div className="review-list">
          {items.map((item) => (
            <div className="card saved-row" key={item.id}>
              <div>
                <div className="saved-name">{item.fileName}</div>
                <div className="saved-meta">
                  {new Date(item.savedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} · score{' '}
                  {item.summary.score}/100 · {item.summary.grade} · ❌ {item.summary.flagCounts.fail} FAIL · ⚠️{' '}
                  {item.summary.flagCounts.warn} WARN · ✅ {item.summary.pass} PASS
                </div>
              </div>
              <div className="toolbar">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => open(item)}>
                  Open
                </button>
                <button type="button" className="btn btn-sm" onClick={() => remove(item.id)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
