"""Raport tekstowy i eksport grafiku do Excela."""
from __future__ import annotations

import math
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .data import Instance, to_hhmm
from .model import Solution, balance


def _t(inst: Instance, slot: int) -> str:
    return to_hhmm(inst.slot_start(slot))


def initials(name: str) -> str:
    parts = name.replace(".", "").split()
    return "".join(p[0] for p in parts).upper()


def shift_text(inst: Instance, segs) -> str:
    if not segs:
        return "wolne"
    out = []
    for sg in segs:
        where = "dyżur" if sg.location == inst.duty_room and len(segs) > 1 else sg.location
        if sg.kind != "praca":
            where = f"{sg.kind} {sg.location}"
        out.append(f"{_t(inst, sg.start)}–{_t(inst, sg.end)} {where}")
    return "\n".join(out)


def text_report(inst: Instance, sol: Solution) -> str:
    b = balance(inst)
    per = inst.step / 60
    lines = [
        f"EduPlan 2.0 – prototyp silnika · {inst.name}",
        f"Status solvera: {sol.status} · czas {sol.wall_time:.1f} s",
        "",
        "Bilans godzin (tydzień):",
        f"  pensum wszystkich nauczycieli: {b['pensum_razem_h']:g} h",
        f"  minimalna obsada (sala dyżurna cały dzień + sale własne min. {inst.rules.get('sala_min_godzin', 8)} h): "
        f"{b['minimalna_obsada_h']:g} h",
        f"  zapas na dodatkowe osoby na dyżurach i wspólną pracę: {b['zapas_h']:g} h",
        "",
    ]
    if not sol.shifts:
        lines.append("Nie znaleziono grafiku.")
        return "\n".join(lines)
    lines.append("Grafik:")
    w = max(len(t.name) for t in inst.teachers)
    for t in inst.teachers:
        cells = []
        for d in inst.days:
            segs = sol.shifts[t.id][d]
            cells.append(f"{d}: " + (" + ".join(shift_text(inst, [s]) for s in segs) if segs else "wolne"))
        h = sol.teacher_slots[t.id] * per
        ex = sol.extra_hours.get(t.id, {})
        tag = ""
        if ex.get("zastepstwa"):
            tag = f" (w tym zastępstwa {ex['zastepstwa']:g} h)"
        lines.append(f"  {t.name:<{w}}  {h:>4g}/{t.pensum:g} h{tag}  " + " | ".join(cells))
    lines.append("")
    lines.append("Sale własne (otwarcie–zamknięcie):")
    for g, by_day in sol.rooms.items():
        lines.append("  " + g + ": " + ", ".join(f"{d} {_t(inst, a)}–{_t(inst, z)}" for d, (a, z) in by_day.items()))
    lines.append("")
    if sol.problems:
        lines.append(f"Problemy ({len(sol.problems)}):")
        lines += [f"  - {p.message}" for p in sol.problems]
    else:
        lines.append("Problemy: brak. Wszystkie reguły twarde spełnione, pensum zgodne co do 30 minut.")
    return "\n".join(lines)


THIN = Side(style="thin", color="BFBFBF")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HEAD = PatternFill("solid", fgColor="DDE7F3")
CLOSED = PatternFill("solid", fgColor="EDEDED")
OPEN = PatternFill("solid", fgColor="E6F4EA")
DUTY = PatternFill("solid", fgColor="FFF2CC")
BAD = PatternFill("solid", fgColor="F8D7DA")


