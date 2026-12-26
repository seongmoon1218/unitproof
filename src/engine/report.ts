/**
 * UnitProof — report serialisation (JSON, Markdown) and compact share payloads.
 */
import type { CheckResult, Flag, Report, SummaryCounts } from './types';

export interface CompactReport {
  v: 1;
  fileName: string;
  generatedAt: string;
  summary: SummaryCounts;
  sheets: string[];
  flags: Flag[];
}

export function toJson(report: Report): string {
  return JSON.stringify(report, null, 2);
}

export function compactReport(report: Report): CompactReport {
  return {
    v: 1,
    fileName: report.fileName,
    generatedAt: report.generatedAt,
    summary: report.summary,
    sheets: report.sheets.map((s) => s.name),
    flags: report.flags,
  };
}

function esc(text: string | undefined | null): string {
  if (!text) return '';
  return String(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

const SEV_ICON: Record<string, string> = { fail: '❌ FAIL', warn: '⚠️ WARN', info: 'ℹ️ INFO' };

function statusIcon(status: CheckResult['status']): string {
  return status === 'fail' ? '❌' : status === 'warn' ? '⚠️' : status === 'info' ? 'ℹ️' : '✅';
}

export function toMarkdown(report: Report): string {
  const lines: string[] = [];
  const s = report.summary;
  lines.push(`# UnitProof review — ${report.fileName}`);
  lines.push('');
  lines.push(`**Score:** ${s.score} / 100 · ${s.grade}`);
  lines.push('');
  lines.push(
    `**Flags:** ❌ ${s.flagCounts.fail} FAIL · ⚠️ ${s.flagCounts.warn} WARN · ℹ️ ${s.flagCounts.info} INFO · ✅ ${s.pass} PASS cells`,
  );
  lines.push('');
  lines.push(`**Engine:** ${report.engine.name} v${report.engine.version} — deterministic, no LLM used`);
  lines.push('');
  lines.push(`_Generated ${report.generatedAt} · Your sheet never leaves your browser; this report was produced locally._`);
  lines.push('');

  lines.push(`## Flags (${report.flags.length})`);
  lines.push('');
  if (report.flags.length === 0) {
    lines.push('No issues found. 🎉');
  } else {
    lines.push('| # | Severity | Sheet | Cell | Rule | Issue | Suggested fix |');
    lines.push('|---|---|---|---|---|---|---|');
    report.flags.forEach((f, i) => {
      lines.push(
        `| ${i + 1} | ${SEV_ICON[f.severity] ?? f.severity} | ${esc(f.sheet)} | ${esc(f.cell)} | ${f.rule} ${esc(f.ruleName)} | ${esc(f.message)} | ${esc(f.fix)} |`,
      );
    });
  }
  lines.push('');

  for (const sheet of report.sheets) {
    lines.push(`## Sheet: ${sheet.name}`);
    lines.push('');
    lines.push('| Cell | Parameter | Value | Unit (declared) | Status | Flags |');
    lines.push('|---|---|---|---|---|---|');
    for (const c of sheet.checks) {
      lines.push(
        `| ${c.cell} | ${esc(c.label)}${c.symbol ? ` (${esc(c.symbol)})` : ''} | ${esc(c.valueText)} | ${esc(c.declaredUnit ?? '—')} | ${statusIcon(c.status)} ${c.status.toUpperCase()} | ${c.flagIds.join(', ') || '—'} |`,
      );
    }
    lines.push('');
  }

  lines.push('## Rule catalogue');
  lines.push('');
  lines.push('| Rule | Check | Severity |');
  lines.push('|---|---|---|');
  const seen = new Set<string>();
  for (const f of report.flags) {
    if (seen.has(f.rule)) continue;
    seen.add(f.rule);
    lines.push(`| ${f.rule} | ${esc(f.ruleName)} | ${f.severity.toUpperCase()} |`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('UnitProof — deterministic unit & dimension checker. Your sheet never leaves your browser. The LLM never does the math.');
  lines.push('');
  return lines.join('\n');
}

export function flagSummaryLine(flag: Flag): string {
  return `${flag.severity.toUpperCase()} · ${flag.rule} ${flag.ruleName} · ${flag.sheet}!${flag.cell}${flag.label ? ` (${flag.label})` : ''}`;
}
