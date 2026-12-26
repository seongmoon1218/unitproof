/**
 * UnitProof — rule engine (U1..U8) and report assembly.
 *
 * reviewWorkbook(bytes, fileName) is the single entry point used by the UI and
 * by the test-suite. It is fully deterministic: same workbook bytes in, same
 * report out. No network, no LLM.
 */
import {
  isColumnTable,
  isKVTable,
  parseXlsxBuffer,
  type ColumnTable,
  type KVRow,
  type KVTable,
  type ParsedSheet,
  type RawCell,
} from './xlsx-parse';
import {
  evaluateFormula,
  isConversionConstant,
  isStructuralConstant,
  type EvalOutcome,
  type FormulaCellInfo,
  type FormulaEnv,
} from './formula';
import {
  approxEqual,
  dimensionlessUnit,
  formatDim,
  formatNumber,
  formatScaleFactor,
  isDimensionless,
  isTemperatureDim,
  makeDim,
  dimEquals,
  unitsCompatible,
} from './units';
import {
  ENGINE_INFO,
  RULES,
  type CheckResult,
  type Flag,
  type FlagKind,
  type Report,
  type ResolvedUnit,
  type RuleId,
  type SheetReport,
  type SummaryCounts,
  type Unit,
} from './types';

export interface SheetReviewResult {
  name: string;
  checks: CheckResult[];
  flags: Flag[];
}

interface RtCell {
  address: string;
  row: number;
  col: number;
  kind: 'number' | 'formula' | 'text' | 'error';
  literal?: number;
  formula?: string;
  declared?: ResolvedUnit;
  label: string;
  symbol?: string;
  notes: string;
  isKV: boolean;
  inline?: Unit;
  columnHeader?: { unit: Unit; headerCell: string; headerText: string };
  computed?: EvalOutcome;
  computedValue?: number;
  computedUnit?: Unit | null;
  resolvedUnit?: Unit | null;
  failed?: boolean;
}

const DIMENSIONLESS_LABEL_RE =
  /safety\s+factor|\bSF\b|factor\s+of\s+safety|ratio|count|number\s+of|utilization|\bfraction\b|\bindex\b/i;

const EFFICIENCY_LABEL_RE = /efficien|yield|utiliz|η|\beta\b/i;

const SF_LABEL_RE = /safety\s+factor|\bSF\b/i;

const SF_REQ_RE = /(?:≥|>=|at\s+least|minimum(?:\s+of)?|min\.?|required)\s*[:=]?\s*(\d+(?:\.\d+)?)/i;

function fmtShort(v: number): string {
  if (!Number.isFinite(v)) return String(v);
  return String(Number(v.toPrecision(6)));
}

function replaceCellRef(formula: string, addr: string, replacement: string): string {
  return formula.replace(/(?<![A-Z0-9])([A-Z]{1,3}\d+)(?![A-Z0-9])/g, (m) => (m === addr ? replacement : m));
}

