/**
 * UnitProof — unit token parsing and dimension algebra.
 *
 * A Unit is a dimension vector plus a multiplicative scale to SI base units
 * and (for absolute temperatures only) an additive offset to kelvin.
 * Parsing is fully deterministic and offline.
 */
import type { Dim, Unit } from './types';

const EPS = 1e-9;

export function makeDim(L = 0, M = 0, T = 0, I = 0, Th = 0): Dim {
  return { L, M, T, I, Th };
}

export const DIMENSIONLESS_DIM: Dim = makeDim();

export function dimAdd(a: Dim, b: Dim): Dim {
  return { L: a.L + b.L, M: a.M + b.M, T: a.T + b.T, I: a.I + b.I, Th: a.Th + b.Th };
}

export function dimSub(a: Dim, b: Dim): Dim {
  return { L: a.L - b.L, M: a.M - b.M, T: a.T - b.T, I: a.I - b.I, Th: a.Th - b.Th };
}

export function dimScale(a: Dim, n: number): Dim {
  return { L: a.L * n, M: a.M * n, T: a.T * n, I: a.I * n, Th: a.Th * n };
}

export function dimEquals(a: Dim, b: Dim): boolean {
  return (
    Math.abs(a.L - b.L) < EPS &&
    Math.abs(a.M - b.M) < EPS &&
    Math.abs(a.T - b.T) < EPS &&
    Math.abs(a.I - b.I) < EPS &&
    Math.abs(a.Th - b.Th) < EPS
  );
}

export function isDimensionless(d: Dim): boolean {
  return dimEquals(d, DIMENSIONLESS_DIM);
}

export function formatDim(d: Dim): string {
  if (isDimensionless(d)) return 'dimensionless';
  const parts: string[] = [];
  const push = (name: string, v: number) => {
    if (Math.abs(v) < EPS) return;
    parts.push(Math.abs(v - 1) < EPS ? name : Math.abs(v + 1) < EPS ? `1/${name}` : `${name}^${v}`);
  };
  push('L', d.L);
  push('M', d.M);
  push('T', d.T);
  push('I', d.I);
  push('Θ', d.Th);
  return parts.join('·');
}

export function approxEqual(a: number, b: number, relTol = 1e-6): boolean {
  if (a === b) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  if (scale === 0) return true;
  return Math.abs(a - b) / scale <= relTol;
}

export function dimensionlessUnit(symbol = '1'): Unit {
  return { symbol, dim: DIMENSIONLESS_DIM, scale: 1, offset: 0, canon: symbol };
}

function unit(
  symbol: string,
  dim: Dim,
  scale: number,
  offset = 0,
  extra: Partial<Unit> = {},
): Unit {
  return { symbol, dim, scale, offset, canon: symbol, ...extra };
}

/* ------------------------------------------------------------------ */
/* Atomic unit definitions                                             */
/* ------------------------------------------------------------------ */

interface AtomDef {
  dim: Dim;
  scale: number;
  offset?: number;
  extra?: Partial<Unit>;
}

const L = (n: number) => makeDim(n, 0, 0, 0, 0);
const M = (n: number) => makeDim(0, n, 0, 0, 0);
const T = (n: number) => makeDim(0, 0, n, 0, 0);
const I = (n: number) => makeDim(0, 0, 0, n, 0);
const TH = (n: number) => makeDim(0, 0, 0, 0, n);
function mix(l = 0, m = 0, t = 0, i = 0, th = 0): Dim {
  return makeDim(l, m, t, i, th);
}

