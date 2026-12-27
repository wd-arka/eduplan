"""Wczytywanie i walidacja danych wejściowych silnika (plik YAML)."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import yaml


def to_min(hhmm: str) -> int:
    h, m = str(hhmm).split(":")
    return int(h) * 60 + int(m)


def to_hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


@dataclass
class Group:
    id: str
    name: str
    age: int
    children: int


@dataclass
class Unavailability:
    day: str
    before: int | None = None  # minuty od północy: niedostępna przed tą godziną
    after: int | None = None   # niedostępna od tej godziny
    whole_day: bool = False


@dataclass
class FixedBlock:
    day: str
    start: int
    end: int
    group: str


@dataclass
class Teacher:
    id: str
    name: str
    pensum: float
    groups: list[str]
    group_hours: dict[str, float] = field(default_factory=dict)
    homeroom: str | None = None
    unavailable: list[Unavailability] = field(default_factory=list)
    notes: str = ""
    fixed: list[FixedBlock] = field(default_factory=list)  # stałe godziny ustalone z góry
    outside_staffing: bool = False  # nie liczy się do obsady (np. nauczyciel współorganizujący)
    every_day: bool | None = None   # None = według reguły placówki
    substitute_groups: list[str] | None = None  # grupy, w których może brać zastępstwa doraźne
    max_extra_h: float | None = None  # maks. godzin ponad pensum (nadgodziny + zastępstwa)


@dataclass
class Event:
    """Stałe zajęcia w grupie o ustalonej porze.

    kind "angielski": prowadzi go `teacher`, który wtedy zapewnia obsadę sali;
    nauczyciel grupy ma okienko (czas poza pensum, bez przerywania dniówki).
    kind "religia" i inne: nauczyciel grupy zostaje w sali, wpis informacyjny.
    """
    kind: str
    group: str
    day: str
    start: int
    end: int
    teacher: str | None = None
    label: str = ""


@dataclass
class Instance:
    name: str
    open_min: int
    close_min: int
    step: int
    days: list[str]
    duty_room: str
    max_children_per_teacher: int
    arrivals: dict[int, float]
    departures: dict[int, float]
    rules: dict
    weights: dict
    groups: list[Group]
    teachers: list[Teacher]
    shift_step: int = 0  # zmiany zaczynają się i kończą co tyle minut (0 = co krok siatki)
    events: list[Event] = field(default_factory=list)

    # --- siatka czasu ---
    @property
    def n_slots(self) -> int:
        return (self.close_min - self.open_min) // self.step

    def slot_start(self, s: int) -> int:
        return self.open_min + s * self.step

    def slot_of(self, minutes: int) -> int:
        return (minutes - self.open_min) // self.step

    def slot_label(self, s: int) -> str:
        return to_hhmm(self.slot_start(s))

    def presence(self, s: int) -> float:
        """Część dzieci obecnych w przedszkolu w danym slocie."""
        t = self.slot_start(s)
        frac = 0.0 if self.arrivals else 1.0
        for k in sorted(self.arrivals):
            if t >= k:
                frac = self.arrivals[k]
        for k in sorted(self.departures):
            if t >= k:
                frac = min(frac, self.departures[k])
        return frac

    @property
    def group_by_id(self) -> dict[str, Group]:
        return {g.id: g for g in self.groups}


class InputError(ValueError):
    pass


def load(path: str | Path) -> Instance:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    return parse(raw)


def parse(raw: dict) -> Instance:
    p = raw["placowka"]
    r = raw.get("reguly", {})
    groups = [Group(g["id"], g.get("nazwa", g["id"]), int(g.get("wiek", 0)), int(g.get("dzieci", 0)))
              for g in raw["grupy"]]
    gids = {g.id for g in groups}
    days = list(p.get("dni", ["Pon", "Wt", "Śr", "Czw", "Pt"]))

    teachers = []
    for t in raw["nauczyciele"]:
        gr = t["grupy"]
        hours = {}
        if isinstance(gr, dict):
            hours = {k: float(v) for k, v in gr.items()}
            gr = list(gr.keys())
        unav = []
        for u in t.get("niedostepnosc", []) or []:
            if u["dzien"] not in days:
                raise InputError(f"{t['id']}: nieznany dzień {u['dzien']}")
            unav.append(Unavailability(
                day=u["dzien"],
                before=to_min(u["przed"]) if "przed" in u else None,
                after=to_min(u["po"]) if "po" in u else None,
                whole_day=bool(u.get("caly_dzien", False)),
            ))
        fixed = []
        for f in t.get("stale_godziny", []) or []:
            for d in (f["dni"] if "dni" in f else [f["dzien"]]):
                fixed.append(FixedBlock(d, to_min(f["od"]), to_min(f["do"]), f["grupa"]))
        teacher = Teacher(
            id=t["id"], name=t.get("imie", t["id"]), pensum=float(t["pensum"]),
            groups=list(gr), group_hours=hours, homeroom=t.get("wychowawca"),
            unavailable=unav, notes=t.get("uwagi", ""), fixed=fixed,
            outside_staffing=bool(t.get("poza_obsada", False)),
            every_day=t.get("codziennie"),
            substitute_groups=t.get("zastepstwa"),
            max_extra_h=t.get("maks_ponad_pensum"),
        )
        for g in teacher.groups:
            if g not in gids:
                raise InputError(f"{teacher.id}: nieznana grupa {g}")
        if teacher.homeroom and teacher.homeroom not in teacher.groups:
            raise InputError(f"{teacher.id}: wychowawca grupy, do której nie jest przypisany")
        teachers.append(teacher)

    inst = Instance(
        name=p.get("nazwa", "Placówka"),
        open_min=to_min(p.get("otwarcie", "06:30")),
        close_min=to_min(p.get("zamkniecie", "16:30")),
        step=int(p.get("krok_minut", 30)),
        days=days,
        duty_room=p["sala_dyzurna"],
        max_children_per_teacher=int(p.get("max_dzieci_na_nauczyciela", 25)),
        arrivals={to_min(k): float(v) for k, v in (p.get("przyjscia") or {}).items()},
        departures={to_min(k): float(v) for k, v in (p.get("wyjscia") or {}).items()},
        rules=r,
        weights=r.get("wagi", {}),
        groups=groups,
        teachers=teachers,
        shift_step=int(p.get("krok_zmian_minut", 0) or 0),
        events=[Event(e["typ"], e["grupa"], d, to_min(e["od"]), to_min(e["do"]), e.get("prowadzi"), e.get("opis", ""))
                for e in (raw.get("zajecia_stale") or []) for d in (e["dni"] if "dni" in e else [e["dzien"]])],
    )
    tids = {t.id for t in teachers}
    for e in inst.events:
        if e.group not in gids:
            raise InputError(f"Zajęcia {e.kind}: nieznana grupa {e.group}")
        if e.teacher and e.teacher not in tids:
            raise InputError(f"Zajęcia {e.kind}: nieznany nauczyciel {e.teacher}")
        if (e.start - inst.open_min) % inst.step or (e.end - inst.open_min) % inst.step:
            raise InputError(f"Zajęcia {e.kind} {e.day}: godziny poza siatką {inst.step} min")
    if inst.duty_room not in gids:
        raise InputError(f"Sala dyżurna {inst.duty_room} nie jest grupą")
    if (inst.close_min - inst.open_min) % inst.step:
        raise InputError("Godziny pracy placówki nie dzielą się na kroki siatki")
    for t in teachers:
        if abs(t.pensum * 60 / inst.step - round(t.pensum * 60 / inst.step)) > 1e-9:
            raise InputError(f"{t.id}: pensum {t.pensum} h nie mieści się w siatce {inst.step} min")
    return inst
