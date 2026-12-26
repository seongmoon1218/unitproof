'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Report } from '@/engine/types';
import { getCurrentReport } from '@/lib/store';
import ReportView from '@/components/ReportView';

export default function ReviewPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setReport(getCurrentReport());
    setLoaded(true);
  }, []);

  if (!loaded) {
    return (
      <div className="container">
        <div className="empty-state">Loading review…</div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="container">
        <div className="card panel" style={{ marginTop: 40 }}>
          <div className="empty-state">
            <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)', marginBottom: 6 }}>No review loaded</p>
            <p style={{ marginTop: 0 }}>
              Reviews live in this browser tab only — drop a sheet or load a sample to start.
            </p>
            <Link className="btn btn-primary" href="/">
              ← Back to uploader
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <ReportView report={report} />;
}
