import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { compactReport, reviewWorkbook, toJson, toMarkdown } from '../src/engine';
import {
  ByokOpenAiCompatibleAdapter,
  OfflineExplainer,
  buildFlagPrompt,
  makeAdapter,
  offlineDraftComment,
  offlineExplainFlag,
  offlineSummarize,
} from '../src/lib/ai';
import { buildShareUrl, decodeCompactReport, encodeCompactReport } from '../src/lib/share-codec';

const SAMPLES_DIR = path.resolve(__dirname, '../public/samples');

function report(name = 'beam-check.xlsx') {
  const buf = fs.readFileSync(path.join(SAMPLES_DIR, name));
  return reviewWorkbook(buf, name);
}

describe('report serialisation', () => {
  it('toJson is valid JSON with the expected schema', () => {
    const r = report();
    const parsed = JSON.parse(toJson(r));
    expect(parsed.schema).toBe('unitproof.report.v1');
    expect(parsed.fileName).toBe('beam-check.xlsx');
    expect(parsed.flags.length).toBe(4);
    expect(parsed.checks.length).toBe(29);
  });

  it('toMarkdown includes the scorecard, flags and fix suggestions', () => {
    const md = toMarkdown(report('insulated-cup.xlsx'));
    expect(md).toContain('# UnitProof review — insulated-cup.xlsx');
    expect(md).toContain('35 / 100');
    expect(md).toContain('U1');
    expect(md).toContain('C13');
    expect(md).toContain('=C9*C12*C7/(C8/1000)');
    expect(md).toContain('deterministic, no LLM used');
    expect(md).toContain('✅ 13 PASS');
  });

  it('embeds no workbook cell content beyond labels/units/values of checked rows', () => {
    const r = report();
    const compact = compactReport(r);
    expect(Object.keys(compact).sort()).toEqual(['fileName', 'flags', 'generatedAt', 'sheets', 'summary', 'v']);
    expect(compact.sheets).toEqual(['Beam Check']);
  });
});

describe('share codec (URL fragment)', () => {
  it('round-trips a compact report through lz-string', () => {
    const compact = compactReport(report('circuit-power.xlsx'));
    const encoded = encodeCompactReport(compact);
    expect(encoded.length).toBeLessThan(JSON.stringify(compact).length); // compressed
    expect(encoded).not.toMatch(/[#&?]/); // safe inside a URL fragment
    const decoded = decodeCompactReport(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.fileName).toBe('circuit-power.xlsx');
    expect(decoded!.summary.score).toBe(25);
    expect(decoded!.flags.map((f) => `${f.rule}:${f.cell}`)).toEqual(compact.flags.map((f) => `${f.rule}:${f.cell}`));
  });

  it('builds a /share/#r=... link and rejects garbage', () => {
    const url = buildShareUrl('https://unitproof.amplifyapp.com/', compactReport(report()));
    expect(url.startsWith('https://unitproof.amplifyapp.com/share/#r=')).toBe(true);
    expect(decodeCompactReport('not-a-report')).toBeNull();
    expect(decodeCompactReport('')).toBeNull();
  });
});

describe('BYOK assistant adapter — deterministic guards', () => {
  it('without a key returns the offline explainer with the rule verdict', async () => {
    const adapter = makeAdapter(null);
    expect(adapter.kind).toBe('offline');
    const r = report();
    const flag = r.flags[0];
    const text = await adapter.explainFlag(flag);
    expect(text).toContain(flag.rule);
    expect(text).toContain(flag.cell);
    expect(text).toContain(flag.message);
    expect(text).toContain('no LLM call');
  });

  it('offline flag explanation is deterministic (same input → same text)', () => {
    const flag = report().flags[0];
    expect(offlineExplainFlag(flag)).toBe(offlineExplainFlag(flag));
    expect(new OfflineExplainer().kind).toBe('offline');
  });

  it('offline comment and summary cite the engine verdict', () => {
    const r = report('circuit-power.xlsx');
    const comment = offlineDraftComment(r);
    expect(comment).toContain('Reviewer note — circuit-power.xlsx');
    expect(comment).toContain('C8');
    expect(comment).toContain('not uploaded anywhere');
    const summary = offlineSummarize(r);
    expect(summary).toContain('score 25/100');
    expect(summary).toContain('No LLM did any math');
  });

  it('flag prompt carries the "LLM never does the math" system guard and only the verdict JSON', () => {
    const flag = report().flags[0];
    const messages = buildFlagPrompt(flag);
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('NEVER do arithmetic');
    expect(messages[0].content).toContain('never recompute');
    const user = messages[1].content;
    expect(user).toContain('"rule"');
    expect(user).toContain(flag.cell);
    expect(user).toContain(flag.message);
  });

  it('makeAdapter switches to BYOK only with full config', () => {
    expect(makeAdapter({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '' }).kind).toBe('offline');
    expect(makeAdapter({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-test' }).kind).toBe('byok');
  });

  it('BYOK adapter posts the verdict prompt to an OpenAI-compatible endpoint (mock server)', async () => {
    let seen: { url?: string; auth?: string; body?: any } = {};
    const server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        seen.url = req.url;
        seen.auth = req.headers.authorization;
        seen.body = JSON.parse(raw);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: 'Mock explanation of the engine verdict.' } }] }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as any).port;
    try {
      const flag = report().flags[0];
      const adapter = new ByokOpenAiCompatibleAdapter({
        baseUrl: `http://127.0.0.1:${port}/v1`,
        model: 'mock-model',
        apiKey: 'sk-test-key',
      });
      const out = await adapter.explainFlag(flag);
      expect(out).toBe('Mock explanation of the engine verdict.');
      expect(seen.url).toBe('/v1/chat/completions');
      expect(seen.auth).toBe('Bearer sk-test-key');
      expect(seen.body.model).toBe('mock-model');
      expect(seen.body.messages[0].content).toContain('NEVER do arithmetic');
      expect(seen.body.messages[1].content).toContain(flag.message);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