const ATOMS: Record<string, AtomDef> = {
  // length
  m: { dim: L(1), scale: 1 },
  mm: { dim: L(1), scale: 1e-3 },
  cm: { dim: L(1), scale: 1e-2 },
  dm: { dim: L(1), scale: 1e-1 },
  km: { dim: L(1), scale: 1e3 },
  um: { dim: L(1), scale: 1e-6 },
  nm: { dim: L(1), scale: 1e-9 },
  in: { dim: L(1), scale: 0.0254 },
  ft: { dim: L(1), scale: 0.3048 },
  yd: { dim: L(1), scale: 0.9144 },
  mi: { dim: L(1), scale: 1609.344 },
  // mass
  g: { dim: M(1), scale: 1e-3 },
  kg: { dim: M(1), scale: 1 },
  mg: { dim: M(1), scale: 1e-6 },
  ug: { dim: M(1), scale: 1e-9 },
  t: { dim: M(1), scale: 1e3 },
  ton: { dim: M(1), scale: 1e3 },
  lb: { dim: M(1), scale: 0.45359237 },
  oz: { dim: M(1), scale: 0.028349523125 },
  // time
  s: { dim: T(1), scale: 1 },
  ms: { dim: T(1), scale: 1e-3 },
  min: { dim: T(1), scale: 60 },
  h: { dim: T(1), scale: 3600 },
  hr: { dim: T(1), scale: 3600 },
  day: { dim: T(1), scale: 86400 },
  // temperature
  K: { dim: TH(1), scale: 1, offset: 0 },
  '°C': { dim: TH(1), scale: 1, offset: 273.15 },
  '°F': { dim: TH(1), scale: 5 / 9, offset: 255.3722222222222 },
  // electric current
  A: { dim: I(1), scale: 1 },
  mA: { dim: I(1), scale: 1e-3 },
  uA: { dim: I(1), scale: 1e-6 },
  kA: { dim: I(1), scale: 1e3 },
  // force
  N: { dim: mix(1, 1, -2), scale: 1 },
  kN: { dim: mix(1, 1, -2), scale: 1e3 },
  MN: { dim: mix(1, 1, -2), scale: 1e6 },
  mN: { dim: mix(1, 1, -2), scale: 1e-3 },
  lbf: { dim: mix(1, 1, -2), scale: 4.4482216153 },
  // pressure / stress
  Pa: { dim: mix(-1, 1, -2), scale: 1 },
  kPa: { dim: mix(-1, 1, -2), scale: 1e3 },
  MPa: { dim: mix(-1, 1, -2), scale: 1e6 },
  GPa: { dim: mix(-1, 1, -2), scale: 1e9 },
  hPa: { dim: mix(-1, 1, -2), scale: 100 },
  bar: { dim: mix(-1, 1, -2), scale: 1e5 },
  mbar: { dim: mix(-1, 1, -2), scale: 100 },
  psi: { dim: mix(-1, 1, -2), scale: 6894.757293168 },
  atm: { dim: mix(-1, 1, -2), scale: 101325 },
  mmHg: { dim: mix(-1, 1, -2), scale: 133.322387415 },
  torr: { dim: mix(-1, 1, -2), scale: 133.322368421 },
  // energy
  J: { dim: mix(2, 1, -2), scale: 1 },
  kJ: { dim: mix(2, 1, -2), scale: 1e3 },
  MJ: { dim: mix(2, 1, -2), scale: 1e6 },
  GJ: { dim: mix(2, 1, -2), scale: 1e9 },
  mJ: { dim: mix(2, 1, -2), scale: 1e-3 },
  cal: { dim: mix(2, 1, -2), scale: 4.184 },
  kcal: { dim: mix(2, 1, -2), scale: 4184 },
  Wh: { dim: mix(2, 1, -2), scale: 3600 },
  kWh: { dim: mix(2, 1, -2), scale: 3.6e6 },
  MWh: { dim: mix(2, 1, -2), scale: 3.6e9 },
  // power
  W: { dim: mix(2, 1, -3), scale: 1 },
  mW: { dim: mix(2, 1, -3), scale: 1e-3 },
  kW: { dim: mix(2, 1, -3), scale: 1e3 },
  MW: { dim: mix(2, 1, -3), scale: 1e6 },
  GW: { dim: mix(2, 1, -3), scale: 1e9 },
  hp: { dim: mix(2, 1, -3), scale: 745.6998715823 },
  // voltage
  V: { dim: mix(2, 1, -3, -1), scale: 1 },
  mV: { dim: mix(2, 1, -3, -1), scale: 1e-3 },
  kV: { dim: mix(2, 1, -3, -1), scale: 1e3 },
  // resistance
  Ω: { dim: mix(2, 1, -3, -2), scale: 1 },
  mΩ: { dim: mix(2, 1, -3, -2), scale: 1e-3 },
  kΩ: { dim: mix(2, 1, -3, -2), scale: 1e3 },
  MΩ: { dim: mix(2, 1, -3, -2), scale: 1e6 },
  GΩ: { dim: mix(2, 1, -3, -2), scale: 1e9 },
  // frequency
  Hz: { dim: T(-1), scale: 1 },
  kHz: { dim: T(-1), scale: 1e3 },
  MHz: { dim: T(-1), scale: 1e6 },
  GHz: { dim: T(-1), scale: 1e9 },
  // volume
  L: { dim: L(3), scale: 1e-3 },
  mL: { dim: L(3), scale: 1e-6 },
  // charge
  Ah: { dim: mix(0, 0, 1, 1), scale: 3600 },
  mAh: { dim: mix(0, 0, 1, 1), scale: 3.6 },
  // ratios
  '%': { dim: DIMENSIONLESS_DIM, scale: 1e-2, extra: { isPercent: true } },
  ppm: { dim: DIMENSIONLESS_DIM, scale: 1e-6, extra: { isPercent: true } },
  ea: { dim: DIMENSIONLESS_DIM, scale: 1 },
  pcs: { dim: DIMENSIONLESS_DIM, scale: 1 },
  count: { dim: DIMENSIONLESS_DIM, scale: 1 },
};

