import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseDelimitedToXlsx, reviewWorkbook } from '../src/engine';
import { aoaToXlsx, flagsOf, kvAoa, reviewAoa, reviewKv } from './helpers';

function find(report: ReturnType<typeof reviewWorkbook>, rule: string, cell?: string) {
  return report.flags.filter((f) => f.rule === rule && (!cell || f.cell === cell));
}

describe('U1 — unit / dimension mismatch', () => {
  it('catches mm used in a formula that declares W (result-scale)', () => {
    const r = reviewKv([
      { label: 'Thermal conductivity', symbol: 'k', value: 16.2, unit: 'W/(m*K)' },
      { label: 'Area', symbol: 'A', value: 1, unit: 'm^2' },
      { label: 'Temperature difference', symbol: 'dT', value: 10, unit: 'K', notes: 'ΔT' },
      { label: 'Wall thickness', symbol: 't', value: 5, unit: 'mm' },
      { label: 'Heat loss rate', symbol: 'Q', value: '=C5*C6*C7/C8', unit: 'W', notes: 'Q = k·A·ΔT / t' },
    ]);
    const f = find(r, 'U1', 'C9');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('result-scale');
    expect(f[0].severity).toBe('fail');
    expect(f[0].message).toContain('×1,000');
    expect(f[0].fix).toContain('(C8/1000)');
    expect(f[0].fix).toContain('=C5*C6*C7/(C8/1000)');
    expect(r.flags.every((x) => x.rule === 'U1')).toBe(true);
  });

  it('catches same-dimension operands with different scale (kW + W)', () => {
    const r = reviewKv([
      { label: 'Load A', symbol: 'P1', value: 2, unit: 'kW' },
      { label: 'Load B', symbol: 'P2', value: 500, unit: 'W' },
      { label: 'Total load', symbol: 'P', value: '=C5+C6', unit: 'kW', notes: 'P1 + P2' },
    ]);
    const f = find(r, 'U1', 'C7');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('operand-scale');
    expect(f[0].message).toContain('×1,000');
    expect(f[0].fix).toContain('(C6/1000)');
  });

  it('catches different dimensions being added (m + s)', () => {
    const r = reviewKv([
      { label: 'Length', symbol: 'L', value: 5, unit: 'm' },
      { label: 'Time', symbol: 't', value: 2, unit: 's' },
      { label: 'Total', symbol: 'X', value: '=C5+C6', unit: 'm', notes: '' },
    ]);
    const f = find(r, 'U1', 'C7');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('operand-dim');
  });

  it('catches °C minus K without conversion (operand-offset)', () => {
    const r = reviewKv([
      { label: 'Hot temperature', symbol: 'T1', value: 90, unit: '°C' },
      { label: 'Ambient temperature', symbol: 'T2', value: 298, unit: 'K' },
      { label: 'Temperature difference', symbol: 'dT', value: '=C5-C6', unit: 'K', notes: 'ΔT' },
    ]);
    const f = find(r, 'U1', 'C7');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('operand-offset');
    expect(f[0].fix).toContain('(C6-273.15)');
    // A negative temperature difference (K) is physical — U6 must not fire.
    expect(find(r, 'U6')).toHaveLength(0);
  });

  it('catches a formula whose dimension does not match the declared unit', () => {
    const r = reviewKv([
      { label: 'Voltage', symbol: 'V', value: 12, unit: 'V' },
      { label: 'Current', symbol: 'I', value: 2, unit: 'A' },
      { label: 'Power', symbol: 'P', value: '=C5*C6', unit: 'm', notes: 'V × I' },
    ]);
    const f = find(r, 'U1', 'C7');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('result-dim');
  });

  it('passes compatible additions and °C − °C → K', () => {
    const r = reviewKv([
      { label: 'Voltage', symbol: 'V', value: 12, unit: 'V' },
      { label: 'Current', symbol: 'I', value: 2, unit: 'A' },
      { label: 'Power', symbol: 'P', value: '=C5*C6', unit: 'W', notes: 'V × I' },
      { label: 'Hot', symbol: 'T1', value: 90, unit: '°C' },
      { label: 'Cold', symbol: 'T2', value: 25, unit: '°C' },
      { label: 'Temperature difference', symbol: 'dT', value: '=C8-C9', unit: 'K', notes: 'ΔT' },
    ]);
    expect(r.flags).toHaveLength(0);
    expect(r.summary.pass).toBe(6);
  });

  it('handles documented conversions without false positives', () => {
    const r = reviewKv([
      { label: 'Wall thickness', symbol: 't', value: 5, unit: 'mm' },
      { label: 'Wall thickness (m)', symbol: 't_m', value: '=C5/1000', unit: 'm', notes: 'Unit conversion: mm → m (÷1000)' },
    ]);
    expect(r.flags).toHaveLength(0);
    expect(r.checks[1].value).toBeCloseTo(0.005, 9);
  });
});

