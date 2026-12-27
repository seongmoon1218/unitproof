# UnitProof: Catch unit errors before the reviewer does

> **Builder Center article — draft for the AWS Amplify Your Ideas submission**
>
> - **Category tag:** `#workplace-efficiency`
> - **Live app:** `[TBD_AMPLIFY_URL]`
> - **Source code:** https://github.com/seongmoon1218/unitproof
> - **Demo video (under 3 minutes):** `[TBD_YOUTUBE_URL]`
> - **Monthly cost:** **$0/month** on the AWS Amplify Basic plan (static hosting, free tier)

---

## The 1,000× error hiding in cell C13

Every engineering calculation sheet is a small treaty between a formula and the unit beside it.
The formula is usually right; the unit is where mistakes live: `1.5 mm` where metres are expected,
`90 °C` subtracted from `298 K`, `15 kN` added to `2,500 N`, a hidden `×100` no note explains.
Each slip looks tiny and can change an answer by 1,000× — or push it outside the physical world,
like `−300 °C`. Reviewers then re-derive why a number is what it is — and you cannot paste a
confidential sheet into a cloud chatbot, nor trust a language model with dimensional arithmetic.

UnitProof is a deterministic unit and dimension checker for `.xlsx` engineering calculation sheets
that runs entirely in the browser. Drop a workbook, paste a table or load one of three public
textbook samples; it propagates units through every formula and reports mismatches, hidden
conversion constants, non-physical values and broken references — with cell coordinates, cause and
a concrete fix. The Mars Climate Orbiter was lost in 1999 over a unit mismatch.

## What UnitProof does

1. **Read locally.** SheetJS parses the `.xlsx` in the tab — no upload endpoint, no server. Units
   may be declared in a Unit cell, a row label (`Thickness (mm)`), a column header or inline (`0.9 m`).
2. **Unit algebra.** Each token (`mm`, `m³/h`, `W/(m·K)`, `Ω`, `°C`, `%`) becomes a dimension vector
   (length, mass, time, current, temperature), a scale to SI and a temperature offset.
3. **AST walk.** mathjs carries value and unit through `+ − × ÷ ^` and functions (`PI`, `SQRT`,
   `SUM`, `IF`); the computed unit is compared with the cell's declared unit.
4. **Rules U1–U8.** PASS, WARN or FAIL per cell with a deterministic fix such as
   `=C9*C12*C7/(C8/1000)`; the report adds a scorecard, JSON/Markdown and a URL-fragment share link.

The eight rules (U1–U8) flag unit/dimension mismatches (FAIL), column unit inconsistency, missing
units, hidden conversion constants, magic numbers, non-physical values (FAIL), broken or empty
references (FAIL) and safety factors below requirement.

## Three public textbook samples: 65 cells, 14 planted issues

| Sample | What the engine catches | Scorecard |
|---|---|---|
| `insulated-cup.xlsx` — heat transfer, `Q = k·A·ΔT/t` | `C7` °C vs K offset (U1, −208 K); `C13` mm used as m → ×1,000 (U1, −63.5155 W, fix `=C9*C12*C7/(C8/1000)`); `C18` −300 °C (U6); `C20` missing unit (U3) | 3 FAIL · 1 WARN · 13 PASS · score 35 |
| `beam-check.xlsx` — cantilever, `σ = M·c/I` | `C25` 15 kN + 2,500 N (U1); `C16` SF 1.11407 < 1.5 (U8); `C23` magic 1.25 (U5); `B32` 0.9 m in mm column (U2) | 1 FAIL · 3 WARN · 25 PASS · score 65 |
| `circuit-power.xlsx` — Ohm's law | `C8` Ω + mΩ → 130 Ω (U1); `C16` 128 % efficiency (U6); `C23` empty `C22` (U7); `C15` hidden ×100 (U4); `C21` magic 1.1 (U5); `C24` missing unit (U3) | 3 FAIL · 3 WARN · 13 PASS · score 25 |

Across the three samples: **65 cells checked, 14 planted issues (7 FAIL + 7 WARN), 51 PASS**, all
eight rules exercised; documented conversions (mm → m, kN·m → N·mm, GPa → Pa) pass, so the checker
does not cry wolf. **99 vitest tests, all passing**, cover the exact planted-error sets and
determinism.

## The "aha" insight: deterministic core, LLM on the edges

The rule that shaped the build: **Deterministic core, LLM on the edges — never trust an LLM alone
with dimensional arithmetic.**

A language model is excellent at explaining why a flag matters or drafting a reviewer comment. It
is not a calculator with a proof: ask it to convert `W/(m·K)` × `m²` × `K` ÷ `mm` and it may be right
today and quietly wrong tomorrow. "Usually right" is not a verdict anyone can sign in a design
review.

