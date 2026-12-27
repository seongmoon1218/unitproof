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

### CORS gap on Amplify Gen 3 static export (open)

- The Gen 3 console does **not** read `amplify.yml` `customHeaders`, so the CORS rules written there
  are not applied.
- `next.config.mjs` now also declares `headers()` for the same JSON/xlsx paths (commit `542bfda`,
  auto-deployed as `34bky41j02`). The AWS Gen 3 skill (`aws-amplify` v3, `references/core-routes.md`)
  says Next.js `headers()` are applied at the edge, but on this app (console Framework "Other",
  static export, no adapter) the header still does not appear. Next.js itself warns that `headers()`
  is not applied with `output: 'export'`. Gen 3 only applies `next.config` headers via the
  `@aws-amplifygen3/adapter-nextjs` build (`.amplify/` + `deployment-manifest.json`), which is an
  SSR compute path and was deliberately not used (free plan / no WEB_COMPUTE).
- Effect on the file check: M2 `manifest.cors` and N2 `network.cors` cannot PASS on this host until
  CORS is supplied at the CDN layer (e.g. a CloudFront Response Headers Policy) or the site is served
  by classic Amplify Hosting that honours `amplify.yml` `customHeaders`. Next step requires AWS
  console/CloudShell access (the browser session ran out of usage credits mid-investigation).
- Browser smoke on the live URL (Playwright headless Chromium, 1440×1000, 2026-12-28 00:11 KST): landing
  h1 "Catch unit errors before the reviewer does."; clicking the first sample (insulated-cup) goes to
  `/review/` and shows **35 / 100 · 17 cells · 3 FAIL · 1 WARN · 13 PASS**, flags U1-C7, U1-C13,
  U6-C18, U3-C20; 0 console/page errors. Screenshots: `downloads/aws-unitproof-live.png`,
  `downloads/aws-unitproof-live-review.png`.
