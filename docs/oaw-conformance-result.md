# OAW Stage 1 conformance result — UnitProof (local run)

> Measured on 2026-12-27 23:44 KST (14:44 UTC) in this workspace, after applying the P0 + P1 patches
> (`public/agent-manifest.json`, `public/links.json`, `oaw/unitproof.hocon` → `public/unitproof.network.json`,
> `public/runtime/`, `public/site-actions.js`, `public/site.js`, `src/components/AgenticAssistant.tsx`,
> `src/lib/agent-bridge.ts`).
>
> **Updated 2026-12-28 00:12 KST:** committed and pushed to `seongmoon1218/unitproof` `main`
> (`492d2d6`, then `542bfda`) and deployed to **https://unitproof.amplify.app** (AWS Amplify Gen 3).
> Devpost entry and payments were not touched. See the live-deployment section at the end for the
> curl results and the open CORS gap on Amplify Gen 3 static export.

## Checker and target

| Item | Value |
| --- | --- |
| Checker | `conformance/check_site.mjs` from `cognizant-ai-labs/agentic-web` main (tarball unpacked at `work/oaw-check/repo/`), `check_version 1.0.0`, spec *MVP Profile 0.3 (18 Nov 2026)* |
| Target | `http://127.0.0.1:4173/` — the static export `out/` served by `node scripts/serve-out.mjs` (sends `Access-Control-Allow-Origin: *` on `*.json`, mirroring `amplify.yml customHeaders`) |
| Command | `node conformance/check_site.mjs http://127.0.0.1:4173/ --files-only` |
| Report files | `work/oaw-check/unitproof-patched-files-report.txt` (text), `work/oaw-check/unitproof-patched-files-report.json` (JSON) |

## File check — 22 checks: 21 PASS, 1 WARN, 0 FAIL

Files read by the checker (all 200): `/agent-manifest.json`, `/links.json`, `/unitproof.network.json`.

| Code | Check | Status | Message (abridged) |
| --- | --- | --- | --- |
| S1 | `site.url` | **PASS** | Found http://127.0.0.1:4173/agent-manifest.json. |
| S2 | `site.https` | **WARN** (local only) | Uses http on this computer, which is fine for testing. The published site must use https. |
| M1 | `manifest.read` | **PASS** | agent-manifest.json is a JSON object. |
| M2 | `manifest.cors` | **PASS** | agent-manifest.json sends Access-Control-Allow-Origin "\*". |
| M3 | `manifest.networks` | **PASS** | Lists unitproof (front_man unitproof_assistant, hocon ./unitproof.network.json). |
| M4 | `manifest.router` | **PASS** | Default router: https://api.otari.ai/api/v1. (INFO: asks the visitor for their own key before calling it.) |
| M5 | `manifest.peer_policy` | **PASS** | The manifest lists no partner origin… |
| L1 | `links.read` | **PASS** | links.json is public JSON. |
| N1 | `network.read` | **PASS** | http://127.0.0.1:4173/unitproof.network.json (200). |
| N2 | `network.cors` | **PASS** | The network file sends Access-Control-Allow-Origin "\*". |
| N3 | `network.parse` | **PASS** | Parses as an object. |
| N4 | `network.data_only` | **PASS** | No unresolved substitution or local file path. |
| N5 | `network.agents` | **PASS** | 2 agents: unitproof_assistant, flag_explainer. 6 tools: website_current_review, website_load_sample, website_run_review, website_list_flags, website_get_flag_detail, website_explain_flag. |
| N6 | `network.front_agent` | **PASS** | front_man "unitproof_assistant" is an agent in the network. |
| N7 | `network.model` | **PASS** | Agents with instructions: unitproof_assistant, flag_explainer. |
| N8 | `network.references` | **PASS** | Every tool is found: 1 agent call, 0 coded tools, 0 toolbox tools, 0 partner networks, 0 named links, 0 MCP servers, 8 site actions by name. |
| N9 | `network.peers` | **PASS** | No partner networks. |
| N10 | `network.grounded` | **PASS** | site actions named by agents: website_current_review … website_explain_flag; actions.agentTools: current_review, load_sample, run_review, list_flags, get_flag_detail, explain_flag. |
| N11 | `network.private_context` | **PASS** | No agent passes private context to another (deny by default). |
| N12 | `network.coded_tools` | **PASS** | No coded tools. |
| F1 | `files.secrets` | **PASS** | No API key found in the 3 files read. |
| R1 | `runtime.reference` | **PASS** | The reference runtime loads it and starts at the front agent. |

