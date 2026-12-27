# UnitProof — 3-minute demo video script (`< 3:00`, target 2:40)

> **For the AWS Amplify Your Ideas submission.** Record at the live URL once deployed
> (`[TBD_AMPLIFY_URL]`); every number and label below matches the current build in
> `projects/unitproof/` (screenshots: `docs/screenshots/`, `downloads/unitproof-preview-1.png`,
> `downloads/unitproof-preview-2.png`).
>
> - **Hard limit:** `< 3:00` (180 s). **Target runtime:** ~2:40 (160 s).
> - **Narration:** 385 English words → **2:34 of speech at 150 wpm**; with click pauses,
>   planned **≈ 2:40–2:45**. Timecodes below already include those pauses.
> - **MUST:** say the competition name **"AWS Amplify Your Ideas"** out loud **within the first
>   15 seconds** (it lands at ~0:09 in line S1).
> - **MUST:** the YouTube description's **first line** is `#AWSAmplifyCompetition` (§5).
> - **MUST NOT:** name any company or show non-public work data. Only the three public textbook
>   samples (`insulated-cup.xlsx`, `beam-check.xlsx`, `circuit-power.xlsx`) and the verified
>   numbers appear: 99/99 tests, 65 checked cells, 14 planted issues (7 FAIL + 7 WARN), 51 PASS.

---

## 0. Requirement checklist (tick before upload)

- [ ] Runtime `< 3:00` (check the exported file length, not the timeline)
- [ ] "AWS Amplify Your Ideas" spoken clearly inside the first 15 seconds (line S1)
- [ ] YouTube description first line is exactly `#AWSAmplifyCompetition`
- [ ] Live app URL (`[TBD_AMPLIFY_URL]`) is visible in the address bar during the demo and in the description
- [ ] GitHub repo link in the description: `https://github.com/seongmoon1218/unitproof`
- [ ] Category tag `#workplace-efficiency` in the description
- [ ] Numbers shown on screen match this script (35/100, 17 cells, 3 FAIL/1 WARN/13 PASS, −63.5155 W, `=C9*C12*C7/(C8/1000)`, etc.)
- [ ] No company names, no proprietary sheets, no personal data on screen (close other tabs; hide bookmarks bar)
- [ ] Video is **unlisted or public** and the link is pasted into `[TBD_YOUTUBE_URL]` in the article draft

## 1. Recording setup

| Item | Setting |
|---|---|
| Browser window | 1440×900 at 100 % zoom (same viewport as the reference screenshots) or 1920×1080; record 1080p, 30 fps |
| Start page | `[TBD_AMPLIFY_URL]` — landing page at top, fresh tab, bookmarks bar hidden, no notifications |
| State | Fresh profile: no saved reviews yet. Run the flow once on the deployed URL before recording |
| Mic | Close, dry voice; ~150 wpm (155 wpm max). Pause 0.5 s between segments so cuts are easy |
| Music | None, or a royalty-free bed at −24 dB. Do not use copyrighted music |
| Cursor | Move deliberately; hover the element you name, then click. Avoid fast circles |
| Captions | Burn in nothing; upload the Korean subtitles from §4 as a `.srt` track (and/or enable auto-captions; verify "UnitProof", "C13", "AWS Amplify Your Ideas" are spelled right) |

## 2. Timing summary

| Seg | Timecode | Screen | Words | Speech @150 wpm | Pause/buffer |
|---|---|---|---|---|---|
| S1 | 0:00–0:13 | Landing hero (competition name in first 15 s) | 28 | 11.2 s | 1.8 s |
| S2 | 0:13–0:32 | Landing: problem + the three sample cards | 49 | 19.6 s | — |
| S3 | 0:32–0:52 | Click *Review sample →* → `insulated-cup.xlsx` review page | 48 | 19.2 s | 0.8 s |
| S4 | 0:52–1:18 | Flag **C13 — Heat loss rate**: value, units, referenced inputs, fix, *Copy suggestion* | 61 | 24.4 s | 1.6 s |
| S5 | 1:18–1:38 | Flags C7 & C18 → back to C13 → *Explain (offline)* | 46 | 18.4 s | 1.6 s |
| S6 | 1:38–2:03 | *New review* → beam-check sample → circuit-power sample → totals | 59 | 23.6 s | 1.4 s |
| S7 | 2:03–2:19 | *Copy share link* → `/share` snapshot → *Save review* → *Saved reviews* | 38 | 15.2 s | 0.8 s |
| S8 | 2:19–2:42 | Footer / architecture / end card with links | 56 | 22.4 s | — |
| — | **≈ 2:42 total** | | **385** | **154 s (2:34)** | **≈ 8 s** |

