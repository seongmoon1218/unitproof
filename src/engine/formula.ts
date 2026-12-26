/**
 * UnitProof — formula analysis: mathjs AST walk with unit (dimension) propagation.
 *
 * For each formula we compute:
 *   - a numeric value (same arithmetic Excel would do with the entered numbers)
 *   - the physical unit the formula *actually* produces, by propagating the
 *     declared unit of every referenced input through + − × ÷ ^ and functions
 *   - deterministic issues (U1 unit mismatch, U7 broken reference)
 *
 * Literal constants: structural integers (0..12, 0.5) are ignored. A conversion
 * constant (1000, 1e6, 3600, 9.81, 273.15 ...) is honoured as a unit conversion
 * ONLY when the row Notes document the conversion; otherwise the literal is
 * dimensionless and reported as U4 (hidden conversion constant).
 */
import { parse } from 'mathjs';
import {
  approxEqual,
  describeComputedUnit,
  dimAdd,
  dimEquals,
  divideUnits,
  formatDim,
  formatScaleFactor,
  formatScaleRatio,
  isDimensionless,
  isTemperatureDim,
  multiplyUnits,
  powUnit,
  dimensionlessUnit,
} from './units';
import type { FlagKind, Unit } from './types';

export interface EvalIssue {
  rule: 'U1' | 'U7';
  kind: FlagKind;
  message: string;
  detail?: string;
  fix?: string;
  relatedCells?: string[];
}

export interface FormulaCellInfo {
  exists: boolean;
  kind: 'number' | 'formula' | 'text' | 'error' | 'empty';
  value?: number;
  /** Unit used for propagation (declared unit preferred, else computed). */
  unit: Unit | null;
  /** Declared unit symbol for messages. */
  unitSymbol?: string;
  failed?: boolean;
  label?: string;
}

export interface FormulaEnv {
  notes: string;
  declaredUnit?: Unit;
  /** Raw formula text (without '=') used to render concrete fix suggestions. */
  formula?: string;
  getCell(addr: string): FormulaCellInfo;
}

export interface FormulaLiteral {
  value: number;
  documented: boolean;
}

export interface ScaleSource {
  addr: string;
  exp: number;
  unit: Unit;
}

export interface EvalOutcome {
  value?: number;
  unit: Unit | null;
  issues: EvalIssue[];
  refs: string[];
  literals: FormulaLiteral[];
  sources: ScaleSource[];
}

export const CONVERSION_CONSTANTS = [
  100, 1000, 1e6, 1e9, 3600, 3.6, 9.81, 273.15, 25.4, 60, 0.001, 1e-6, 1e-9, 1e-12, 4.184, 745.7, 101325,
  1.01325, 0.3048, 0.0254, 0.45359237, 2.2046226, 0.092903, 0.017453, 1000000, 1000000000,
];

const CONVERSION_NOTE_RE = /convert|conversion|변환|→|->|÷|\/\s*\d|×\s*[\d10]|x\s*[\d10]|times/i;

export function isConversionConstant(v: number): boolean {
  const a = Math.abs(v);
  return CONVERSION_CONSTANTS.some((c) => approxEqual(a, c, 1e-6));
}

export function isDocumentedConversionLiteral(v: number, notes: string): boolean {
  return isConversionConstant(v) && CONVERSION_NOTE_RE.test(notes || '');
}

export function isStructuralConstant(v: number): boolean {
  if (!Number.isFinite(v)) return false;
  if (v === 0.5) return true;
  return Number.isInteger(v) && Math.abs(v) <= 12;
}

interface Val {
  value?: number;
  unit: Unit | null;
  literalNode?: any;
  sources?: ScaleSource[];
  failed?: boolean;
  desc?: string;
}

interface EvalCtx {
  env: FormulaEnv;
  issues: EvalIssue[];
  refs: Set<string>;
  documentedNodes: Set<any>;
  visiting: Set<string>;
}

function addIssue(ctx: EvalCtx, issue: EvalIssue): void {
  if (!ctx.issues.some((i) => i.kind === issue.kind && i.message === issue.message)) {
    ctx.issues.push(issue);
  }
}

