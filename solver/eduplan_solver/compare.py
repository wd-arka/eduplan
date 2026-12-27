"""Porównanie grafiku z silnika z grafikiem ułożonym ręcznie (ta sama miara dla obu)."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from .data import Instance, to_hhmm, to_min
from .model import Solution


@dataclass
class Row:
    teacher: str
    day: str
    start: int  # minuty
    end: int
    group: str
    kind: str = "praca"


@dataclass
class Metrics:
    hours: dict[str, float] = field(default_factory=dict)
    overtime: dict[str, float] = field(default_factory=dict)
    regular_over: dict[str, float] = field(default_factory=dict)
    substitution: dict[str, float] = field(default_factory=dict)
    groups: dict[str, list[str]] = field(default_factory=dict)
    day_lengths: dict[str, list[float]] = field(default_factory=dict)
    early: dict[str, int] = field(default_factory=dict)
    room_hours: dict[str, float] = field(default_factory=dict)
    room_windows: dict[str, dict[str, tuple[int, int]]] = field(default_factory=dict)
    double_bookings: list[str] = field(default_factory=list)
    coverage_gaps: list[str] = field(default_factory=list)
    duty_overload: list[str] = field(default_factory=list)
    same_time_changes: int = 0


def load_manual(path: str | Path) -> list[Row]:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    rows = []
    for tid, days in raw.items():
        for d, segs in days.items():
            for sg in segs:
                rows.append(Row(tid, d, to_min(sg[0]), to_min(sg[1]), sg[2], sg[3] if len(sg) > 3 else "praca"))
    return rows


def rows_from_solution(inst: Instance, sol: Solution) -> list[Row]:
    rows = []
    for tid, days in sol.shifts.items():
        for d, segs in days.items():
            for sg in segs:
                rows.append(Row(tid, d, inst.slot_start(sg.start), inst.slot_start(sg.end), sg.location, sg.kind))
    return rows


def metrics(inst: Instance, rows: list[Row]) -> Metrics:
    mt = Metrics()
    step = inst.step
    teachers = {t.id: t for t in inst.teachers}
    staffing = {t.id for t in inst.teachers if not t.outside_staffing}
    vacancies = set(inst.rules.get("zastepstwa_w_grupach") or [])
    for t in inst.teachers:
        mine = [r for r in rows if r.teacher == t.id]
        h = sum(r.end - r.start for r in mine) / 60
        mt.hours[t.id] = h
        extra = max(0.0, h - t.pensum)
        mt.overtime[t.id] = extra
        subst_pool = sum(r.end - r.start for r in mine if r.group in vacancies or r.kind != "praca") / 60
        mt.substitution[t.id] = min(extra, subst_pool)
        mt.regular_over[t.id] = extra - mt.substitution[t.id]
        # do limitu grup nie liczą się zastępstwa doraźne w cudzych grupach z wakatem
        mt.groups[t.id] = sorted({r.group for r in mine if r.kind == "praca"
                                  and (r.group in t.groups or r.group not in vacancies)})
        lens, early = [], 0
        for d in inst.days:
            day = [r for r in mine if r.day == d]
            if day:
                lens.append(sum(r.end - r.start for r in day) / 60)
                if min(r.start for r in day) <= to_min(inst.rules.get("wczesna_zmiana_do", "07:00")):
                    early += 1
        mt.day_lengths[t.id] = lens
        mt.early[t.id] = early
        # ta sama osoba w dwóch miejscach naraz
        for d in inst.days:
            day = sorted((r for r in mine if r.day == d), key=lambda r: r.start)
            for a in range(len(day)):
                for b in range(a + 1, len(day)):
                    lo, hi = max(day[a].start, day[b].start), min(day[a].end, day[b].end)
                    if lo < hi:
                        mt.double_bookings.append(
                            f"{t.name}, {d} {to_hhmm(lo)}–{to_hhmm(hi)}: jednocześnie w {day[a].group} i {day[b].group}")

    others = [g for g in inst.groups if g.id != inst.duty_room]
    for g in inst.groups:
        mt.room_windows[g.id] = {}
        total = 0
        for d in inst.days:
            rr = [r for r in rows if r.group == g.id and r.day == d and r.teacher in staffing]
            if g.id == inst.duty_room:
                a, z = inst.open_min, inst.close_min
            elif rr:
                a, z = min(r.start for r in rr), max(r.end for r in rr)
            else:
                a = z = 0
            mt.room_windows[g.id][d] = (a, z)
            total += z - a
            # luka w obsadzie w czasie pracy sali
            t = a
            gap_start = None
            while t < z:
                staffed = any(r.start <= t < r.end for r in rr)
                if not staffed and gap_start is None:
                    gap_start = t
                if staffed and gap_start is not None:
                    mt.coverage_gaps.append(f"{d} {to_hhmm(gap_start)}–{to_hhmm(t)}: {g.name} bez nauczyciela")
                    gap_start = None
                t += step
            if gap_start is not None:
                mt.coverage_gaps.append(f"{d} {to_hhmm(gap_start)}–{to_hhmm(z)}: {g.name} bez nauczyciela")
        mt.room_hours[g.id] = total / 60

    # obciążenie sali dyżurnej wg profilu przyjść i wyjść
    duty = inst.group_by_id[inst.duty_room]
    for d in inst.days:
        for s in range(inst.n_slots):
            t = inst.slot_start(s)
            pres = inst.presence(s)
            kids = duty.children * pres + sum(
                g.children * pres for g in others
                if not (mt.room_windows[g.id][d][0] <= t < mt.room_windows[g.id][d][1]))
            staff = sum(1 for r in rows if r.group == inst.duty_room and r.day == d and r.start <= t < r.end
                        and r.teacher in staffing)
            need = max(1, math.ceil(kids / inst.max_children_per_teacher - 1e-9))
            if staff < need:
                mt.duty_overload.append(f"{d} {to_hhmm(t)}: ok. {kids:.0f} dzieci w sali dyżurnej, nauczycieli {staff}")

    for d in inst.days:
        for kind in (0, 1):
            times = [mt.room_windows[g.id][d][kind] for g in others if mt.room_windows[g.id][d][1]]
            mt.same_time_changes += sum(times.count(v) - 1 for v in set(times))
    return mt


def comparison_table(inst: Instance, manual: Metrics, auto: Metrics) -> list[tuple[str, str, str]]:
    staff = [t for t in inst.teachers if not t.outside_staffing]
    cap = float(inst.rules.get("nadgodziny_max_h", 0) or 0)
    maxg = int(inst.rules.get("max_grup_na_nauczyciela", 0) or 0)
    lo = float(inst.rules.get("dniowka_min_godzin", 0))
    hi = float(inst.rules.get("dniowka_max_godzin", 24))

    def over_total(m):
        return sum(m.overtime[t.id] for t in staff)

    scap = float(inst.rules.get("zastepstwa_max_h", 0) or 0)

    def over_cap(m):
        return [t.name for t in staff
                if m.regular_over[t.id] > cap + 1e-9 or m.substitution[t.id] > scap + 1e-9]

    def subst_total(m):
        return sum(m.substitution[t.id] for t in staff)

    def too_many_groups(m):
        return [t.name for t in staff if maxg and len(m.groups[t.id]) > maxg]

    def long_days(m):
        return sum(1 for t in staff for x in m.day_lengths[t.id] if x > hi + 1e-9)

    def short_days(m):
        return sum(1 for t in staff for x in m.day_lengths[t.id] if x < lo - 1e-9)

    def early_spread(m):
        vals = [m.early[t.id] for t in staff]
        return f"{min(vals)}–{max(vals)}"

    def own_room(m):
        return sum(v for g, v in m.room_hours.items() if g != inst.duty_room)

    def fmt_list(xs):
        return f"{len(xs)}" + (f" ({', '.join(xs)})" if xs else "")

    return [
        ("Godziny ponad pensum razem (h/tydz.)", f"{over_total(manual):g}", f"{over_total(auto):g}"),
        ("  w tym zastępstwa doraźne za wakaty", f"{subst_total(manual):g}", f"{subst_total(auto):g}"),
        (f"Osoby ponad limit ({cap:g} h nadgodzin, {scap:g} h zastępstw)", fmt_list(over_cap(manual)),
         fmt_list(over_cap(auto))),
        (f"Osoby w więcej niż {maxg} grupach (bez zastępstw i angielskiego)", fmt_list(too_many_groups(manual)),
         fmt_list(too_many_groups(auto))),
        (f"Dniówki dłuższe niż {hi:g} h", f"{long_days(manual)}", f"{long_days(auto)}"),
        (f"Dniówki krótsze niż {lo:g} h", f"{short_days(manual)}", f"{short_days(auto)}"),
        ("Ta sama osoba w dwóch miejscach naraz", f"{len(manual.double_bookings)}", f"{len(auto.double_bookings)}"),
        ("Luki w obsadzie sal", f"{len(manual.coverage_gaps)}", f"{len(auto.coverage_gaps)}"),
        ("Sale własne czynne razem (h/tydz.)", f"{own_room(manual):g}", f"{own_room(auto):g}"),
        ("Sale otwierane lub zamykane o tej samej godzinie", f"{manual.same_time_changes}", f"{auto.same_time_changes}"),
        ("Wczesne zmiany na osobę (do 7:00)", early_spread(manual), early_spread(auto)),
        ("Przeciążenie sali dyżurnej (wg profilu dzieci)", f"{len(manual.duty_overload)}", f"{len(auto.duty_overload)}"),
    ]