const ATOM_KEYS = Object.keys(ATOMS).sort((a, b) => b.length - a.length);

/** Engineering shorthands that are ambiguous without parentheses. */
const ALIASES: Record<string, string> = {
  'W/mK': 'W/(m*K)',
  'W/m*K': 'W/(m*K)',
  'W/m°C': 'W/(m*°C)',
  'W/m^2*K': 'W/(m^2*K)',
  'W/m^2K': 'W/(m^2*K)',
  'W/(m2*K)': 'W/(m^2*K)',
  'W/(m2K)': 'W/(m^2*K)',
  'm^2*K/W': 'm^2*K/W',
  'm2*K/W': 'm^2*K/W',
  'm^2K/W': 'm^2*K/W',
  'J/kg*K': 'J/(kg*K)',
  'J/kgK': 'J/(kg*K)',
  'kJ/kg*K': 'kJ/(kg*K)',
  'km/h': 'km/h',
  'm3/h': 'm^3/h',
  'm3/s': 'm^3/s',
  'm2': 'm^2',
  'm3': 'm^3',
  'mm2': 'mm^2',
  'mm3': 'mm^3',
  'mm4': 'mm^4',
  'cm2': 'cm^2',
  'cm3': 'cm^3',
  'N*m': 'N*m',
  'Nm': 'N*m',
  'kN*m': 'kN*m',
  'kNm': 'kN*m',
  'N.m': 'N*m',
};

/** Normalise a raw unit token: unicode superscripts, middle dots, Ohm, µ. */
export function normalizeUnitText(input: string): string {
  let s = (input ?? '').trim();
  s = s.replace(/[µμ]/g, 'u');
  s = s.replace(/[·⋅•∙∙]/g, '*');
  s = s.replace(/[×✕]/g, '*');
  s = s.replace(/[−–—]/g, '-');
  s = s.replace(/℃/g, '°C');
  s = s.replace(/℉/g, '°F');
  s = s.replace(/Ω/g, 'Ω');
  s = s.replace(/\bohm\b/gi, 'Ω');
  // superscripts: ⁻¹ -> ^-1, ² -> ^2, ³ -> ^3 ...
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  s = s.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) =>
    '^' + Array.from(run).map((ch) => (ch === '⁻' ? '-' : String(SUP.indexOf(ch)))).join(''),
  );
  s = s.replace(/\s+/g, '');
  if (ALIASES[s]) s = ALIASES[s];
  return s;
}

interface ParseNode {
  unit: Unit;
  compound: boolean;
}

class UnitParser {
  s: string;
  i = 0;
  constructor(s: string) {
    this.s = s;
  }

  parseExpression(): ParseNode | null {
    let left = this.parsePower();
    if (!left) return null;
    while (this.i < this.s.length) {
      const ch = this.s[this.i];
      if (ch === '*' || ch === '/') {
        this.i += 1;
        const right = this.parsePower();
        if (!right) return null;
        left =
          ch === '*'
            ? { unit: multiplyUnits(left.unit, right.unit), compound: true }
            : { unit: divideUnits(left.unit, right.unit), compound: true };
      } else if (ch === '(' || /[A-Za-z°Ω%]/.test(ch)) {
        // implicit multiplication ("Nm" handled by aliases; "kg m" etc.)
        const right = this.parsePower();
        if (!right) return null;
        left = { unit: multiplyUnits(left.unit, right.unit), compound: true };
      } else {
        break;
      }
    }
    return left;
  }