describe('U2 — column header unit inconsistency', () => {
  it('flags an inline unit that conflicts with the column header unit', () => {
    const aoa: any[][] = [
      ['Survey'],
      [''],
      ['Point', 'Distance from wall (mm)', 'Dial reading (mm)'],
      [1, 300, 0.5],
      [2, '0.9 m', 1.5],
    ];
    const r = reviewAoa(aoa, 'Survey');
    const f = find(r, 'U2');
    expect(f).toHaveLength(1);
    expect(f[0].cell).toBe('B5');
    expect(f[0].severity).toBe('warn');
    expect(f[0].fix).toContain('900 mm');
    // Identifier column "Point" must not produce U3.
    expect(find(r, 'U3')).toHaveLength(0);
  });
});

describe('U3 — missing unit', () => {
  it('flags a numeric input without any unit', () => {
    const r = reviewKv([
      { label: 'Wall thickness', symbol: 't', value: 5, unit: '', notes: 'missing unit' },
    ]);
    const f = find(r, 'U3', 'C5');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('missing-unit');
  });

  it('allows dimensionless labels such as Safety factor', () => {
    const r = reviewKv([{ label: 'Safety factor', symbol: 'SF', value: 1.5, unit: '', notes: '' }]);
    expect(find(r, 'U3')).toHaveLength(0);
  });

  it('flags a formula result with a physical unit but no declared unit', () => {
    const r = reviewKv([
      { label: 'Thermal conductivity', symbol: 'k', value: 16.2, unit: 'W/(m*K)' },
      { label: 'Area', symbol: 'A', value: 1, unit: 'm^2' },
      { label: 'Temperature difference', symbol: 'dT', value: 10, unit: 'K' },
      { label: 'Wall thickness', symbol: 't', value: 0.005, unit: 'm' },
      { label: 'Heat loss rate', symbol: 'Q', value: '=C5*C6*C7/C8', unit: '', notes: '' },
    ]);
    const f = find(r, 'U3', 'C9');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('missing-result-unit');
  });
});

describe('U4 — hidden conversion constant', () => {
  it('flags ×100 in a percent formula without a documented note', () => {
    const r = reviewKv([
      { label: 'Output power', symbol: 'P_out', value: 80, unit: 'W' },
      { label: 'Input power', symbol: 'P_in', value: 100, unit: 'W' },
      { label: 'Efficiency', symbol: 'eta', value: '=C5/C6*100', unit: '%', notes: 'P_out / P_in' },
    ]);
    const f = find(r, 'U4', 'C7');
    expect(f).toHaveLength(1);
    expect(f[0].severity).toBe('warn');
    expect(f[0].message).toContain('100');
    // % is dimensionless, so no U1 scale mismatch may fire here.
    expect(find(r, 'U1')).toHaveLength(0);
  });

  it('accepts the same formula when the conversion is documented in Notes', () => {
    const r = reviewKv([
      { label: 'Output power', symbol: 'P_out', value: 80, unit: 'W' },
      { label: 'Input power', symbol: 'P_in', value: 100, unit: 'W' },
      { label: 'Efficiency', symbol: 'eta', value: '=C5/C6*100', unit: '%', notes: '×100 converts ratio → percent' },
    ]);
    expect(find(r, 'U4')).toHaveLength(0);
    expect(r.flags).toHaveLength(0);
  });

  it('flags an undocumented ÷1000 conversion along with the scale mismatch', () => {
    const r = reviewKv([
      { label: 'Wall thickness', symbol: 't', value: 5, unit: 'mm' },
      { label: 'Wall thickness (m)', symbol: 't_m', value: '=C5/1000', unit: 'm', notes: '' },
    ]);
    expect(find(r, 'U4', 'C6')).toHaveLength(1);
    expect(find(r, 'U1', 'C6')).toHaveLength(1);
  });
});

