# Zestaw próbny

Wydrukuj go przed całym biurkiem. Plik tworzy `npm run zestaw-probny`.

## Przymiary w tym folderze

Własna, prosta geometria GridRoute. Nie zawiera modeli MultiBuild ani Underware. Druk na płasko, bez podpór.

- `przymiar-plytki.stl`: Schodek 100 mm i 108 mm, karby co 25 mm, grubość 6.4 mm. Przyłóż do płytki 4×4: krótsza krawędź to pola, dłuższa to pola z zaczepami, a grubość ma być równa.
- `przymiar-kanalu.stl`: Światło 19 × 12 mm, jak w kanale szerokości 1. Włóż planowany pęk kabli, zanim wydrukujesz kanały.
- `przymiar-kabli.stl`: Szczeliny 4, 5, 6, 7, 8, 9 mm. Najwęższa, w którą kabel wchodzi, to jego średnica do wpisania w aplikacji.

## Części do pobrania u autorów

Plików nie ma w projekcie, bo licencje na to nie pozwalają albo wymagają pobrania u źródła.

| Ile | Część | Ustawienia | Co sprawdzić |
|---|---|---|---|
| 1 | MultiBoard Octagon Plate 4×4, narożna, 4×4 MU ↓←. Jonathan Kobylanski, MultiBuild, MultiBuild License | X: 4; Y: 4; Borders / obramowanie: bottom + left / dół + lewo; Clip Points: off / wył.; Stack Type: None | Czy wymiar z zaczepami to 108 mm. |
| 1 | MultiBoard Octagon Plate 4×4, narożna, 4×4 MU →↓. Jonathan Kobylanski, MultiBuild, MultiBuild License | X: 4; Y: 4; Borders / obramowanie: right + bottom / prawo + dół; Clip Points: off / wył.; Stack Type: None | Czy zaczepy pierwszej płytki wchodzą w drugą. |
| 4 | Underware Threaded Snap Connector, 3 mm offset. Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0 | Show_Part: Snap Connector; Snap_Connector_Height: 3; Snap_Thread_Height: 3.6; Snap_Holding_Tolerance: 1; Split_Printing: true | Czy snap klika w płytkę i nie wypada przy pociągnięciu w dół. |
| 1 | Underware Straight Channel 1×3, 1×3 H12. Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0 | Base_Top_or_Both: Both; Channel_Width_in_Units: 1; Channel_Internal_Height: 12; Channel_Length_Units: 3; Mounting_Method: Threaded Snap Connector | Czy podstawa siedzi na snapach, a pokrywa się zatrzaskuje. |
| 1 | Underware L Channel 1×1, w1 1×1 H12. Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0 | Base_Top_or_Both: Both; Channel_Width_in_Units: 1; Channel_Internal_Height: 12; L_Channel_Length_in_Units_X_Axis: 1; L_Channel_Length_in_Units_Y_Axis: 1; Mounting_Method: Threaded Snap Connector | Czy zakręt schodzi się z odcinkiem prostym. |
| 1 | Underware Item Holder, połówka, 61×33.6×45.5 mm. Hands on Katie, BlackjackDuck, CC BY-NC-SA 4.0 | Mounting_Style: Threaded Snap; Mounting_Surface: Multiboard; Internal_Width: 61; Internal_Depth: 33.6; Internal_Height: 45.5; frontCutout: true; bottomCutout: true; leftCutout: true; rightCutout: false | Czy połówka uchwytu trzyma Twoją listwę. Najpierw popraw wymiary na swoje. |

## Kolejność

1. Porównaj płytkę z przymiarem. Inny wymiar wpisz w `src/systems/multiboard/dims.ts` z pewnością `measured`.
2. Złącz płytki i wciśnij snapy.
3. Przykręć płytkę 4 wkrętami 4,0 × 15 mm do kawałka blatu lub deski, spodem do dołu.
4. Załóż kanał, włóż kable, zamknij pokrywę. Zostaw na dobę i sprawdź, czy nic nie opadło.
