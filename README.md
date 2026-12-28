# UnitProof

**Catch unit errors before the reviewer does.**

UnitProof is a deterministic unit & dimension checker for engineering calculation sheets (`.xlsx`).
It reads the workbook entirely inside your browser, propagates the physical unit through every
formula and flags unit mismatches, hidden conversion constants, missing units and non-physical
values — with cell coordinates, causes and concrete fix suggestions. The optional AI assistant
explains the verdicts; **the LLM never does the math**.

- 🔒 **Your sheet never leaves your browser** — static app, no upload endpoint, no server runtime
- 🧮 **The LLM never does the math** — all checks are deterministic rules U1–U8 (SheetJS + mathjs)
- 🆓 **No account needed** — review the three textbook samples in one click

> Built for **AWS Amplify Your Ideas** (`#workplace-efficiency`) and prepared as an
> **Open Agentic Web** site. First created 2026-12-27; not previously published.

![UnitProof landing page](docs/screenshots/01-landing.png)

![UnitProof review — insulated-cup.xlsx](docs/screenshots/02-review-insulated-cup.png)

---

## The problem

Engineering calculation sheets mix units cell by cell: `mm` next to `m`, `kcal/h` next to `kW`,
`°C` next to `K`. The formula is right, the unit is wrong, and the result is off by 1000× — the
Mars Climate Orbiter lesson repeated on a spreadsheet every week. Reviewers spend hours
re-deriving "why is this number what it is", and **you cannot paste a confidential calculation
sheet into a cloud chatbot** — nor would you trust an LLM to do dimensional analysis.

## What UnitProof does

1. **Drop an `.xlsx`** (or paste a table, or load one of three textbook samples). SheetJS parses it
   locally in the tab.
2. **Unit algebra** — every unit token (`mm`, `m³/h`, `W/(m·K)`, `kPa`, `Ω`, `°C`, `%`, …) is
   parsed into a physical dimension, a scale to SI and a temperature offset.
3. **Formula AST walk (mathjs)** — value + unit are propagated through `+ − × ÷ ^` and functions;
   the computed unit is compared with the unit declared on the cell.
4. **Rules U1–U8** produce PASS / WARN / FAIL flags with cell coordinates, the cause and a
   deterministic fix (e.g. `=C9*C12*C7/(C8/1000)`).
5. **Report** — scorecard, flag list, per-cell detail, JSON / Markdown download, a share link whose
   payload travels in the URL fragment (`#r=…`, never sent to a server), and an optional BYOK
   assistant that explains verdicts with your own model key.

### Rule catalogue

| Rule | Severity | Catches |
|---|---|---|
| **U1** Unit / dimension mismatch | FAIL | `m + s`, `kN + N`, `Ω + mΩ`, `°C − K`, or a formula whose unit is ×1000 off its declared unit (e.g. thickness in `mm` used as `m`) |
| **U2** Column unit inconsistency | WARN | `0.9 m` inside a column declared `(mm)` |
| **U3** Missing unit | WARN | `8.5` with an empty Unit cell (dimensionless items like "Safety factor" are exempt) |
| **U4** Hidden conversion constant | WARN | `×100`, `÷1000`, `×1e6`, `3600`, `9.81` in a formula without a documented conversion note |
| **U5** Magic number | WARN | literal that is not structural, not a documented conversion and matches no input value (`×1.25`) |
| **U6** Non-physical value | FAIL | `−300 °C`, negative mass/length/flow, resistance ≤ 0, efficiency `128 %` |
| **U7** Broken reference / empty cell | FAIL | formula referencing an empty cell (blank propagation), text cell, `÷0`, unparsable formula |
| **U8** Safety factor below requirement | WARN | cell computing SF 1.11 while Notes say "SF ≥ 1.5 required" |

Documented conversions are honoured: `=C8/1000` with the note `Unit conversion: mm → m (÷1000)`
passes U1/U4 — and the engine recognises the exact input to convert when a formula is off.

### Three public textbook samples (one click each)