Final line printed by the checker with `--files-only`:

```
Result: FAIL. The files meet the Stage 1 criteria, but the page check didn't run (--files-only),
so this doesn't say whether the page runs the network (§3, §6). Run the check without --files-only.
```

That `FAIL` word is the checker's own `--files-only` wording (it never reports PASS without the page check);
the 22 individual checks are 21 PASS + 1 local-http WARN. S2 turns PASS once the site is served over https.

## Other local validations

| Check | Command | Result |
| --- | --- | --- |
| Network build self-check | `node work/oaw-check/repo/skills/agentify-website/scripts/build_network.mjs oaw/unitproof.hocon --manifest public/agent-manifest.json --runtime public/runtime --out public/unitproof.network.json --check` | **OK: these files are up to date** (exit 0; 6 generated files; 0 errors / 0 warnings) — output in `work/oaw-check/unitproof-build-check.txt` |
| Unit tests | `npm run test` (vitest) | **115 / 115 passed** in 5 files — 99 existing tests unchanged + 16 new in `tests/oaw.test.ts` (bridge pure logic, stateful actions, `public/site-actions.js` through the real runtime `ActionRegistry`) |
| Type check | `npm run typecheck` | clean (exit 0) |
| Static export | `npm run build` | `out/` regenerated: `agent-manifest.json`, `unitproof.network.json`, `links.json`, `agent-mcp.json`, `site.js`, `site-actions.js`, `runtime/` (incl. `generated/agent-runner.bundle.js`, 1.57 MB), `bridge/`, `.well-known/{nsdeploy.json, nsdeploy-agent.json}`, `samples/`, `review/`, `reviews/`, `share/`, `index.html` |
| Page copy | — | Hero/privacy/footer reworded so the page no longer claims nothing leaves the browser: parsing and the U1–U8 checks stay in the tab; the optional assistant sends the visitor's messages and the review summary/flags it reads to the LLM provider they choose (BYOK). |

## Supplementary browser smoke run (NOT the official page check)

The official page check cannot start Chrome in this workspace: the checker never disables Chrome's sandbox and this
container has user namespaces disabled (`Chrome did not start: it was ended by SIGTRAP`). So P1–P6 below are
**not yet measured by the checker**. Instead, the same page was driven with Playwright's headless shell
(`--no-sandbox`, test harness only) and a scripted stand-in for the model over `https://api.otari.ai/**`
(script: `work/oaw-check/smoke-page.mjs`, screenshots: `work/oaw-check/shots/`):

- `/site.js` loaded after hydration → runtime booted; `#agent-app.ns-composed-app` mounted; `#ns-key` / `#ns-input` /
  `#ns-send` present; status changed to "Assistant needs your AI provider key…" then "Assistant connected to this page."
- `window.UnitProofBridge` installed; runtime registered 6 actions:
  `current_review:read, load_sample:write, run_review:write, list_flags:read, get_flag_detail:read, explain_flag:read`
  (no irreversible action); panel lists `Actions: current review, load sample, run review, list flags, get flag detail, explain flag.`
- Turn A message → model call with the network's tools → `website_current_review({})` → receipt
  `{"status":"succeeded","result":{"ok":true,"loaded":false,...,"sampleIds":["insulated-cup","beam-check","circuit-power"]…}}`.
- Turn B message → `website_explain_flag`, `website_get_flag_detail`, `website_list_flags` (each refused cleanly with
  `ok:false, reason:"No review is loaded…"`, status still `succeeded`), then `website_load_sample({})` (default
  `insulated-cup`) → `loaded:true, fileName:"insulated-cup.xlsx", score 35, 3 fail / 1 warn / 13 pass, flags U1-C7, U1-C13, U6-C18, U3-C20`,
  `website_run_review({})` → re-ran the cached sample bytes (no second fetch), `website_list_flags({severity:"fail"})` → 3 flags,
  `website_get_flag_detail({id:"U1-C13"})` and `website_explain_flag({id:"U1-C13"})` → `ok:true` with the engine verdict and
  offline explanation.
- `sessionStorage["unitproof.current-report.v1"]` updated; `/review/` then rendered 4 flag rows for the assistant-loaded sample.
- No console errors, no page errors; no horizontal overflow at 1440 px or 390 px.