describe('U5 — magic number', () => {
  it('flags a literal that is not an input and not a conversion', () => {
    const r = reviewKv([
      { label: 'Power', symbol: 'P', value: 10, unit: 'W' },
      { label: 'Dynamic power', symbol: 'P_dyn', value: '=C5*1.3', unit: 'W', notes: 'dynamic allowance' },
    ]);
    const f = find(r, 'U5', 'C6');
    expect(f).toHaveLength(1);
    expect(f[0].message).toContain('1.3');
  });

  it('does not flag a literal that matches an input value', () => {
    const r = reviewKv([
      { label: 'Power', symbol: 'P', value: 10, unit: 'W' },
      { label: 'Margin ratio', symbol: 'm', value: 1.3, unit: '', notes: 'dimensionless margin' },
      { label: 'Dynamic power', symbol: 'P_dyn', value: '=C5*1.3', unit: 'W', notes: 'uses margin' },
    ]);
    expect(find(r, 'U5')).toHaveLength(0);
  });

  it('ignores structural constants (b·h³/12, 3·E·I, h/2)', () => {
    const r = reviewKv([
      { label: 'Width', symbol: 'b', value: 40, unit: 'mm' },
      { label: 'Height', symbol: 'h', value: 80, unit: 'mm' },
      { label: 'Inertia', symbol: 'I', value: '=C5*C6^3/12', unit: 'mm^4', notes: 'b·h³/12' },
      { label: 'Half height', symbol: 'c', value: '=C6/2', unit: 'mm', notes: 'h/2' },
    ]);
    expect(find(r, 'U5')).toHaveLength(0);
    expect(r.flags).toHaveLength(0);
  });
});

describe('U6 — non-physical values', () => {
  it('flags temperature below absolute zero', () => {
    const r = reviewKv([{ label: 'Surface temperature', symbol: 'T', value: -300, unit: '°C' }]);
    expect(find(r, 'U6', 'C5')).toHaveLength(1);
    expect(find(r, 'U6', 'C5')[0].message).toContain('absolute zero');
  });

  it('flags efficiency above 100 %', () => {
    const r = reviewKv([{ label: 'Round-trip efficiency', symbol: 'eta', value: 128, unit: '%' }]);
    expect(find(r, 'U6', 'C5')).toHaveLength(1);
  });

  it('flags negative mass and non-positive resistance', () => {
    const r = reviewKv([
      { label: 'Mass', symbol: 'm', value: -5, unit: 'kg' },
      { label: 'Load resistance', symbol: 'R', value: 0, unit: 'Ω' },
    ]);
    expect(find(r, 'U6', 'C5')).toHaveLength(1);
    expect(find(r, 'U6', 'C6')).toHaveLength(1);
  });

  it('allows negative temperature differences and normal values', () => {
    const r = reviewKv([
      { label: 'Temperature drop', symbol: 'dT', value: -20, unit: 'K' },
      { label: 'Ambient temperature', symbol: 'T', value: 25, unit: '°C' },
      { label: 'Efficiency', symbol: 'eta', value: 92, unit: '%' },
      { label: 'Resistance', symbol: 'R', value: 10, unit: 'Ω' },
    ]);
    expect(find(r, 'U6')).toHaveLength(0);
  });
});

describe('U7 — broken reference / empty cell', () => {
  it('flags a reference to an empty cell and propagates', () => {
    const r = reviewKv([
      { label: 'Voltage', symbol: 'V', value: 12, unit: 'V' },
      { label: 'Leakage power', symbol: 'P', value: '=C5*C22', unit: 'W', notes: '' },
      { label: 'Double it', symbol: 'P2', value: '=C6*2', unit: 'W', notes: '' },
    ]);
    const f = find(r, 'U7', 'C6');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('empty-ref');
    expect(f[0].message).toContain('C22');
    const g = find(r, 'U7', 'C7');
    expect(g).toHaveLength(1);
    expect(g[0].kind).toBe('propagated-ref');
    expect(r.checks.find((c) => c.cell === 'C6')!.value).toBeUndefined();
  });

  it('flags a text reference', () => {
    const r = reviewKv([
      { label: 'Total', symbol: 'X', value: '=A5+C6', unit: 'm', notes: '' },
      { label: 'Length', symbol: 'L', value: 5, unit: 'm' },
    ]);
    // A5 is the (text) label cell of row 5 ("Total").
    const f = find(r, 'U7', 'C5');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('text-ref');
  });

  it('flags division by zero', () => {
    const r = reviewKv([
      { label: 'Voltage', symbol: 'V', value: 12, unit: 'V' },
      { label: 'Current', symbol: 'I', value: '=C5/0', unit: 'A', notes: '' },
    ]);
    const f = find(r, 'U7', 'C6');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('div-zero');
  });

  it('flags an unparseable formula', () => {
    const r = reviewKv([
      { label: 'Voltage', symbol: 'V', value: 12, unit: 'V' },
      { label: 'Broken', symbol: 'X', value: '=C5+', unit: 'V', notes: '' },
    ]);
    const f = find(r, 'U7', 'C6');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('parse-error');
  });
});

