# UnitProof — Architecture

> **One line:** UnitProof reads an engineering calculation sheet (`.xlsx`) entirely inside the
> browser, propagates the physical unit through every formula and flags unit mismatches,
> hidden conversion constants and non-physical values deterministically. The LLM only
> explains the verdicts; it never does the math.

![UnitProof architecture](architecture.png)

## 1. Design principles (enforced in code)

| Principle | How it is enforced |
|---|---|
| **Your sheet never leaves your browser** | The app is a static export (`output: 'export'`, hosted on Amplify Hosting). `src/engine/*` has no network code. SheetJS parses the `.xlsx` bytes in the tab; results live in memory/sessionStorage. Share links carry the report in the URL fragment (`#r=`), which browsers never send to a server. |
| **The LLM never does the math** | All numbers, unit propagation, verdicts and fix suggestions are produced by `src/engine` (rules U1–U8). The optional BYOK assistant sends only the engine verdict JSON with a system prompt that forbids arithmetic (`src/lib/ai.ts`). With no key, a deterministic offline explainer is used. |
| **Deterministic first** | `reviewWorkbook(bytes, fileName)` is a pure function: same bytes → same report (tested). No model call is on the critical path. |
| **No account needed to review** | `/` and `/review` work without sign-in. Saved reviews are browser-local in this build; the Amplify Gen 3 Postgres + RLS schema is drafted in `migrations/0001_init.sql`. |

## 2. Pipeline

```
.xlsx bytes
  │  SheetJS (xlsx) — read, sheetStubs:true
  ▼
src/engine/xlsx-parse.ts ── cells, formulas, labels, unit column / column-header units
  │
  ▼
src/engine/units.ts ──────── unit tokens → { dim (L,M,T,I,Θ), scale→SI, offset→K, isPercent }
  │
  ▼
src/engine/formula.ts ────── mathjs AST walk: numeric value + unit propagation, issue detection (U1, U7)
  │                          documented conversion constants handled here
  ▼
src/engine/checks.ts ─────── rules U2–U8 (U1/U7 come from evaluation), flags, per-cell PASS/WARN/FAIL
  │
  ▼
src/engine/report.ts ─────── SummaryCounts (score, grade), JSON, Markdown, compact share payload
  │
  ▼
UI (src/app/*, src/components/*) — /, /review, /reviews, /share
```

### 2.1 Unit model (`src/engine/units.ts`)

A `Unit` is `{ symbol, dim, scale, offset, isPercent? }`:

- `dim = { L, M, T, I, Th }` — physical dimension over length, mass, time, current, temperature.
- `scale` — multiplicative factor to SI base units (`mm` → 1e-3, `kN` → 1e3, `m³/h` → 1/3600, `Ω` → 1).
- `offset` — additive kelvin offset for **absolute** temperatures (`°C` → 273.15, `K` → 0).
  Compound units drop the offset (temperature-interval semantics, e.g. `W/(m*K)`).
- `isPercent` — ratio units (`%`, `ppm`).

Supported syntax: ASCII carets (`m^3/h`), Unicode superscripts (`m³/h`, `s⁻¹`), middle dots
(`W/(m·K)`), engineering shorthands (`W/mK`, `W/(m²·K)`), SI prefixes, and ~120 atomic units
(including `°C/°F/K`, `Ω/kΩ/mΩ`, `Wh/kWh`, `Ah/mAh`, `bar/psi/atm`, `in/ft/lb`).

From labels/headers: `extractUnitFromText()` reads `Flow (m³/h)`, `Pressure [kPa]`,
`Length, mm` and exact unit cells. `parseInlineQuantity()` reads values like `0.9 m` or
`15 kN` written inside a cell.

### 2.2 Formula evaluation (`src/engine/formula.ts`)

For each formula cell the engine parses the expression with **mathjs** and walks the AST once,
carrying both:

- **numeric value** — what Excel would compute with the entered numbers; and
- **unit expression** — `dim` + `scale` + `offset`, derived from the declared unit of every
  referenced cell.

Operators:

| Operator | Unit rule |
|---|---|
| `+`, `−` | Operands must share dimension, scale **and** temperature offset. Same-unit `°C − °C` yields a temperature difference (`K`, offset 0). Violations raise **U1** (`operand-dim` / `operand-scale` / `operand-offset`). |
| `×`, `÷` | Dimensions add/subtract, scales multiply/divide. Division by zero raises **U7**. |
| `^`, `POWER` | Unit raised to a literal exponent (`mm^3` → L³, scale 1e-9). |
| `PI()`, `SQRT`, `ABS`, `ROUND`, `SUM`, `AVERAGE`, `MIN`, `MAX`, `IF`, `EXP/LN/SIN/...` | Supported; range arguments expand `C5:C10`. |