If the take runs long, cut in this order: (1) the C18 sentence in S5 (−4 s), (2) the "Reviewers
spend hours…" sentence in S2 (−5 s), (3) the circuit-power sentence in S6 (−6 s). Never cut S1.

---

## 3. Full script — English narration + screen cues

> Read the **Narration** verbatim. **Screen cue** describes exactly what the viewer must see
> (labels and numbers are from the current build).

### S1 — 0:00–0:13 · Cold open: hook + competition name

**Screen cue**
- Landing page at top (`[TBD_AMPLIFY_URL]`). Hero headline **"Catch unit errors before the reviewer
  does."** visible; the pill **"⚡ Deterministic unit & dimension checker · rules U1–U8"** above it;
  the three chips **"Your sheet never leaves your browser"**, **"The LLM never does the math"**,
  **"No account needed to review a sample"** below.
- Optional caption overlay on the hook: **"×1,000"**.

**Narration**
> One wrong unit in a spreadsheet can be off by a thousand times. Hi, I'm Seongmoon, and this is
> UnitProof — my entry for **AWS Amplify Your Ideas**.

*(28 words · 11.2 s · "AWS Amplify Your Ideas" spoken ≈ 0:09 — inside the 15-second window.)*

### S2 — 0:13–0:32 · The problem

**Screen cue**
- Gentle scroll down the landing page: show the left panel **"1 · Review a calculation sheet"**
  ("Drop .xlsx / Paste table", "parsed locally with SheetJS · nothing is uploaded") and the right
  panel **"2 · Or load a textbook sample"** with the three cards:
  - **Insulated cup — heat loss** — tags `°C − K mix`, `mm used as m`, `−300 °C typo`, `missing unit`
  - **Cantilever beam — bending check** — tags `kN + N sum`, `SF 1.11 < 1.5`, `0.9 m in mm column`, `magic 1.25`
  - **Battery & load — Ohm's law** — "DC circuits · V = I·R, P = V·I, efficiency, energy in…"

**Narration**
> Engineering sheets mix millimetres and metres, degrees Celsius and kelvin, kilonewtons and
> newtons — cell by cell. The formula is right, the unit is wrong, and the answer is off by a
> thousand. Reviewers spend hours on it, and you can't paste a confidential sheet into a cloud
> chatbot.

*(49 words · 19.6 s)*

### S3 — 0:32–0:52 · Load a sample → the verdict in one click

**Screen cue**
- Click the blue **"Review sample →"** button on **"Insulated cup — heat loss"**.
- The review page loads (`/review/`):
  - Title **"insulated-cup.xlsx"**, subtitle **"UnitProof deterministic engine v0.1.0 · deterministic ·
    LLM used for checks: no"**
  - Summary cards: **35 / 100 — Needs fixes · 17 cells checked** · **3 FAIL** · **1 WARN** · **0 INFO** ·
    **13 PASS CELLS**
  - Chips: **"✓ Deterministic engine · LLM not used for checks"**, **"🔒 Sheet parsed in this browser
    tab"**, **"Rules U1–U8 · 4 flags"**
  - Flags panel (left) lists 4 rows: `FAIL U1 C7 Temperature difference…`, `FAIL U1 C13 Heat loss rate…`,
    `FAIL U6 C18 Outer surface temperature…`, `WARN U3 C20 Convective heat transfer coefficient…`