describe('U8 — safety factor below requirement', () => {
  it('flags SF below the value stated in Notes', () => {
    const r = reviewKv([
      { label: 'Allowable stress', symbol: 'sigma_allow', value: 235, unit: 'MPa' },
      { label: 'Applied stress', symbol: 'sigma', value: 210, unit: 'MPa' },
      { label: 'Safety factor (actual)', symbol: 'SF', value: '=C5/C6', unit: '', notes: 'SF ≥ 1.5 required' },
    ]);
    const f = find(r, 'U8', 'C7');
    expect(f).toHaveLength(1);
    expect(f[0].severity).toBe('warn');
    expect(f[0].message).toContain('1.5');
  });

  it('does not flag when SF meets the requirement', () => {
    const r = reviewKv([
      { label: 'Allowable stress', symbol: 'sigma_allow', value: 235, unit: 'MPa' },
      { label: 'Applied stress', symbol: 'sigma', value: 100, unit: 'MPa' },
      { label: 'Safety factor (actual)', symbol: 'SF', value: '=C5/C6', unit: '', notes: 'SF ≥ 1.5 required' },
    ]);
    expect(find(r, 'U8')).toHaveLength(0);
  });
});

describe('multi-sheet aggregation and paste-table mode', () => {
  it('aggregates sheets and computes the score', () => {
    const wb = XLSX.utils.book_new();
    const goodBuf = aoaToXlsx(
      kvAoa([
        { label: 'Voltage', symbol: 'V', value: 12, unit: 'V' },
        { label: 'Current', symbol: 'I', value: 2, unit: 'A' },
        { label: 'Power', symbol: 'P', value: '=C5*C6', unit: 'W' },
      ]),
      'Good',
    );
    const badBuf = aoaToXlsx(
      kvAoa([{ label: 'Surface temperature', symbol: 'T', value: -300, unit: '°C' }]),
      'Bad',
    );
    const goodWs = XLSX.read(goodBuf, { type: 'array', cellFormula: true, sheetStubs: true }).Sheets['Good'];
    const badWs = XLSX.read(badBuf, { type: 'array', cellFormula: true, sheetStubs: true }).Sheets['Bad'];
    XLSX.utils.book_append_sheet(wb, goodWs, 'Good');
    XLSX.utils.book_append_sheet(wb, badWs, 'Bad');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const r = reviewWorkbook(buf, 'multi.xlsx');
    expect(r.sheets.map((s) => s.name)).toEqual(['Good', 'Bad']);
    expect(r.summary.checks).toBe(4);
    expect(r.summary.pass).toBe(3);
    expect(r.summary.fail).toBe(1);
    expect(r.summary.flagCounts.fail).toBe(1);
    expect(r.summary.score).toBe(80);
    expect(r.engine.llmUsed).toBe(false);
    expect(r.engine.deterministic).toBe(true);
  });

  it('reviews a pasted TSV table through the same engine', () => {
    const { data, rows } = parseDelimitedToXlsx(
      'Parameter\tSymbol\tValue\tUnit\tNotes\nAmbient temperature\tT\t-300\t°C\ttypo\n',
    );
    expect(rows).toBe(2);
    const r = reviewWorkbook(data, 'pasted.xlsx');
    expect(find(r, 'U6', 'C2')).toHaveLength(1);
  });

  it('flagsOf helper returns compact signatures', () => {
    const r = reviewKv([{ label: 'Mass', symbol: 'm', value: -1, unit: 'kg' }]);
    expect(flagsOf(r)).toEqual(['U6:C5:non-physical']);
  });
});