So UnitProof splits the job. The **core is a pure function** — `reviewWorkbook(bytes, fileName)`
returns the report, with no model call on the critical path and no network code in `src/engine`.
The **LLM sits on the edge**: the optional assistant gets only the deterministic verdict JSON under
a system prompt that forbids arithmetic, and explains it; without a key, a deterministic offline
explainer writes the same text. **The LLM explains; it never does the math.**

Two subtleties mattered: a unit is a triple (dimension, scale, temperature offset), so `°C − K` is
an offset mismatch (273.15 K vs 0 K) while `°C − °C` gives a temperature difference in K; and a
conversion literal counts only when the row's Notes document it (`=C8/1000` with "Unit conversion:
mm → m (÷1000)" passes; a bare `×100` raises U4).

## How it runs on AWS Amplify — and why it costs $0/month

UnitProof is a Next.js 16 static export (`output: 'export'`) built by Amplify Hosting from
`amplify.yml`. The build runs `npm ci`, **`npm run test` and `npm run build`**, and publishes `out/`
— the 99 tests run on every deployment; `customHeaders` add CORS for `**/*.json`.

With no server runtime, the bill is **$0/month** on the AWS Amplify Basic plan and its free tier:
static files on the CDN, no SSR compute, no database, no API. The workbook is parsed in the
visitor's tab; the engine has no network code; share links carry the report in the URL fragment
(`#r=…`), which browsers never send to a server; saved reviews live in `localStorage`; the
assistant uses the visitor's own key (BYOK).

The scope is honest: an Amplify Gen 3 full-stack path (PostgreSQL 17 with row-level security,
drafted in `migrations/0001_init.sql`) is roadmap, not wired in this release. `[PLACEHOLDER: after
deployment, insert the Amplify app ID, branch, live URL and the recorded output of
aws agent-toolkit add-skill --skill-name aws-amplify — not executed yet.]`

## Tips for builders

- **Compute in code; explain with AI.** Keep the model off the critical path and hand it the
  verdict as data, never the arithmetic.
- **Model units as tuples** — dimension, scale to SI, temperature offset — and **require documented
  conversions**: a documented-note rule turns style into a test.
- **Plant bugs in samples and assert the exact flag set.** Those samples became the specification;
  deterministic fixes that name the culprit cell (`=C9*C12*C7/(C8/1000)`) are the payoff.
- **Keep data in the tab.** Static hosting plus URL-fragment sharing keeps the sheet local.
- **Run the tests inside the deploy build.** Wiring `npm run test` into `amplify.yml` turns a
  regression into a red build.

References: mathjs (https://mathjs.org/), SheetJS (https://docs.sheetjs.com/), Next.js static
exports (https://nextjs.org/docs/app/guides/static-exports), AWS Amplify Hosting guide
(https://docs.aws.amazon.com/amplify/hosting/userguide/welcome.html), NASA Mars Climate Orbiter
(https://science.nasa.gov/mission/mars-climate-orbiter/).

## What I learned — and what I would do differently

Unit and dimension errors suit a deterministic engine: rules are explainable, testable and fast,
and the fix falls out of the same algebra that found the problem. An honest boundary —
convention-based parsing, a drafted backend — makes the rest of the claims trustworthy.

If I rebuilt it, I would **start at the deployment target** (Amplify Hosting connected on day one),
**attack messy layouts earlier** — convention-based parsing is the main limitation — and **treat
temperature offsets and compound units as first-class from the start**.

## Try it

- **Live app:** `[TBD_AMPLIFY_URL]` — open it and click *Review sample →* on any of the three
  samples; no account needed.
- **Source code (MIT):** https://github.com/seongmoon1218/unitproof
- **Demo video (under 3 minutes):** `[TBD_YOUTUBE_URL]`
- **Category tag:** `#workplace-efficiency`

UnitProof was built for **AWS Amplify Your Ideas**.

---

### Submission notes (not part of the article body)

- Word count of the article body (first section heading through "Try it"): **≈ 1,210 rendered
  words** (1,238 by `wc -w`, which also counts table pipes/markup) — at the top of the recommended
  900–1,200 band and far above the 500-word minimum. Title + metadata block add ~100 more words
  (not counted).
- Placeholders to replace after deployment: `[TBD_AMPLIFY_URL]`, `[TBD_YOUTUBE_URL]`, and the
  `[PLACEHOLDER: …]` sentence in "How it runs on AWS Amplify".
- Not yet executed (do not claim otherwise): `aws agent-toolkit add-skill --skill-name aws-amplify`,
  Amplify deployment, YouTube upload. Evidence file: `docs/agent-toolkit-proof.txt` (STATUS:
  PENDING).
- Facts used (verified 2026-12-27 KST in `projects/unitproof`): 99/99 tests passing (vitest: units
  45, checks 30, samples 13, report 11); 3 samples — 65 checked cells, 14 planted issues (7 FAIL +
  7 WARN), 51 PASS; scores 35 / 65 / 25; U1–U8 all exercised; no company names or non-public
  material referenced.
