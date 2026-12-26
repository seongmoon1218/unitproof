/**
 * UnitProof — optional BYOK assistant adapter.
 *
 * Design rule: "The LLM never does the math."
 *  - The deterministic engine produces the verdict (rule, cell, units, fix).
 *  - The LLM only *explains* that verdict in words when the visitor supplies
 *    their own API key (OpenAI-compatible endpoint).
 *  - Without a key, a clean deterministic offline explanation is returned.
 *  - The key lives only in this browser tab's memory (React state). It is not
 *    written to localStorage, cookies or any UnitProof server (there is none).
 */
import { RULES, type Flag, type Report } from '@/engine/types';

export interface LlmConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ExplainAdapter {
  kind: 'byok' | 'offline';
  explainFlag(flag: Flag): Promise<string>;
  draftComment(report: Report): Promise<string>;
  summarize(report: Report): Promise<string>;
}

export const SYSTEM_PROMPT = `You are the explanation layer of UnitProof, an engineering calculation-sheet reviewer.
The deterministic rule engine has ALREADY performed every calculation, unit propagation and verdict. You must NEVER do arithmetic, never recompute values, never invent numbers, and never change a verdict.
Use only the engine verdict JSON provided. Quote the cell, rule and message exactly, then explain in plain language what it means for an engineering reviewer and how the suggested fix resolves it. Keep it under 120 words.`;

function verdictOf(flag: Flag) {
  return {
    rule: flag.rule,
    ruleName: flag.ruleName,
    severity: flag.severity,
    sheet: flag.sheet,
    cell: flag.cell,
    label: flag.label,
    formula: flag.formula,
    value: flag.valueText,
    declaredUnit: flag.declaredUnit,
    computedUnit: flag.computedUnit,
    message: flag.message,
    detail: flag.detail,
    fix: flag.fix,
    relatedCells: flag.relatedCells,
  };
}