  parsePower(): ParseNode | null {
    const base = this.parsePrimary();
    if (!base) return null;
    if (this.s[this.i] === '^') {
      this.i += 1;
      let neg = false;
      if (this.s[this.i] === '-') {
        neg = true;
        this.i += 1;
      }
      let num = '';
      while (this.i < this.s.length && /\d/.test(this.s[this.i])) num += this.s[this.i++];
      if (!num) return null;
      const n = (neg ? -1 : 1) * parseInt(num, 10);
      return { unit: powUnit(base.unit, n), compound: true };
    }
    return base;
  }

  parsePrimary(): ParseNode | null {
    if (this.i >= this.s.length) return null;
    const ch = this.s[this.i];
    if (ch === '(') {
      this.i += 1;
      const inner = this.parseExpression();
      if (!inner) return null;
      if (this.s[this.i] !== ')') return null;
      this.i += 1;
      return { unit: inner.unit, compound: true };
    }
    if (ch === '1' && !/\d/.test(this.s[this.i + 1] ?? '')) {
      this.i += 1;
      return { unit: unit('1', DIMENSIONLESS_DIM, 1), compound: false };
    }
    for (const key of ATOM_KEYS) {
      if (this.s.startsWith(key, this.i)) {
        this.i += key.length;
        const def = ATOMS[key];
        return {
          unit: unit(key, def.dim, def.scale, def.offset ?? 0, def.extra),
          compound: false,
        };
      }
    }
    return null;
  }
}

export function multiplyUnits(a: Unit, b: Unit): Unit {
  const wrap = (s: string) => (s.includes('*') || s.includes('/') ? `(${s})` : s);
  return {
    symbol: `${wrap(a.symbol)}*${wrap(b.symbol)}`,
    dim: dimAdd(a.dim, b.dim),
    scale: a.scale * b.scale,
    offset: 0,
  };
}

export function divideUnits(a: Unit, b: Unit): Unit {
  const wrap = (s: string) => (s.includes('*') || s.includes('/') ? `(${s})` : s);
  return {
    symbol: `${wrap(a.symbol)}/${wrap(b.symbol)}`,
    dim: dimSub(a.dim, b.dim),
    scale: a.scale / b.scale,
    offset: 0,
  };
}

export function powUnit(a: Unit, n: number): Unit {
  const wrap = (s: string) => (s.includes('*') || s.includes('/') ? `(${s})` : s);
  return {
    symbol: `${wrap(a.symbol)}^${n}`,
    dim: dimScale(a.dim, n),
    scale: Math.pow(a.scale, n),
    offset: 0,
  };
}

/**
 * Parse a unit token such as "mm", "m³/h", "W/(m·K)", "kN*m", "°C", "%".
 * Returns null when the token is not a recognised unit.
 */
export function parseUnitToken(raw: string): Unit | null {
  if (raw == null) return null;
  const display = raw.trim();
  if (!display || display.length > 40) return null;
  const norm = normalizeUnitText(display);
  if (!norm) return null;
  const parser = new UnitParser(norm);
  const node = parser.parseExpression();
  if (!node || parser.i !== norm.length) return null;
  const u: Unit = { ...node.unit, symbol: display, canon: norm };
  if (node.compound) u.offset = 0;
  // A compound unit never carries an absolute-temperature offset.
  return u;
}

/* ------------------------------------------------------------------ */
/* Unit extraction from labels / headers / numbers                     */
/* ------------------------------------------------------------------ */

export interface ExtractedUnit {
  unit: Unit;
  token: string;
  source: 'paren' | 'bracket' | 'comma' | 'exact';
}

/**
 * Find a unit declaration inside a free-text label or header.
 *  "Flow (m³/h)"        -> paren
 *  "Pressure [kPa]"     -> bracket
 *  "Length, mm"         -> comma
 *  "mm"                 -> exact
 */