**Result check.** When the formula cell declares a unit, the computed unit is compared with it:

- different dimension → **U1** `result-dim`
- same dimension but different scale → **U1** `result-scale`, e.g. "the formula result is ×1,000
  relative to the declared unit W". The engine then traces which referenced input carries a
  non-SI scale and emits a concrete rewrite, e.g. `=C9*C12*C7/(C8/1000)`.
- temperature offset mismatch → **U1** `result-offset`

**Documented conversion constants.** A literal like `1000`, `1e6`, `3600`, `9.81`, `273.15`, `100`
inside a formula is a unit conversion **only when the row's Notes document it** (e.g.
`kN·m → N·mm conversion (×10⁶)`). Then it scales the unit accordingly and is exempt from U4.
Without a note it stays dimensionless → the result is flagged **U1** `result-scale` (if it
mis-scales the unit) and/or **U4** (hidden conversion constant).

### 2.3 Rule catalogue (U1–U8)

| Rule | Severity | Kind | What it catches | Example from samples |
|---|---|---|---|---|
| **U1** | FAIL | `operand-dim`, `operand-scale`, `operand-offset`, `result-dim`, `result-scale`, `result-offset` | Adding/subtracting incompatible units; formula unit ≠ declared unit | `C5 [°C] − C6 [K]`; `=C9*C12*C7/C8` with `t = 1.5 mm` → ×1,000 off; `kN + N`; `Ω + mΩ` |
| **U2** | WARN | `column-mix` | Cell unit disagrees with its column header unit | `0.9 m` in a column `Distance from wall (mm)` → fix: write `900 mm` |
| **U3** | WARN | `missing-unit`, `missing-result-unit` | Numeric input without unit (dimensionless labels such as "Safety factor" exempt); formula result with a physical unit but no declared unit | `h_air = 8.5` with empty Unit cell |
| **U4** | WARN | `conversion-constant` | Conversion-like literal (`100, 1000, 1e6, 3600, 9.81, 273.15, ...`) without a conversion note | `=C11/C14*100` (%) with note "P_load / P_tot" |
| **U5** | WARN | `magic-number` | Literal that is not structural (`0…12`, `0.5`), not a documented conversion, and matches no input value in the sheet | `=C14*1.25` |
| **U6** | FAIL | `non-physical` | Below absolute zero, negative mass/length/time/pressure/flow, non-positive resistance, efficiency > 100 % or < 0 % | `−300 °C`; `Round-trip efficiency = 128 %` |
| **U7** | FAIL | `empty-ref`, `text-ref`, `propagated-ref`, `div-zero`, `parse-error`, `error-value`, `cycle` | Formula references an empty/text cell, divides by zero, cannot be parsed, or depends on a failed cell | `=C5*C22` where `C22` is blank |
| **U8** | WARN | `safety-factor` | Cell labelled "Safety factor"/"SF" computes below the requirement in Notes (`SF ≥ 1.5`) | SF = 1.114 < 1.5 |

Each flag carries: `rule`, `severity`, `sheet`, `cell`, `label`, `formula`, `valueText`,
`declaredUnit`, `computedUnit`, `message`, `detail`, `fix` (deterministic suggestion),
`relatedCells`. Flag IDs are stable (`U1-C13`).

**Scorecard.** `score = clamp(100 − 20·failCells − 5·warnCells − 1·infoCells, 0, 100)`;
grade = `Needs fixes` (any FAIL) / `Review warnings` / `Ready`. The summary also counts flags by
severity and PASS cells (checked cells with no flags).

## 3. The three public textbook samples

Generated by `scripts/generate-samples.py` (openpyxl) into `public/samples/`. Only public
textbook-level engineering and illustrative numbers are used.

| File | Sheet | Model | Planted issues (caught by the engine) |
|---|---|---|---|
| `insulated-cup.xlsx` | Cup Heat Loss | Steady-state 1D conduction, `Q = k·A·ΔT/t` | `C7` U1 °C − K offset; `C13` U1 ×1,000 (thickness in mm used as m); `C18` U6 −300 °C; `C20` U3 missing unit. Also contains a documented conversion row `C21 =C8/1000` (m) and the corrected formula `C22` that pass. |
| `beam-check.xlsx` | Beam Check | Cantilever, rectangular section, `σ = M·c/I`, `I = b·h³/12`, `δ = P·L³/(3·E·I)` | `C25` U1 kN + N; `C16` U8 SF 1.114 < 1.5; `C23` U5 magic 1.25; `B32` U2 `0.9 m` in a mm column. Documented conversions (`×10⁶`, `×1000`, `×10⁻¹²`, `×10⁹`) pass. |
| `circuit-power.xlsx` | DC Circuit | `V = I·R`, `P = V·I`, efficiency, energy in Wh | `C8` U1 Ω + mΩ; `C16` U6 128 % efficiency; `C23` U7 reference to empty `C22`; `C15` U4 hidden ×100; `C21` U5 magic 1.1; `C24` U3 missing unit. |