function nonPhysicalIssue(unit: Unit | null | undefined, value: number | undefined, label: string): { message: string; fix: string } | null {
  if (!unit || value === undefined || !Number.isFinite(value)) return null;
  const d = unit.dim;
  if (isTemperatureDim(d)) {
    const minInUnit = (0 - unit.offset) / unit.scale;
    if (value < minInUnit - 1e-9) {
      // A negative temperature *difference* (K / Δ°C) is perfectly physical.
      if (unit.isDelta || (unit.offset === 0 && /Δ|delta|difference|diff\b|drop|rise|change|increase|decrease|gradient|loss/i.test(label))) {
        return null;
      }
      return {
        message: `${fmtShort(value)} ${unit.symbol} is below absolute zero (${fmtShort(minInUnit)} ${unit.symbol}).`,
        fix: `Check the sign or the number: absolute zero is ${fmtShort(minInUnit)} ${unit.symbol}.`,
      };
    }
    return null;
  }
  if (dimEquals(d, makeDim(0, 1, 0, 0, 0)) && value < 0) {
    return { message: `Negative mass: ${fmtShort(value)} ${unit.symbol}.`, fix: 'Mass cannot be negative — check the sign.' };
  }
  if (dimEquals(d, makeDim(1, 0, 0, 0, 0)) && value < 0) {
    return { message: `Negative length: ${fmtShort(value)} ${unit.symbol}.`, fix: 'Length cannot be negative — check the sign.' };
  }
  if (dimEquals(d, makeDim(0, 0, 1, 0, 0)) && value < 0) {
    return { message: `Negative time: ${fmtShort(value)} ${unit.symbol}.`, fix: 'Time cannot be negative — check the sign.' };
  }
  if (dimEquals(d, makeDim(-1, 1, -2, 0, 0)) && value < 0 && !/gauge|vacuum|differential/i.test(label)) {
    return {
      message: `Negative absolute pressure / stress: ${fmtShort(value)} ${unit.symbol}.`,
      fix: 'Absolute pressure and stress cannot be negative — label it "gauge" if that is intended.',
    };
  }
  if ((dimEquals(d, makeDim(3, 0, 0, 0, 0)) || dimEquals(d, makeDim(3, 0, -1, 0, 0))) && value < 0) {
    return { message: `Negative volume / flow: ${fmtShort(value)} ${unit.symbol}.`, fix: 'Flow or volume cannot be negative — check the sign or the direction convention.' };
  }
  if (dimEquals(d, makeDim(2, 1, -3, -2, 0)) && value <= 0) {
    return { message: `Resistance must be positive: ${fmtShort(value)} ${unit.symbol}.`, fix: 'Resistance cannot be zero or negative (passive component).' };
  }
  if (unit.isPercent && EFFICIENCY_LABEL_RE.test(label)) {
    if (value > 100 + 1e-9) {
      return {
        message: `${label || 'Efficiency'} = ${fmtShort(value)} ${unit.symbol} exceeds 100 % — a passive device cannot be more than 100 % efficient.`,
        fix: 'Check the value: efficiency must be between 0 % and 100 %.',
      };
    }
    if (value < 0) {
      return {
        message: `${label || 'Efficiency'} = ${fmtShort(value)} ${unit.symbol} is negative.`,
        fix: 'Check the value: efficiency must be between 0 % and 100 %.',
      };
    }
  }
  return null;
}

function summarize(checks: CheckResult[], flags: Flag[]): SummaryCounts {
  let pass = 0;
  let warn = 0;
  let fail = 0;
  let info = 0;
  for (const c of checks) {
    if (c.status === 'pass') pass += 1;
    else if (c.status === 'warn') warn += 1;
    else if (c.status === 'fail') fail += 1;
    else info += 1;
  }
  const flagCounts = {
    fail: flags.filter((f) => f.severity === 'fail').length,
    warn: flags.filter((f) => f.severity === 'warn').length,
    info: flags.filter((f) => f.severity === 'info').length,
  };
  const score = Math.max(0, Math.min(100, Math.round(100 - 20 * fail - 5 * warn - 1 * info)));
  const grade = fail > 0 ? 'Needs fixes' : warn > 0 ? 'Review warnings' : 'Ready';
  return { pass, warn, fail, info, checks: checks.length, flagCounts, score, grade };
}

/* ------------------------------------------------------------------ */
/* Per-sheet review                                                    */
/* ------------------------------------------------------------------ */

