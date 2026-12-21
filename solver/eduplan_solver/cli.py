"""Uruchomienie: python -m eduplan_solver.cli data/przyklad.yaml --excel wynik/grafik.xlsx"""
from __future__ import annotations

import argparse
import sys

from .data import load
from .model import solve
from .report import export_excel, text_report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="EduPlan 2.0 – generator grafiku nauczycieli (prototyp)")
    ap.add_argument("dane", help="plik YAML z danymi placówki")
    ap.add_argument("--excel", help="ścieżka pliku .xlsx z wynikiem")
    ap.add_argument("--czas", type=float, default=30.0, help="limit czasu solvera w sekundach")
    ap.add_argument("--watki", type=int, default=4)
    args = ap.parse_args(argv)

    inst = load(args.dane)
    sol = solve(inst, time_limit=args.czas, workers=args.watki)
    print(text_report(inst, sol))
    if args.excel and sol.shifts:
        print(f"\nZapisano: {export_excel(inst, sol, args.excel)}")
    return 0 if sol.shifts else 2


if __name__ == "__main__":
    sys.exit(main())
