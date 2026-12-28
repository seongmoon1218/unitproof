#!/usr/bin/env node
// Assemble the Amplify Gen 3 deployment bundle (`.amplify/`) for the Next.js
// static export in `out/`.
//
// Why this exists:
// - The site is a Next.js static export (`output: 'export'`), so Next.js itself
//   drops `headers()` in next.config.mjs ("headers will not automatically work
//   with output: export"). Amplify Gen 3 does not read `amplify.yml`
//   `customHeaders` either.
// - Amplify Gen 3 hosting applies response headers from the deployment manifest
//   (`.amplify/deployment-manifest.json`, a route with `target.kind: "headers"`),
//   which only framework adapters normally emit.
// - This script writes a static-only manifest for the same `out/` export:
//   no compute, no server runtime, static edge hosting only.
//
// The rules mirror next.config.mjs `headers()`: the public agentic-web JSON
// files (agent-manifest.json, unitproof.network.json, agent-mcp.json,
// links.json, bridge/agent-manifest.json, .well-known/*.json) are readable
// cross-origin with `Access-Control-Allow-Origin: *`.
import { cp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'out');
const bundleDir = path.join(root, '.amplify');
const staticDir = path.join(bundleDir, 'static');

const manifest = {
  version: 1,
  routes: [
    {
      // Agentic-web JSON files: readable cross-origin by other agents (OAW M2 / N2).
      // A `headers` route only adds headers; the response comes from the routes below.
      source: '^/.*\\.json$',
      target: { kind: 'headers' },
      headers: {
        'Access-Control-Allow-Origin': '*',
      },
    },
    {
      // Everything else is the static export, served as-is (directory index.html
      // resolution: `/` -> index.html, `/review/` -> review/index.html).
      source: '^/.*$',
      target: { kind: 'static' },
    },
  ],
  compute: {},
  staticAssets: 'static',
};

const outStat = await stat(path.join(outDir, 'index.html')).catch(() => null);
if (!outStat) {
  console.error('amplify-bundle: out/index.html not found — run `next build` first.');
  process.exit(1);
}

await rm(bundleDir, { recursive: true, force: true });
await mkdir(bundleDir, { recursive: true });
await cp(outDir, staticDir, { recursive: true });
await writeFile(
  path.join(bundleDir, 'deployment-manifest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
);

console.log('amplify-bundle: wrote .amplify/deployment-manifest.json and .amplify/static/');