| Sample | Topic | Planted issues the engine catches |
|---|---|---|
| `public/samples/insulated-cup.xlsx` | Heat transfer — insulated cup wall, `Q = k·A·ΔT/t` | `C7` °C − K offset (U1), `C13` mm used as m → ×1,000 (U1), `C18` −300 °C (U6), `C20` missing unit (U3) — 3 FAIL · 1 WARN · 13 PASS, score 35 |
| `public/samples/beam-check.xlsx` | Mechanics — cantilever beam, `σ = M·c/I`, `I = b·h³/12` | `C25` 15 kN + 2500 N (U1), `C16` SF 1.114 < 1.5 (U8), `C23` magic 1.25 (U5), `B32` 0.9 m in a mm column (U2) — 1 FAIL · 3 WARN · 25 PASS, score 65 |
| `public/samples/circuit-power.xlsx` | DC circuits — Ohm's law, power, efficiency | `C8` Ω + mΩ (U1), `C16` 128 % efficiency (U6), `C23` reference to empty C22 (U7), `C15` hidden ×100 (U4), `C21` magic 1.1 (U5), `C24` missing unit (U3) — 3 FAIL · 3 WARN · 13 PASS, score 25 |

**14 planted issues (7 FAIL + 7 WARN) across 65 checked cells; 51 PASS — all 8 rules exercised.**
Every sample also contains passing rows with documented conversions (mm→m, kN·m→N·mm, GPa→Pa,
Wh→kWh) to show the engine does not cry wolf.

## Quick start (local)

Requirements: **Node.js ≥ 22.12** (tested with 22.12.0), npm. Python 3 + openpyxl only if you want
to regenerate the samples.

```bash
npm ci
npm test                 # 120 tests (units, rules U1–U8, samples, report, BYOK mock, OAW)
npm run build            # Next.js 16 static export → ./out
npm start                # serves ./out at http://localhost:4173/
# or: npm run dev        # dev server at http://localhost:3000/
```

Try it: open the site → click **Review sample →** on any of the three samples (no login), or drop
your own `.xlsx` following the sheet convention below.

```bash
npm run samples          # regenerate public/samples/*.xlsx (openpyxl)
npm run architecture     # regenerate docs/architecture.png (matplotlib)
npm run capture          # headless-Chromium E2E walk + screenshots (needs playwright chromium)
```

### Sheet convention

Main table header row: `Parameter | Symbol | Value | Unit | Notes` (also accepted: item / quantity /
description; value / input / result; unit / units; note / comment / remark). A unit may also be
declared in the row label (`Thickness (mm)`), a column header (`Value (mm)`), or a table whose
column headers carry units (`Distance from wall (mm)`), with inline values like `0.9 m`.
Formulas use Excel syntax (`=C9*C12*C7/C8`, `=PI()*C11*C10`, `=SUM(C5:C9)`, …).

## How it works

![Architecture](docs/architecture.png)

See **[docs/architecture.md](docs/architecture.md)** for the full design (unit model, AST
propagation, rule semantics, privacy boundaries, amplify roadmap, OAW layer and the UnitAtlas partner).

- `src/engine/units.ts` — unit token parser + dimension algebra (`dim`, `scale`, `offset`)
- `src/engine/xlsx-parse.ts` — SheetJS → cells, formulas, labels, unit declarations
- `src/engine/formula.ts` — mathjs AST walk: numeric value + unit propagation, U1/U7 issues
- `src/engine/checks.ts` — rules U1–U8, per-cell status, deterministic fix suggestions
- `src/engine/report.ts` — summary score, JSON / Markdown serialisation
- `src/lib/ai.ts` — BYOK adapter interface, offline explainer, guardrailed prompts
- `src/lib/share-codec.ts` — lz-string URL-fragment share payload
- `src/app/` — `/` landing + uploader, `/review` report, `/reviews` saved reviews, `/share` read-only snapshot

### Privacy

- The `.xlsx` bytes are parsed in the tab with SheetJS; the engine (`src/engine`) contains **no
  network code** and there is no upload endpoint (the whole app is static files).
