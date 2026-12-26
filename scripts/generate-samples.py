#!/usr/bin/env python3
"""
UnitProof — sample workbook generator (openpyxl).

Creates the three public textbook samples in public/samples/.
Every sheet uses only standard engineering-textbook examples and illustrative
numbers (no proprietary data). Each sample contains deliberate, documented
UNIT ERRORS that the deterministic engine (src/engine) must catch:

  insulated-cup.xlsx  -> U1 (°C vs K), U1 (mm used as m), U6 (-300 °C), U3 (missing unit)
  beam-check.xlsx     -> U1 (kN + N), U5 (magic 1.25), U8 (SF 1.11 < 1.5), U2 (m in mm column)
  circuit-power.xlsx  -> U1 (Ω + mΩ), U4 (hidden ×100), U6 (128 %), U5 (magic 1.1),
                         U7 (reference to empty cell C22), U3 (missing unit)

Run:  python3 scripts/generate-samples.py
"""
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "samples"

TITLE_FONT = Font(bold=True, size=14, color="1F2937")
SUB_FONT = Font(italic=True, size=10, color="6B7280")
HEADER_FONT = Font(bold=True, color="FFFFFF")
HEADER_FILL = PatternFill("solid", fgColor="0F172A")
INPUT_FILL = PatternFill("solid", fgColor="F8FAFC")
TOTAL_FILL = PatternFill("solid", fgColor="EFF6FF")
THIN = Side(style="thin", color="CBD5E1")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

HEADERS = ["Parameter", "Symbol", "Value", "Unit", "Notes"]


def setup_sheet(ws, title: str, subtitle: str, widths=(46, 14, 18, 16, 62)):
    ws["A1"] = title
    ws["A1"].font = TITLE_FONT
    ws["A2"] = subtitle
    ws["A2"].font = SUB_FONT
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "A5"


def write_header(ws, row: int = 4):
    for col, text in enumerate(HEADERS, start=1):
        c = ws.cell(row=row, column=col, value=text)
        c.font = HEADER_FONT
        c.fill = HEADER_FILL
        c.border = BORDER
        c.alignment = Alignment(horizontal="center", vertical="center")


def write_row(ws, row: int, label, symbol, value, unit, notes, fill=None, numfmt="#,##0.####"):
    """K {} = label, symbol, value/formula, unit, notes."""
    c1 = ws.cell(row=row, column=1, value=label)
    c2 = ws.cell(row=row, column=2, value=symbol)
    c3 = ws.cell(row=row, column=3, value=value)
    c4 = ws.cell(row=row, column=4, value=unit)
    c5 = ws.cell(row=row, column=5, value=notes)
    c3.number_format = numfmt
    c2.alignment = Alignment(horizontal="center")
    c4.alignment = Alignment(horizontal="center")
    for c in (c1, c2, c3, c4, c5):
        c.border = BORDER
        if fill is not None:
            c.fill = fill
        c.alignment = Alignment(vertical="center", horizontal=c.alignment.horizontal or "left", wrap_text=True)