**Narration**
> Here's how it works. I'll click Review sample on the insulated-cup workbook. It's parsed right
> here in the browser tab. Three FAIL, one WARN, thirteen PASS — a score of thirty-five out of a
> hundred, seventeen cells checked. The deterministic engine does every check; no LLM is involved.

*(48 words · 19.2 s)*

### S4 — 0:52–1:18 · The "aha": cell C13, the ×1,000 error and its fix

**Screen cue**
- Click the **`C13` row** in the Flags panel. The right detail panel shows:
  - Badge **FAIL**, rule chip **U1 · Unit / dimension mismatch**, heading **"C13 — Heat loss rate"**,
    **"Sheet: Cup Heat Loss · Symbol: Q · Flag U1-C13"**
  - **VALUE** `-63.5155 W` · **FORMULA** `=C9*C12*C7/C8` · **DECLARED UNIT** `W` ·
    **COMPUTED UNIT** `×1,000 W (from formula)`
  - Message: *"Unit mismatch: the formula result is ×1,000 relative to the declared unit W (×1,000 W)."*
  - **Referenced inputs:** `C9 Wall thermal conductivity [W/(m*K)]`; `C12 Side-wall area [m^2]`;
    `C7 Temperature difference [K]`; `C8 Wall thickness [mm, 1 mm = 0.001 SI]`
  - **SUGGESTED FIX (DETERMINISTIC):** *"Replace C8 with (C8/1000) — that converts mm to SI units so
    the result is in W … Suggested formula: `=C9*C12*C7/(C8/1000)`."* · **Related cells: C8**
- Hover/zoom the **COMPUTED UNIT ×1,000 W** box, then the green **Suggested formula** line.
- Click **"Copy suggestion"** (button under the fix).

**Narration**
> Look at C13, the heat-loss rate. The formula is C9 times C12 times C7, divided by C8, and the
> declared unit is watts. But C8, the wall thickness, is in millimetres — so the computed unit is a
> thousand times the declared watts. The engine names the culprit, C8, and hands you the fix:
> divide C8 by one thousand. Copy suggestion.

*(61 words · 24.4 s)*

### S5 — 1:18–1:38 · Temperature offsets, non-physical values, and "LLM explains only"

**Screen cue**
- Click **`C7` row**: detail shows **FAIL · U1**, **"C7 — Temperature difference"**, VALUE `-208 K`,
  FORMULA `=C5-C6`, DECLARED UNIT `K`, COMPUTED UNIT `K`, message *"C5 [°C] and C6 [K] cannot be
  subtracted directly: their temperature offsets differ (273.15 K vs 0 K)…"*, fix *"replace C6 with
  (C6-273.15) and note 'K → °C'"*.
- Click **`C18` row**: **FAIL · U6 · Non-physical value**, **"C18 — Outer surface temperature"**,
  VALUE `-300 °C`, message *"−300 °C is below absolute zero (−273.15 °C)."*
- Click back on **`C13`**, scroll to the **"✨ Explain this flag"** panel and click the blue
  **"Explain (offline)"** button → the offline explainer text appears (badge *"Offline explainer"*).
  Briefly show the **"Review assistant · Offline deterministic text · AI model settings"** panel with
  **"Summarize this review"** / **"Draft a reviewer comment"**.

**Narration**
> Click C7: ninety degrees Celsius minus two hundred ninety-eight kelvin — a temperature-offset
> mismatch. C18 sits at minus three hundred degrees Celsius, below absolute zero. Explain this flag
> gives an offline write-up, or bring your own model key: the LLM explains; it never does the math.

*(46 words · 18.4 s)*

### S6 — 1:38–2:03 · Two more samples: beam check and circuit power