Expected P1–P6 once the checker runs against the deployed https site (design check, not yet measured):

| Check | Expectation |
| --- | --- |
| P1 `page.runs` | PASS — `/site.js` boots `/runtime/index.js`; `#ns-key`/`#ns-apply` saves the fake Otari key; `#ns-input` message → request with `unitproof_assistant` instructions to `https://api.otari.ai/api/v1` |
| P2 `page.model` | PASS (INFO "without the real model request") unless `CONFORMANCE_OTARI_API_KEY` is set; then one real request to `api.otari.ai` |
| P3 `page.grounded` | PASS — `website_current_review` returns a `succeeded` result (`ok:true`), then `load_sample` etc. |
| P4 `page.asks` | PASS / INFO — no action is `irreversible`, so no confirmation dialog is expected |
| P5 `page.partner` | PASS — `allowed_peers: []`, no partner networks |
| P6 `page.key` | PASS — fake key is sent only to `api.otari.ai` (runtime BYOK); no keys in page scripts/HTML |

## After deploy — run the page check on a PC with real Chrome

One line (from the `agentic-web` checkout, after `git pull` to get the latest checker):

```sh
node conformance/check_site.mjs https://<app>.amplify.app/
```

With a low-limit Otari key so the real model request (P2) is also exercised:

```sh
CONFORMANCE_OTARI_API_KEY=<low-limit-key> node conformance/check_site.mjs https://<app>.amplify.app/
```

Then save the full output, `check_version`, the checker commit SHA and the run time into this file.
Before that run, confirm the deployed headers and files:

```sh
curl -sI https://<app>.amplify.app/agent-manifest.json | grep -i access-control-allow-origin
curl -sI https://<app>.amplify.app/unitproof.network.json | grep -i access-control-allow-origin
curl -sI https://<app>.amplify.app/.well-known/nsdeploy.json | grep -i access-control-allow-origin
curl -s -o /dev/null -w "%{http_code}\n" https://<app>.amplify.app/runtime/index.js
```

## Deployed on AWS Amplify Gen 3 — 2026-12-28 00:05–00:12 KST

- **Live URL: https://unitproof.amplify.app** (Amplify Gen 3 app `unitproof`, account 263029279147,
  region ap-southeast-2, production deployment `34bky41j02` ← first `b6wjj2rn3c`, commit `492d2d6`;
  GitHub `seongmoon1218/unitproof` `main`). Build log: `npm ci` → vitest **115 passed (115)** →
  `next build` (Next.js 16.5.3, static export, 6 pages) → `out/`.
- Console settings used: Framework **Other**, install `npm ci`, build `npm run test && npm run build`,
  output directory `out`; "Add a database and authentication" unchecked (no database, no paid resource).

### Live HTTP checks (curl, 2026-12-28 00:07 KST)

| Path | Status | Access-Control-Allow-Origin |
| --- | --- | --- |
| `/` | 200 (text/html) | — |
| `/agent-manifest.json` | 200 (application/json) | **missing** |
| `/links.json` | 200 | **missing** |
| `/unitproof.network.json` | 200 | **missing** |
| `/agent-mcp.json` | 200 | **missing** |
| `/.well-known/nsdeploy.json` | 200 | **missing** |
| `/samples/insulated-cup.xlsx` | 200 | — |
| `/runtime/index.js` | 200 (text/javascript) | — |
| `/review/` | 200 | — |

Headers present on all: `server: CloudFront`, `strict-transport-security: max-age=47304000`,
`x-content-type-options: nosniff`, `x-amplify-cache`, `cache-control: public, max-age=3, s-maxage=31536000, ...`.

### CORS on Amplify Gen 3 static export — resolved 2026-12-28 10:08 KST

- What did not work: the Gen 3 console does not read `amplify.yml` `customHeaders`; Next.js
  `headers()` in `next.config.mjs` (commit `542bfda`, deployment `34bky41j02`) is dropped by
  `output: 'export'` (Next.js prints `headers will not automatically work with output: export`);
  adding `amplify.jsonc` alone (commit `fa70ac1`, deployment `kw186c1bv2`, Succeeded 12s) still
  produced no header. In this account there is no CloudFront distribution to attach a Response
  Headers Policy to (`aws cloudfront list-distributions` → empty) and no classic Amplify Hosting
  app (`aws amplify list-apps` → `{"apps": []}`).
