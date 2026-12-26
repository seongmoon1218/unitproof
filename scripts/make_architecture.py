#!/usr/bin/env python3
"""Draw docs/architecture.png for UnitProof (matplotlib, no external assets)."""
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

OUT = Path(__file__).resolve().parent.parent / "docs" / "architecture.png"

INK = "#0f172a"
SOFT = "#475569"
BRAND = "#2563eb"
GREEN = "#15803d"
GREEN_SOFT = "#f0fdf4"
AMBER = "#b45309"
AMBER_SOFT = "#fffbeb"
LINE = "#cbd5e1"
BG = "#f5f7fb"

fig, ax = plt.subplots(figsize=(16, 11), dpi=120)
fig.patch.set_facecolor(BG)
ax.set_facecolor(BG)
ax.set_xlim(0, 160)
ax.set_ylim(0, 110)
ax.axis("off")


def box(x, y, w, h, title, body, fc="#ffffff", ec=LINE, title_color=INK, title_size=11, body_size=8.8, lw=1.4, radius=2.0, body_color=SOFT, body_y=None):
    patch = FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0.35,rounding_size={radius}", fc=fc, ec=ec, lw=lw, zorder=2)
    ax.add_patch(patch)
    ax.text(x + w / 2, y + h - 2.2, title, ha="center", va="top", fontsize=title_size, fontweight="bold", color=title_color, zorder=3)
    if body:
        by = body_y if body_y is not None else y + h - 6.6
        ax.text(x + w / 2, by, body, ha="center", va="top", fontsize=body_size, color=body_color, zorder=3, linespacing=1.5)


def arrow(x1, y1, x2, y2, color=BRAND, lw=1.8, rad=0.0, ls="-", style="-|>"):
    ax.add_patch(
        FancyArrowPatch(
            (x1, y1), (x2, y2), arrowstyle=style, mutation_scale=15, color=color, lw=lw,
            connectionstyle=f"arc3,rad={rad}", linestyle=ls, zorder=4,
        )
    )


# ---------- Browser tab container ----------
ax.add_patch(FancyBboxPatch((4, 35.5), 152, 70.5, boxstyle="round,pad=0.5,rounding_size=2.5", fc="#ffffff", ec=BRAND, lw=2.0, zorder=1))
ax.text(8, 104.6, "Browser tab — everything inside runs locally in JavaScript (no upload endpoint, no server runtime)", fontsize=12.5, fontweight="bold", color=BRAND, va="top")

# row 1 — deterministic engine pipeline
box(8, 72, 34, 23, "1 · SheetJS parse", "xlsx-parse.ts\n.xlsx bytes → cells,\nformulas, labels, unit columns", title_color=BRAND)
box(46, 72, 34, 23, "2 · Unit algebra", "units.ts\ndimension · scale · offset\nmm · m³/h · W/(m·K) · °C · %", title_color=BRAND)
box(84, 72, 34, 23, "3 · Formula AST walk", "formula.ts (mathjs)\nvalue + unit propagation\ndocumented conversions", title_color=BRAND)
box(122, 72, 30, 23, "4 · Rules U1–U8", "checks.ts\nFAIL / WARN / INFO flags\n+ deterministic fix", title_color=BRAND)
for x1, x2 in [(42.6, 45.4), (80.6, 83.4), (118.6, 121.4)]:
    arrow(x1, 83.5, x2, 83.5)

# row 2 — privacy boundary, report, UI
box(
    8, 42, 56, 23, "Privacy boundary",
    "•  workbook bytes stay in tab memory — never stored or sent\n"
    "•  share link = /share/#r=<lz-string> — URL fragment, never sent\n"
    "•  saved reviews = report JSON in localStorage (this browser only)\n"
    "•  BYOK key = React state (tab memory) only",
    fc=GREEN_SOFT, ec="#86efac", title_color=GREEN, body_size=8.6, body_color="#166534",
)
ax.text(36, 44.2, "the LLM never does the math", ha="center", fontsize=9.2, fontweight="bold", color=GREEN, style="italic")

box(68, 42, 34, 23, "5 · Report", "report.ts\nscore · JSON · Markdown\ncompact share payload", title_color=BRAND)
box(106, 42, 46, 23, "6 · UI pages", "/  /review  /reviews  /share\nsummary cards · flag table\ndetail + fix + assistant", title_color=BRAND)
arrow(137, 71.4, 137, 65.6)          # rules → UI
arrow(102.6, 53.5, 105.4, 53.5)      # report → UI

# rule legend inside the container bottom
ax.text(
    80, 38.2,
    "U1 unit/dimension mismatch  ·  U2 column unit mix  ·  U3 missing unit  ·  U4 hidden conversion constant  ·  U5 magic number  ·  U6 non-physical value  ·  U7 broken reference / empty cell  ·  U8 safety factor below requirement",
    ha="center", va="center", fontsize=7.6, color=SOFT,
)

# ---------- below the container ----------
box(
    4, 5, 48, 25, "Amplify Hosting — static export (out/)",
    "Next.js 16  output: 'export'  ·  Amplify Basic $0\namplify.yml → baseDirectory: out\ncustomHeaders: CORS for agentic JSON files\n(public/agent-manifest.json …)",
    body_size=8.6,
)
box(
    56, 5, 44, 25, "Optional BYOK endpoint",
    "visitor's own OpenAI-compatible API\nfetch() straight from the browser\nprompt = engine verdict JSON only\nno key → deterministic offline text",
    fc=AMBER_SOFT, ec="#fcd34d", title_color=AMBER, body_size=8.6,
)
box(
    104, 5, 52, 25, "OAW agentic layer (scaffold)",
    "public/agent-manifest.json · site tools:\nwebsite_run_review · website_list_flags\nwebsite_get_flag_detail · website_load_sample\nsame engine · visitor's browser · visitor's key",
    body_size=8.6,
)

arrow(28, 30.6, 28, 36.4, color=SOFT, ls="--", lw=1.5)
ax.text(30, 32.8, "HTTPS static files", fontsize=8.2, color=SOFT, ha="left")

arrow(78, 30.6, 114, 41.2, color=AMBER, ls="--", lw=1.6, rad=-0.18)
ax.text(80, 33.0, "only on “Explain / assistant” click", fontsize=8.2, color=AMBER, ha="left")

arrow(130, 30.6, 130, 41.2, color=SOFT, ls="--", lw=1.5)
ax.text(132, 32.8, "runs in the visitor's browser", fontsize=8.2, color=SOFT, ha="left")

fig.savefig(OUT, bbox_inches="tight", facecolor=BG)
print("wrote", OUT)
