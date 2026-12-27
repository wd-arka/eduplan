"""Model grafiku tygodnia jako zadanie optymalizacji CP-SAT (Google OR-Tools).

Siatka czasu: dni x sloty (krok z danych, np. 15 lub 30 min). Główne zmienne:
  x[t, l, d, s]  nauczyciel t pracuje w sali l w dniu d w slocie s,
  open[g, d, s]  sala własna grupy g działa (jej dzieci nie są w sali dyżurnej).

Reguły twarde są ograniczeniami. Obsada i pensum mają zmienne "luzu" z karą,
dzięki czemu solver zawsze zwraca grafik, a każdy użyty luz to konkretny,
nazwany problem do pokazania dyrekcji (zamiast ogólnego "nie da się").
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from ortools.sat.python import cp_model

from .data import Instance, to_hhmm, to_min

DEFAULT_WEIGHTS = {
    "brak_obsady": 1000,
    "odchylenie_pensum": 500,       # godziny poniżej pensum
    "nadgodziny_w_limicie": 20,     # nadgodziny do limitu z reguł
    "nadgodziny_ponad_limit": 400,  # nadgodziny ponad limit
    "przekroczenie_fali": 20,
    "sprawiedliwosc_wczesnych": 15,
    "zmiana_sali": 6,
    "podzial_godzin": 4,
    "sala_otwarta": 3,
    "wychowawca_w_grupie": 1,
    "rownoczesne_otwarcia": 0,      # kara za dwie sale otwierane lub zamykane o tej samej godzinie
    "dniowka_ponad_max": 300,       # kara za każdy krok dniówki ponad maksimum
    "zastepstwa": 15,               # godziny doraźnych zastępstw w grupach z wakatem
    "praca_poza_grupa": 8,          # każdy krok pracy poza własnymi grupami (np. zastępstwo)
}


@dataclass
class Segment:
    location: str
    start: int  # slot
    end: int    # slot (wyłącznie)
    kind: str = "praca"  # "praca" albo rodzaj stałych zajęć, np. "angielski"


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
    shifts: dict[str, dict[str, list[Segment]]] = field(default_factory=dict)
    rooms: dict[str, dict[str, tuple[int, int]]] = field(default_factory=dict)
    staff: dict[tuple[str, str, int], int] = field(default_factory=dict)
    duty_children: dict[tuple[str, int], float] = field(default_factory=dict)
    problems: list[Problem] = field(default_factory=list)
    teacher_slots: dict[str, int] = field(default_factory=dict)
    teacher_group_slots: dict[tuple[str, str], int] = field(default_factory=dict)
    early_starts: dict[str, int] = field(default_factory=dict)
    extra_hours: dict[str, dict[str, float]] = field(default_factory=dict)  # nadgodziny / zastępstwa


def balance(inst: Instance) -> dict:
    """Bilans godzin przed generowaniem: czy pula pensum w ogóle wystarcza."""
    r = inst.rules
    day_h = (inst.close_min - inst.open_min) / 60
    room_min_h = float(r.get("sala_min_godzin", 8))
    other_rooms = [g for g in inst.groups if g.id != inst.duty_room]
    need_per_day = day_h + room_min_h * len(other_rooms)
    need = need_per_day * len(inst.days)
    staffing = [t for t in inst.teachers if not t.outside_staffing]
    available = sum(t.pensum for t in staffing)
    overtime_cap = float(r.get("nadgodziny_max_h", 0) or 0)
    per_group = {}
    for g in inst.groups:
        per_group[g.id] = sum(
            (t.group_hours.get(g.id, 0) if t.group_hours else t.pensum / len(t.groups))
            for t in staffing if g.id in t.groups
        )
    return {
        "pensum_razem_h": available,
        "minimalna_obsada_h": need,
        "zapas_h": available - need,
        "nadgodziny_dopuszczalne_h": overtime_cap * len(staffing),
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
    align = max(1, (inst.shift_step or inst.step) // inst.step)
    staffing = [t for t in inst.teachers if not t.outside_staffing]

    def slot_at(hhmm: str) -> int:
        return inst.slot_of(to_min(hhmm))

    def slots_h(h) -> int:
        return int(round(float(h) / per_slot_h))

    open_earliest = slot_at(r.get("sala_otwarcie_najwczesniej", "07:00"))
    open_latest = slot_at(r.get("sala_otwarcie_najpozniej", "08:30"))
    close_earliest = slot_at(r.get("sala_zamkniecie_najwczesniej", "15:00"))
    room_min_slots = slots_h(r.get("sala_min_godzin", 8))
    day_min = slots_h(r.get("dniowka_min_godzin", 3))
    day_max = slots_h(r.get("dniowka_max_godzin", 8))
    cap = int(r.get("max_nauczycieli_w_sali", 3))
    max_groups = int(r.get("max_grup_na_nauczyciela", 0) or 0)
    every_day_rule = bool(r.get("praca_codziennie", False))
    duty_for_all = bool(r.get("dyzur_dla_wszystkich", True))
    overtime_cap = slots_h(r.get("nadgodziny_max_h", 0) or 0)
    vacancy_groups = list(r.get("zastepstwa_w_grupach") or [])
    subst_cap = slots_h(r.get("zastepstwa_max_h", 0) or 0)

    def subst_groups(t):
        base = t.substitute_groups if t.substitute_groups is not None else vacancy_groups
        return [g for g in base if g not in t.groups]
    total_children = sum(g.children for g in inst.groups)
    duty_cap = max(cap, math.ceil(total_children / inst.max_children_per_teacher) + 1)

    # --- stałe zajęcia (angielski: prowadzący zapewnia obsadę, nauczyciel grupy ma okienko) ---
    lesson_room = {}     # (g, d, s) -> prowadzący
    lesson_teacher = {}  # (t, d, s) -> (grupa, rodzaj)
    for e in inst.events:
        if not e.teacher:
            continue
        for s in range(inst.slot_of(e.start), inst.slot_of(e.end)):
            lesson_room[e.group, e.day, s] = e.teacher
            lesson_teacher[e.teacher, e.day, s] = (e.group, e.kind)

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
                    if s % align:
                        m.Add(o == opened[g.id, d, s - 1])
                        m.Add(c == closed[g.id, d, s - 1])
                ro = m.NewBoolVar(f"open_{g.id}_{d}_{s}")
                m.Add(ro == o - c)
                room_open[g.id, d, s] = ro
                if (g.id, d, s) in lesson_room:
                    m.Add(ro == 1)
            m.Add(sum(room_open[g.id, d, s] for s in S) >= room_min_slots)

    penalties = []

    # --- nauczyciele ---
    x, work, block, start = {}, {}, {}, {}
    locs = {}
    for t in staffing:
        locs[t.id] = list(dict.fromkeys(t.groups + subst_groups(t) + ([duty] if duty_for_all else [])))
        fixed_slots = {}
        for f in t.fixed:
            for s in range(inst.slot_of(f.start), inst.slot_of(f.end)):
                fixed_slots[f.day, s] = f.group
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
            # okienko: angielski w grupie nauczyciela (sala obsadzona przez prowadzącego)
            hole_ok = {s for s in S if any((g, d, s) in lesson_room and lesson_room[g, d, s] != t.id
                                           for g in t.groups)}
            for s in S:
                lesson = (t.id, d, s) in lesson_teacher
                xs = []
                for l in locs[t.id]:
                    v = m.NewBoolVar(f"x_{t.id}_{l}_{d}_{s}")
                    x[t.id, l, d, s] = v
                    xs.append(v)
                    if s in blocked or lesson or (l, d, s) in lesson_room:
                        m.Add(v == 0)
                    elif (d, s) in fixed_slots:
                        m.Add(v == (1 if fixed_slots[d, s] == l else 0))
                    elif any(f.day == d for f in t.fixed):
                        m.Add(v == 0)
                    if l != duty:
                        m.AddImplication(v, room_open[l, d, s])
                    if s % align and s > 0 and not any(
                            k in lesson_room or k in lesson_teacher
                            for k in ((l, d, s), (l, d, s - 1), (t.id, d, s), (t.id, d, s - 1))):
                        m.Add(v == x[t.id, l, d, s - 1])
                ws = m.NewBoolVar(f"w_{t.id}_{d}_{s}")
                m.Add(sum(xs) + (1 if lesson else 0) == ws)
                work[t.id, d, s] = ws
                b = m.NewBoolVar(f"b_{t.id}_{d}_{s}")
                block[t.id, d, s] = b
                m.AddImplication(ws, b)
                if s not in hole_ok:
                    m.AddImplication(b, ws)
            # jeden ciągły blok pracy dziennie (okienko na angielskim go nie przerywa)
            for s in S:
                st = m.NewBoolVar(f"start_{t.id}_{d}_{s}")
                start[t.id, d, s] = st
                cur = block[t.id, d, s]
                if s > 0:
                    prev = block[t.id, d, s - 1]
                    m.AddImplication(st, cur)
                    m.AddImplication(st, prev.Not())
                    m.AddBoolOr([st, cur.Not(), prev])
                    if s % align:
                        m.Add(cur == prev)
                else:
                    m.Add(st == cur)
            m.Add(sum(start[t.id, d, s] for s in S) <= 1)
            works_day = m.NewBoolVar(f"day_{t.id}_{d}")
            m.Add(sum(start[t.id, d, s] for s in S) == works_day)
            if t.fixed:
                continue
            length = sum(work[t.id, d, s] for s in S)
            must_work = t.every_day if t.every_day is not None else (
                every_day_rule and t.pensum / len(D) >= day_min * per_slot_h)
            if must_work and not any(u.day == d and u.whole_day for u in t.unavailable):
                m.Add(works_day == 1)
            m.Add(length >= day_min * works_day)
            too_long = m.NewIntVar(0, inst.n_slots, f"long_{t.id}_{d}")
            m.Add(length <= day_max + too_long)
            penalties.append((w["dniowka_ponad_max"], too_long))
        # najwyżej N grup (stałe zajęcia, np. angielski, się nie liczą)
        if max_groups:
            used = []
            for l in t.groups:
                u = m.NewBoolVar(f"used_{t.id}_{l}")
                for d in D:
                    for s in S:
                        m.AddImplication(x[t.id, l, d, s], u)
                used.append(u)
            m.Add(sum(used) <= max_groups)

    # --- obsada sal ---
    cov_slack = {}
    staff = {}
    for d in D:
        for s in S:
            for g in other_rooms:
                st = sum(x[t.id, g.id, d, s] for t in staffing if (t.id, g.id, d, s) in x)
                staff[g.id, d, s] = st
                m.Add(st <= cap)
                if (g.id, d, s) in lesson_room:
                    continue  # salę obsadza prowadzący zajęcia
                sl = m.NewBoolVar(f"cov_{g.id}_{d}_{s}")
                cov_slack[g.id, d, s] = sl
                m.Add(st + sl >= room_open[g.id, d, s])
                penalties.append((w["brak_obsady"], sl))
            pres = inst.presence(s)
            const_kids = groups[duty].children * pres
            scaled = [int(round(100 * g.children * pres)) for g in other_rooms]
            kids_expr = int(round(100 * const_kids)) + sum(
                k * (1 - room_open[g.id, d, s]) for k, g in zip(scaled, other_rooms))
            st = sum(x[t.id, duty, d, s] for t in staffing if (t.id, duty, d, s) in x)
            staff[duty, d, s] = st
            m.Add(st <= duty_cap)
            sl = m.NewIntVar(0, duty_cap, f"cov_{duty}_{d}_{s}")
            cov_slack[duty, d, s] = sl
            m.Add(100 * inst.max_children_per_teacher * (st + sl) >= kids_expr)
            m.Add(st + sl >= 1)
            penalties.append((w["brak_obsady"], sl))

    # --- pensum i nadgodziny ---
    under, over = {}, {}
    for t in staffing:
        target = slots_h(t.pensum)
        total = sum(work[t.id, d, s] for d in D for s in S)
        u = m.NewIntVar(0, target, f"under_{t.id}")
        o_in = m.NewIntVar(0, overtime_cap, f"over_in_{t.id}")
        o_sub = m.NewIntVar(0, subst_cap, f"over_sub_{t.id}")
        o_out = m.NewIntVar(0, len(D) * inst.n_slots, f"over_out_{t.id}")
        m.Add(total + u - o_in - o_sub - o_out == target)
        # zastępstwa doraźne: tylko godziny w grupach z wakatem (także własnej) i stałe zajęcia
        in_vac = [x[t.id, g, d, s] for g in locs[t.id] if g in vacancy_groups for d in D for s in S]
        lessons = sum(1 for (tt, _, _) in lesson_teacher if tt == t.id)
        m.Add(o_sub <= sum(in_vac) + lessons)
        if t.max_extra_h is not None:
            m.Add(o_in + o_sub <= slots_h(t.max_extra_h))
        under[t.id], over[t.id] = u, (o_in, o_out, o_sub)
        penalties.append((w["odchylenie_pensum"], u))
        penalties.append((w["nadgodziny_w_limicie"], o_in))
        penalties.append((w["zastepstwa"], o_sub))
        penalties.append((w["nadgodziny_ponad_limit"], o_out))
        for g, hours in t.group_hours.items():
            tg = slots_h(hours)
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
                ex = m.NewIntVar(0, len(staffing), f"wave_{d}_{s}")
                m.Add(sum(start[t.id, d, s] for t in staffing) <= int(limit) + ex)
                penalties.append((w["przekroczenie_fali"], ex))

    # --- sale otwierane i zamykane po kolei (co 30 min, nie kilka naraz) ---
    if w["rownoczesne_otwarcia"]:
        for d in D:
            for s in range(1, inst.n_slots):
                if s % align:
                    continue
                for kind, var in (("o", opened), ("c", closed)):
                    changes = [var[g.id, d, s] - var[g.id, d, s - 1] for g in other_rooms]
                    ex = m.NewIntVar(0, len(other_rooms), f"same_{kind}_{d}_{s}")
                    m.Add(sum(changes) <= 1 + ex)
                    penalties.append((w["rownoczesne_otwarcia"], ex))

    # --- sprawiedliwy podział wczesnych zmian ---
    early_last = slot_at(r.get("wczesna_zmiana_do", "07:00"))
    max_early = m.NewIntVar(0, len(D), "max_early")
    for t in staffing:
        m.Add(max_early >= sum(start[t.id, d, s] for d in D for s in S if s <= early_last))
    penalties.append((w["sprawiedliwosc_wczesnych"], max_early))

    # --- przejścia między salami ---
    for t in staffing:
        for l in locs[t.id]:
            for d in D:
                for s in range(1, inst.n_slots):
                    e = m.NewBoolVar(f"enter_{t.id}_{l}_{d}_{s}")
                    m.Add(e >= x[t.id, l, d, s] - x[t.id, l, d, s - 1] - (1 - block[t.id, d, s - 1]))
                    penalties.append((w["zmiana_sali"], e))

    # --- praca we własnych grupach, zastępstwa tylko gdy potrzebne ---
    for t in staffing:
        for l in locs[t.id]:
            if l not in t.groups and l != duty:
                for d in D:
                    for s in S:
                        penalties.append((w["praca_poza_grupa"], x[t.id, l, d, s]))

    # --- sale własne czynne jak najdłużej (mniej przechodzenia dzieci) ---
    for v in room_open.values():
        penalties.append((-w["sala_otwarta"], v))

    m.Minimize(sum(c * v for c, v in penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(time_limit)
    solver.parameters.num_workers = int(workers)
    solver.parameters.random_seed = int(seed)
    code = solver.Solve(m)
    sol = Solution(status=solver.StatusName(code), objective=None, wall_time=solver.WallTime())
    if code not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return sol
    sol.objective = solver.ObjectiveValue()
    val = solver.Value

    for t in inst.teachers:
        sol.shifts[t.id] = {}
        if t.outside_staffing:
            for d in D:
                sol.shifts[t.id][d] = [Segment(f.group, inst.slot_of(f.start), inst.slot_of(f.end))
                                       for f in t.fixed if f.day == d]
            sol.teacher_slots[t.id] = sum(len(range(inst.slot_of(f.start), inst.slot_of(f.end))) for f in t.fixed)
            sol.early_starts[t.id] = 0
            continue
        for d in D:
            segs: list[Segment] = []
            for s in S:
                if (t.id, d, s) in lesson_teacher:
                    here, kind = lesson_teacher[t.id, d, s]
                else:
                    here, kind = next((l for l in locs[t.id] if val(x[t.id, l, d, s])), None), "praca"
                if here is None:
                    continue
                if segs and segs[-1].location == here and segs[-1].kind == kind and segs[-1].end == s:
                    segs[-1].end = s + 1
                else:
                    segs.append(Segment(here, s, s + 1, kind))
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
                sol.staff[l, d, s] = int(val(staff[l, d, s])) if not isinstance(staff[l, d, s], int) else staff[l, d, s]
            pres = inst.presence(s)
            sol.duty_children[d, s] = groups[duty].children * pres + sum(
                g.children * pres * (1 - val(room_open[g.id, d, s])) for g in other_rooms)

    # --- problemy (użyte luzy) ---
    for (l, d, s), sl in cov_slack.items():
        v = val(sl)
        if v:
            sol.problems.append(Problem("brak_obsady", d, l, s, s + 1, v, ""))
    cap_h = overtime_cap * per_slot_h
    for t in staffing:
        if val(under[t.id]):
            sol.problems.append(Problem("pensum", None, t.id, None, None, -val(under[t.id]) * per_slot_h,
                                        f"{t.name}: {val(under[t.id]) * per_slot_h:g} h poniżej pensum"))
        o_in, o_out, o_sub = (val(v) for v in over[t.id])
        sol.extra_hours[t.id] = {"nadgodziny": o_in * per_slot_h, "zastepstwa": o_sub * per_slot_h,
                                 "ponad_limit": o_out * per_slot_h}
        if o_out:
            tot = (o_in + o_sub + o_out) * per_slot_h
            sol.problems.append(Problem("pensum", None, t.id, None, None, tot,
                                        f"{t.name}: {tot:g} h ponad pensum, z tego {o_out * per_slot_h:g} h ponad "
                                        f"limity (nadgodziny {cap_h:g} h, zastępstwa {subst_cap * per_slot_h:g} h)"))
    for t in staffing:
        for d in D:
            n = sum(val(work[t.id, d, s]) for s in S)
            if n > day_max and not t.fixed:
                sol.problems.append(Problem("dniowka", d, t.id, None, None, n * per_slot_h,
                                            f"{t.name}, {d}: dniówka {n * per_slot_h:g} h (maks. {day_max * per_slot_h:g} h)"))
    _merge_coverage_problems(inst, sol)
    return sol


def _merge_coverage_problems(inst: Instance, sol: Solution) -> None:
    """Łączy sąsiednie sloty z brakiem obsady w jeden komunikat."""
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