export function extractUnitFromText(text: string): ExtractedUnit | null {
  if (text == null) return null;
  const t = String(text).trim();
  if (!t) return null;

  const exact = parseUnitToken(t);
  if (exact) return { unit: exact, token: t, source: 'exact' };

  // last parenthetical or bracketed group that parses as a unit
  const groups: Array<{ inner: string; source: 'paren' | 'bracket' }> = [];
  for (const m of t.matchAll(/\(([^()]{1,32})\)/g)) groups.push({ inner: m[1], source: 'paren' });
  for (const m of t.matchAll(/\[([^\[\]]{1,32})\]/g)) groups.push({ inner: m[1], source: 'bracket' });
  for (let i = groups.length - 1; i >= 0; i--) {
    const u = parseUnitToken(groups[i].inner);
    if (u) return { unit: u, token: groups[i].inner.trim(), source: groups[i].source };
  }

  // trailing comma suffix: "Length, mm"
  const cm = t.match(/,\s*([^,]{1,24})$/);
  if (cm) {
    const u = parseUnitToken(cm[1]);
    if (u) return { unit: u, token: cm[1].trim(), source: 'comma' };
  }
  return null;
}

/**
 * Parse a value cell whose text carries an inline unit, e.g. "0.9 m" or "15 kN".
 * Returns null when the text is not "<number> <unit>".
 */
export function parseInlineQuantity(text: string): { value: number; unit: Unit; unitText: string } | null {
  if (text == null) return null;
  const t = String(text).trim();
  const m = t.match(/^([-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*([^\d\s.,][^\d]{0,15})$/);
  if (!m) return null;
  const value = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  const unitText = m[2].trim();
  const u = parseUnitToken(unitText);
  if (!u) return null;
  return { value, unit: u, unitText };
}

/* ------------------------------------------------------------------ */
/* Compatibility & formatting helpers                                  */
/* ------------------------------------------------------------------ */

export function isTemperatureDim(d: Dim): boolean {
  return dimEquals(d, makeDim(0, 0, 0, 0, 1));
}

/** True when a and b can be added/subtracted without conversion. */
export function unitsCompatible(a: Unit, b: Unit): boolean {
  if (!dimEquals(a.dim, b.dim)) return false;
  if (isDimensionless(a.dim)) return true;
  if (!approxEqual(a.offset, b.offset)) return false;
  return approxEqual(a.scale, b.scale);
}

export function formatScaleFactor(ratio: number): string {
  if (ratio <= 0) return String(ratio);
  if (approxEqual(ratio, 1)) return '1';
  const bigger = ratio > 1 ? ratio : 1 / ratio;
  const exp = Math.log10(bigger);
  const nice = Math.abs(exp - Math.round(exp)) < 1e-6 || Math.abs(exp * 2 - Math.round(exp * 2)) < 1e-6;
  let str: string;
  if (nice) {
    const k = Math.round(exp);
    if (k >= 1 && k <= 6) str = Math.round(bigger).toLocaleString('en-US');
    else str = `10^${Math.round(exp * 1000) / 1000}`;
  } else {
    str = bigger >= 1000 || bigger < 0.01 ? bigger.toExponential(2) : bigger.toPrecision(4);
  }
  return ratio > 1 ? `×${str}` : `÷${str}`;
}

/** Plain ratio without the ×/÷ prefix: "1 Ω = 1,000 mΩ". */
export function formatScaleRatio(ratio: number): string {
  if (approxEqual(ratio, 1)) return '1';
  if (ratio < 1) return `1/${formatScaleRatio(1 / ratio).replace(/^×/, '')}`;
  return formatScaleFactor(ratio).replace(/^×/, '');
}

export function describeComputedUnit(computed: Unit, declared: Unit): string {
  if (dimEquals(computed.dim, declared.dim) && !isDimensionless(computed.dim)) {
    const ratio = computed.scale / declared.scale;
    if (approxEqual(ratio, 1)) return computed.symbol;
    return `${formatScaleFactor(ratio)} ${declared.symbol}`;
  }
  return `${computed.symbol} [${formatDim(computed.dim)}]`;
}

export function formatNumber(v: number | undefined | null): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 1e9 || abs < 1e-4) return v.toExponential(3).replace(/\.?0+e/, 'e');
  const digits = abs >= 1 ? 6 : 5;
  const rounded = Number(v.toPrecision(digits));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 6 });
}