# ---------------------------------------------------------------------------
# 1. Insulated cup heat loss (heat transfer)
# ---------------------------------------------------------------------------
def build_insulated_cup():
    wb = Workbook()
    ws = wb.active
    ws.title = "Cup Heat Loss"
    setup_sheet(
        ws,
        "Insulated Cup Heat-Loss Check — steady-state 1D conduction (textbook example)",
        "Flat-wall approximation: Q = k · A · ΔT / t.  304 stainless wall, 0.35 L cup.  All numbers are illustrative textbook values.",
    )
    write_header(ws)
    rows = [
        (5, "Hot-water temperature", "T_hot", 90, "°C", "Initial fill temperature"),
        (6, "Ambient air temperature", "T_amb", 298, "K", "Room air — datasheet gives 298 K"),
        (7, "Temperature difference", "dT", "=C5-C6", "K", "ΔT = T_hot − T_amb"),
        (8, "Wall thickness", "t", 1.5, "mm", "Double-wall stainless steel"),
        (9, "Wall thermal conductivity", "k", 16.2, "W/(m*K)", "304 stainless steel (textbook value)"),
        (10, "Cup height", "H", 0.12, "m", "Side-wall height"),
        (11, "Cup diameter", "D", 0.075, "m", "Outer diameter"),
        (12, "Side-wall area", "A_side", "=PI()*C11*C10", "m^2", "π · D · H"),
        (13, "Heat loss rate", "Q", "=C9*C12*C7/C8", "W", "Q = k · A · ΔT / t"),
        (14, "Operating time", "t_op", 1800, "s", "30 minutes"),
        (15, "Heat lost in 30 min", "E", "=C13*C14", "J", "Q × t_op"),
        (16, "Heat lost per hour", "E_h", "=C13*C14*2", "J", "Two 30-minute periods"),
        (17, "Wall temperature drop", "dT_wall", "=C13*C21/(C9*C12)", "K", "Q · t_m / (k · A)"),
        (18, "Outer surface temperature", "T_surf", -300, "°C", "Winter exposure check"),
        (20, "Convective heat transfer coefficient", "h_air", 8.5, None, "Natural convection, still air"),
        (21, "Wall thickness (m)", "t_m", "=C8/1000", "m", "Unit conversion: mm → m (÷1000)"),
        (22, "Corrected heat loss rate", "Q_si", "=C9*C12*C7/C21", "W", "Same formula with t_m in metres"),
    ]
    for r, label, sym, val, unit, notes in rows:
        write_row(ws, r, label, sym, val, unit, notes, fill=TOTAL_FILL if r == 22 else INPUT_FILL)
    wb.save(OUT_DIR / "insulated-cup.xlsx")


# ---------------------------------------------------------------------------
# 2. Cantilever beam bending check (mechanics of materials)
# ---------------------------------------------------------------------------
def build_beam_check():
    wb = Workbook()
    ws = wb.active
    ws.title = "Beam Check"
    setup_sheet(
        ws,
        "Cantilever Beam Bending Check — rectangular section, tip point load (textbook example)",
        "σ = M·c / I,  I = b·h³ / 12,  c = h/2,  δ = P·L³ / (3·E·I).  Structural steel, illustrative values only.",
    )
    write_header(ws)
    rows = [
        (5, "Beam length", "L", 1.2, "m", "Cantilever, fixed at the wall"),
        (6, "Tip load", "P", 15, "kN", "Point load at the free end"),
        (7, "Section width", "b", 40, "mm", "Rectangular section"),
        (8, "Section height", "h", 80, "mm", "Rectangular section"),
        (9, "Distance from wall to critical section", "x", 0.6, "m", "Measured from the fixed end"),
        (10, "Allowable bending stress", "sigma_allow", 235, "MPa", "Structural steel (textbook value)"),
        (11, "Required safety factor", "SF_req", 1.5, None, "Required by review checklist"),
        (12, "Second moment of area", "I", "=C7*C8^3/12", "mm^4", "I = b·h³ / 12"),
        (13, "Section modulus", "Z", "=C7*C8^2/6", "mm^3", "Z = b·h² / 6"),
        (14, "Bending moment at section", "M", "=C6*C9", "kN*m", "M = P · x"),
        (15, "Bending stress at section", "sigma", "=C14*1000000*(C8/2)/C12", "MPa", "kN·m → N·mm conversion (×10⁶); σ = M · c / I"),
        (16, "Safety factor (actual)", "SF", "=C10/C15", None, "SF ≥ 1.5 required by review checklist"),
        (17, "Young's modulus", "E", 200, "GPa", "Steel (textbook value)"),
        (18, "Tip load (N)", "P_N", "=C6*1000", "N", "kN → N (×1000)"),
        (19, "Second moment of area (SI)", "I_SI", "=C12*1e-12", "m^4", "Converts mm⁴ → m⁴ (×10⁻¹²)"),
        (20, "Young's modulus (Pa)", "E_Pa", "=C17*1000000000", "Pa", "GPa → Pa (×10⁹)"),
        (21, "Tip deflection", "delta", "=C18*C5^3/(3*C20*C19)", "m", "δ = P·L³ / (3·E·I)"),
        (22, "Tip deflection", "delta_mm", "=C21*1000", "mm", "Converts m → mm (×1000)"),
        (23, "Dynamic allowance moment", "M_dyn", "=C14*1.25", "kN*m", "Walkway vibration allowance"),
        (24, "Equipment weight", "W_eq", 2500, "N", "Auxiliary equipment resting on the beam"),
        (25, "Total design load", "P_total", "=C6+C24", "kN", "P + W_eq"),
    ]
    for r, label, sym, val, unit, notes in rows:
        write_row(ws, r, label, sym, val, unit, notes, fill=INPUT_FILL)

    # Deflection survey check points — column-header units apply to the whole column.
    ws["A27"] = "Deflection survey check points — column-header units apply to the whole column"
    ws["A27"].font = Font(bold=True, size=11, color="334155")
    for col, text in enumerate(["Point", "Distance from wall (mm)", "Dial gauge reading (mm)"], start=1):
        c = ws.cell(row=28, column=col, value=text)
        c.font = Font(bold=True)
        c.fill = PatternFill("solid", fgColor="E2E8F0")
        c.border = BORDER
        c.alignment = Alignment(horizontal="center")
    survey = [
        (29, 1, 300, 0.52),
        (30, 2, 600, 1.85),
        (31, 3, 900, 3.58),
        (32, 4, "0.9 m", 3.61),
    ]
    for r, point, dist, dial in survey:
        ws.cell(row=r, column=1, value=point).alignment = Alignment(horizontal="center")
        ws.cell(row=r, column=2, value=dist)
        ws.cell(row=r, column=3, value=dial)
        for col in (1, 2, 3):
            ws.cell(row=r, column=col).border = BORDER
    wb.save(OUT_DIR / "beam-check.xlsx")