- Share links embed the compressed report in the URL fragment `#r=…` — browsers never send
  fragments to servers.
- Saved reviews stay in `localStorage` in this static build (Amplify Gen 3 roadmap: PostgreSQL 17
  + row-level security, `migrations/0001_init.sql`).
- BYOK keys live in the tab's React state only; requests go directly from the browser to the
  visitor's own OpenAI-compatible endpoint. Prompts contain only the deterministic engine
  verdict — the model is instructed never to compute.

### Tests

```
✓ tests/units.test.ts    (45)   unit parsing, algebra, extraction
✓ tests/checks.test.ts   (30)   each rule U1–U8, documented conversions, multi-sheet, paste
✓ tests/samples.test.ts  (13)   exact planted errors per sample, scorecards, determinism
✓ tests/report.test.ts   (11)   JSON/Markdown, share codec, offline explainer, BYOK mock server
✓ tests/oaw.test.ts      (21)   OAW bridge, site actions through the runtime registry, UnitAtlas partner link
Tests  120 passed (120)
```

## Deploy to AWS Amplify (draft)

The repo ships an Amplify Hosting build spec (`amplify.yml`) for the static export:

```yaml
version: 1
frontend:
  phases:
    preBuild: { commands: [nvm use 22 || true, node --version, npm ci] }
    build:    { commands: [npm run test, npm run build] }
  artifacts: { baseDirectory: out, files: ['**/*'] }
  customHeaders:            # CORS for agentic-web JSON files
    - pattern: '**/*.json'
      headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }]
```

1. Connect this repository in **AWS Amplify Hosting** (Basic plan, **$0/month** — static files
   only, no SSR compute) and let it use `amplify.yml`.
2. The live URL is `https://<app>.amplify.app/` — no login is needed to review samples.

**Live deployment: AWS Amplify Gen 3, static, $0 — https://unitproof.amplify.app/**

The repository root carries `amplify.jsonc` (`output_directory: .amplify`, build
`npm run test && npm run build && node scripts/amplify-bundle.mjs`). Next.js `output: 'export'`
drops `next.config.mjs` `headers()` and Amplify Gen 3 ignores `amplify.yml` `customHeaders`;
Gen 3 applies response headers only from the deployment manifest. `scripts/amplify-bundle.mjs`
copies the static export `out/` to `.amplify/static/` and writes a static-only
`.amplify/deployment-manifest.json` (`compute: {}`) whose `headers` route adds
`Access-Control-Allow-Origin: *` to `*.json`, so other agents can read `agent-manifest.json`,
`unitproof.network.json`, `links.json`, `agent-mcp.json` and `.well-known/*.json` cross-origin.
See `docs/oaw-conformance-result.md` for the live curl and OAW check results.

3. Optional full-stack path (Amplify Gen 3: Hosting + PostgreSQL 17 + Better Auth + Data API):
   `aws login` → `aws agent-toolkit add-skill --skill-name aws-amplify` →
   `aws amplifygen3 local init --type fullstack` → apply `migrations/0001_init.sql` →
   `aws amplifygen3 deploy --env production`. See `docs/agent-toolkit-proof.txt` for the evidence
   file to complete after sign-in.

> Running cost on Amplify Basic: **$0/month** — the app is static (CDN) and all computation runs
> in the visitor's browser; the optional LLM uses the visitor's own key (BYOK).

## Open Agentic Web

The site is an Open Agentic Web (MVP Profile 0.3) site with the reference runtime
(`public/runtime/`, Apache-2.0, unmodified):

- `public/agent-manifest.json` — network `unitproof` (front man `unitproof_assistant`, hocon
  `./unitproof.network.json`), BYOK router `https://api.otari.ai/api/v1`, six read-only or
  reversible site actions (`website_current_review`, `website_load_sample`, `website_run_review`,
  `website_list_flags`, `website_get_flag_detail`, `website_explain_flag`), no `sly_data`.