export function buildFlagPrompt(flag: Flag): ChatMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Explain this UnitProof flag to an engineering reviewer. Use only the verdict JSON below.\n\nEngine verdict:\n${JSON.stringify(verdictOf(flag), null, 2)}`,
    },
  ];
}

export function buildReportPrompt(report: Report, mode: 'comment' | 'summary'): ChatMessage[] {
  const verdict = {
    fileName: report.fileName,
    summary: report.summary,
    flags: report.flags.map(verdictOf),
  };
  const task =
    mode === 'comment'
      ? 'Draft a short, polite reviewer comment (max 160 words) that lists the failures and warnings with cell references and the suggested fixes.'
      : 'Summarize this review in 3 bullet points for the engineer who owns the sheet.';
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `${task}\n\nUse only the engine verdict JSON below.\n\nEngine verdict:\n${JSON.stringify(verdict, null, 2)}` },
  ];
}

/* ------------------------------------------------------------------ */
/* Offline, deterministic explanations (no key needed)                 */
/* ------------------------------------------------------------------ */

export function offlineExplainFlag(flag: Flag): string {
  const meta = RULES[flag.rule];
  const lines: string[] = [];
  lines.push(`${flag.rule} · ${meta.name} — ${flag.severity.toUpperCase()}`);
  lines.push(`Cell ${flag.sheet}!${flag.cell}${flag.label ? ` — ${flag.label}` : ''}`);
  if (flag.formula) lines.push(`Formula: =${flag.formula}${flag.valueText ? `  (evaluated: ${flag.valueText})` : ''}`);
  lines.push('');
  lines.push(flag.message);
  if (flag.detail) lines.push(flag.detail);
  if (flag.fix) lines.push('', `Suggested fix: ${flag.fix}`);
  lines.push('', `Why this rule exists: ${meta.description}`);
  lines.push('', '(Offline explanation composed deterministically from the engine verdict — no LLM call was made.)');
  return lines.join('\n');
}

export function offlineSummarize(report: Report): string {
  const s = report.summary;
  const lines: string[] = [];
  lines.push(`${report.fileName}: score ${s.score}/100 (${s.grade}). ${s.checks} cells checked — ❌ ${s.flagCounts.fail} FAIL, ⚠️ ${s.flagCounts.warn} WARN, ✅ ${s.pass} PASS.`);
  if (report.flags.length === 0) {
    lines.push('• No unit or consistency issues were detected by rules U1–U8.');
  } else {
    for (const f of report.flags.slice(0, 6)) {
      lines.push(`• [${f.severity.toUpperCase()} ${f.rule}] ${f.sheet}!${f.cell}${f.label ? ` (${f.label})` : ''}: ${f.message}`);
    }
    if (report.flags.length > 6) lines.push(`• …and ${report.flags.length - 6} more flags.`);
  }
  lines.push('', 'All checks were deterministic (unit propagation + rules U1–U8). No LLM did any math.');
  return lines.join('\n');
}

export function offlineDraftComment(report: Report): string {
  const s = report.summary;
  const lines: string[] = [];
  lines.push(`Reviewer note — ${report.fileName}`);
  lines.push('');
  lines.push(`I ran a deterministic unit & dimension check on this calculation sheet (${s.checks} cells checked, score ${s.score}/100).`);
  if (report.flags.length === 0) {
    lines.push('No unit or consistency issues were found. Ready for sign-off.');
  } else {
    lines.push('');
    lines.push('Please address the following before sign-off:');
    report.flags.forEach((f, i) => {
      lines.push(`${i + 1}. [${f.severity.toUpperCase()} ${f.rule}] ${f.sheet}!${f.cell}${f.label ? ` — ${f.label}` : ''}`);
      lines.push(`   ${f.message}`);
      if (f.fix) lines.push(`   Suggested fix: ${f.fix}`);
    });
  }
  lines.push('');
  lines.push('The check ran entirely in the browser; the workbook was not uploaded anywhere.');
  return lines.join('\n');
}

export class OfflineExplainer implements ExplainAdapter {
  kind = 'offline' as const;
  async explainFlag(flag: Flag): Promise<string> {
    return offlineExplainFlag(flag);
  }
  async draftComment(report: Report): Promise<string> {
    return offlineDraftComment(report);
  }
  async summarize(report: Report): Promise<string> {
    return offlineSummarize(report);
  }
}

/* ------------------------------------------------------------------ */
/* BYOK — OpenAI-compatible chat completions called from the browser  */
/* ------------------------------------------------------------------ */

export class ByokOpenAiCompatibleAdapter implements ExplainAdapter {
  kind = 'byok' as const;
  constructor(private readonly config: LlmConfig) {}

  private async chat(messages: ChatMessage[]): Promise<string> {
    const base = this.config.baseUrl.trim().replace(/\/+$/, '');
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: this.config.model.trim(),
        messages,
        temperature: 0.2,
        max_tokens: 450,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`LLM endpoint returned ${res.status}. ${text.slice(0, 200)}`);
    }
    const data = (await res.json()) as any;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('The LLM endpoint returned an unexpected response shape.');
    }
    return content.trim();
  }

  async explainFlag(flag: Flag): Promise<string> {
    return this.chat(buildFlagPrompt(flag));
  }
  async draftComment(report: Report): Promise<string> {
    return this.chat(buildReportPrompt(report, 'comment'));
  }
  async summarize(report: Report): Promise<string> {
    return this.chat(buildReportPrompt(report, 'summary'));
  }
}

export function makeAdapter(config: LlmConfig | null | undefined): ExplainAdapter {
  if (config && config.apiKey.trim() && config.baseUrl.trim() && config.model.trim()) {
    return new ByokOpenAiCompatibleAdapter(config);
  }
  return new OfflineExplainer();
}

export const PROVIDER_PRESETS: Array<{ id: string; label: string; baseUrl: string; model: string }> = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { id: 'gemini', label: 'Google Gemini (OpenAI-compatible)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash' },
  { id: 'custom', label: 'Custom OpenAI-compatible endpoint', baseUrl: '', model: '' },
];
