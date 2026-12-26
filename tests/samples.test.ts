import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { reviewWorkbook } from '../src/engine';

const SAMPLES_DIR = path.resolve(__dirname, '../public/samples');

function reviewSample(name: string) {
  const buf = fs.readFileSync(path.join(SAMPLES_DIR, name));
  return reviewWorkbook(buf, name);
}

const sig = (r: ReturnType<typeof reviewSample>) =>
  r.flags.map((f) => `${f.severity}:${f.rule}:${f.cell}:${f.kind}`).sort();

describe('public textbook sample — insulated-cup.xlsx', () => {
  const report = reviewSample('insulated-cup.xlsx');

  it('catches exactly the planted errors', () => {
    expect(report.flags).toHaveLength(4);
    expect(sig(report)).toEqual(
      [
        'fail:U1:C7:operand-offset', // °C vs K
        'fail:U1:C13:result-scale', // thickness in mm used as m (×1000)
        'fail:U6:C18:non-physical', // -300 °C below absolute zero
        'warn:U3:C20:missing-unit', // convective coefficient without unit
      ].sort(),
    );
  });

  it('reports a scorecard of 3 FAIL / 1 WARN / 13 PASS over 17 checked cells', () => {
    expect(report.summary.checks).toBe(17);
    expect(report.summary.pass).toBe(13);
    expect(report.summary.fail).toBe(3);
    expect(report.summary.warn).toBe(1);
    expect(report.summary.flagCounts).toEqual({ fail: 3, warn: 1, info: 0 });
    expect(report.summary.score).toBe(35);
  });

  it('gives a concrete deterministic fix for C13 and validates the converted rows', () => {
    const c13 = report.flags.find((f) => f.cell === 'C13')!;
    expect(c13.formula).toBe('C9*C12*C7/C8');
    expect(c13.fix).toContain('=C9*C12*C7/(C8/1000)');
    expect(c13.relatedCells).toContain('C8');
    // Documented conversion row (C21) and the corrected formula (C22) must pass.
    const byCell = new Map(report.checks.map((c) => [c.cell, c]));
    expect(byCell.get('C21')!.status).toBe('pass');
    expect(byCell.get('C22')!.status).toBe('pass');
    expect(byCell.get('C22')!.value).toBeCloseTo(-63515.5, 0);
  });

  it('produces deterministic output (same bytes → same flags)', () => {
    const again = reviewSample('insulated-cup.xlsx');
    expect(sig(again)).toEqual(sig(report));
    expect(again.summary).toEqual(report.summary);
  });
});

describe('public textbook sample — beam-check.xlsx', () => {
  const report = reviewSample('beam-check.xlsx');

  it('catches exactly the planted errors', () => {
    expect(report.flags).toHaveLength(4);
    expect(sig(report)).toEqual(
      [
        'fail:U1:C25:operand-scale', // 15 kN + 2500 N without conversion
        'warn:U8:C16:safety-factor', // SF 1.11 < required 1.5
        'warn:U5:C23:magic-number', // ×1.25 undefined literal
        'warn:U2:B32:column-mix', // 0.9 m inside a column declared in mm
      ].sort(),
    );
  });

  it('reports a scorecard of 1 FAIL / 3 WARN / 25 PASS over 29 checked cells', () => {
    expect(report.summary.checks).toBe(29);
    expect(report.summary.pass).toBe(25);
    expect(report.summary.fail).toBe(1);
    expect(report.summary.warn).toBe(3);
    expect(report.summary.score).toBe(65);
  });

  it('validates the documented conversions and the stress chain', () => {
    const byCell = new Map(report.checks.map((c) => [c.cell, c]));
    for (const cell of ['C12', 'C14', 'C15', 'C19', 'C20', 'C21', 'C22']) {
      expect(byCell.get(cell)!.status, cell).toBe('pass');
    }
    expect(byCell.get('C15')!.value).toBeCloseTo(210.94, 1);
    expect(byCell.get('C16')!.value).toBeCloseTo(1.114, 2);
    expect(byCell.get('C22')!.value).toBeCloseTo(25.31, 1);
  });

  it('explains the U2 column mismatch with a converted value', () => {
    const u2 = report.flags.find((f) => f.rule === 'U2')!;
    expect(u2.message).toContain('Distance from wall (mm)');
    expect(u2.fix).toContain('900 mm');
    expect(u2.relatedCells).toContain('B28');
  });
});

describe('public textbook sample — circuit-power.xlsx', () => {
  const report = reviewSample('circuit-power.xlsx');

  it('catches exactly the planted errors', () => {
    expect(report.flags).toHaveLength(6);
    expect(sig(report)).toEqual(
      [
        'fail:U1:C8:operand-scale', // Ω + mΩ
        'fail:U6:C16:non-physical', // 128 % round-trip efficiency
        'fail:U7:C23:empty-ref', // references empty cell C22
        'warn:U4:C15:conversion-constant', // hidden ×100 without a note
        'warn:U5:C21:magic-number', // ×1.1 margin literal
        'warn:U3:C24:missing-unit', // contact resistance without unit
      ].sort(),
    );
  });

  it('reports a scorecard of 3 FAIL / 3 WARN / 13 PASS over 19 checked cells', () => {
    expect(report.summary.checks).toBe(19);
    expect(report.summary.pass).toBe(13);
    expect(report.summary.fail).toBe(3);
    expect(report.summary.warn).toBe(3);
    expect(report.summary.score).toBe(25);
  });

  it('validates the Ohm-law chain and documented unit conversions', () => {
    const byCell = new Map(report.checks.map((c) => [c.cell, c]));
    for (const cell of ['C9', 'C10', 'C11', 'C12', 'C13', 'C14', 'C18', 'C19', 'C20']) {
      expect(byCell.get(cell)!.status, cell).toBe('pass');
    }
    expect(byCell.get('C12')!.value).toBeCloseTo(0.12, 9);
    expect(byCell.get('C19')!.value).toBeCloseTo(0.00018788, 7);
  });
});

describe('sample suite totals', () => {
  it('catches 14 planted issues (7 FAIL + 7 WARN) across 65 checked cells', () => {
    const reports = ['insulated-cup.xlsx', 'beam-check.xlsx', 'circuit-power.xlsx'].map(reviewSample);
    const flags = reports.flatMap((r) => r.flags);
    expect(flags).toHaveLength(14);
    expect(flags.filter((f) => f.severity === 'fail')).toHaveLength(7);
    expect(flags.filter((f) => f.severity === 'warn')).toHaveLength(7);
    expect(reports.reduce((n, r) => n + r.summary.checks, 0)).toBe(65);
    expect(reports.reduce((n, r) => n + r.summary.pass, 0)).toBe(51);
    // All 8 rule families are exercised by the samples except none missing:
    const rules = new Set(flags.map((f) => f.rule));
    expect(Array.from(rules).sort()).toEqual(['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8']);
  });

  it('never uses an LLM (deterministic engine marker)', () => {
    for (const name of ['insulated-cup.xlsx', 'beam-check.xlsx', 'circuit-power.xlsx']) {
      const r = reviewSample(name);
      expect(r.engine.llmUsed).toBe(false);
      expect(r.engine.deterministic).toBe(true);
    }
  });
});
