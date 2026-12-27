# EduPlan 2.0 – silnik grafiku (prototyp)

Silnik układa tygodniowy grafik nauczycieli przedszkola za pomocą solvera
[Google OR-Tools CP-SAT](https://developers.google.com/optimization). Opisujemy reguły,
a solver szuka najlepszego grafiku dla całego tygodnia naraz.

## Uruchomienie

```bash
cd solver
pip install -r requirements.txt
python -m eduplan_solver.cli data/przyklad.yaml --excel wynik/grafik.xlsx
python -m pytest -q
```

Wynik: raport w konsoli i plik Excel z arkuszami „Grafik tygodnia”, „Sale – oś dnia”,
„Bilans godzin” i „Problemy”.

## Reguły

Twarde (zawsze spełnione):

- nauczyciel pracuje tylko w swoich grupach albo w sali dyżurnej, w jednym miejscu naraz;
- dniówka to jeden ciągły blok, od `dniowka_min_godzin` do `dniowka_max_godzin`;
- sala własna grupy działa w jednym ciągłym przedziale, otwiera się między
  `sala_otwarcie_najwczesniej` a `sala_otwarcie_najpozniej`, zamyka nie wcześniej niż
  `sala_zamkniecie_najwczesniej` i działa co najmniej `sala_min_godzin`;
- dzieci grup z zamkniętą salą są w sali dyżurnej, a jej obsada wynika z liczby dzieci
  (profil `przyjscia` / `wyjscia`) i `max_dzieci_na_nauczyciela`;
- niedostępności nauczycieli.

Obsada i pensum mają zmienne „luzu” z wysoką karą. Solver zawsze zwraca grafik, a każdy
użyty luz trafia do arkusza „Problemy” jako konkretny komunikat, np.
„Wt 15:00–15:30: brakuje 1 nauczyciela w sali Grupa 4” albo „Paula P.: 18 h ponad pensum”.

Miękkie (optymalizowane, wagi w `reguly.wagi`): fale przyjść, sprawiedliwy podział
wczesnych zmian, mało przejść między salami, podział godzin nauczyciela chodzącego,
sale własne czynne jak najdłużej, wychowawca we własnej grupie.

## Status

Prototyp na danych przykładowych. Reguły i wagi zostaną dostosowane po odpowiedziach
dyrekcji i porównaniu z prawdziwym grafikiem.

## Dane przedszkola i porównanie z grafikiem dyrekcji

- `data/przedszkole.yaml` – skład wg grafiku od 16.11.2026 i odpowiedzi dyrekcji (nauczyciele oznaczeni inicjałami, założenia opisane komentarzem `ZAŁOŻENIE`).
- `data/przedszkole-od-stycznia.yaml` – wariant z dodatkowym wakatem w gr. IV.
- `data/grafik_dyrekcji.yaml` – grafik ułożony ręcznie, do porównania.

```bash
python -m eduplan_solver.cli data/przedszkole.yaml --czas 200 \
  --porownaj data/grafik_dyrekcji.yaml --excel wynik/listopad.xlsx
```

Nowe reguły: siatka 15 min ze zmianami co 30 min (`krok_zmian_minut`), angielski jako `zajecia_stale` (prowadzący obsadza salę, nauczyciel grupy ma okienko), `max_grup_na_nauczyciela`, `nadgodziny_max_h` oraz zastępstwa doraźne w grupach z wakatem (`zastepstwa_w_grupach`, `zastepstwa_max_h`), liczone osobno od nadgodzin i od limitu grup.
