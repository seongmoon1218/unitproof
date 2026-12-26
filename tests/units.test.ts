import { describe, expect, it } from 'vitest';
import {
  approxEqual,
  dimEquals,
  divideUnits,
  extractUnitFromText,
  formatDim,
  formatScaleFactor,
  isDimensionless,
  makeDim,
  multiplyUnits,
  parseInlineQuantity,
  parseUnitToken,
  powUnit,
  unitsCompatible,
} from '../src/engine/units';

describe('parseUnitToken', () => {
  const cases: Array<[string, number, Partial<ReturnType<typeof makeDim>>, number]> = [
    // token, scale, dim override, offset
    ['m', 1, { L: 1 }, 0],
    ['mm', 1e-3, { L: 1 }, 0],
    ['km', 1e3, { L: 1 }, 0],
    ['m^2', 1, { L: 2 }, 0],
    ['m²', 1, { L: 2 }, 0],
    ['m³/h', 1 / 3600, { L: 3, T: -1 }, 0],
    ['L/s', 1e-3, { L: 3, T: -1 }, 0],
    ['L/min', 1e-3 / 60, { L: 3, T: -1 }, 0],
    ['kg/m³', 1, { M: 1, L: -3 }, 0],
    ['W/(m*K)', 1, { M: 1, L: 1, T: -3, Th: -1 }, 0],
    ['W/(m·K)', 1, { M: 1, L: 1, T: -3, Th: -1 }, 0],
    ['W/mK', 1, { M: 1, L: 1, T: -3, Th: -1 }, 0],
    ['kW', 1e3, { M: 1, L: 2, T: -3 }, 0],
    ['W', 1, { M: 1, L: 2, T: -3 }, 0],
    ['kPa', 1e3, { M: 1, L: -1, T: -2 }, 0],
    ['MPa', 1e6, { M: 1, L: -1, T: -2 }, 0],
    ['bar', 1e5, { M: 1, L: -1, T: -2 }, 0],
    ['°C', 1, { Th: 1 }, 273.15],
    ['℃', 1, { Th: 1 }, 273.15],
    ['K', 1, { Th: 1 }, 0],
    ['V', 1, { M: 1, L: 2, T: -3, I: -1 }, 0],
    ['mA', 1e-3, { I: 1 }, 0],
    ['A', 1, { I: 1 }, 0],
    ['Ω', 1, { M: 1, L: 2, T: -3, I: -2 }, 0],
    ['mΩ', 1e-3, { M: 1, L: 2, T: -3, I: -2 }, 0],
    ['kΩ', 1e3, { M: 1, L: 2, T: -3, I: -2 }, 0],
    ['%', 1e-2, {}, 0],
    ['Wh', 3600, { M: 1, L: 2, T: -2 }, 0],
    ['kWh', 3.6e6, { M: 1, L: 2, T: -2 }, 0],
    ['N*m', 1, { M: 1, L: 2, T: -2 }, 0],
    ['kN·m', 1e3, { M: 1, L: 2, T: -2 }, 0],
    ['mm^4', 1e-12, { L: 4 }, 0],
    ['N', 1, { M: 1, L: 1, T: -2 }, 0],
    ['1/h', 1 / 3600, { T: -1 }, 0],
    ['s⁻¹', 1, { T: -1 }, 0],
  ];

  for (const [token, scale, dimOverride, offset] of cases) {
    it(`parses ${token}`, () => {
      const u = parseUnitToken(token);
      expect(u, `token ${token}`).not.toBeNull();
      expect(u!.scale).toBeCloseTo(scale, 12);
      expect(dimEquals(u!.dim, makeDim(dimOverride.L ?? 0, dimOverride.M ?? 0, dimOverride.T ?? 0, dimOverride.I ?? 0, dimOverride.Th ?? 0))).toBe(true);
      expect(u!.offset).toBeCloseTo(offset, 9);
    });
  }

  it('rejects non-units', () => {
    for (const bad of ['Parameter', 'Value', 'Notes', 'hello world', '123', 'ppm/foo', 'm//s', 'm^']) {
      expect(parseUnitToken(bad), bad).toBeNull();
    }
  });

  it('drops offsets in compound units (temperature interval semantics)', () => {
    const u = parseUnitToken('W/(m^2*°C)')!;
    expect(u.offset).toBe(0);
    expect(u.scale).toBeCloseTo(1, 12);
  });
});