function fmtNum(v: number | undefined): string {
  if (v === undefined) return '?';
  if (Number.isInteger(v)) return String(v);
  return Number(v.toPrecision(6)).toString();
}

function replaceCellRef(formula: string, addr: string, replacement: string): string {
  return formula.replace(/(?<![A-Z0-9])([A-Z]{1,3}\d+)(?![A-Z0-9])/g, (m) => (m === addr ? replacement : m));
}

function nicePowerOfTenFactor(ratio: number): string | null {
  // Return a short literal when 1/ratio (or ratio) is a clean power of ten.
  const inv = 1 / ratio;
  for (const cand of [inv, ratio]) {
    const exp = Math.log10(cand);
    if (Math.abs(exp - Math.round(exp)) < 1e-6) {
      const k = Math.round(exp);
      if (k >= 0 && k <= 6) return String(10 ** k);
      if (k > 6) return `1e${k}`;
    }
  }
  return null;
}

function parseCellAddress(addr: string): { row: number; col: number } | null {
  const m = /^([A-Z]{1,3})(\d+)$/i.exec(addr.trim());
  if (!m) return null;
  let col = 0;
  const letters = m[1].toUpperCase();
  for (let i = 0; i < letters.length; i++) col = col * 26 + (letters.charCodeAt(i) - 64);
  return { row: parseInt(m[2], 10), col };
}

function addressFromRC(row: number, col: number): string {
  let c = col;
  let letters = '';
  while (c > 0) {
    const rem = (c - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    c = Math.floor((c - 1) / 26);
  }
  return `${letters}${row}`;
}

function expandRange(startAddr: string, endAddr: string): string[] {
  const a = parseCellAddress(startAddr);
  const b = parseCellAddress(endAddr);
  if (!a || !b) return [];
  const out: string[] = [];
  for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++) {
    for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++) {
      out.push(addressFromRC(r, c));
    }
  }
  return out;
}

function mergeSources(a: ScaleSource[] | undefined, b: ScaleSource[] | undefined, signB: number): ScaleSource[] {
  const out: ScaleSource[] = [];
  for (const s of a ?? []) out.push({ ...s });
  for (const s of b ?? []) out.push({ ...s, exp: s.exp * signB });
  return out;
}

function scaleSources(sources: ScaleSource[] | undefined, n: number): ScaleSource[] | undefined {
  return sources?.map((s) => ({ ...s, exp: s.exp * n }));
}

