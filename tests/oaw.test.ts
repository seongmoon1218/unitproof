import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { reviewWorkbook, type Report } from '../src/engine';
import {
  SAMPLE_IDS,
  NO_REVIEW_REASON,
  currentReview,
  detailFlag,
  explainFlag,
  filterFlags,
  getFlagDetail,
  installUnitProofBridge,
  isSampleId,
  listFlags,
  loadSample,
  resolveFlag,
  reviewFromBytes,
  runReview,
  summarizeFlag,
  summarizeReview,
  topFlag,
  type UnitProofBridgeApi,
} from '../src/lib/agent-bridge';
import { clearCurrentReport, getCurrentReport, setCurrentReport } from '../src/lib/store';
import { UNITATLAS_NETWORK_URL, UNITATLAS_ORIGIN, UNITATLAS_SITE_URL, atlasUnitUrl, flagAtlasUnits } from '../src/lib/atlas';

const PROJECT = path.resolve(__dirname, '..');
const SAMPLES_DIR = path.join(PROJECT, 'public/samples');

function sampleBytes(name: string): Buffer {
  return fs.readFileSync(path.join(SAMPLES_DIR, name));
}

function sampleReport(name: string): Report {
  return reviewWorkbook(sampleBytes(name), name);
}

const FLAG_ID = /^U[1-8]-[A-Z]+[0-9]+(-[0-9]+)?$/;

describe('OAW bridge — pure summary helpers', () => {
  const report = sampleReport('insulated-cup.xlsx');

  it('describes the empty state (no review loaded) with the public sample ids', () => {
    const empty = summarizeReview(null);
    expect(empty.ok).toBe(true);
    expect(empty.loaded).toBe(false);
    expect(empty.flags).toEqual([]);
    expect(empty.fileName).toBeNull();
    expect(empty.summary).toBeNull();
    expect(empty.sampleIds).toEqual([...SAMPLE_IDS]);
    expect(empty.sampleIds).toEqual(['insulated-cup', 'beam-check', 'circuit-power']);
    expect(empty.note).toContain('website_load_sample');
  });

  it('summarises a report with every flag id in the U<rule>-<cell> form', () => {
    const summary = summarizeReview(report);
    expect(summary.ok).toBe(true);
    expect(summary.loaded).toBe(true);
    expect(summary.fileName).toBe('insulated-cup.xlsx');
    expect(summary.summary).toEqual(report.summary);
    expect(summary.flagCount).toBe(4);
    expect(summary.flags).toHaveLength(4);
    for (const flag of summary.flags) {
      expect(flag.id).toMatch(FLAG_ID);
      expect(flag.rule).toMatch(/^U[1-8]$/);
      expect(['fail', 'warn', 'info']).toContain(flag.severity);
      expect(flag.cell).toBeTruthy();
      expect(flag.message).toBeTruthy();
    }
    expect(summary.flags.map((f) => f.id)).toContain('U1-C13');
    expect(summary.flags.map((f) => f.rule).sort()).toEqual(['U1', 'U1', 'U3', 'U6']);
  });

  it('keeps the optional fields only when the engine gives them', () => {
    const c13 = report.flags.find((f) => f.cell === 'C13')!;
    const brief = summarizeFlag(c13);
    expect(brief).toMatchObject({ id: 'U1-C13', rule: 'U1', cell: 'C13', severity: 'fail' });
    expect('formula' in brief).toBe(false);
    expect('detail' in brief).toBe(false);
    expect('declaredUnit' in brief).toBe(false);
    expect(brief.fix).toContain('=C9*C12*C7/(C8/1000)');

    const full = detailFlag(c13);
    expect(full.id).toBe('U1-C13');
    expect(full.formula).toBe('C9*C12*C7/C8');
    expect(full.declaredUnit).toBeTruthy();
    expect(full.computedUnit).toBeTruthy();
    expect(full.relatedCells).toContain('C8');
  });

  it('filters flags by severity', () => {
    expect(filterFlags(report, 'all')).toHaveLength(4);
    expect(filterFlags(report, 'fail').map((f) => f.severity)).toEqual(['fail', 'fail', 'fail']);
    expect(filterFlags(report, 'warn').map((f) => f.rule)).toEqual(['U3']);
    expect(filterFlags(report, 'info')).toEqual([]);
  });

  it('picks the most severe flag when no id is given, and resolves ids or rule ids', () => {
    expect(topFlag(report)!.severity).toBe('fail');
    expect(resolveFlag(report, undefined)).toBe(topFlag(report));
    expect(resolveFlag(report, '')!.severity).toBe('fail');
    expect(resolveFlag(report, 'u1-c13')!.id).toBe('U1-C13');
    expect(resolveFlag(report, 'U1')!.rule).toBe('U1');
    expect(resolveFlag(report, 'U3')!.rule).toBe('U3');
    expect(resolveFlag(report, 'U8')).toBeNull();
    expect(resolveFlag(report, 'NOPE')).toBeNull();
  });

  it('recognises only the public sample ids', () => {
    expect(isSampleId('insulated-cup')).toBe(true);
    expect(isSampleId('beam-check')).toBe(true);
    expect(isSampleId('circuit-power')).toBe(true);
    expect(isSampleId('custom-upload')).toBe(false);
    expect(isSampleId('../secret')).toBe(false);
  });
});