- `oaw/unitproof.hocon` → `public/unitproof.network.json` (built with `build_network.mjs`):
  two agents — `unitproof_assistant` and `flag_explainer` — plus the partner network below.
- `public/site-actions.js` (registers the six actions) + `src/lib/agent-bridge.ts`
  (`window.UnitProofBridge`, the same engine as the page UI) + `public/site.js` (boots the
  runtime in the **Ask UnitProof** section).
- **Partner site UnitAtlas** — a separate static origin,
  **https://seongmoon1218.github.io/unitatlas/** (repo `seongmoon1218/unitatlas`): a
  deterministic SI unit, dimension, prefix and conversion reference. UnitProof links it in three
  places: `allowed_peers: ["https://seongmoon1218.github.io"]` with the closed peer policy,
  `links.json` → `unitatlas`, and the network's `tools`, `link_labels` and `partner_rules`. The
  assistant asks UnitAtlas (tool `unitatlas_unitatlas`) when a unit's definition, SI prefix or
  conversion factor is in question; the runtime shows a consent card before any contact, and
  the visitor's own key runs the partner's network. UnitAtlas shares its five read-only actions
  through its action bridge (`bridge/bridge-actions.js`, `callerOrigins: ["*"]` — public
  reference facts only). The flag detail card also carries a **UnitAtlas Reference** block that
  opens the UnitAtlas entry for the flag's unit (`?unit=kPa`).
- `docs/oaw-conformance-result.md` — file-check record (22/22 PASS on the live URL, including
  M5 `manifest.peer_policy` and N9 `network.peers`), the page-check PASS record, and the
  partner-link verification.

## Project structure

```
unitproof/
├─ src/engine/            deterministic engine (units, xlsx-parse, formula, checks, report, parse-table)
├─ src/lib/               ai (BYOK adapter + offline explainer), agent-bridge, atlas (UnitAtlas link), share-codec, store
├─ src/components/        UploadDropzone, SummaryCards, FlagTable, FlagDetail, AssistantPanel, …
├─ src/app/               /, /review, /reviews, /share (Next.js App Router, static export)
├─ public/samples/        insulated-cup.xlsx, beam-check.xlsx, circuit-power.xlsx
├─ public/agent-manifest.json, links.json, unitproof.network.json, site.js, site-actions.js
├─ public/runtime/, bridge/, .well-known/   OAW runtime, action bridge, discovery files
├─ oaw/unitproof.hocon    OAW network source (build with build_network.mjs)
├─ tests/                 vitest suite (120 tests)
├─ scripts/               generate-samples.py, make_architecture.py, serve-out.mjs, capture-screenshots.mjs,
│                         amplify-bundle.mjs (static export + deployment manifest → .amplify/)
├─ docs/                  architecture.md (+png), screenshots/, agent-toolkit-proof.txt
├─ migrations/0001_init.sql                   Amplify Gen 3 Postgres + RLS draft
├─ amplify.jsonc          Amplify Gen 3 app config (static export + deployment manifest bundle)
├─ amplify.yml            classic Amplify Hosting build spec (static out/)
├─ next.config.mjs        output: 'export', trailingSlash
└─ LICENSE                MIT
```

## Limitations

- Sheet parsing is convention-based (see "Sheet convention"); arbitrary layouts are not guaranteed.
- Supported formulas: `+ − × ÷ ^`, comparisons, `PI, SQRT, ABS, ROUND, SUM, AVERAGE, MIN, MAX,
  POWER, IF` and basic math functions; single-sheet references only; no named ranges.
- The assistant needs the visitor's own AI provider key (BYOK); nothing is publisher-funded.
- A partner call (UnitAtlas) happens only after the visitor agrees on the consent card, runs in
  the visitor's browser on their key, and costs more than the card's token estimate; the
  visitor can decline and the chat then says so. UnitAtlas shares no write, so its answers are
  read-only reference facts.
- Auth/DB sync (saved reviews in Postgres) is still a roadmap item; saved reviews stay in
  `localStorage` in this static build.

## License

MIT — see [LICENSE](LICENSE).
