import copy
import math
from pathlib import Path

import pytest
import yaml

from eduplan_solver.data import load, parse, to_min
from eduplan_solver.model import balance, solve
from eduplan_solver.report import export_excel

DATA = Path(__file__).resolve().parents[1] / "data" / "przyklad.yaml"


@pytest.fixture(scope="module")
def raw():
    return yaml.safe_load(DATA.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def solved(raw):
    inst = parse(copy.deepcopy(raw))
    return inst, solve(inst, time_limit=20, workers=4)


def test_balance_counts_pensum(raw):
    b = balance(parse(copy.deepcopy(raw)))
    assert b["pensum_razem_h"] == 291
    assert b["minimalna_obsada_h"] == 250


def test_sample_has_no_problems(solved):
    _, sol = solved
    assert sol.status in ("OPTIMAL", "FEASIBLE")
    assert sol.problems == []


def test_pensum_exact(solved):
    inst, sol = solved
    for t in inst.teachers:
        assert sol.teacher_slots[t.id] * inst.step / 60 == t.pensum, t.name


def test_one_continuous_block_and_day_length(solved):
    inst, sol = solved
    lo = inst.rules["dniowka_min_godzin"] * 60 / inst.step
    hi = inst.rules["dniowka_max_godzin"] * 60 / inst.step
    for t in inst.teachers:
        for d in inst.days:
            segs = sol.shifts[t.id][d]
            if not segs:
                continue
            for a, b in zip(segs, segs[1:]):
                assert a.end == b.start, f"{t.name} {d}: przerwa w dniówce"
            length = segs[-1].end - segs[0].start
            assert lo <= length <= hi, f"{t.name} {d}: {length} slotów"


def test_teachers_only_in_own_groups_or_duty_room(solved):
    inst, sol = solved
    for t in inst.teachers:
        allowed = set(t.groups) | {inst.duty_room}
        for d in inst.days:
            for sg in sol.shifts[t.id][d]:
                assert sg.location in allowed, f"{t.name} w {sg.location}"


def test_unavailability_respected(solved):
    inst, sol = solved
    joanna = next(t for t in inst.teachers if t.id == "N09")
    for sg in sol.shifts[joanna.id]["Śr"]:
        assert inst.slot_start(sg.start) >= to_min("08:00")
    olga = next(t for t in inst.teachers if t.id == "N13")
    for sg in sol.shifts[olga.id]["Pt"]:
        assert inst.slot_start(sg.end) <= to_min("13:00")


def test_every_open_room_and_duty_room_staffed(solved):
    inst, sol = solved
    for d in inst.days:
        for s in range(inst.n_slots):
            for g, by_day in sol.rooms.items():
                a, z = by_day[d]
                if a <= s < z:
                    assert sol.staff[g, d, s] >= 1, f"{g} {d} {inst.slot_label(s)}"
            need = max(1, math.ceil(sol.duty_children[d, s] / inst.max_children_per_teacher - 1e-9))
            assert sol.staff[inst.duty_room, d, s] >= need, f"dyżur {d} {inst.slot_label(s)}"


def test_rooms_open_minimum_hours(solved):
    inst, sol = solved
    for g, by_day in sol.rooms.items():
        for d, (a, z) in by_day.items():
            assert (z - a) * inst.step / 60 >= inst.rules["sala_min_godzin"]


def test_excel_export(solved, tmp_path):
    inst, sol = solved
    out = export_excel(inst, sol, tmp_path / "grafik.xlsx")
    assert out.exists() and out.stat().st_size > 5000


def test_shortage_is_reported_not_hidden(raw):
    """Gdy brakuje godzin, silnik zwraca grafik i nazywa braki zamiast zawodzić bez słowa."""
    data = copy.deepcopy(raw)
    data["nauczyciele"] = [t for t in data["nauczyciele"] if t["id"] not in ("N12", "N13")]
    data["nauczyciele"].append({"id": "N14", "imie": "Paula P.", "pensum": 22, "grupy": ["G6"]})
    inst = parse(data)
    sol = solve(inst, time_limit=15, workers=4)
    assert sol.shifts
    # Brakujące 18 h grupy 6 musi się pokazać: jako godziny ponad pensum albo jako brak obsady.
    assert any((p.kind == "pensum" and p.where == "N14" and p.amount > 0) or
               (p.kind == "brak_obsady" and p.where == "G6") for p in sol.problems)


# --- dane przedszkola i porównanie z grafikiem dyrekcji (bez uruchamiania solvera) ---
from eduplan_solver.compare import comparison_table, load_manual, metrics  # noqa: E402


def test_real_data_loads():
    for f in ("przedszkole.yaml", "przedszkole-od-stycznia.yaml"):
        inst = load(DATA.parent / f)
        assert inst.step == 15 and inst.shift_step == 30
        assert inst.duty_room == "G3"
        assert any(e.kind == "angielski" for e in inst.events)


def test_manual_schedule_metrics():
    inst = load(DATA.parent / "przedszkole.yaml")
    m = metrics(inst, load_manual(DATA.parent / "grafik_dyrekcji.yaml"))
    assert m.hours["T08"] == 34 and m.overtime["T08"] == 12
    assert m.substitution["T08"] == 12  # godziny w gr. I i II (wakat) i angielski
    assert m.groups["T08"] == ["G5"]  # zastępstwa nie liczą się do limitu grup
    assert len(m.double_bookings) == 1 and "Wt 11:00" in m.double_bookings[0]
    assert not m.coverage_gaps
    rows = comparison_table(inst, m, m)
    assert rows[0][1] == rows[0][2]