- **Fix — Amplify Gen 3 deployment manifest** (commit `4a39fe0`, deployment **`o3gtbmyjqn`**,
  production, Succeeded 13s, 2026-12-28 10:07 KST): `scripts/amplify-bundle.mjs` wraps the static
  export into `.amplify/` — `out/` is copied to `.amplify/static/`, and
  `.amplify/deployment-manifest.json` declares `version: 1`, `compute: {}` (no SSR compute),
  `staticAssets: "static"` and two routes:
  1. `{ source: "^/.*\\.json$", target: { kind: "headers" }, headers: { "Access-Control-Allow-Origin": "*" } }`
     — a `headers` route only adds response headers and evaluation continues;
  2. `{ source: "^/.*$", target: { kind: "static" } }`.
  `amplify.jsonc` sets `deploy.build = "npm run test && npm run build && node
  scripts/amplify-bundle.mjs"` and `output_directory = ".amplify"`. The manifest was validated
  with `@aws-amplifygen3/deployment-manifest` `validateHostingManifest` + fancy-regex check and
  served locally with its hosting emulator (JSON → `Access-Control-Allow-Origin: *`, `/` and
  `/review/` → 200 HTML, `/runtime/index.js` → 200, `/samples/insulated-cup.xlsx` → 200) before
  pushing. Cost: same Amplify app, static edge hosting only — no database, no compute, no paid
  resource.
- **Live verification after `o3gtbmyjqn`** (curl, 2026-12-28 10:08–10:11 KST):

| Path | Status | Access-Control-Allow-Origin |
| --- | --- | --- |
| `/agent-manifest.json` | 200 application/json | `*` |
| `/unitproof.network.json` | 200 application/json | `*` |
| `/links.json` | 200 application/json | `*` |
| `/agent-mcp.json` | 200 application/json | `*` |
| `/.well-known/nsdeploy.json` | 200 application/json | `*` |
| `/.well-known/nsdeploy-agent.json` | 200 application/json | `*` |
| `/bridge/agent-manifest.json` | 200 application/json | `*` |
| `/`, `/review/`, `/reviews/`, `/share/` | 200 text/html | — |
| `/runtime/index.js`, `/site.js`, `/site-actions.js` | 200 text/javascript | — |
| `/samples/insulated-cup.xlsx` | 200 (xlsx MIME) | — |

  Manifest-hosted responses carry `cache-control: no-cache` (platform default for this deployment
  type) instead of the earlier `s-maxage=31536000` value; content types are unchanged.
- **OAW file check on the live URL** (`node conformance/check_site.mjs https://unitproof.amplify.app/
  --files-only`, 2026-12-28 10:08 KST): **22/22 PASS**, including **M2 `manifest.cors`**
  (`agent-manifest.json sends Access-Control-Allow-Origin "*"`) and **N2 `network.cors`**
  (`The network file sends Access-Control-Allow-Origin "*"`). The script's final `Result: FAIL …
  the page check didn't run (--files-only)` line is only the `--files-only` marker; the page check
  (P1–P6) still needs a Chrome with a working sandbox.
- AWS billing after the change (`settings.aws.com/billing`, 2026-12-28 10:14 KST): **미수 금액
  $0.00**, 무료 플랜, 남은 크레딧 $120.00, 남은 일수 183일 (Jun 27, 2027) — no charge.
- Browser smoke on the live URL (Playwright headless Chromium, 1440×1000, 2026-12-28 00:11 KST): landing
  h1 "Catch unit errors before the reviewer does."; clicking the first sample (insulated-cup) goes to
  `/review/` and shows **35 / 100 · 17 cells · 3 FAIL · 1 WARN · 13 PASS**, flags U1-C7, U1-C13,
  U6-C18, U3-C20; 0 console/page errors. Screenshots: `downloads/aws-unitproof-live.png`,
  `downloads/aws-unitproof-live-review.png`.

## Partner network UnitAtlas — linked 2026-12-28 11:00 KST

Second, independent agentic origin: **UnitAtlas** — https://seongmoon1218.github.io/unitatlas/
(repo `seongmoon1218/unitatlas`, GitHub Pages project site, `Access-Control-Allow-Origin: *` on
every response). It is a deterministic SI unit, dimension, prefix and conversion reference with
its own `unitatlas` network (`unitatlas_assistant` + `conversion_explainer`, five read-only site
actions). Its conformance record: `projects/unitatlas/docs/oaw-conformance-result.md`.