**Screen cue**
- Click **"New review"** (top-right of the review header) → landing → click **"Review sample →"** on
  **"Cantilever beam — bending check"** → `beam-check.xlsx`:
  - Cards: **65 / 100**, **1 FAIL**, **3 WARN**, **0 INFO**, **25 PASS CELLS**, **29 cells checked**;
    chip **"Rules U1–U8 · 4 flags"**
  - Flags: `FAIL U1 C25 Total design load` (VALUE **2,515 kN**, FORMULA **=C6+C24**, *"C6 [kN] and C24 [N]
    have the same dimension (L²·M·T⁻²) but different scales (×1,000)…"*), `WARN U8 C16 Safety factor
    (actual)` (**1.11407** vs required 1.5), `WARN U5 C23 Dynamic allowance moment` (magic number 1.25),
    `WARN U2 B32 Distance from wall` (0.9 m in a mm column)
- Click **"New review"** → click **"Review sample →"** on **"Battery & load — Ohm's law"** →
  `circuit-power.xlsx`:
  - Cards: **25 / 100**, **3 FAIL**, **3 WARN**, **13 PASS CELLS**, **19 cells checked**; chip
    **"Rules U1–U8 · 6 flags"**
  - Flags: `FAIL U1 C8 Total resistance` (**130 Ω**, `=C6+C7`, Ω + mΩ), `FAIL U6 C16 Round-trip
    efficiency` (**128 %**), `FAIL U7 C23 Leakage power` (references empty **C22**),
    `WARN U4 C15 Efficiency` (hidden **100**), `WARN U5 C21 Thermal margin power` (magic number 1.1),
    `WARN U3 C24 Contact resistance` (missing unit, `C24 = 0.05`)

**Narration**
> New review — beam check: fifteen kilonewtons plus twenty-five hundred newtons in one formula, and
> a safety factor of 1.114 against a required 1.5. Circuit power: ohms plus milliohms, a
> one-hundred-twenty-eight-percent efficiency, a formula pointing at an empty cell. All three
> samples: sixty-five cells, fourteen planted issues — seven FAIL, seven WARN — and ninety-nine of
> ninety-nine tests passing.

*(59 words · 23.6 s)*

### S7 — 2:03–2:19 · Share link and saved reviews (privacy in the architecture)

**Screen cue**
- From the review page click the blue **"Copy share link"** button → the `/share/#r=…` page loads:
  - Header **"Shared snapshot (read-only)"**, title **"insulated-cup.xlsx"**
  - Blue banner: *"This is a read-only snapshot. The workbook stayed in the reviewer's browser — only
    the verification report travels in the URL fragment (#r=...), which browsers never send to a
    server."*
  - Highlight the address bar showing the `#r=` fragment; summary cards and flags are visible read-only.
- Navigate back to the review (or **"New review"** → *Insulated cup* sample) and click **"Save review"**.
- Click **"Saved reviews"** in the top navigation → `/reviews/`:
  - Card **"insulated-cup.xlsx — score 35/100 · Needs fixes · 3 FAIL · 1 WARN · 13 PASS"** with
    **Open / Delete** buttons
  - Banner: *"In this local/static build, saved reviews live in your browser. The Amplify Gen 3
    deployment maps them to PostgreSQL 17 with row-level security (migrations/0001_init.sql)…"*

**Narration**
> Copy share link opens a read-only snapshot. The workbook never left the browser — only the report
> travels in the URL fragment, which browsers never send to a server. Save review keeps it in this
> browser's local storage.

*(38 words · 15.2 s)*

### S8 — 2:19–2:42 · Architecture, AWS Amplify, $0/month, and close

**Screen cue**
- Show the landing **footer**: *"UnitProof — deterministic unit & dimension engine (rules U1–U8). Your
  sheet never leaves your browser; the LLM never does the math. · Built for AWS Amplify Your Ideas ·
  MIT License"*.
- Cut to **`docs/architecture.png`** (or a full-screen slide of it) for ~4 s, then the end card:
  - **UnitProof**
  - `[TBD_AMPLIFY_URL]` · `github.com/seongmoon1218/unitproof`
  - **`#workplace-efficiency`** · **AWS Amplify Your Ideas**
- Keep the live URL visible in the address bar for at least one beat.

**Narration**
> Under the hood: a deterministic core of unit algebra and rules U1 to U8, with the LLM only on the
> edges. It's a Next.js static export on AWS Amplify Hosting — Amplify Basic — zero dollars a month:
> no server, no database, no API. Links are in the description. Catch unit errors before the
> reviewer does.

*(56 words · 22.4 s)*

---

## 4. Korean subtitle / pronunciation reference

> Use as the Korean subtitle track (below) and as a read-along guide. **The audio is English** —
> the competition name in S1 and the product name "UnitProof" stay in English.

### 4.1 Korean subtitle lines (by timecode)

| Timecode | Korean subtitle |
|---|---|
| 0:00–0:13 | 스프레드시트의 단위 하나가 틀리면 결과가 1000배 어긋날 수 있습니다. 안녕하세요, 성문입니다. AWS Amplify Your Ideas 출품작, UnitProof입니다. |
| 0:13–0:32 | 엔지니어링 계산서는 밀리미터와 미터, 섭씨와 켈빈, 킬로뉴턴과 뉴턴이 셀마다 뒤섞입니다. 수식은 맞지만 단위가 틀려 답이 1000배 어긋나죠. 검토자는 몇 시간을 씁니다. 기밀 계산서를 클라우드 챗봇에 붙여넣을 수도 없고요. |
| 0:32–0:52 | 사용법은 간단합니다. Insulated cup 샘플에서 Review sample을 클릭합니다. 브라우저 탭 안에서 바로 파싱됩니다. FAIL 3, WARN 1, PASS 13 — 100점 만점에 35점, 17개 셀 검사. 모든 검사는 결정론적 엔진이 하고, LLM은 쓰지 않습니다. |
| 0:52–1:18 | C13, 열손실률을 봅니다. 수식은 C9 × C12 × C7 ÷ C8, 선언된 단위는 W입니다. 그런데 C8, 벽 두께가 mm라서 계산된 단위는 선언된 W의 1000배입니다. 엔진이 원인 셀 C8을 지목하고 해법까지 줍니다: C8을 1000으로 나누세요. Copy suggestion. |
| 1:18–1:38 | C7을 클릭하면 섭씨 90도에서 켈빈 298을 뺀 것 — 온도 오프셋 불일치입니다. C18은 절대영도 아래인 −300°C. Explain this flag는 오프라인 해설을 만들고, 본인 모델 키를 연결할 수도 있습니다. LLM은 설명만 하고, 계산은 하지 않습니다. |
| 1:38–2:03 | New review — 빔 검토: 15 kN 더하기 2500 N이 한 수식에, 그리고 안전율 1.114 대 요구 1.5. 회로 전력: Ω 더하기 mΩ, 효율 128%, 빈 셀을 참조하는 수식. 세 샘플 합쳐 65개 셀, 심어둔 문제 14건 — FAIL 7, WARN 7 — 그리고 99개 테스트 전부 통과. |
| 2:03–2:19 | Copy share link는 읽기 전용 스냅샷을 엽니다. 워크북은 브라우저를 떠나지 않고, 리포트만 URL 프래그먼트에 담겨 이동합니다. 브라우저는 프래그먼트를 서버로 보내지 않습니다. Save review는 이 브라우저의 로컬 스토리지에 저장합니다. |
| 2:19–2:42 | 구조는 결정론적 단위 대수와 규칙 U1~U8이 핵심이고, LLM은 가장자리에만 둡니다. Next.js 정적 익스포트를 AWS Amplify Hosting, Amplify Basic에 올려 월 0달러 — 서버도, DB도, API도 없습니다. 링크는 설명란에 있습니다. 검토자보다 먼저 단위 오류를 잡으세요. |

### 4.2 Pronunciation notes (English reading)

| Written | Say it like |
|---|---|
| AWS Amplify Your Ideas | "ay-double-you-ess **am**-pli-fy your eye-**dee**-uhz" — slow and clear, inside 0:15 |
| UnitProof | "**you**-nit-proof" (not "unit-proff") |
| insulated-cup | "**in**-su-lay-tid cup" |
| C13 / C7 / C18 / C8 | "see-thirteen" / "see-seven" / "see-eighteen" / "see-eight" |
| FAIL / WARN / PASS | "fail" / "worn" / "pass" |
| −63.5155 W | "minus sixty-three point five one five five watts" (only if you add the value aloud) |
| 1.114 / 1.5 | "one point one one four" / "one point five" |
| U1 to U8 | "you-one to you-eight" |
| 99 of 99 | "ninety-nine of ninety-nine" |
| milliohms | "mill-ee-ohms" |
| 128 % | "one hundred twenty-eight percent" |
| Next.js | "next-jay-ess" |
| localStorage | "local storage" |
| AWS Amplify Hosting / Amplify Basic | "ay-double-you-ess amplify hosting" / "amplify basic" |

---

## 5. YouTube upload block

**Title**

```
UnitProof — Catch unit errors before the reviewer does | AWS Amplify Your Ideas
```

**Description** — the **first line must be exactly `#AWSAmplifyCompetition`**

```
#AWSAmplifyCompetition

UnitProof is a deterministic unit & dimension checker for Excel (.xlsx) engineering calculation sheets. It runs entirely in your browser: SheetJS parses the workbook in the tab, unit algebra + rules U1–U8 catch unit mismatches, hidden conversion constants, non-physical values and broken references — and the LLM only explains; it never does the math.

▶ Live app: [TBD_AMPLIFY_URL]
▶ Source code (MIT): https://github.com/seongmoon1218/unitproof
▶ Category tag: #workplace-efficiency

Verified numbers in the three public textbook samples: 65 checked cells, 14 planted issues (7 FAIL + 7 WARN), 51 PASS; 99/99 tests passing. Built for AWS Amplify Your Ideas and hosted as a Next.js static export on AWS Amplify Hosting (Amplify Basic — $0/month: static CDN only, no server, no database, no API; the optional assistant uses the visitor's own model key).

Chapters
0:00 The problem: a 1,000× unit error
0:13 Three public textbook samples
0:32 Review insulated-cup.xlsx
0:52 C13 — the ×1,000 heat-loss flag and its deterministic fix
1:18 Temperature offsets, −300 °C, and the offline explainer
1:38 Beam check and circuit power
2:03 Share link and saved reviews
2:19 Architecture, AWS Amplify, and $0/month

#AWSAmplifyCompetition #workplace-efficiency
```

> ⚠ Replace `[TBD_AMPLIFY_URL]` after deployment and re-read the hosting sentence (it is only
> true once the Amplify deployment exists).

**Tags (comma-separated)**

```
UnitProof, unit checker, dimensional analysis, unit error, Excel, spreadsheet, engineering calculation, deterministic, Next.js, AWS Amplify, AWS Amplify Your Ideas, workplace efficiency, #AWSAmplifyCompetition
```

**Thumbnail (optional):** the review page of `insulated-cup.xlsx` with the **"35 / 100 · 3 FAIL ·
13 PASS"** cards visible and a red circle around **C13**.

---

## 6. Editing notes

- Cut on the pauses between segments; no fancy transitions. A 2–3 % zoom push on the three key
  numbers is enough: **computed unit ×1,000 W**, **suggested formula `=C9*C12*C7/(C8/1000)`**, and
  **score 35 / 100**.
- Blur/avoid the browser's other tabs and any notification. Do not open any real `.xlsx` other than
  the three public samples.
- If you show the address bar for the share link, keep the `#r=…` fragment readable for ~1.5 s.
- End card can be a static PNG; export at 1920×1080, H.264, AAC 48 kHz, 30 fps.

## 7. Pre-publish verification (2 minutes after export)

1. Play the exported file and confirm the **total length is under 3:00** (target 2:40–2:45).
2. Listen to 0:00–0:15: **"AWS Amplify Your Ideas"** is clearly audible.
3. Open the YouTube description you pasted: **line 1 is `#AWSAmplifyCompetition`**.
4. Click every link in the description (live app, GitHub) from a logged-out window.
5. Paste the final video URL over `[TBD_YOUTUBE_URL]` in
   `docs/builder-center-article-draft.md` (metadata block + "Try it") and in this file's header.
