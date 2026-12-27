'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import UploadDropzone from '@/components/UploadDropzone';
import { parseDelimitedToXlsx, reviewWorkbook } from '@/engine';
import { setCurrentReport } from '@/lib/store';

interface SampleDef {
  id: string;
  file: string;
  title: string;
  subtitle: string;
  tags: string[];
  tagSeverity: 'fail' | 'warn' | 'mixed';
}

const SAMPLES: SampleDef[] = [
  {
    id: 'insulated-cup',
    file: 'insulated-cup.xlsx',
    title: 'Insulated cup — heat loss',
    subtitle: 'Heat transfer · steady-state 1D conduction through the cup wall',
    tags: ['°C − K mix', 'mm used as m', '−300 °C typo', 'missing unit'],
    tagSeverity: 'mixed',
  },
  {
    id: 'beam-check',
    file: 'beam-check.xlsx',
    title: 'Cantilever beam — bending check',
    subtitle: 'Mechanics of materials · σ = M·c/I, I = b·h³/12, tip deflection',
    tags: ['kN + N sum', 'SF 1.11 < 1.5', '0.9 m in mm column', 'magic 1.25'],
    tagSeverity: 'mixed',
  },
  {
    id: 'circuit-power',
    file: 'circuit-power.xlsx',
    title: 'Battery & load — Ohm’s law',
    subtitle: 'DC circuits · V = I·R, P = V·I, efficiency, energy in Wh',
    tags: ['Ω + mΩ', '128 % efficiency', 'blank-cell reference', 'hidden ×100'],
    tagSeverity: 'mixed',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runReview(data: ArrayBuffer | Uint8Array, fileName: string) {
    setError(null);
    try {
      const report = reviewWorkbook(data, fileName);
      if (report.checks.length === 0) {
        setError(
          'No checkable table was found. UnitProof expects a header row like "Parameter | Symbol | Value | Unit | Notes" (or a table whose column headers carry units, e.g. "Distance (mm)"). See the template note below.',
        );
        return;
      }
      setCurrentReport(report);
      router.push('/review/');
    } catch (e: any) {
      setError(e?.message ? `Could not analyse the workbook: ${e.message}` : 'Could not analyse the workbook.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file: File) {
    setError(null);
    if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) {
      setError(`Unsupported file type "${file.name}". Drop an Excel workbook (.xlsx).`);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('That workbook is larger than 25 MB. UnitProof is designed for calculation sheets.');
      return;
    }
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      await runReview(new Uint8Array(buf), file.name);
    } catch {
      setBusy(false);
      setError('Could not read the file bytes in this browser.');
    }
  }

  async function loadSample(sample: SampleDef) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/samples/${sample.file}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      await runReview(buf, sample.file);
    } catch (e: any) {
      setBusy(false);
      setError(`Could not load the sample (${e?.message ?? 'network error'}).`);
    }
  }

  async function handlePaste(text: string) {
    setError(null);
    setBusy(true);
    try {
      const { data } = parseDelimitedToXlsx(text);
      await runReview(data, 'pasted-table.xlsx');
    } catch (e: any) {
      setBusy(false);
      setError(e?.message ?? 'Could not parse the pasted table.');
    }
  }

  return (
    <div className="container">
      <section className="hero">
        <span className="hero-badge">⚡ Deterministic unit &amp; dimension checker · rules U1–U8</span>
        <h1>
          Catch unit errors <span className="accent">before the reviewer does.</span>
        </h1>
        <p className="lead">
          UnitProof reads an engineering calculation sheet (.xlsx) entirely inside your browser, propagates the physical
          unit through every formula and flags unit mismatches, hidden conversion constants and non-physical values —
          deterministically. The LLM only explains; it never does the math.
        </p>
        <div className="principles">
          <span className="principle">
            <span className="dot" /> Parsed and checked in this tab — no upload endpoint
          </span>
          <span className="principle">
            <span className="dot" /> The LLM never does the math
          </span>
          <span className="principle">
            <span className="dot" /> No account needed to review a sample
          </span>
        </div>
      </section>

      <div className="home-grid">
        <div className="card card-pad">
          <h2 className="section-title">1 · Review a calculation sheet</h2>
          <p className="section-sub">
            Drag &amp; drop an .xlsx, or paste a table. Parsing happens locally with SheetJS — zero uploads, zero
            server.
          </p>
          <UploadDropzone onFile={handleFile} onPasteText={handlePaste} busy={busy} />
          {error ? (
            <div className="error-box" role="alert">
              {error}
            </div>
          ) : null}
          <p style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginTop: 14, marginBottom: 0 }}>
            <strong>Sheet convention:</strong> a header row with <code>Parameter · Symbol · Value · Unit · Notes</code>{' '}
            — units in column D (<code>mm</code>, <code>kPa</code>, <code>W/(m*K)</code>, <code>°C</code>,{' '}
            <code>%</code>) or inside the column header (<code>Distance (mm)</code>). Formulas use Excel syntax.
          </p>
        </div>

        <div className="card card-pad">
          <h2 className="section-title">2 · Or load a textbook sample</h2>
          <p className="section-sub">
            Three public-textbook examples with deliberately planted unit errors. One click — no upload.
          </p>
          <div className="sample-list">
            {SAMPLES.map((s) => (
              <div className="sample-card" key={s.id}>
                <div>
                  <div className="sample-name">{s.title}</div>
                  <div className="sample-desc">{s.subtitle}</div>
                  <div className="tag-row">
                    {s.tags.map((t, i) => (
                      <span key={t} className={`tag ${i === 0 ? 'fail' : i < s.tags.length ? 'warn' : ''}`}>
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => loadSample(s)} disabled={busy}>
                  {busy ? '…' : 'Review sample →'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="steps">
        <div className="card step">
          <div className="step-num">1</div>
          <h3>Parse locally</h3>
          <p>SheetJS turns the .xlsx into cells, formulas and unit declarations inside this tab.</p>
        </div>
        <div className="card step">
          <div className="step-num">2</div>
          <h3>Propagate units</h3>
          <p>A mathjs AST walk carries dimension, scale and temperature offset through every formula.</p>
        </div>
        <div className="card step">
          <div className="step-num">3</div>
          <h3>Apply rules U1–U8</h3>
          <p>Mismatch, column mix, missing unit, hidden constant, magic number, non-physical value, broken reference, safety factor.</p>
        </div>
        <div className="card step">
          <div className="step-num">4</div>
          <h3>Explain (optional)</h3>
          <p>
            Deterministic fixes are always shown. Bring your own key if you want a model to phrase them — the assistant
            reads the review summary and flags in this tab and sends them to the provider you choose; the LLM never does
            the math.
          </p>
        </div>
      </div>

      <div className="privacy-card">
        <div className="lock" aria-hidden="true">
          🔒
        </div>
        <div>
          <strong>Your workbook stays in this tab.</strong>
          <p>
            UnitProof is a static app: there is no upload endpoint. The workbook is read with SheetJS in this tab, the
            U1–U8 checks run in local JavaScript, and the report lives in this tab (sessionStorage) — it is never sent
            to a UnitProof server. Sharing sends only the compressed report in the URL fragment (<code>#r=…</code>),
            which browsers never transmit to any server. If you use the assistant, it runs in this browser with your own
            AI provider key: your chat messages and the review summary and flags it reads are sent to the LLM provider
            you choose in its AI model settings. The deterministic checks and every number still come from the local
            engine — the LLM only explains.
          </p>
        </div>
      </div>
    </div>
  );
}