- **Commit `e4e9520`** (pushed to `seongmoon1218/unitproof` `main`) — Amplify Gen 3 production
  deployment **`42ohb5c1zh`**, **Succeeded** (14 s, Active). `npm test` 120/120, `npm run
  typecheck` clean, `npm run build` OK, `build_network.mjs --check` **OK (0 errors, 0 warnings)**.
- **What changed**
  - `public/agent-manifest.json`: `allowed_peers: ["https://seongmoon1218.github.io"]` (the exact
    origin of UnitAtlas), `peer_policy.mode: "closed"`, note "…only after the visitor agrees on a
    consent card", and a sample query about `1 kPa in bar`.
  - `public/links.json`: `networks.unitproof.unitatlas` → `https://seongmoon1218.github.io/unitatlas/unitatlas`.
  - `oaw/unitproof.hocon` → `public/unitproof.network.json`: `link_labels` (**UnitAtlas** for the
    exact network URL), template `partner_rules` (link from `website_current_review`), the
    partner URL in `unitproof_assistant.tools`, and a "How to work" line naming the tool
    `unitatlas_unitatlas`.
  - `src/lib/agent-bridge.ts`: `summarizeReview` now returns `partner` (name, url, network, what)
    so the agent can give the UnitAtlas link.
  - `src/lib/atlas.ts` (new) + `FlagDetail.tsx` + `globals.css`: the **UnitAtlas Reference** block
    in the flag detail card (`?unit=<symbol>` links, e.g. `?unit=kPa`).
  - `AgenticAssistant.tsx` + `public/site.js`: the Ask UnitProof copy mentions the partner and the
    consent card.
  - `tests/oaw.test.ts`: 5 new partner tests (total 120).
- **Live file check after deploy** (`check_site.mjs https://unitproof.amplify.app/ --files-only`,
  11:01 KST): **22 / 22 PASS, 0 WARN, 0 FAIL** — M5 `allowed_peers lists 1 partner origin`,
  N8 `1 partner network, 0 named links, 0 MCP servers, 8 site actions`, N9 `Partners:
  https://seongmoon1218.github.io/unitatlas/unitatlas`; M2/N2 CORS `*`.
  Report: `work/oaw-check/unitproof-live-files-partner.txt`.
- **`check_partner.mjs` (live, exit 0)**
  - `https://unitproof.amplify.app/unitproof --origin https://seongmoon1218.github.io` → OK;
    lists the UnitAtlas partner and `links.json: unitatlas → https://seongmoon1218.github.io/unitatlas/unitatlas`.
  - `https://seongmoon1218.github.io/unitatlas/unitatlas --origin https://unitproof.amplify.app`
    → OK; UnitAtlas's bridge shares its 5 reads (`callerOrigins: ["*"]`, public reference facts).
  - `https://seongmoon1218.github.io/unitatlas/unitatlas` (callers view) → OK.
- **Live browser check** (Playwright headless shell, 1440×1000, 11:05 KST; read-only):
  `#agent-app.ns-composed-app` mounted, `6 website actions connected`, agents panel lists
  `UnitAtlas — partner network — seongmoon1218.github.io/unitatlas/unitatlas`, cross-origin fetch
  of the UnitAtlas manifest (200) and network (200, `unitatlas_assistant`) from the UnitProof
  page, 0 console errors, 0 page errors, 0 failed requests. On `/review/` (insulated-cup) the
  flag detail card shows **UNITATLAS REFERENCE** with `K definition ↗` →
  `https://seongmoon1218.github.io/unitatlas/?unit=K` (live 200) and `Open UnitAtlas ↗`.
  Screenshot: `downloads/unitproof-with-unitatlas.png`; report:
  `work/oaw-check/live-verify-partner-2026-12-28.json`.
- **Not re-run here**: the official page check P1–P6 (Chrome sandbox unavailable in this
  container). With a partner in the network, the scripted model's turn C now calls
  `unitatlas_unitatlas`; the runtime shows the consent card before any contact. Re-run both sites
  on a machine with real Chrome: `node conformance/check_site.mjs https://unitproof.amplify.app/`
  and `node conformance/check_site.mjs https://seongmoon1218.github.io/unitatlas/`.