export function reviewSheet(sheet: ParsedSheet): SheetReviewResult {
  const kv = sheet.tables.find(isKVTable) as KVTable | undefined;
  const columnTables = sheet.tables.filter(isColumnTable) as ColumnTable[];

  const rtMap = new Map<string, RtCell>();
  const flags: Flag[] = [];
  const flagKeys = new Set<string>();
  const ruleSeq = new Map<string, number>();

  function pushFlag(partial: Omit<Flag, 'id' | 'ruleName' | 'severity'>): void {
    const meta = RULES[partial.rule];
    const key = `${partial.rule}|${partial.cell}|${partial.kind}|${partial.message}`;
    if (flagKeys.has(key)) return;
    flagKeys.add(key);
    const base = `${partial.rule}-${partial.cell}`;
    const seq = (ruleSeq.get(base) ?? 0) + 1;
    ruleSeq.set(base, seq);
    const flag: Flag = {
      ...partial,
      id: seq === 1 ? base : `${base}-${seq}`,
      ruleName: meta.name,
      severity: meta.severity,
    };
    flags.push(flag);
  }

  /* ---- 1. Register runtime cells ---------------------------------- */

  const rawByRC = new Map<string, RawCell>();
  for (const c of sheet.cells.values()) rawByRC.set(`${c.row}:${c.col}`, c);
  const rawAt = (row: number, col: number): RawCell | undefined => rawByRC.get(`${row}:${col}`);

  // KV table rows
  if (kv) {
    for (const row of kv.rows) {
      const raw = sheet.cells.get(row.valueCell);
      if (!raw) continue;
      const rt: RtCell = {
        address: raw.address,
        row: raw.row,
        col: raw.col,
        kind: raw.type === 'number' ? 'number' : raw.type === 'formula' ? 'formula' : raw.type === 'error' ? 'error' : 'text',
        literal: raw.type === 'number' ? raw.value : undefined,
        formula: raw.formula,
        declared: row.declared,
        label: row.label,
        symbol: row.symbol,
        notes: row.notes,
        isKV: true,
        inline: raw.inlineUnit?.unit,
      };
      rtMap.set(rt.address, rt);
    }
  }

  // Column-header tables (e.g. "Distance from wall (mm)")
  for (const table of columnTables) {
    for (const r of table.dataRows) {
      for (const col of table.columns) {
        // Columns without a header unit are label / identifier columns ("Point"), not quantities.
        if (!col.unit) continue;
        const raw = rawAt(r, col.col);
        if (!raw || (raw.type !== 'number' && raw.type !== 'formula')) continue;
        if (rtMap.has(raw.address)) continue;
        const declared: ResolvedUnit | undefined = raw.inlineUnit
          ? { unit: raw.inlineUnit.unit, text: raw.inlineUnit.token, source: 'inline', cell: raw.address }
          : col.unit
            ? { unit: col.unit.unit, text: col.unit.token, source: 'header', cell: col.headerCell }
            : undefined;
        rtMap.set(raw.address, {
          address: raw.address,
          row: raw.row,
          col: raw.col,
          kind: raw.type === 'number' ? 'number' : 'formula',
          literal: raw.type === 'number' ? raw.value : undefined,
          formula: raw.formula,
          declared,
          label: col.label || col.text,
          notes: '',
          isKV: false,
          inline: raw.inlineUnit?.unit,
          columnHeader: col.unit
            ? { unit: col.unit.unit, headerCell: col.headerCell, headerText: col.text }
            : undefined,
        });
      }
    }
  }

  /* ---- 2. Evaluate formulas (memoised, dependency-safe) ---------- */

  const evalState = new Map<string, 'visiting' | 'done'>();

  function infoFor(addr: string): FormulaCellInfo {
    const key = addr.toUpperCase();
    let rt = rtMap.get(key);
    if (!rt) {
      // Lazily pick up a cell that exists in the sheet but outside the tables.
      for (const c of sheet.cells.values()) {
        if (c.address.toUpperCase() === key) {
          rt = {
            address: c.address,
            row: c.row,
            col: c.col,
            kind: c.type === 'number' ? 'number' : c.type === 'formula' ? 'formula' : c.type === 'error' ? 'error' : 'text',
            literal: c.type === 'number' ? c.value : undefined,
            formula: c.formula,
            label: '',
            notes: '',
            isKV: false,
            inline: c.inlineUnit?.unit,
          };
          rtMap.set(key, rt);
          break;
        }
      }
    }
    if (!rt) return { exists: false, kind: 'empty', unit: null };
    if (rt.kind === 'formula' && !rt.computed) evaluateRtFormula(rt);
    const unit = rt.declared?.unit ?? rt.resolvedUnit ?? rt.computedUnit ?? (rt.kind === 'number' ? dimensionlessUnit('1') : null);
    return {
      exists: true,
      kind: rt.kind,
      value: rt.kind === 'formula' ? rt.computedValue : rt.literal,
      unit,
      unitSymbol: rt.declared?.unit.symbol ?? unit?.symbol,
      failed: rt.failed,
      label: rt.label,
    };
  }

  function evaluateRtFormula(rt: RtCell): void {
    if (rt.kind !== 'formula' || !rt.formula) return;
    const state = evalState.get(rt.address);
    if (state === 'done') return;
    if (state === 'visiting') {
      rt.failed = true;
      rt.computed = {
        value: undefined,
        unit: null,
        issues: [
          {
            rule: 'U7',
            kind: 'cycle',
            message: `Circular reference detected at ${rt.address}.`,
            fix: 'Remove the circular dependency between cells.',
          },
        ],
        refs: [],
        literals: [],
        sources: [],
      };
      return;
    }
    evalState.set(rt.address, 'visiting');
    const env: FormulaEnv = {
      notes: rt.notes,
      declaredUnit: rt.declared?.unit,
      formula: rt.formula,
      getCell: infoFor,
    };
    let out: EvalOutcome;
    try {
      out = evaluateFormula(rt.formula, env);
    } catch (e: any) {
      out = {
        value: undefined,
        unit: null,
        issues: [
          {
            rule: 'U7',
            kind: 'parse-error',
            message: `Could not analyse formula "${rt.formula}": ${e?.message ?? 'unexpected error'}.`,
            fix: 'Simplify the formula or check the syntax.',
          },
        ],
        refs: [],
        literals: [],
        sources: [],
      };
    }
    rt.computed = out;
    rt.computedValue = out.value;
    rt.computedUnit = out.unit;
    rt.resolvedUnit = rt.declared?.unit ?? out.unit ?? null;
    rt.failed = out.value === undefined;
    evalState.set(rt.address, 'done');
  }

  for (const rt of Array.from(rtMap.values())) {
    if (rt.kind === 'formula') evaluateRtFormula(rt);
  }

  /* ---- 3. Rules --------------------------------------------------- */

  const inputValues: number[] = [];
  for (const rt of rtMap.values()) {
    if (rt.kind === 'number' && rt.literal !== undefined && Number.isFinite(rt.literal)) inputValues.push(rt.literal);
  }

  const valueTextFor = (rt: RtCell): string => {
    const v = rt.kind === 'formula' ? rt.computedValue : rt.literal;
    const computedSym =
      rt.computedUnit && !isDimensionless(rt.computedUnit.dim) ? rt.computedUnit.symbol : undefined;
    const unitSym = rt.declared?.unit.symbol ?? computedSym ?? rt.resolvedUnit?.symbol;
    if (v === undefined) return '—';
    return `${formatNumber(v)}${unitSym ? ` ${unitSym}` : ''}`;
  };

  const computedUnitText = (rt: RtCell): string | undefined => {
    const cu = rt.computed?.unit;
    if (!cu) return undefined;
    const declared = rt.declared?.unit;
    if (declared && rt.computed) {
      const issue = rt.computed.issues.find((i) => i.kind === 'result-scale');
      if (issue) {
        const ratio = cu.scale / declared.scale;
        return `${formatScaleFactor(ratio)} ${declared.symbol} (from formula)`;
      }
      if (dimEquals(cu.dim, declared.dim) && !isDimensionless(cu.dim)) return declared.symbol;
      if (dimEquals(cu.dim, declared.dim) && isDimensionless(cu.dim)) return 'dimensionless';
    }
    return cu.symbol;
  };

  for (const rt of rtMap.values()) {
    const isFormula = rt.kind === 'formula';
    const out = rt.computed;

    // --- U1 / U7 from formula evaluation issues
    if (isFormula && out) {
      for (const issue of out.issues) {
        pushFlag({
          rule: issue.rule,
          kind: issue.kind,
          sheet: sheet.name,
          cell: rt.address,
          label: rt.label,
          symbol: rt.symbol,
          formula: rt.formula,
          value: out.value,
          valueText: valueTextFor(rt),
          declaredUnit: rt.declared?.unit.symbol,
          computedUnit: computedUnitText(rt),
          message: issue.message,
          detail: issue.detail,
          fix: issue.fix,
          relatedCells: issue.relatedCells,
        });
      }

      // --- U4 hidden conversion constant / U5 magic number
      if (out.literals.length > 0) {
        const seen = new Set<number>();
        for (const lit of out.literals) {
          if (lit.documented) continue;
          if (isStructuralConstant(lit.value)) continue;
          const key = Math.round(lit.value * 1e9) / 1e9;
          if (seen.has(key)) continue;
          seen.add(key);
          if (isConversionConstant(lit.value)) {
            pushFlag({
              rule: 'U4',
              kind: 'conversion-constant',
              sheet: sheet.name,
              cell: rt.address,
              label: rt.label,
              symbol: rt.symbol,
              formula: rt.formula,
              value: out.value,
              valueText: valueTextFor(rt),
              declaredUnit: rt.declared?.unit.symbol,
              computedUnit: computedUnitText(rt),
              message: `Hidden conversion constant ${fmtShort(lit.value)} in the formula — the Notes column does not document what it converts.`,
              detail: `A literal like 1000, 1e6, 3600, 9.81 or 273.15 inside a formula is a unit conversion. ${rt.notes ? `Current note: "${rt.notes}".` : 'The Notes cell is empty.'}`,
              fix: `Either move ${fmtShort(lit.value)} into a named conversion cell (with its unit) or add a note such as "×${fmtShort(lit.value)} converts <from> → <to>".`,
            });
          } else {
            const matchesInput = inputValues.some((v) => approxEqual(Math.abs(v), Math.abs(lit.value), 1e-6));
            if (!matchesInput) {
              pushFlag({
                rule: 'U5',
                kind: 'magic-number',
                sheet: sheet.name,
                cell: rt.address,
                label: rt.label,
                symbol: rt.symbol,
                formula: rt.formula,
                value: out.value,
                valueText: valueTextFor(rt),
                declaredUnit: rt.declared?.unit.symbol,
                computedUnit: computedUnitText(rt),
                message: `Magic number ${fmtShort(lit.value)} in the formula — it is not a structural constant, not a documented conversion, and does not match any input value in this sheet.`,
                detail: `Undefined literals hide assumptions: a reviewer cannot tell where ${fmtShort(lit.value)} comes from or how to update it.`,
                fix: `Add ${fmtShort(lit.value)} as a named input cell (value + unit + note) and reference that cell instead.`,
              });
            }
          }
        }
      }

      // --- U3 result unit missing (formula)
      if (!rt.declared && out.unit && !isDimensionless(out.unit.dim) && !out.issues.some((i) => i.rule === 'U7')) {
        pushFlag({
          rule: 'U3',
          kind: 'missing-result-unit',
          sheet: sheet.name,
          cell: rt.address,
          label: rt.label,
          symbol: rt.symbol,
          formula: rt.formula,
          value: out.value,
          valueText: valueTextFor(rt),
          computedUnit: computedUnitText(rt),
          message: `Result unit is missing: the formula evaluates to ${out.unit.symbol} [${formatDim(out.unit.dim)}] but no unit is declared.`,
          fix: `Declare the unit (for example ${out.unit.symbol}) in the Unit column.`,
        });
      }
    }

    // --- U3 missing unit on numeric inputs
    if (rt.kind === 'number' && !rt.declared) {
      if (!DIMENSIONLESS_LABEL_RE.test(rt.label)) {
        pushFlag({
          rule: 'U3',
          kind: 'missing-unit',
          sheet: sheet.name,
          cell: rt.address,
          label: rt.label,
          symbol: rt.symbol,
          value: rt.literal,
          valueText: valueTextFor(rt),
          message: `Missing unit for "${rt.label}" (${rt.address} = ${rt.literal}).`,
          detail: 'A naked number in an engineering sheet is ambiguous: the reviewer cannot tell whether it is mm or m, W or kW.',
          fix: 'Add the unit in the Unit column (for example mm, kPa, W/(m*K)).',
        });
      }
    }

    // --- U6 non-physical value (inputs and formula results)
    {
      const v = isFormula ? rt.computedValue : rt.literal;
      const u = rt.declared?.unit ?? rt.computedUnit ?? rt.resolvedUnit ?? null;
      const bad = nonPhysicalIssue(u, v, rt.label);
      if (bad && u) {
        pushFlag({
          rule: 'U6',
          kind: 'non-physical',
          sheet: sheet.name,
          cell: rt.address,
          label: rt.label,
          symbol: rt.symbol,
          formula: rt.formula,
          value: v,
          valueText: valueTextFor(rt),
          declaredUnit: rt.declared?.unit.symbol,
          computedUnit: computedUnitText(rt),
          message: bad.message,
          detail: `Value ${fmtShort(v ?? NaN)} ${u.symbol}${rt.formula ? ` (formula =${rt.formula})` : ''} is outside the physically possible range.`,
          fix: bad.fix,
        });
      }
    }

    // --- U2 column-header unit inconsistency by header vs declared
    if (!rt.isKV && rt.columnHeader && rt.inline) {
      const headerUnit = rt.columnHeader.unit;
      if (!unitsCompatible(rt.inline, headerUnit)) {
        const ratio = rt.inline.scale / headerUnit.scale;
        const converted =
          rt.literal !== undefined && approxEqual(rt.inline.dim.Th, headerUnit.dim.Th) && dimEquals(rt.inline.dim, headerUnit.dim)
            ? rt.literal * ratio
            : undefined;
        const fix =
          converted !== undefined && Number.isFinite(converted)
            ? `Write ${fmtShort(converted)} ${headerUnit.symbol} (same quantity, column unit) or change the column header.`
            : `Use one unit per column — the column header declares ${headerUnit.symbol}.`;
        pushFlag({
          rule: 'U2',
          kind: 'column-mix',
          sheet: sheet.name,
          cell: rt.address,
          label: rt.label,
          value: rt.literal,
          valueText: valueTextFor(rt),
          declaredUnit: rt.inline.symbol,
          message: `Column "${rt.columnHeader.headerText}" declares ${headerUnit.symbol}, but cell ${rt.address} declares ${rt.inline.symbol} (${rt.literal} ${rt.inline.symbol}).`,
          detail: `Header unit ${headerUnit.symbol} vs cell unit ${rt.inline.symbol} — same dimension (${formatDim(headerUnit.dim)}) but a scale difference of ${formatScaleFactor(headerUnit.scale / rt.inline.scale)}.`,
          fix,
          relatedCells: [rt.columnHeader.headerCell],
        });
      }
    }

    // --- U8 safety factor below requirement
    if (SF_LABEL_RE.test(rt.label) && rt.notes) {
      const m = SF_REQ_RE.exec(rt.notes);
      if (m) {
        const required = Number(m[1]);
        const v = isFormula ? rt.computedValue : rt.literal;
        if (Number.isFinite(required) && v !== undefined && Number.isFinite(v) && v < required - 1e-9) {
          pushFlag({
            rule: 'U8',
            kind: 'safety-factor',
            sheet: sheet.name,
            cell: rt.address,
            label: rt.label,
            symbol: rt.symbol,
            formula: rt.formula,
            value: v,
            valueText: valueTextFor(rt),
            message: `Safety factor is ${fmtShort(v)} — below the required ${fmtShort(required)} stated in Notes ("${rt.notes}").`,
            detail: `Required SF ≥ ${fmtShort(required)}; computed SF = ${fmtShort(v)} (shortfall ×${fmtShort(required / (v || 1))}).`,
            fix: `Increase the section capacity or reduce the load until SF ≥ ${fmtShort(required)} (for example increase the section height h).`,
          });
        }
      }
    }
  }

  /* ---- 4. Check results ------------------------------------------ */

  const flagsByCell = new Map<string, Flag[]>();
  for (const f of flags) {
    const list = flagsByCell.get(f.cell) ?? [];
    list.push(f);
    flagsByCell.set(f.cell, list);
  }

  const orderedCells = Array.from(rtMap.values()).sort((a, b) => a.row - b.row || a.col - b.col);
  const checks: CheckResult[] = orderedCells.map((rt) => {
    const cellFlags = flagsByCell.get(rt.address) ?? [];
    const status: CheckResult['status'] = cellFlags.some((f) => f.severity === 'fail')
      ? 'fail'
      : cellFlags.some((f) => f.severity === 'warn')
        ? 'warn'
        : cellFlags.some((f) => f.severity === 'info')
          ? 'info'
          : 'pass';
    return {
      sheet: sheet.name,
      cell: rt.address,
      label: rt.label,
      symbol: rt.symbol,
      formula: rt.formula,
      value: rt.kind === 'formula' ? rt.computedValue : rt.literal,
      valueText: valueTextFor(rt),
      declaredUnit: rt.declared?.unit.symbol,
      computedUnit: computedUnitText(rt),
      status,
      flagIds: cellFlags.map((f) => f.id),
    };
  });

  // Sort flags by severity (fail first) then by row number.
  const sevRank: Record<string, number> = { fail: 0, warn: 1, info: 2 };
  flags.sort((a, b) => {
    const s = sevRank[a.severity] - sevRank[b.severity];
    if (s !== 0) return s;
    const ra = parseInt(a.cell.replace(/^[A-Z]+/, ''), 10) || 0;
    const rb = parseInt(b.cell.replace(/^[A-Z]+/, ''), 10) || 0;
    return ra - rb;
  });

  return { name: sheet.name, checks, flags };
}

