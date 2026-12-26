/**
 * UnitProof — shared types for the deterministic unit & dimension engine.
 *
 * Everything in src/engine is framework-agnostic TypeScript: it runs in the
 * browser (SheetJS parses the workbook locally) and in Node (vitest / node:test).
 * No network access, no LLM calls, no server round-trips.
 */

export type Severity = 'fail' | 'warn' | 'info';

/** Physical dimension over (Length, Mass, Time, Current, Temperature). */
export interface Dim {
  L: number;
  M: number;
  T: number;
  I: number;
  Th: number;
}

export interface Unit {
  /** Human-readable symbol, e.g. "mm", "m³/h", "W/(m*K)". */
  symbol: string;
  dim: Dim;
  /** Multiplicative factor to SI base units (mm -> 0.001, kN -> 1000 ...). */
  scale: number;
  /** Additive offset to kelvin for absolute temperatures (°C -> 273.15). */
  offset: number;
  /** True for percent-like ratio units (%, ppm). */
  isPercent?: boolean;
  /** True for temperature differences expressed in K / Δ°C. */
  isDelta?: boolean;
  /** Canonical (normalised) token used for de-duplication. */
  canon?: string;
}

export type UnitSource = 'inline' | 'unit-column' | 'label' | 'header';

export interface ResolvedUnit {
  unit: Unit;
  /** Raw text the unit was parsed from, e.g. "(mm)" or "mm". */
  text: string;
  source: UnitSource;
  /** Cell address the unit was declared in (for messages). */
  cell?: string;
}

export type RuleId = 'U1' | 'U2' | 'U3' | 'U4' | 'U5' | 'U6' | 'U7' | 'U8';

export type FlagKind =
  | 'operand-dim'
  | 'operand-scale'
  | 'operand-offset'
  | 'result-dim'
  | 'result-scale'
  | 'result-offset'
  | 'column-mix'
  | 'missing-unit'
  | 'missing-result-unit'
  | 'conversion-constant'
  | 'magic-number'
  | 'non-physical'
  | 'empty-ref'
  | 'text-ref'
  | 'propagated-ref'
  | 'div-zero'
  | 'parse-error'
  | 'error-value'
  | 'cycle'
  | 'safety-factor';

export interface Flag {
  id: string;
  rule: RuleId;
  ruleName: string;
  severity: Severity;
  sheet: string;
  /** Primary cell the reviewer should open (e.g. "C13"). */
  cell: string;
  label?: string;
  symbol?: string;
  formula?: string;
  value?: number;
  valueText?: string;
  declaredUnit?: string;
  computedUnit?: string;
  message: string;
  detail?: string;
  /** Deterministic, engine-generated fix suggestion (never LLM generated). */
  fix?: string;
  relatedCells?: string[];
  kind: FlagKind;
}

export interface CheckResult {
  sheet: string;
  cell: string;
  label: string;
  symbol?: string;
  formula?: string;
  value?: number;
  valueText?: string;
  declaredUnit?: string;
  computedUnit?: string;
  status: 'pass' | 'warn' | 'fail' | 'info';
  flagIds: string[];
}

export interface SheetReport {
  name: string;
  checks: CheckResult[];
  flags: Flag[];
  summary: SummaryCounts;
}

export interface SummaryCounts {
  /** Number of checked cells whose worst status is pass / warn / fail / info. */
  pass: number;
  warn: number;
  fail: number;
  info: number;
  checks: number;
  flagCounts: { fail: number; warn: number; info: number };
  score: number;
  grade: string;
}

export interface Report {
  schema: 'unitproof.report.v1';
  generatedAt: string;
  fileName: string;
  engine: {
    name: string;
    version: string;
    llmUsed: false;
    deterministic: true;
  };
  summary: SummaryCounts;
  sheets: SheetReport[];
  flags: Flag[];
  checks: CheckResult[];
}

export interface RuleMeta {
  id: RuleId;
  name: string;
  severity: Severity;
  description: string;
}

export const RULES: Record<RuleId, RuleMeta> = {
  U1: {
    id: 'U1',
    name: 'Unit / dimension mismatch',
    severity: 'fail',
    description:
      'Adding or subtracting quantities whose units differ in dimension or scale (mm + m, Ω + mΩ, kN + N, °C − K), or a formula whose evaluated unit does not match the declared unit of the result cell.',
  },
  U2: {
    id: 'U2',
    name: 'Column unit inconsistency',
    severity: 'warn',
    description:
      'A cell declares a different unit from the unit written in the column header of its table (column says "(mm)" but the cell says "0.9 m").',
  },
  U3: {
    id: 'U3',
    name: 'Missing unit',
    severity: 'warn',
    description:
      'A numeric input has no unit in the cell, the Unit column, the row label or the column header (and the label is not a dimensionless quantity such as a safety factor).',
  },
  U4: {
    id: 'U4',
    name: 'Hidden conversion constant',
    severity: 'warn',
    description:
      'A formula contains a unit-conversion constant (100, 1000, 1e6, 3600, 9.81, 273.15, ...) without a note documenting the conversion.',
  },
  U5: {
    id: 'U5',
    name: 'Magic number',
    severity: 'warn',
    description:
      'A formula contains a numeric literal that is not a structural constant, not a documented conversion and does not match any input value in the sheet.',
  },
  U6: {
    id: 'U6',
    name: 'Non-physical value',
    severity: 'fail',
    description:
      'A value violates physics: temperature below absolute zero, negative mass / length / time / pressure / flow, non-positive resistance, or efficiency above 100 %.',
  },
  U7: {
    id: 'U7',
    name: 'Broken reference / empty cell',
    severity: 'fail',
    description:
      'A formula references an empty cell, a text cell, divides by zero, cannot be parsed, or depends on a cell that already failed evaluation.',
  },
  U8: {
    id: 'U8',
    name: 'Safety factor below requirement',
    severity: 'warn',
    description:
      'A cell labelled "Safety factor" computes a value lower than the requirement stated in its Notes (e.g. "SF ≥ 1.5 required").',
  },
};

export const ENGINE_INFO = {
  name: 'UnitProof deterministic engine',
  version: '0.1.0',
} as const;