def _head(ws, row, values, col=1):
    for i, v in enumerate(values):
        c = ws.cell(row=row, column=col + i, value=v)
        c.font = Font(bold=True)
        c.fill = HEAD
        c.border = BOX
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def export_excel(inst: Instance, sol: Solution, path: str | Path, comparison=None) -> Path:
    """comparison: opcjonalnie (tytuł, wiersze [(miara, ręczny, silnik)], uwagi[])."""
    per = inst.step / 60
    wb = Workbook()

    # 1. Grafik tygodnia
    ws = wb.active
    ws.title = "Grafik tygodnia"
    ws.cell(row=1, column=1, value=f"Grafik nauczycieli – {inst.name} (PROTOTYP)").font = Font(bold=True, size=13)
    _head(ws, 3, ["Nauczyciel", "Grupy", *inst.days, "Suma h", "Pensum h", "Różnica h", "Wczesne zmiany"])
    for i, t in enumerate(inst.teachers):
        r = 4 + i
        ws.cell(row=r, column=1, value=t.name + (f" (wych. {t.homeroom})" if t.homeroom else ""))
        ws.cell(row=r, column=2, value=", ".join(t.groups))
        for j, d in enumerate(inst.days):
            c = ws.cell(row=r, column=3 + j, value=shift_text(inst, sol.shifts[t.id][d]))
            c.alignment = Alignment(wrap_text=True, vertical="top")
        h = sol.teacher_slots[t.id] * per
        ws.cell(row=r, column=3 + len(inst.days), value=h)
        ws.cell(row=r, column=4 + len(inst.days), value=t.pensum)
        diff = ws.cell(row=r, column=5 + len(inst.days), value=h - t.pensum)
        if abs(h - t.pensum) > 1e-9:
            diff.fill = BAD
        ws.cell(row=r, column=6 + len(inst.days), value=sol.early_starts[t.id])
        for col in range(1, 7 + len(inst.days)):
            ws.cell(row=r, column=col).border = BOX
    ws.column_dimensions["A"].width = 26
    ws.column_dimensions["B"].width = 10
    for j in range(len(inst.days)):
        ws.column_dimensions[get_column_letter(3 + j)].width = 20
    ws.freeze_panes = "C4"
    note = 5 + len(inst.teachers)
    ws.cell(row=note, column=1, value="„dyżur” = sala dyżurna "
            f"({inst.duty_room}). Godziny przy dzieciach; zajęcia PPP i specjalistyczne poza tym grafikiem.")

    # 2. Oś dnia – sale
    ws2 = wb.create_sheet("Sale – oś dnia")
    row = 1
    gname = {g.id: g.name for g in inst.groups}
    who = {}
    for t in inst.teachers:
        for d in inst.days:
            for sg in sol.shifts[t.id][d]:
                for s in range(sg.start, sg.end):
                    who.setdefault((sg.location, d, s), []).append(initials(t.name))
    for d in inst.days:
        ws2.cell(row=row, column=1, value=d).font = Font(bold=True, size=12)
        row += 1
        _head(ws2, row, ["Sala", *[_t(inst, s) for s in range(inst.n_slots)]])
        row += 1
        for g in inst.groups:
            label = gname[g.id] + (" – SALA DYŻURNA" if g.id == inst.duty_room else "")
            ws2.cell(row=row, column=1, value=label).border = BOX
            for s in range(inst.n_slots):
                c = ws2.cell(row=row, column=2 + s, value=" ".join(who.get((g.id, d, s), [])))
                c.border = BOX
                c.alignment = Alignment(horizontal="center", wrap_text=True)
                if g.id == inst.duty_room:
                    c.fill = DUTY
                else:
                    a, z = sol.rooms[g.id][d]
                    c.fill = OPEN if a <= s < z else CLOSED
            row += 1
        ws2.cell(row=row, column=1, value="Dzieci w sali dyżurnej (szac.)").font = Font(italic=True)
        for s in range(inst.n_slots):
            kids = sol.duty_children[d, s]
            need = max(1, math.ceil(kids / inst.max_children_per_teacher - 1e-9))
            c = ws2.cell(row=row, column=2 + s, value=f"{kids:.0f} / {need} os.")
            c.alignment = Alignment(horizontal="center")
            c.font = Font(italic=True, size=9)
        row += 2
    ws2.column_dimensions["A"].width = 34
    for s in range(inst.n_slots):
        ws2.column_dimensions[get_column_letter(2 + s)].width = 9
    ws2.cell(row=row, column=1, value="Zielone: sala własna czynna. Szare: dzieci grupy są w sali dyżurnej. "
             "Żółte: sala dyżurna. Litery to inicjały nauczycieli.")

    # 3. Bilans
    ws3 = wb.create_sheet("Bilans godzin")
    b = balance(inst)
    rows = [
        ("Pensum wszystkich nauczycieli (h/tydz.)", b["pensum_razem_h"]),
        ("Minimalna obsada: sala dyżurna + sale własne (h/tydz.)", b["minimalna_obsada_h"]),
        ("Zapas na dodatkowe osoby na dyżurach i wspólną pracę (h/tydz.)", b["zapas_h"]),
    ]
    for i, (k, v) in enumerate(rows):
        ws3.cell(row=1 + i, column=1, value=k)
        ws3.cell(row=1 + i, column=2, value=v)
    _head(ws3, 5, ["Grupa", "Godziny nauczycieli przypisanych (h/tydz.)", "Sala własna czynna (h/tydz.)"])
    for i, g in enumerate(inst.groups):
        ws3.cell(row=6 + i, column=1, value=g.name)
        ws3.cell(row=6 + i, column=2, value=round(b["godziny_na_grupe"][g.id], 1))
        if g.id in sol.rooms:
            hrs = sum((z - a) * per for a, z in sol.rooms[g.id].values())
            ws3.cell(row=6 + i, column=3, value=hrs)
        else:
            ws3.cell(row=6 + i, column=3, value="sala dyżurna, cały dzień")
    ws3.column_dimensions["A"].width = 62
    ws3.column_dimensions["B"].width = 22
    ws3.column_dimensions["C"].width = 26

    # 4. Problemy
    ws4 = wb.create_sheet("Problemy")
    _head(ws4, 1, ["Problem"])
    if sol.problems:
        for i, p in enumerate(sol.problems):
            ws4.cell(row=2 + i, column=1, value=p.message)
    else:
        ws4.cell(row=2, column=1, value="Brak problemów: reguły twarde spełnione, pensum zgodne.")
    ws4.column_dimensions["A"].width = 90

    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    if comparison:
        title, rows, notes = comparison
        wc = wb.create_sheet("Porównanie", 0)
        wc.cell(row=1, column=1, value=title).font = Font(bold=True, size=13)
        _head(wc, 3, ["Miara", "Grafik dyrekcji", "Grafik z silnika"])
        for i, (k, a, b) in enumerate(rows):
            for j, v in enumerate((k, a, b)):
                c = wc.cell(row=4 + i, column=1 + j, value=v)
                c.border = BOX
                c.alignment = Alignment(wrap_text=True, vertical="top")
        r = 6 + len(rows)
        for n in notes:
            wc.cell(row=r, column=1, value=n).alignment = Alignment(wrap_text=True, vertical="top")
            wc.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
            wc.row_dimensions[r].height = 30
            r += 1
        wc.column_dimensions["A"].width = 58
        wc.column_dimensions["B"].width = 42
        wc.column_dimensions["C"].width = 42
    wb.save(out)
    return out
