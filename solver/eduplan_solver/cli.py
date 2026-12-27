"""Uruchomienie: python -m eduplan_solver.cli data/przyklad.yaml --excel wynik/grafik.xlsx"""
from __future__ import annotations

import argparse
import sys

from .compare import comparison_table, load_manual, metrics, rows_from_solution
from .data import load
from .model import solve
from .report import export_excel, text_report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="EduPlan 2.0 – generator grafiku nauczycieli (prototyp)")
    ap.add_argument("dane", help="plik YAML z danymi placówki")
    ap.add_argument("--excel", help="ścieżka pliku .xlsx z wynikiem")
    ap.add_argument("--czas", type=float, default=30.0, help="limit czasu solvera w sekundach")
    ap.add_argument("--watki", type=int, default=4)
    ap.add_argument("--porownaj", help="plik YAML z grafikiem ułożonym ręcznie do porównania")
    args = ap.parse_args(argv)

    inst = load(args.dane)
    sol = solve(inst, time_limit=args.czas, workers=args.watki)
    print(text_report(inst, sol))
    comparison = None
    if args.porownaj and sol.shifts:
        manual_rows = load_manual(args.porownaj)
        manual = metrics(inst, manual_rows)
        auto = metrics(inst, rows_from_solution(inst, sol))
        rows = comparison_table(inst, manual, auto)
        notes = [f"Grafik dyrekcji: {x}" for x in manual.double_bookings + manual.coverage_gaps]
        notes += [f"Grafik z silnika: {x}" for x in auto.double_bookings + auto.coverage_gaps]
        print("\nPorównanie (grafik dyrekcji | grafik z silnika):")
        for k, a, b in rows:
            print(f"  {k}: {a} | {b}")
        for n in notes:
            print(f"  - {n}")
        comparison = (f"Porównanie z grafikiem ułożonym ręcznie – {inst.name}", rows, notes)
    if args.excel and sol.shifts:
        print(f"\nZapisano: {export_excel(inst, sol, args.excel, comparison)}")
    return 0 if sol.shifts else 2


if __name__ == "__main__":
    sys.exit(main())