describe('dimension algebra', () => {
  it('multiplies and divides', () => {
    const V = parseUnitToken('V')!;
    const A = parseUnitToken('A')!;
    const W = multiplyUnits(V, A);
    expect(dimEquals(W.dim, parseUnitToken('W')!.dim)).toBe(true);
    expect(W.scale).toBeCloseTo(1, 12);

    const P = parseUnitToken('W')!;
    const Q = parseUnitToken('m^3/h')!;
    const p = divideUnits(P, Q);
    expect(dimEquals(p.dim, makeDim(-1, 1, -2, 0, 0))).toBe(true); // pressure
    expect(p.scale).toBeCloseTo(3600, 9);
  });

  it('raises units to powers', () => {
    const mm = parseUnitToken('mm')!;
    const mm4 = powUnit(mm, 4);
    expect(mm4.dim.L).toBe(4);
    expect(mm4.scale).toBeCloseTo(1e-12, 18);
  });

  it('compatibility: same dim + same scale + same offset', () => {
    const mm = parseUnitToken('mm')!;
    const m = parseUnitToken('m')!;
    const c = parseUnitToken('°C')!;
    const k = parseUnitToken('K')!;
    expect(unitsCompatible(mm, mm)).toBe(true);
    expect(unitsCompatible(mm, m)).toBe(false); // scale differs
    expect(unitsCompatible(c, k)).toBe(false); // offset differs
    expect(unitsCompatible(c, c)).toBe(true);
    expect(unitsCompatible(parseUnitToken('%')!, parseUnitToken('%')!)).toBe(true);
  });

  it('formats dimensions and scale factors', () => {
    expect(formatDim(makeDim())).toBe('dimensionless');
    expect(formatDim(parseUnitToken('W')!.dim)).toContain('T^-3');
    expect(formatScaleFactor(1000)).toBe('×1,000');
    expect(formatScaleFactor(0.001)).toBe('÷1,000');
    expect(formatScaleFactor(1)).toBe('1');
  });
});

describe('unit extraction from labels / headers / inline text', () => {
  it('extracts from parentheses and brackets', () => {
    expect(extractUnitFromText('Flow (m³/h)')!.unit.canon).toBe('m^3/h');
    expect(extractUnitFromText('Pressure [kPa]')!.unit.canon).toBe('kPa');
    expect(extractUnitFromText('Position x (mm)')!.unit.canon).toBe('mm');
    expect(extractUnitFromText('Temperature (°C)')!.unit.offset).toBe(273.15);
    const di = extractUnitFromText('Distance from wall (mm)')!;
    expect(di.source).toBe('paren');
  });

  it('extracts from comma suffix and exact unit cells', () => {
    expect(extractUnitFromText('Length, mm')!.unit.canon).toBe('mm');
    expect(extractUnitFromText('W/(m*K)')!.source).toBe('exact');
    expect(extractUnitFromText('plain label')).toBeNull();
  });

  it('parses inline quantities', () => {
    const q = parseInlineQuantity('0.9 m')!;
    expect(q.value).toBe(0.9);
    expect(q.unit.canon).toBe('m');
    const q2 = parseInlineQuantity('15 kN')!;
    expect(q2.value).toBe(15);
    expect(q2.unit.scale).toBe(1000);
    expect(parseInlineQuantity('1,200 mm')!.value).toBe(1200);
    expect(parseInlineQuantity('12')).toBeNull();
    expect(parseInlineQuantity('hello')).toBeNull();
  });

  it('isDimensionless and approxEqual behave sanely', () => {
    expect(isDimensionless(makeDim())).toBe(true);
    expect(isDimensionless(makeDim(1))).toBe(false);
    expect(approxEqual(1e-12, 1.0000001e-12)).toBe(true);
    expect(approxEqual(1, 1.001)).toBe(false);
  });
});