Totals: **14 planted issues (7 FAIL + 7 WARN) across 65 checked cells; 51 PASS**
(scores 35 / 65 / 25). `tests/samples.test.ts` asserts the exact flag set per sample.

### Sheet convention

Main table: header row `Parameter | Symbol | Value | Unit | Notes` (also accepted:
item/quantity/description; value/input/result; unit/units; note/comment). Units can also be
declared in the row label (`Thickness (mm)`), the column header (`Value (mm)`), or the column
header of a survey table (`Distance from wall (mm)`), with inline overrides (`0.9 m`).

## 4. Privacy model

- **Workbook**: read via `File.arrayBuffer()` → `XLSX.read` in the tab; never fetched, never
  stored (not in localStorage), never logged.
- **Review state**: kept in memory (`src/lib/store.ts`) with a sessionStorage copy of the report
  JSON so client-side navigation to `/review` survives a reload.
- **Share link**: `/share/#r=<lz-string of compact report>` — only flags + summary + fileName,
  in the URL fragment (`src/lib/share-codec.ts`). Fragments never reach the server.
- **Saved reviews** (`/reviews`): report JSON in `localStorage` (this browser only) in the static
  MVP. Amplify Gen 3 roadmap: Postgres 17 + RLS (`migrations/0001_init.sql`, owner = `auth.uid()`).
- **BYOK key**: React state in the report view only (`ModelSettingsDialog` → `LlmConfig`), not
  written to any storage. Requests go directly from the browser to the visitor's endpoint.
- **CORS** for public JSON files (the OAW files) is applied at the CDN by the Amplify Gen 3
  deployment manifest: `scripts/amplify-bundle.mjs` bundles `out/` into `.amplify/` with a
  `headers` route (`^/.*\.json$` → `Access-Control-Allow-Origin: *`). Static export ignores
  `next.config.mjs` `headers()` and Gen 3 ignores `amplify.yml` `customHeaders`.

## 5. Assistant (BYOK) — `src/lib/ai.ts`

- `ExplainAdapter` interface: `explainFlag(flag)`, `draftComment(report)`, `summarize(report)`.
- `OfflineExplainer`: deterministic text composed from the engine verdict (rule description,
  message, detail, fix, inputs). No network.
- `ByokOpenAiCompatibleAdapter`: `POST {baseUrl}/chat/completions` with
  `Authorization: Bearer <key>`, `model`, `messages`, `temperature: 0.2`.
  `SYSTEM_PROMPT` forbids arithmetic/re-computation and requires quoting the verdict JSON; user
  message contains only the verdict (`verdictOf(flag)` / compact report flags).
- Providers preset: OpenAI, OpenRouter, Google Gemini (OpenAI-compatible), custom endpoint.
- Tested with a local mock HTTP server (`tests/report.test.ts`).

## 6. Build, deployment & Amplify roadmap

- **Build**: `npm run build` → Next.js 16.5.3 (Turbopack) static export to `out/` (2.0 MB,
  scorecard ~5 s compile on 4 vCPU / 4 GB). `npm start` serves `out/` via
  `scripts/serve-out.mjs` (directory index, CORS for `*.json`).
- **AWS Amplify Gen 3 (static, $0 — Free plan)**: `amplify.jsonc` → `npm ci`,
  `npm run test && npm run build && node scripts/amplify-bundle.mjs`, `output_directory: .amplify`.
  The bundle is `out/` under `.amplify/static/` plus a static-only `deployment-manifest.json`
  (`compute: {}`) whose `headers` route adds `Access-Control-Allow-Origin: *` to `*.json`.
  The live URL is https://unitproof.amplify.app/. No SSR compute is consumed.
  (`amplify.yml` is kept for classic Amplify Hosting, which honours `customHeaders`.)
- **Amplify Gen 3 full-stack roadmap** (after `aws login` + Amplify skill install —
  `docs/agent-toolkit-proof.txt`): `aws amplifygen3 local init --type fullstack` →
  Better Auth (email + password) → `migrations/0001_init.sql` (reviews, review_items, RLS
  `owner = auth.uid()`) → Data API client in `src/lib/db.ts` → saved reviews move from
  localStorage to Postgres. Hosting remains the same static export.