describe('OAW bridge — stateful actions on the current review', () => {
  beforeEach(() => {
    clearCurrentReport();
  });

  it('answers the empty state cleanly (the alphabetically first read never throws)', () => {
    const empty = currentReview();
    expect(empty.ok).toBe(true);
    expect(empty.loaded).toBe(false);
    expect(empty.sampleIds).toEqual([...SAMPLE_IDS]);

    const list = listFlags();
    expect(list.ok).toBe(false);
    if (!list.ok) expect(list.reason).toBe(NO_REVIEW_REASON);

    const detail = getFlagDetail();
    expect(detail.ok).toBe(false);
    if (!detail.ok) expect(detail.reason).toBe(NO_REVIEW_REASON);

    const explain = explainFlag();
    expect(explain.ok).toBe(false);
  });

  it('lists the flags of the current review by severity and refuses unknown severities', () => {
    setCurrentReport(sampleReport('insulated-cup.xlsx'));

    const all = listFlags();
    expect(all.ok).toBe(true);
    if (all.ok) {
      expect(all.fileName).toBe('insulated-cup.xlsx');
      expect(all.severity).toBe('all');
      expect(all.count).toBe(4);
      expect(all.flags).toHaveLength(4);
    }

    const fails = listFlags('fail');
    expect(fails.ok).toBe(true);
    if (fails.ok) {
      expect(fails.count).toBe(3);
      expect(fails.flags.every((f) => f.severity === 'fail')).toBe(true);
    }

    const infos = listFlags('info');
    expect(infos.ok).toBe(true);
    if (infos.ok) expect(infos.count).toBe(0);

    const bad = listFlags('critical' as any);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toContain('Unknown severity');
  });

  it('returns the full verdict for a flag id, for a rule id, and the most severe flag by default', () => {
    setCurrentReport(sampleReport('insulated-cup.xlsx'));

    const byId = getFlagDetail('U1-C13');
    expect(byId.ok).toBe(true);
    if (byId.ok) {
      expect(byId.flag.id).toBe('U1-C13');
      expect(byId.flag.cell).toBe('C13');
      expect(byId.flag.formula).toBe('C9*C12*C7/C8');
      expect(byId.flag.declaredUnit).toBeTruthy();
      expect(byId.flag.computedUnit).toBeTruthy();
      expect(byId.flag.fix).toContain('=C9*C12*C7/(C8/1000)');
      expect(byId.flag.relatedCells).toContain('C8');
    }

    const byRule = getFlagDetail('U3');
    expect(byRule.ok).toBe(true);
    if (byRule.ok) expect(byRule.flag.rule).toBe('U3');

    const fallback = getFlagDetail();
    expect(fallback.ok).toBe(true);
    if (fallback.ok) expect(fallback.flag.severity).toBe('fail');

    const missing = getFlagDetail('U9-Z99');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.reason).toContain('U9-Z99');
      expect(missing.reason).toContain('U1-C13');
    }
  });

  it('explains a flag deterministically without any model call', () => {
    setCurrentReport(sampleReport('insulated-cup.xlsx'));

    const explained = explainFlag('U1-C13');
    expect(explained.ok).toBe(true);
    if (explained.ok) {
      expect(explained.flagId).toBe('U1-C13');
      expect(explained.source).toBe('offline-deterministic');
      expect(explained.verdict.formula).toBe('C9*C12*C7/C8');
      expect(explained.explanation).toContain('U1');
      expect(explained.explanation).toContain('Suggested fix');
      expect(explained.explanation).toContain('no LLM call was made');
    }

    // A review with no flags refuses cleanly instead of inventing one.
    const clean = sampleReport('insulated-cup.xlsx');
    setCurrentReport({ ...clean, flags: [] });
    const none = explainFlag();
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.reason).toContain('has no flags');
  });

  it('reviews raw workbook bytes with the same engine and makes it the current review', () => {
    const bytes = sampleBytes('beam-check.xlsx');
    const report = reviewFromBytes(bytes, 'beam-check.xlsx', false);
    expect(report.fileName).toBe('beam-check.xlsx');
    expect(getCurrentReport()!.fileName).toBe('beam-check.xlsx');
    const summary = currentReview();
    expect(summary.loaded).toBe(true);
    if (summary.loaded) {
      expect(summary.summary).toEqual(report.summary);
      expect(summary.flagCount).toBe(4);
    }
  });

  it('refuses an unknown sample id without touching the current review', async () => {
    setCurrentReport(sampleReport('insulated-cup.xlsx'));
    const res = await loadSample('not-a-sample');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('Unknown sample');
    expect(getCurrentReport()!.fileName).toBe('insulated-cup.xlsx');
  });

  it('loads a public sample over fetch, then re-runs it from cached bytes without fetching again', async () => {
    clearCurrentReport();
    const bytes = sampleBytes('circuit-power.xlsx');
    const fetchMock = vi.fn(async (url: any) => {
      expect(String(url)).toBe('/samples/circuit-power.xlsx');
      return new Response(new Uint8Array(bytes), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const loaded = await loadSample('circuit-power');
      expect(loaded.ok).toBe(true);
      if (loaded.ok) {
        expect(loaded.fileName).toBe('circuit-power.xlsx');
        expect(loaded.flagCount).toBe(6);
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const rerun = await runReview();
      expect(rerun.ok).toBe(true);
      if (rerun.ok) expect(rerun.fileName).toBe('circuit-power.xlsx');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const again = await runReview('circuit-power');
      expect(again.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reports a fetch failure as a refusal with a reason', async () => {
    clearCurrentReport();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    try {
      const res = await loadSample('insulated-cup');
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toContain('Could not fetch the sample insulated-cup.xlsx');
        expect(res.reason).toContain('network down');
      }
      expect(getCurrentReport()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('OAW site-actions module (public/site-actions.js) + runtime registry', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PROJECT, 'public/agent-manifest.json'), 'utf8'));

  afterEach(() => {
    clearCurrentReport();
    delete (globalThis as any).window;
  });

  it('registers exactly the manifest agentTools, all local-only, with all arguments optional', async () => {
    const url = pathToFileURL(path.join(PROJECT, 'public/site-actions.js')).href;
    const mod: any = await import(/* @vite-ignore */ url);
    expect(typeof mod.registerActions).toBe('function');

    const registered: any[] = [];
    await mod.registerActions({
      register: (definition: any) => {
        registered.push(definition);
      },
    });

    const names = registered.map((d) => d.name);
    expect(names).toEqual(['current_review', 'load_sample', 'run_review', 'list_flags', 'get_flag_detail', 'explain_flag']);
    expect([...names].sort()).toEqual([...manifest.actions.agentTools].sort());
    expect(new Set(names).size).toBe(names.length);

    for (const def of registered) {
      expect(def.availability ?? 'local-only').toBe('local-only');
      expect(def.inputSchema.type).toBe('object');
      expect(def.inputSchema.additionalProperties).toBe(false);
      expect(def.inputSchema.required ?? []).toEqual([]);
      expect(def.description.length).toBeGreaterThan(40);
    }

    const effects = Object.fromEntries(registered.map((d) => [d.name, d.effect]));
    expect(effects).toEqual({
      current_review: 'read',
      load_sample: 'write',
      run_review: 'write',
      list_flags: 'read',
      get_flag_detail: 'read',
      explain_flag: 'read',
    });
    expect(Object.values(effects)).not.toContain('irreversible');

    // The scripted model calls the alphabetically first read tool first: it must be current_review.
    const firstRead = registered
      .filter((d) => d.effect === 'read')
      .map((d) => d.name)
      .sort()[0];
    expect(firstRead).toBe('current_review');

    // Every argument has a default or an explicit "optional" description.
    const sampleProp = registered.find((d) => d.name === 'load_sample').inputSchema.properties.sample;
    expect(sampleProp.enum).toEqual(['insulated-cup', 'beam-check', 'circuit-power']);
    expect(sampleProp.default).toBe('insulated-cup');
    expect(registered.find((d) => d.name === 'list_flags').inputSchema.properties.severity.default).toBe('all');
  });

  it('passes the runtime schema validator and runs every action through the real ActionRegistry', async () => {
    const siteActionsUrl = pathToFileURL(path.join(PROJECT, 'public/site-actions.js')).href;
    const runtimeActionsUrl = pathToFileURL(path.join(PROJECT, 'public/runtime/actions.js')).href;
    const mod: any = await import(/* @vite-ignore */ siteActionsUrl);
    const runtime: any = await import(/* @vite-ignore */ runtimeActionsUrl);

    const registry = new runtime.ActionRegistry();
    const scope = { base: 'http://127.0.0.1:4173/', network: 'unitproof' };
    await mod.registerActions({ register: (definition: any) => registry.register(scope, definition) });
    expect(registry.entries.size).toBe(6);

    // Install the page bridge on a minimal window, as AgenticAssistant does on hydration.
    (globalThis as any).window = {};
    const api: UnitProofBridgeApi = installUnitProofBridge();
    expect((globalThis as any).window.UnitProofBridge).toBe(api);

    const entryOf = (name: string) => {
      const entry = [...registry.entries.values()].find((e: any) => e.name === name);
      expect(entry, name).toBeTruthy();
      return entry;
    };
    const run = async (name: string, args: any = {}) => {
      const receipts = await registry.execute([{ entry: entryOf(name), args }], async () => true, 'test');
      expect(receipts).toHaveLength(1);
      expect(receipts[0].status).toBe('succeeded');
      return receipts[0].result;
    };

    // Turn A: the empty state is a clean ok result, not a refusal.
    const empty = await run('current_review');
    expect(empty.ok).toBe(true);
    expect(empty.loaded).toBe(false);

    // Reads refuse cleanly while no review is loaded.
    expect((await run('list_flags')).ok).toBe(false);
    expect((await run('get_flag_detail')).ok).toBe(false);
    expect((await run('explain_flag')).ok).toBe(false);

    // Writes: load_sample with no arguments defaults to insulated-cup (fetched from /samples/).
    const bytes = sampleBytes('insulated-cup.xlsx');
    const fetchMock = vi.fn(async (url: any) => {
      expect(String(url)).toBe('/samples/insulated-cup.xlsx');
      return new Response(new Uint8Array(bytes), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const loaded = await run('load_sample');
      expect(loaded.ok).toBe(true);
      expect(loaded.loaded).toBe(true);
      expect(loaded.fileName).toBe('insulated-cup.xlsx');
      expect(loaded.flagCount).toBe(4);

      const listed = await run('list_flags');
      expect(listed.ok).toBe(true);
      expect(listed.count).toBe(4);

      const detail = await run('get_flag_detail', { id: 'U1-C13' });
      expect(detail.ok).toBe(true);
      expect(detail.flag.cell).toBe('C13');

      const explained = await run('explain_flag', { id: 'U1-C13' });
      expect(explained.ok).toBe(true);
      expect(explained.explanation).toContain('Suggested fix');

      const rerun = await run('run_review');
      expect(rerun.ok).toBe(true);
      expect(rerun.fileName).toBe('insulated-cup.xlsx');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const bad = await run('load_sample', { sample: 'not-a-sample' });
      expect(bad.ok).toBe(false);

      const after = await run('current_review');
      expect(after.loaded).toBe(true);
      expect(after.fileName).toBe('insulated-cup.xlsx');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('OAW partner link — UnitAtlas (second origin)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PROJECT, 'public/agent-manifest.json'), 'utf8'));
  const network = JSON.parse(fs.readFileSync(path.join(PROJECT, 'public/unitproof.network.json'), 'utf8'));
  const links = JSON.parse(fs.readFileSync(path.join(PROJECT, 'public/links.json'), 'utf8'));

  it('allows only the UnitAtlas origin and keeps the closed peer policy (contact after consent)', () => {
    expect(manifest.allowed_peers).toEqual([UNITATLAS_ORIGIN]);
    expect(manifest.allowed_peers).toEqual(['https://seongmoon1218.github.io']);
    expect(manifest.peer_policy.mode).toBe('closed');
    expect(manifest.peer_policy.note).toContain('UnitAtlas');
    expect(manifest.peer_policy.note).toContain('consent card');
  });

  it('links.json maps the unitatlas partner name to its network URL, and the manifest keeps links.json readable', () => {
    expect(links.version).toBe(1);
    expect(links.networks.unitproof.unitatlas).toBe(UNITATLAS_NETWORK_URL);
    expect(links.networks.unitproof.unitatlas).toBe('https://seongmoon1218.github.io/unitatlas/unitatlas');
  });

  it('the network names the UnitAtlas partner URL, labels it on the consent card and keeps the partner rules', () => {
    expect(network.link_labels[UNITATLAS_NETWORK_URL]).toBe('UnitAtlas');
    const front = network.tools.find((t: any) => t.name === 'unitproof_assistant');
    expect(front.tools).toContain(UNITATLAS_NETWORK_URL);
    expect(front.tools).toContain('website_current_review');
    const rules = network.commondefs.replacement_strings.partner_rules;
    expect(rules).toContain('give its link from website_current_review');
    expect(front.instructions).toContain('{partner_rules}');
    expect(front.instructions).toContain('unitatlas_unitatlas');
    // sample queries stay identical between the manifest and the hocon
    expect(manifest.networks[0].sample_queries).toEqual(network.metadata.sample_queries);
    expect(manifest.networks[0].sample_queries.some((q: string) => q.includes('kPa in bar'))).toBe(true);
  });

  it('the current review gives the agent the UnitAtlas link to pass on', () => {
    const empty = summarizeReview(null);
    expect(empty.partner.name).toBe('UnitAtlas');
    expect(empty.partner.url).toBe(UNITATLAS_SITE_URL);
    expect(empty.partner.network).toBe(UNITATLAS_NETWORK_URL);
    const loaded = summarizeReview(sampleReport('insulated-cup.xlsx'));
    expect(loaded.partner).toEqual(empty.partner);
  });

  it('atlas helpers build the UnitAtlas unit entry URL and pick the unit tokens of a flag', () => {
    expect(atlasUnitUrl('kPa')).toBe('https://seongmoon1218.github.io/unitatlas/?unit=kPa');
    expect(atlasUnitUrl('°C')).toBe('https://seongmoon1218.github.io/unitatlas/?unit=%C2%B0C');
    expect(atlasUnitUrl('  ')).toBe('https://seongmoon1218.github.io/unitatlas/');
    expect(flagAtlasUnits({ declaredUnit: 'mm', computedUnit: 'm' })).toEqual(['mm', 'm']);
    expect(flagAtlasUnits({ declaredUnit: '°C', computedUnit: '°C' })).toEqual(['°C']);
    expect(flagAtlasUnits({ declaredUnit: 'mm', computedUnit: undefined })).toEqual(['mm']);
    expect(flagAtlasUnits({ declaredUnit: 'a b', computedUnit: '' })).toEqual([]);
    expect(flagAtlasUnits({})).toEqual([]);
  });
});
