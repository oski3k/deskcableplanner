# Plan, architektura i ryzyka

## Technologia i powody

| Wybór | Powód |
|---|---|
| TypeScript, React, Vite | statyczna strona bez serwera i konta |
| three.js | model 3D i miniatury z tej samej geometrii |
| zustand | mały stan z cofaniem |
| Web Worker | interfejs nie zamiera, obliczenia da się przerwać |
| Vitest | testy algorytmu bez przeglądarki |

## Architektura

- `src/systems`: **pakiet systemu** (rozstaw, płytki, kanały, mocowania, źródła). Silnik zna tylko interfejs z `types.ts`.
  openGrid ma być kolejnym pakietem. Pilnuje tego test na sztucznej siatce 28 mm.
- `src/engine`: czyste funkcje bez interfejsu. Z projektu powstaje lista elementów, a z niej **zarówno** model 3D, jak i lista części.
- `src/ui`, `src/three`, `src/state`: interfejs, 3D i stan.

Współrzędne w danych są zawsze w widoku z góry, z perspektywy osoby przy biurku: x w prawo, y od przodu do tyłu.
Widok od spodu odbija tylko rysunek.

## Algorytm

1. Urządzenia bez przypięcia trafiają w miejsce o najmniejszej sumie odległości do tego, z czym się łączą.
2. Kabel szuka najtańszej drogi (A*) po stanie: pole, kierunek, miejsce od ostatniego kształtu. Dzięki temu
   zakręt, T i X powstają tylko tam, gdzie zmieści się prawdziwy element. Cel układania to zestaw wag (`WEIGHTS`)
   i ocena gotowego szkicu (`scoreOf`); każdy cel liczy wycięcia jako wadę, a „Połączona sieć” także osobne sieci.
3. Kable są kilka razy wyjmowane i układane od nowa. Kilka kolejności startowych, stałe ziarno losowe, stała liczba prób.
4. Sieć kanałów zamienia się w elementy, a proste odcinki dzieli programowanie dynamiczne pod drukarkę.
5. Walidator sprawdza gotowy wynik, także w aplikacji. Wariant z błędem odpada, a gdy nie ma innego, dostaje wyraźny zakaz druku.

To heurystyka, więc aplikacja mówi „najlepszy znaleziony układ”.

## Ryzyka

| Ryzyko | Co robimy |
|---|---|
| Pasowania nie sprawdzono fizycznie | zestaw próbny przed drukiem całości |
| Brak danych o nośności w dół | brak liczb i nie obiecujemy udźwigu |
| Kanał ma nominalnie 25,03 mm na 25 mm siatki | równoległe kanały są karane kosztem |
| MultiBuild wyda własne kanały | nowy pakiet danych |
| Licencja NC Underware | pytania do autorów przed publikacją |
