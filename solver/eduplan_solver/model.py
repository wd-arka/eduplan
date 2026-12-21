"""Model grafiku tygodnia jako zadanie optymalizacji CP-SAT (Google OR-Tools).

Siatka czasu: dni x sloty (domyślnie 30 min). Główne zmienne:
  x[t, l, d, s]  nauczyciel t pracuje w sali l w dniu d w slocie s,
  open[g, d, s]  sala własna grupy g działa samodzielnie (dzieci nie są w sali dyżurnej).

Reguły twarde są ograniczeniami. Obsada i pensum mają zmienne "luzu" z wysoką karą,
dzięki czemu solver zawsze zwraca grafik, a każdy użyty luz to konkretny,
nazwany problem do pokazania dyrekcji (zamiast ogólnego "nie da się").
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from ortools.sat.python import cp_model

from .data import Instance, to_min

DEFAULT_WEIGHTS = {
    "brak_obsady": 1000,
    "odchylenie_pensum": 500,
    "przekroczenie_fali": 20,
    "sprawiedliwosc_wczesnych": 15,
    "zmiana_sali": 6,
    "podzial_godzin": 4,
    "sala_otwarta": 3,
    "wychowawca_w_grupie": 1,
}


@dataclass
class Segment:
    location: str
    start: int  # slot
    end: int    # slot (wyłącznie)


@dataclass
class Problem:
    kind: str
    day: str | None
    where: str | None
    start: int | None
    end: int | None
    amount: float
    message: str


@dataclass
class Solution:
    status: str
    objective: float | None
    wall_time: float
    # teacher_id -> day -> lista segmentów (zwykle jeden blok, czasem z przejściem do innej sali)
    shifts: dict[str, dict[str, list[Segment]]] = field(default_factory=dict)
    # group_id -> day -> (slot otwarcia, slot zamknięcia) sali własnej
    rooms: dict[str, dict[str, tuple[int, int]]] = field(default_factory=dict)
    # (location, day, slot) -> liczba nauczycieli
    staff: dict[tuple[str, str, int], int] = field(default_factory=dict)
    duty_children: dict[tuple[str, int], float] = field(default_factory=dict)
    problems: list[Problem] = field(default_factory=list)
    teacher_slots: dict[str, int] = field(default_factory=dict)
    teacher_group_slots: dict[tuple[str, str], int] = field(default_factory=dict)
    early_starts: dict[str, int] = field(default_factory=dict)


def balance(inst: Instance) -> dict:
    """Bilans godzin przed generowaniem: czy pula pensum w ogóle wystarcza."""
    r = inst.rules
    day_h = (inst.close_min - inst.open_min) / 60
    room_min_h = float(r.get("sala_min_godzin", 8))
    other_rooms = [g for g in inst.groups if g.id != inst.duty_room]
    need_per_day = day_h + room_min_h * len(other_rooms)
    need = need_per_day * len(inst.days)
    available = sum(t.pensum for t in inst.teachers)
    per_group = {}
    for g in inst.groups:
        per_group[g.id] = sum(
            (t.group_hours.get(g.id) if t.group_hours else t.pensum / len(t.groups))
            for t in inst.teachers if g.id in t.groups
        )
    return {
        "pensum_razem_h": available,
        "minimalna_obsada_h": need,
        "zapas_h": available - need,
        "godziny_na_grupe": per_group,
        "godziny_sali_wlasnej_min_tydz": room_min_h * len(inst.days),
    }


def solve(inst: Instance, time_limit: float = 30.0, workers: int = 4, seed: int = 1) -> Solution:
    r = inst.rules
    w = {**DEFAULT_WEIGHTS, **(inst.weights or {})}
    m = cp_model.CpModel()
    S = range(inst.n_slots)
    D = inst.days
    duty = inst.duty_room
    groups = {g.id: g for g in inst.groups}
    other_rooms = [g for g in inst.groups if g.id != duty]
    per_slot_h = inst.step / 60

    def slot_at(hhmm: str) -> int:
        return inst.slot_of(to_min(hhmm))

    open_earliest = slot_at(r.get("sala_otwarcie_najwczesniej", "07:00"))
    open_latest = slot_at(r.get("sala_otwarcie_najpozniej", "08:30"))
    close_earliest = slot_at(r.get("sala_zamkniecie_najwczesniej", "15:00"))
    room_min_slots = int(round(float(r.get("sala_min_godzin", 8)) / per_slot_h))
    day_min = int(round(float(r.get("dniowka_min_godzin", 3)) / per_slot_h))
    day_max = int(round(float(r.get("dniowka_max_godzin", 8)) / per_slot_h))
    cap = int(r.get("max_nauczycieli_w_sali", 3))
    total_children = sum(g.children for g in inst.groups)
    duty_cap = max(cap, math.ceil(total_children / inst.max_children_per_teacher) + 1)

    # --- sale własne: przedział [otwarcie, zamknięcie) w każdym dniu ---
    opened, closed, room_open = {}, {}, {}
    for g in other_rooms:
        for d in D:
            for s in S:
                o = m.NewBoolVar(f"opened_{g.id}_{d}_{s}")
                c = m.NewBoolVar(f"closed_{g.id}_{d}_{s}")
                opened[g.id, d, s], closed[g.id, d, s] = o, c
                if s < open_earliest:
                    m.Add(o == 0)
                if s >= open_latest:
                    m.Add(o == 1)
                if s < close_earliest:
                    m.Add(c == 0)
                m.AddImplication(c, o)
                if s > 0:
                    m.AddImplication(opened[g.id, d, s - 1], o)
                    m.AddImplication(closed[g.id, d, s - 1], c)
                ro = m.NewBoolVar(f"open_{g.id}_{d}_{s}")
                m.Add(ro == o - c)
                room_open[g.id, d, s] = ro
            m.Add(sum(room_open[g.id, d, s] for s in S) >= room_min_slots)

    # --- nauczyciele ---
    x, work, start = {}, {}, {}
    locs = {}
    for t in inst.teachers:
        locs[t.id] = list(dict.fromkeys(t.groups + [duty]))
        for d in D:
            blocked = set()
            for u in t.unavailable:
                if u.day != d:
                    continue
                for s in S:
                    st = inst.slot_start(s)
                    if u.whole_day or (u.before is not None and st < u.before) or \
                            (u.after is not None and st + inst.step > u.after):
                        blocked.add(s)
            for s in S:
                ws = m.NewBoolVar(f"w_{t.id}_{d}_{s}")
                work[t.id, d, s] = ws
                xs = []
                for l in locs[t.id]:
                    v = m.NewBoolVar(f"x_{t.id}_{l}_{d}_{s}")
                    x[t.id, l, d, s] = v
                    xs.append(v)
                    if s in blocked:
                        m.Add(v == 0)
                    if l != duty:
                        # w zamkniętej sali własnej nie ma dzieci, więc nie ma pracy
                        m.AddImplication(v, room_open[l, d, s])
                m.Add(sum(xs) == ws)
            # jeden ciągły blok pracy dziennie
            for s in S:
                st = m.NewBoolVar(f"start_{t.id}_{d}_{s}")
                start[t.id, d, s] = st
                prev = work[t.id, d, s - 1] if s > 0 else None
                m.AddImplication(st, work[t.id, d, s])
                if prev is not None:
                    m.AddImplication(st, prev.Not())
                    m.AddBoolOr([st, work[t.id, d, s].Not(), prev])
                else:
                    m.AddBoolOr([st, work[t.id, d, s].Not()])
            m.Add(sum(start[t.id, d, s] for s in S) <= 1)
            works_day = m.NewBoolVar(f"day_{t.id}_{d}")
            m.Add(sum(start[t.id, d, s] for s in S) == works_day)
            length = sum(work[t.id, d, s] for s in S)
            m.Add(length >= day_min * works_day)
            m.Add(length <= day_max)

    penalties = []

    # --- obsada sal ---
    cov_slack = {}
    staff = {}
    for d in D:
        for s in S:
            for g in other_rooms:
                st = sum(x[t.id, g.id, d, s] for t in inst.teachers if (t.id, g.id, d, s) in x)
                staff[g.id, d, s] = st
                m.Add(st <= cap)
                sl = m.NewBoolVar(f"cov_{g.id}_{d}_{s}")
                cov_slack[g.id, d, s] = sl
                m.Add(st + sl >= room_open[g.id, d, s])
                penalties.append((w["brak_obsady"], sl))
            # sala dyżurna: dzieci własnej grupy + dzieci grup, których sale są zamknięte
            pres = inst.presence(s)
            const_kids = groups[duty].children * pres
            scaled = [int(round(100 * g.children * pres)) for g in other_rooms]
            kids_expr = int(round(100 * const_kids)) + sum(
                k * (1 - room_open[g.id, d, s]) for k, g in zip(scaled, other_rooms))
            st = sum(x[t.id, duty, d, s] for t in inst.teachers)
            staff[duty, d, s] = st
            m.Add(st <= duty_cap)
            sl = m.NewIntVar(0, duty_cap, f"cov_{duty}_{d}_{s}")
            cov_slack[duty, d, s] = sl
            m.Add(100 * inst.max_children_per_teacher * (st + sl) >= kids_expr)
            m.Add(st + sl >= 1)  # placówka otwarta = co najmniej jeden nauczyciel
            penalties.append((w["brak_obsady"], sl))

    # --- pensum ---
    under, over = {}, {}
    for t in inst.teachers:
        target = int(round(t.pensum / per_slot_h))
        total = sum(work[t.id, d, s] for d in D for s in S)
        u = m.NewIntVar(0, target, f"under_{t.id}")
        o = m.NewIntVar(0, 10 * len(D) * inst.n_slots, f"over_{t.id}")
        m.Add(total + u - o == target)
        under[t.id], over[t.id] = u, o
        penalties.append((w["odchylenie_pensum"], u))
        penalties.append((w["odchylenie_pensum"], o))
        # podział godzin między grupy (nauczyciel chodzący)
        for g, hours in t.group_hours.items():
            tg = int(round(hours / per_slot_h))
            in_g = sum(x[t.id, g, d, s] for d in D for s in S)
            dev = m.NewIntVar(0, len(D) * inst.n_slots, f"split_{t.id}_{g}")
            m.Add(dev >= in_g - tg)
            m.Add(dev >= tg - in_g)
            penalties.append((w["podzial_godzin"], dev))
        if t.homeroom:
            for d in D:
                for s in S:
                    penalties.append((-w["wychowawca_w_grupie"], x[t.id, t.homeroom, d, s]))

    # --- fale przyjść ---
    for d in D:
        for hhmm, limit in (r.get("fale_przyjsc") or {}).items():
            s = slot_at(hhmm)
            if 0 <= s < inst.n_slots:
                ex = m.NewIntVar(0, len(inst.teachers), f"wave_{d}_{s}")
                m.Add(sum(start[t.id, d, s] for t in inst.teachers) <= int(limit) + ex)
                penalties.append((w["przekroczenie_fali"], ex))

    # --- sprawiedliwy podział wczesnych zmian ---
    early_last = slot_at(r.get("wczesna_zmiana_do", "07:00"))
    max_early = m.NewIntVar(0, len(D), "max_early")
    early = {}
    for t in inst.teachers:
        e = sum(start[t.id, d, s] for d in D for s in S if s <= early_last)
        early[t.id] = e
        m.Add(max_early >= e)
    penalties.append((w["sprawiedliwosc_wczesnych"], max_early))

    # --- przejścia między salami ---
    for t in inst.teachers:
        for l in locs[t.id]:
            for d in D:
                for s in range(1, inst.n_slots):
                    e = m.NewBoolVar(f"enter_{t.id}_{l}_{d}_{s}")
                    m.Add(e >= x[t.id, l, d, s] - x[t.id, l, d, s - 1] - (1 - work[t.id, d, s - 1]))
                    penalties.append((w["zmiana_sali"], e))

    # --- sale własne czynne jak najdłużej ---
    for v in room_open.values():
        penalties.append((-w["sala_otwarta"], v))

    m.Minimize(sum(c * v for c, v in penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(time_limit)
    solver.parameters.num_workers = int(workers)
    solver.parameters.random_seed = int(seed)
    code = solver.Solve(m)
    status = solver.StatusName(code)
    sol = Solution(status=status, objective=None, wall_time=solver.WallTime())
    if code not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return sol
    sol.objective = solver.ObjectiveValue()
    val = solver.Value

    for t in inst.teachers:
        sol.shifts[t.id] = {}
        for d in D:
            segs: list[Segment] = []
            for s in S:
                here = next((l for l in locs[t.id] if val(x[t.id, l, d, s])), None)
                if here is None:
                    continue
                if segs and segs[-1].location == here and segs[-1].end == s:
                    segs[-1].end = s + 1
                else:
                    segs.append(Segment(here, s, s + 1))
            sol.shifts[t.id][d] = segs
        sol.teacher_slots[t.id] = sum(val(work[t.id, d, s]) for d in D for s in S)
        for g in locs[t.id]:
            sol.teacher_group_slots[t.id, g] = sum(val(x[t.id, g, d, s]) for d in D for s in S)
        sol.early_starts[t.id] = sum(val(start[t.id, d, s]) for d in D for s in S if s <= early_last)

    for g in other_rooms:
        sol.rooms[g.id] = {}
        for d in D:
            on = [s for s in S if val(room_open[g.id, d, s])]
            sol.rooms[g.id][d] = (min(on), max(on) + 1) if on else (0, 0)
    for d in D:
        for s in S:
            for l in [g.id for g in inst.groups]:
                sol.staff[l, d, s] = int(val(staff[l, d, s]))
            pres = inst.presence(s)
            kids = groups[duty].children * pres + sum(
                g.children * pres * (1 - val(room_open[g.id, d, s])) for g in other_rooms)
            sol.duty_children[d, s] = kids

    # --- problemy (użyte luzy) ---
    for (l, d, s), sl in cov_slack.items():
        v = val(sl)
        if v:
            sol.problems.append(Problem(
                "brak_obsady", d, l, s, s + 1, v,
                f"{d} {inst.slot_label(s)}–{inst.slot_label(s + 1) if s + 1 < inst.n_slots else _hhmm_end(inst)}: "
                f"brakuje {v} nauczyciela(-i) w sali {groups[l].name}"))
    for t in inst.teachers:
        if val(under[t.id]):
            sol.problems.append(Problem("pensum", None, t.id, None, None, -val(under[t.id]) * per_slot_h,
                                        f"{t.name}: {val(under[t.id]) * per_slot_h:g} h poniżej pensum"))
        if val(over[t.id]):
            sol.problems.append(Problem("pensum", None, t.id, None, None, val(over[t.id]) * per_slot_h,
                                        f"{t.name}: {val(over[t.id]) * per_slot_h:g} h ponad pensum"))
    _merge_coverage_problems(inst, sol)
    return sol


def _hhmm_end(inst: Instance) -> str:
    from .data import to_hhmm
    return to_hhmm(inst.close_min)


def _merge_coverage_problems(inst: Instance, sol: Solution) -> None:
    """Łączy sąsiednie sloty z brakiem obsady w jeden komunikat."""
    from .data import to_hhmm
    groups = {g.id: g for g in inst.groups}
    cov = sorted((p for p in sol.problems if p.kind == "brak_obsady"),
                 key=lambda p: (inst.days.index(p.day), p.where, p.start))
    rest = [p for p in sol.problems if p.kind != "brak_obsady"]
    merged: list[Problem] = []
    for p in cov:
        last = merged[-1] if merged else None
        if last and last.day == p.day and last.where == p.where and last.end == p.start and last.amount == p.amount:
            last.end = p.end
        else:
            merged.append(Problem(p.kind, p.day, p.where, p.start, p.end, p.amount, ""))
    for p in merged:
        p.message = (f"{p.day} {inst.slot_label(p.start)}–{to_hhmm(inst.slot_start(p.end))}: "
                     f"brakuje {p.amount:g} nauczyciela(-i) w sali {groups[p.where].name}")
    sol.problems = merged + rest
