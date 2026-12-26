'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Report } from '@/engine/types';
import { compactToReport, decodeCompactReport } from '@/lib/share-codec';
import ReportView from '@/components/ReportView';

export default function SharePage() {
  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'invalid'>('loading');

  useEffect(() => {
    const hash = window.location.hash || '';
    const m = /[#&]r=([^&]+)/.exec(hash);
    if (!m) {
      setState('invalid');
      return;
    }
    const compact = decodeCompactReport(m[1]);
    if (!compact) {
      setState('invalid');
      return;
    }
    setReport(compactToReport(compact));
    setState('ok');
  }, []);

  if (state === 'loading') {
    return (
      <div className="container">
        <div className="empty-state">Decoding shared report…</div>
      </div>
    );
  }

  if (state === 'invalid' || !report) {
    return (
      <div className="container">
        <div className="card panel" style={{ marginTop: 40 }}>
          <div className="empty-state">
            <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)', marginBottom: 6 }}>
              No report found in this link
            </p>
            <p style={{ marginTop: 0 }}>
              A UnitProof share link carries the compressed report after <code>#r=</code>. The fragment is never sent to
              a server — copy the full link from the review page.
            </p>
            <Link className="btn btn-primary" href="/">
              Review a sheet
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <ReportView report={report} shared />;
}