/* ------------------------------------------------------------------ */
/* Workbook review entry points                                        */
/* ------------------------------------------------------------------ */

export function reviewParsedSheets(sheets: ParsedSheet[], fileName: string): Report {
  const sheetReports: SheetReport[] = [];
  const allFlags: Flag[] = [];
  const allChecks: CheckResult[] = [];

  for (const sheet of sheets) {
    const res = reviewSheet(sheet);
    const summary = summarize(res.checks, res.flags);
    sheetReports.push({ name: res.name, checks: res.checks, flags: res.flags, summary });
    allFlags.push(...res.flags);
    allChecks.push(...res.checks);
  }

  // Global flag ordering: fail -> warn -> info, then sheet / row.
  const sevRank: Record<string, number> = { fail: 0, warn: 1, info: 2 };
  const sheetOrder = new Map(sheets.map((s, i) => [s.name, i]));
  allFlags.sort((a, b) => {
    const s = sevRank[a.severity] - sevRank[b.severity];
    if (s !== 0) return s;
    const sh = (sheetOrder.get(a.sheet) ?? 0) - (sheetOrder.get(b.sheet) ?? 0);
    if (sh !== 0) return sh;
    const ra = parseInt(a.cell.replace(/^[A-Z]+/, ''), 10) || 0;
    const rb = parseInt(b.cell.replace(/^[A-Z]+/, ''), 10) || 0;
    return ra - rb;
  });

  const summary = summarize(allChecks, allFlags);

  return {
    schema: 'unitproof.report.v1',
    generatedAt: new Date().toISOString(),
    fileName,
    engine: {
      name: ENGINE_INFO.name,
      version: ENGINE_INFO.version,
      llmUsed: false,
      deterministic: true,
    },
    summary,
    sheets: sheetReports,
    flags: allFlags,
    checks: allChecks,
  };
}

/** Main entry point: bytes of an .xlsx file -> deterministic report. */
export function reviewWorkbook(data: ArrayBuffer | Uint8Array, fileName = 'workbook.xlsx'): Report {
  const sheets = parseXlsxBuffer(data, fileName);
  return reviewParsedSheets(sheets, fileName);
}