function primaryAddr(v: Val): string | undefined {
  return v.sources && v.sources.length > 0 ? v.sources[0].addr : undefined;
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

export function evaluateFormula(formula: string, env: FormulaEnv): EvalOutcome {
  const emptyResult = (issues: EvalIssue[]): EvalOutcome => ({
    value: undefined,
    unit: null,
    issues,
    refs: [],
    literals: [],
    sources: [],
  });

  let ast: any;
  try {
    ast = parse(formula);
  } catch (e: any) {
    return emptyResult([
      {
        rule: 'U7',
        kind: 'parse-error',
        message: `Formula "${formula}" cannot be parsed: ${e?.message ?? 'invalid syntax'}.`,
        fix: 'Rewrite the formula using standard Excel operators and supported functions (+, −, *, /, ^, PI, SQRT, SUM, AVERAGE, MIN, MAX, ROUND, ABS, IF).',
      },
    ]);
  }

  const ctx: EvalCtx = {
    env,
    issues: [],
    refs: new Set(),
    documentedNodes: new Set(),
    visiting: new Set(),
  };

  function resolveSymbol(name: string): Val {
    const parsed = parseCellAddress(name);
    if (!parsed) {
      if (name.toLowerCase() === 'pi') return { value: Math.PI, unit: dimensionlessUnit('1') };
      addIssue(ctx, {
        rule: 'U7',
        kind: 'text-ref',
        message: `Unknown name "${name}" in formula — only cell references and PI() are supported.`,
      });
      return { value: undefined, unit: null, failed: true };
    }
    ctx.refs.add(name);
    const c = env.getCell(name);
    if (!c || !c.exists || c.kind === 'empty') {
      addIssue(ctx, {
        rule: 'U7',
        kind: 'empty-ref',
        message: `Formula references empty cell ${name}${c?.label ? ` (${c.label})` : ''} — the result is blank.`,
        detail: `Cell ${name} has no value. A blank cell propagates: Excel would treat it as 0, which silently hides the missing input.`,
        fix: `Fill in ${name} or point the formula at the correct cell.`,
        relatedCells: [name],
      });
      return { value: undefined, unit: null, failed: true };
    }
    if (c.kind === 'text') {
      addIssue(ctx, {
        rule: 'U7',
        kind: 'text-ref',
        message: `Formula references text cell ${name}${c.label ? ` (${c.label})` : ''} — cannot be used in arithmetic.`,
        fix: `Replace the reference to ${name} with a numeric cell.`,
        relatedCells: [name],
      });
      return { value: undefined, unit: null, failed: true };
    }
    if (c.kind === 'error') {
      addIssue(ctx, {
        rule: 'U7',
        kind: 'error-value',
        message: `Cell ${name} contains an Excel error value.`,
        fix: `Fix the error in ${name} first.`,
        relatedCells: [name],
      });
      return { value: undefined, unit: null, failed: true };
    }
    const unit = c.unit ?? dimensionlessUnit('1');
    if (c.failed) {
      addIssue(ctx, {
        rule: 'U7',
        kind: 'propagated-ref',
        message: `Formula depends on ${name}${c.label ? ` (${c.label})` : ''}, which could not be evaluated — the value is blank.`,
        fix: `Resolve the error in ${name} first.`,
        relatedCells: [name],
      });
      return { value: undefined, unit, failed: true };
    }
    return {
      value: c.value,
      unit,
      sources: [{ addr: name, exp: 1, unit }],
      desc: name,
    };
  }

  function ev(node: any): Val {
    if (!node) return { value: undefined, unit: null, failed: true };
    switch (node.type) {
      case 'ConstantNode': {
        if (typeof node.value === 'number') {
          return { value: node.value, unit: dimensionlessUnit('1'), literalNode: node, desc: fmtNum(node.value) };
        }
        return { value: undefined, unit: null };
      }
      case 'SymbolNode':
        return resolveSymbol(String(node.name));
      case 'ParenthesisNode':
        return ev(node.content);
      case 'OperatorNode':
        return evalOperator(node);
      case 'FunctionNode':
        return evalFunction(node);
      case 'ArrayNode': {
        // Array literal: evaluate first element for issues.
        if (Array.isArray(node.items) && node.items.length) return ev(node.items[0]);
        return { value: undefined, unit: null };
      }
      case 'RangeNode':
        // Range outside a function is not a scalar.
        return { value: undefined, unit: null };
      default:
        return { value: undefined, unit: null };
    }
  }

  function evalOperator(node: any): Val {
    const op: string = node.op;
    const fn: string = node.fn;
    const args: any[] = node.args ?? [];

    if (fn === 'unaryMinus' || op === '-') {
      if (args.length === 1) {
        const a = ev(args[0]);
        return { ...a, value: a.value === undefined ? undefined : -a.value };
      }
    }
    if (fn === 'unaryPlus') {
      return ev(args[0]);
    }
    if (op === '+' || op === '-') {
      const a = ev(args[0]);
      const b = ev(args[1]);
      return combineAdd(op, a, b);
    }
    if (op === '*') {
      const a = ev(args[0]);
      const b = ev(args[1]);
      return combineMul(a, b);
    }
    if (op === '/') {
      const a = ev(args[0]);
      const b = ev(args[1]);
      return combineDiv(a, b);
    }
    if (op === '^') {
      const a = ev(args[0]);
      const b = ev(args[1]);
      return combinePow(a, b);
    }
    if (['==', '!=', '>', '<', '>=', '<='].includes(op)) {
      const a = ev(args[0]);
      const b = ev(args[1]);
      let value: number | undefined;
      if (a.value !== undefined && b.value !== undefined) {
        const cmp =
          op === '==' ? a.value === b.value
          : op === '!=' ? a.value !== b.value
          : op === '>' ? a.value > b.value
          : op === '<' ? a.value < b.value
          : op === '>=' ? a.value >= b.value
          : a.value <= b.value;
        // check dimensional compatibility of comparison
        if (a.unit && b.unit && !dimEquals(a.unit.dim, b.unit.dim)) {
          addIssue(ctx, {
            rule: 'U1',
            kind: 'operand-dim',
            message: `Comparison compares ${a.desc ?? 'left side'} [${a.unit.symbol}] with ${b.desc ?? 'right side'} [${b.unit.symbol}] — different dimensions.`,
            fix: 'Convert both sides to the same unit before comparing.',
          });
        }
        value = cmp ? 1 : 0;
      }
      return { value, unit: dimensionlessUnit('1') };
    }
    if (op === 'and' || op === 'or') {
      const a = ev(args[0]);
      const b = ev(args[1]);
      const value = a.value !== undefined && b.value !== undefined ? (op === 'and' ? (a.value && b.value ? 1 : 0) : a.value || b.value ? 1 : 0) : undefined;
      return { value, unit: dimensionlessUnit('1') };
    }
    // Unknown operator: evaluate children for issues only.
    args.forEach((a) => ev(a));
    return { value: undefined, unit: null };
  }

  function combineAdd(op: '+' | '-', a: Val, b: Val): Val {
    const value =
      a.value !== undefined && b.value !== undefined ? (op === '+' ? a.value + b.value : a.value - b.value) : undefined;
    if (!a.unit || !b.unit) {
      return { value, unit: a.unit ?? b.unit ?? null, sources: a.sources ?? b.sources, failed: a.failed || b.failed };
    }
    if (!dimEquals(a.unit.dim, b.unit.dim)) {
      addIssue(ctx, {
        rule: 'U1',
        kind: 'operand-dim',
        message: `${a.desc ?? 'Left operand'} [${a.unit.symbol}; ${formatDim(a.unit.dim)}] and ${b.desc ?? 'right operand'} [${b.unit.symbol}; ${formatDim(b.unit.dim)}] have different dimensions and cannot be ${op === '+' ? 'added' : 'subtracted'}.`,
        detail: `Unit check: ${a.unit.symbol} [${formatDim(a.unit.dim)}] ${op} ${b.unit.symbol} [${formatDim(b.unit.dim)}].`,
        fix: 'Re-check the formula: only quantities with the same physical dimension can be added or subtracted.',
      });
      return { value, unit: env.declaredUnit ?? a.unit, sources: a.sources, failed: a.failed || b.failed };
    }
    if (!isDimensionless(a.unit.dim)) {
      const offsetDiff = Math.abs(a.unit.offset - b.unit.offset) > 1e-9;
      if (offsetDiff) {
        const bAddr = primaryAddr(b);
        let fix: string | undefined;
        if (bAddr) {
          if (a.unit.offset > 0 && b.unit.offset === 0) {
            fix = `Convert ${bAddr} from K to ${a.unit.symbol}: replace ${bAddr} with (${bAddr}-273.15) and note "K → ${a.unit.symbol}".`;
          } else if (a.unit.offset === 0 && b.unit.offset > 0) {
            fix = `Convert ${bAddr} from ${b.unit.symbol} to K: replace ${bAddr} with (${bAddr}+273.15) and note "${b.unit.symbol} → K".`;
          }
        }
        addIssue(ctx, {
          rule: 'U1',
          kind: 'operand-offset',
          message: `${a.desc ?? a.unit.symbol} [${a.unit.symbol}] and ${b.desc ?? b.unit.symbol} [${b.unit.symbol}] cannot be ${op === '+' ? 'added' : 'subtracted'} directly: their temperature offsets differ (${a.unit.offset} K vs ${b.unit.offset} K). Convert to the same temperature scale first.`,
          detail: `Temperature offset check: ${a.unit.symbol} offset ${a.unit.offset} K vs ${b.unit.symbol} offset ${b.unit.offset} K.`,
          fix,
          relatedCells: bAddr ? [bAddr] : undefined,
        });
        return { value, unit: env.declaredUnit ?? a.unit, sources: a.sources, failed: a.failed || b.failed };
      }
      if (!approxEqual(a.unit.scale, b.unit.scale)) {
        const factor = a.unit.scale / b.unit.scale; // how many b-units make one a-unit
        const bAddr = primaryAddr(b);
        let fix: string | undefined;
        if (bAddr) {
          if (factor > 1) {
            const lit = nicePowerOfTenFactor(1 / factor);
            fix = `Convert ${bAddr} from ${b.unit.symbol} to ${a.unit.symbol}: replace ${bAddr} with (${bAddr}/${lit ?? fmtNum(factor)}) and note the conversion.`;
          } else {
            const lit = nicePowerOfTenFactor(1 / factor);
            fix = `Convert ${bAddr} from ${b.unit.symbol} to ${a.unit.symbol}: replace ${bAddr} with (${bAddr}*${lit ?? fmtNum(1 / factor)}) and note the conversion.`;
          }
        }
        addIssue(ctx, {
          rule: 'U1',
          kind: 'operand-scale',
          message: `${a.desc ?? a.unit.symbol} [${a.unit.symbol}] and ${b.desc ?? b.unit.symbol} [${b.unit.symbol}] have the same dimension (${formatDim(a.unit.dim)}) but different scales (${formatScaleFactor(factor)}). They cannot be ${op === '+' ? 'added' : 'subtracted'} without converting one unit.`,
          detail: `1 ${a.unit.symbol} = ${formatScaleRatio(factor)} ${b.unit.symbol}.`,
          fix,
          relatedCells: bAddr ? [bAddr] : undefined,
        });
        return { value, unit: env.declaredUnit ?? a.unit, sources: a.sources, failed: a.failed || b.failed };
      }
    }
    // Same unit. Subtracting two absolute temperatures yields a temperature difference (K).
    let resultUnit = a.unit;
    if (isTemperatureDim(a.unit.dim) && a.unit.offset !== 0 && b.unit.offset === a.unit.offset && op === '-') {
      resultUnit = { symbol: 'K', dim: a.unit.dim, scale: a.unit.scale, offset: 0, isDelta: true, canon: 'K' };
    }
    return { value, unit: resultUnit, sources: a.sources, failed: a.failed || b.failed };
  }

  function documentedLiteral(val: Val): { node: any; value: number } | null {
    if (!val.literalNode) return null;
    if (typeof val.value !== 'number' || val.value <= 0) return null;
    if (isDocumentedConversionLiteral(val.value, env.notes)) {
      return { node: val.literalNode, value: val.value };
    }
    return null;
  }

  function combineMul(a: Val, b: Val): Val {
    const value = a.value !== undefined && b.value !== undefined ? a.value * b.value : undefined;
    if (!a.unit || !b.unit) {
      return { value, unit: null, failed: a.failed || b.failed, sources: mergeSources(a.sources, b.sources, 1) };
    }
    let unit = multiplyUnits(a.unit, b.unit);
    const sources = mergeSources(a.sources, b.sources, 1);
    // Documented conversion constant on either side: scales the unit, not the value.
    const rightDoc = documentedLiteral(b);
    const leftDoc = documentedLiteral(a);
    const otherUnit = rightDoc ? a.unit : leftDoc ? b.unit : null;
    const lit = rightDoc ?? leftDoc;
    if (lit) {
      ctx.documentedNodes.add(lit.node);
      if (otherUnit && !isDimensionless(otherUnit.dim)) {
        unit = { ...unit, scale: unit.scale / lit.value };
      }
    }
    return { value, unit, sources, failed: a.failed || b.failed };
  }

  function combineDiv(a: Val, b: Val): Val {
    if (b.value === 0) {
      addIssue(ctx, {
        rule: 'U7',
        kind: 'div-zero',
        message: 'Formula divides by zero.',
        fix: 'Check the divisor — it evaluates to 0.',
      });
      return { value: undefined, unit: null, failed: true };
    }
    const value = a.value !== undefined && b.value !== undefined ? a.value / b.value : undefined;
    if (!a.unit || !b.unit) {
      return { value, unit: null, failed: a.failed || b.failed, sources: mergeSources(a.sources, b.sources, -1) };
    }
    let unit = divideUnits(a.unit, b.unit);
    const sources = mergeSources(a.sources, b.sources, -1);
    const rightDoc = documentedLiteral(b);
    if (rightDoc) {
      ctx.documentedNodes.add(rightDoc.node);
      if (!isDimensionless(a.unit.dim)) {
        // e.g. (C8/1000) where C8 is mm: /1000 converts mm -> m, scale x1000
        unit = { ...unit, scale: unit.scale * rightDoc.value };
      }
    }
    return { value, unit, sources, failed: a.failed || b.failed };
  }

  function combinePow(a: Val, b: Val): Val {
    let n: number | undefined;
    if (b.literalNode && typeof b.value === 'number') n = b.value;
    else if (b.unit && isDimensionless(b.unit.dim) && typeof b.value === 'number') n = b.value;
    if (n === undefined || !a.unit) {
      return { value: undefined, unit: null, failed: a.failed || b.failed };
    }
    const value = a.value !== undefined ? Math.pow(a.value, n) : undefined;
    return { value, unit: powUnit(a.unit, n), sources: scaleSources(a.sources, n), failed: a.failed || b.failed };
  }

  function evalFunction(node: any): Val {
    const name = String(node.fn?.name ?? node.fn ?? '').toUpperCase();
    const args: any[] = node.args ?? [];

    if (name === 'PI') {
      return { value: Math.PI, unit: dimensionlessUnit('1') };
    }
    if (name === 'SQRT') {
      const a = ev(args[0]);
      return {
        value: a.value !== undefined ? Math.sqrt(a.value) : undefined,
        unit: a.unit ? powUnit(a.unit, 0.5) : null,
        sources: scaleSources(a.sources, 0.5),
      };
    }
    if (name === 'ABS') {
      const a = ev(args[0]);
      return { ...a, value: a.value !== undefined ? Math.abs(a.value) : undefined };
    }
    if (['ROUND', 'ROUNDUP', 'ROUNDDOWN', 'FLOOR', 'CEIL', 'CEILING', 'TRUNC'].includes(name)) {
      const a = ev(args[0]);
      const d = args[1] ? ev(args[1]) : { value: 0, unit: dimensionlessUnit('1') };
      const digits = typeof d.value === 'number' ? Math.trunc(d.value) : 0;
      let value: number | undefined;
      if (a.value !== undefined) {
        const f = Math.pow(10, digits);
        const scaled = a.value * f;
        const rounded =
          name === 'ROUND' ? Math.round(scaled + Number.EPSILON)
          : name === 'ROUNDUP' || name === 'CEIL' || name === 'CEILING' ? Math.ceil(scaled)
          : name === 'ROUNDDOWN' || name === 'FLOOR' || name === 'TRUNC' ? Math.floor(scaled)
          : Math.round(scaled);
        value = rounded / f;
      }
      return { ...a, value };
    }
    if (name === 'POWER') {
      const a = ev(args[0]);
      const b = ev(args[1]);
      return combinePow(a, b);
    }
    if (['SUM', 'AVERAGE', 'MIN', 'MAX'].includes(name)) {
      const items: Val[] = [];
      for (const arg of args) {
        if (arg.type === 'RangeNode') {
          const addrs = expandRange(String(arg.start?.name ?? ''), String(arg.end?.name ?? ''));
          for (const addr of addrs) items.push(resolveSymbol(addr));
        } else {
          items.push(ev(arg));
        }
      }
      if (items.length === 0) return { value: undefined, unit: null };
      let acc: Val = items[0];
      const numeric: number[] = [];
      if (acc.value !== undefined) numeric.push(acc.value);
      for (let i = 1; i < items.length; i++) {
        const it = items[i];
        if (name === 'SUM' || name === 'AVERAGE') {
          acc = combineAdd('+', acc, it);
        } else {
          // MIN / MAX: check compatibility via combineAdd but keep min/max value
          const probe = combineAdd('+', acc, it);
          acc = { ...probe, value: undefined };
          if (it.value !== undefined) numeric.push(it.value);
        }
      }
      if (name === 'SUM') return acc;
      if (name === 'AVERAGE') {
        if (acc.value !== undefined) return { ...acc, value: acc.value / items.length };
        return acc;
      }
      if (numeric.length === 0) return { ...acc, value: undefined };
      return { ...acc, value: name === 'MIN' ? Math.min(...numeric) : Math.max(...numeric) };
    }
    if (name === 'IF') {
      const cond = ev(args[0]);
      if (cond.value === undefined) return { value: undefined, unit: null, failed: true };
      const branch = cond.value ? args[1] : args[2];
      if (!branch) return { value: undefined, unit: dimensionlessUnit('1') };
      return ev(branch);
    }
    if (['EXP', 'LN', 'LOG', 'LOG10', 'SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN'].includes(name)) {
      const a = ev(args[0]);
      if (a.value === undefined) return { value: undefined, unit: null, failed: true };
      const v =
        name === 'EXP' ? Math.exp(a.value)
        : name === 'LN' ? Math.log(a.value)
        : name === 'LOG' || name === 'LOG10' ? Math.log10(a.value)
        : name === 'SIN' ? Math.sin(a.value)
        : name === 'COS' ? Math.cos(a.value)
        : name === 'TAN' ? Math.tan(a.value)
        : name === 'ASIN' ? Math.asin(a.value)
        : name === 'ACOS' ? Math.acos(a.value)
        : Math.atan(a.value);
      return { value: v, unit: dimensionlessUnit('1') };
    }
    // Unsupported function: evaluate arguments for nested issues only.
    args.forEach((a) => ev(a));
    return { value: undefined, unit: null };
  }

  const root = ev(ast);

  // ---- Result unit vs declared unit -------------------------------------
  if (env.declaredUnit && root.unit && !root.failed) {
    compareResultToDeclared(root, env.declaredUnit);
  }

  // ---- Literal constants -------------------------------------------------
  const literals = collectLiterals(ast, ctx.documentedNodes);

  const refs = Array.from(ctx.refs);
  return {
    value: root.value,
    unit: root.unit,
    issues: ctx.issues,
    refs,
    literals,
    sources: root.sources ?? [],
  };

  function compareResultToDeclared(rootVal: Val, declared: Unit): void {
    const computed = rootVal.unit!;
    const refsDetail = describeRefs(rootVal.sources ?? []);
    if (!dimEquals(computed.dim, declared.dim)) {
      addIssue(ctx, {
        rule: 'U1',
        kind: 'result-dim',
        message: `Formula produces ${formatDim(computed.dim)} (computed unit: ${computed.symbol}) but the cell declares ${declared.symbol} [${formatDim(declared.dim)}].`,
        detail: refsDetail ? `Referenced inputs — ${refsDetail}` : undefined,
        fix: `Either the declared unit (${declared.symbol}) or the formula is wrong. Check the operators and the units of the inputs.`,
      });
      return;
    }
    if (isDimensionless(computed.dim)) return;
    if (Math.abs(computed.offset - declared.offset) > 1e-9) {
      addIssue(ctx, {
        rule: 'U1',
        kind: 'result-offset',
        message: `Formula produces a temperature difference (${computed.symbol}, offset 0 K) but the cell declares ${declared.symbol} (absolute, offset ${declared.offset} K).`,
        detail: refsDetail ? `Referenced inputs — ${refsDetail}` : undefined,
        fix: `Declare the result as K (temperature difference) or convert explicitly.`,
      });
      return;
    }
    const ratio = computed.scale / declared.scale; // computed.si = ratio * declared unit
    if (!approxEqual(ratio, 1)) {
      // Try to pinpoint a single non-SI input whose conversion fixes the ratio.
      const uniq = new Map<string, ScaleSource>();
      for (const s of rootVal.sources ?? []) {
        if (!uniq.has(s.addr)) uniq.set(s.addr, s);
      }
      let fix: string | undefined;
      let culprit: string | undefined;
      for (const s of uniq.values()) {
        if (Math.abs(s.unit.scale - 1) < 1e-12 || s.exp === 0) continue;
        const c = Math.pow(ratio, 1 / s.exp); // numeric multiplier to convert this input to SI
        if (approxEqual(c, 1e-12)) continue;
        const inv = 1 / c;
        const nice =
          (Number.isFinite(Math.log10(inv)) && Math.abs(Math.log10(inv) - Math.round(Math.log10(inv))) < 1e-6) ||
          (Number.isFinite(Math.log10(c)) && Math.abs(Math.log10(c) - Math.round(Math.log10(c))) < 1e-6);
        if (!nice) continue;
        culprit = s.addr;
        if (inv >= 1) {
          const lit = nicePowerOfTenFactor(1 / inv) ?? fmtNum(inv);
          const rewritten = env.formula ? replaceCellRef(env.formula, s.addr, `(${s.addr}/${lit})`) : undefined;
          fix = `Replace ${s.addr} with (${s.addr}/${lit}) — that converts ${s.unit.symbol} to SI units so the result is in ${declared.symbol} — and add a note such as "${s.unit.symbol} → SI (÷${lit})".`;
          if (rewritten) fix += ` Suggested formula: =${rewritten}.`;
        } else {
          const lit = nicePowerOfTenFactor(c) ?? fmtNum(c);
          const rewritten = env.formula ? replaceCellRef(env.formula, s.addr, `(${s.addr}*${lit})`) : undefined;
          fix = `Replace ${s.addr} with (${s.addr}*${lit}) — that converts ${s.unit.symbol} to SI units so the result is in ${declared.symbol} — and add a conversion note.`;
          if (rewritten) fix += ` Suggested formula: =${rewritten}.`;
        }
        break;
      }
      if (!fix) {
        fix = `Check the units of the inputs (${refsDetail || 'see detail'}) or the declared unit ${declared.symbol}.`;
      }
      addIssue(ctx, {
        rule: 'U1',
        kind: 'result-scale',
        message: `Unit mismatch: the formula result is ${formatScaleFactor(ratio)} relative to the declared unit ${declared.symbol} (${describeComputedUnit(computed, declared)}).`,
        detail: refsDetail ? `Referenced inputs — ${refsDetail}` : undefined,
        fix,
        relatedCells: culprit ? [culprit] : undefined,
      });
    }
  }

  function describeRefs(sources: ScaleSource[]): string {
    const seen = new Map<string, string>();
    for (const s of sources) {
      if (seen.has(s.addr)) continue;
      const c = env.getCell(s.addr);
      const label = c?.label ? ` ${c.label}` : '';
      const unitStr = c?.unitSymbol ?? s.unit.symbol;
      const scaleNote = Math.abs(s.unit.scale - 1) > 1e-12 ? `, 1 ${s.unit.symbol} = ${s.unit.scale} SI` : '';
      seen.set(s.addr, `${s.addr}${label} [${unitStr}${scaleNote}]`);
    }
    return Array.from(seen.values()).join('; ');
  }
}

function collectLiterals(ast: any, documentedNodes: Set<any>): FormulaLiteral[] {
  const out: FormulaLiteral[] = [];
  const walk = (n: any): void => {
    if (!n) return;
    switch (n.type) {
      case 'ConstantNode':
        if (typeof n.value === 'number') out.push({ value: n.value, documented: documentedNodes.has(n) });
        return;
      case 'OperatorNode':
        if (n.op === '^') {
          walk(n.args[0]);
          return;
        }
        if (n.fn === 'unaryMinus' || n.fn === 'unaryPlus') {
          walk(n.args[0]);
          return;
        }
        (n.args ?? []).forEach(walk);
        return;
      case 'ParenthesisNode':
        walk(n.content);
        return;
      case 'FunctionNode': {
        const name = String(n.fn?.name ?? n.fn ?? '').toUpperCase();
        if (['ROUND', 'ROUNDUP', 'ROUNDDOWN', 'FLOOR', 'CEIL', 'CEILING', 'TRUNC'].includes(name)) {
          if (n.args[0]) walk(n.args[0]);
          return;
        }
        if (name === 'POWER') {
          if (n.args[0]) walk(n.args[0]);
          return;
        }
        (n.args ?? []).forEach(walk);
        return;
      }
      case 'ArrayNode':
        (n.items ?? []).forEach(walk);
        return;
      case 'RangeNode':
        return;
      default:
        if (n.args) (n.args as any[]).forEach(walk);
        if (n.content) walk(n.content);
    }
  };
  walk(ast);
  return out;
}