# ---------------------------------------------------------------------------
# 3. Battery pack & load — Ohm's law / DC power (electrical fundamentals)
# ---------------------------------------------------------------------------
def build_circuit_power():
    wb = Workbook()
    ws = wb.active
    ws.title = "DC Circuit"
    setup_sheet(
        ws,
        "Battery Pack & Load — Ohm's Law and DC Power Check (textbook example)",
        "3S Li-ion pack (nominal), resistor load.  V = I·R,  P = V·I,  η = P_load / P_total.  Illustrative textbook values only.",
    )
    write_header(ws)
    rows = [
        (5, "Open-circuit voltage", "V_oc", 12.6, "V", "3S Li-ion pack (nominal)"),
        (6, "Load resistance", "R_load", 10, "Ω", "Resistor load"),
        (7, "Internal resistance", "R_int", 120, "mΩ", "Pack + wiring"),
        (8, "Total resistance", "R_tot", "=C6+C7", "Ω", "R_load + R_int"),
        (9, "Current", "I", "=C5/C8", "A", "Ohm's law: I = V_oc / R_tot"),
        (10, "Terminal voltage", "V_term", "=C9*C6", "V", "I × R_load"),
        (11, "Load power", "P_load", "=C10*C9", "W", "V_term × I"),
        (12, "Internal resistance (Ω)", "R_int_SI", "=C7/1000", "Ω", "Converts mΩ → Ω (÷1000)"),
        (13, "Internal loss", "P_loss", "=C9^2*C12", "W", "I² × R_int_SI"),
        (14, "Total power", "P_tot", "=C5*C9", "W", "V_oc × I"),
        (15, "Efficiency", "eta", "=C11/C14*100", "%", "P_load / P_tot"),
        (16, "Round-trip efficiency", "eta_rt", 128, "%", "Supplier datasheet"),
        (17, "Operating time", "t_op", 2, "h", "Discharge duration"),
        (18, "Energy delivered", "E", "=C11*C17", "Wh", "P_load × t_op"),
        (19, "Energy delivered", "E_kWh", "=C18/1000", "kWh", "Converts Wh → kWh (÷1000)"),
        (20, "Load power", "P_mW", "=C11*1000", "mW", "Converts W → mW (×1000)"),
        (21, "Thermal margin power", "P_th", "=C13*1.1", "W", "10 % hot-case margin"),
        (22, "Leakage current", "I_leak", None, "mA", "Measure in off-state"),
        (23, "Leakage power", "P_leak", "=C5*C22", "W", "V_oc × I_leak"),
        (24, "Contact resistance", "R_contact", 0.05, None, "Connector contact resistance"),
    ]
    for r, label, sym, val, unit, notes in rows:
        write_row(ws, r, label, sym, val, unit, notes, fill=INPUT_FILL)
    wb.save(OUT_DIR / "circuit-power.xlsx")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    build_insulated_cup()
    build_beam_check()
    build_circuit_power()
    for name in ("insulated-cup.xlsx", "beam-check.xlsx", "circuit-power.xlsx"):
        p = OUT_DIR / name
        print(f"wrote {p} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