- **Keeping it live**: ping the production URL every ~3 days during judging (Jul 16–Feb 12)
  so the Amplify backend never idles out (7-day pause rule).

## 7. Open Agentic Web (OAW)

`public/agent-manifest.json` (+ `public/links.json`) declares the site, the `unitproof` network
(`unitproof_assistant` front agent + `flag_explainer`) and six site tools: four reads
(`website_current_review`, `website_list_flags`, `website_get_flag_detail`,
`website_explain_flag`) and two reversible page-state writes (`website_load_sample`,
`website_run_review`); none is irreversible. BYOK policy, privacy flags (no `sly_data`) and the
closed peer policy with `allowed_peers: ["https://seongmoon1218.github.io"]` are in the same
manifest.

- `oaw/unitproof.hocon` → `public/unitproof.network.json` with the official
  `build_network.mjs` (validated by `--check`).
- `public/runtime/` is the reference runtime from `cognizant-ai-labs/agentic-web`
  (Apache-2.0, unmodified); `public/site.js` boots it in the **Ask UnitProof** section;
  `public/site-actions.js` registers the six actions and calls `window.UnitProofBridge`
  (`src/lib/agent-bridge.ts`), the same engine the page UI uses.
- `public/bridge/action-bridge.html` + `bridge/agent-manifest.json` are written by the build
  (this site shares no reads with callers, so there is no `bridge/bridge-actions.js`).
- **Partner site UnitAtlas** (separate origin: `https://seongmoon1218.github.io/unitatlas/`,
  repo `seongmoon1218/unitatlas`): a deterministic SI unit / dimension / prefix / conversion
  reference. The `unitproof_assistant` lists the partner network URL
  `https://seongmoon1218.github.io/unitatlas/unitatlas` in its `tools`, `link_labels` gives the
  consent-card name **UnitAtlas**, and `partner_rules` tells the agent how to read the answer and
  to give the visitor UnitAtlas's link from `website_current_review` (its `partner` field).
  The runtime shows a consent card before any contact; the partner runs in the visitor's
  browser on the visitor's key with only the actions UnitAtlas's bridge shares with this site.
- `src/lib/atlas.ts` builds the UnitAtlas page links; `FlagDetail.tsx` shows the **UnitAtlas
  Reference** block with the unit's definition link (`?unit=<symbol>`).
- Verified with `conformance/check_site.mjs` (22/22 file checks PASS, see
  `docs/oaw-conformance-result.md`) and `check_partner.mjs` on both networks.

## 8. Testing

- `tests/units.test.ts` — 45 tests: unit parsing (Unicode, shorthands, offsets, prefixes),
  dimension algebra, label/header/inline extraction.
- `tests/checks.test.ts` — 30 tests: each rule U1–U8 positive + negative cases, documented
  conversions, structural constants, multi-sheet aggregation, TSV paste path.
- `tests/samples.test.ts` — 13 tests: exact planted-error sets, scorecards, fix strings,
  determinism, suite totals (14 issues, 65 checks).
- `tests/report.test.ts` — 11 tests: JSON/Markdown, share codec round-trip, offline explainer,
  prompt guardrails, BYOK adapter against a mock OpenAI-compatible server.
- `tests/oaw.test.ts` — 21 tests: bridge summary helpers, stateful actions, `site-actions.js`
  through the real runtime `ActionRegistry`, and the UnitAtlas partner link (manifest
  `allowed_peers`, `links.json`, `link_labels`/`partner_rules`, atlas URL helpers).
- **120 tests, all passing** (`npm test`, ~1.7 s).
- End-to-end visual check: `scripts/capture-screenshots.mjs` drives headless Chromium through
  landing → sample → review → explain → share → beam → circuit → saved reviews → mobile (0 console
  errors) and writes `downloads/unitproof-preview-1.png`, `2.png` and `docs/screenshots/*.png`.

## 9. Known limitations (honest scope)

- Sheet format is convention-based (main parameter table or header-unit tables); arbitrary
  layouts are not guaranteed to be parsed.
- Supported formula subset: `+ − × ÷ ^`, comparisons, `PI, SQRT, ABS, ROUND*, SUM, AVERAGE,
  MIN, MAX, POWER, IF`, basic math functions. Excel-only functions are skipped (no false flags).
- Only single-sheet formulas (no cross-sheet refs), no named ranges, no array formulas.
- Auth/DB sync (Amplify Gen 3 Postgres) is still a roadmap item; the OAW runtime is active
  (reference runtime, six site actions, UnitAtlas partner network).
- Shares are PNG-free snapshots of the report (no workbook data).
