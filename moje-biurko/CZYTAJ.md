# Twoje biurko

Uzupełnij `biurko.json` (wzór: `wzor.json`) i uruchom `npm run moje-biurko`.
Skrypt wypisze brakujące dane albo ułoży kable i zapisze projekt do wczytania w aplikacji.
Zdjęcia możesz wrzucić obok; aplikacja ich nie czyta.

Przy urządzeniu możesz dopisać `obrot` w stopniach (0 to przód do Ciebie, 45 to monitor po lewej skierowany do Ciebie, 315 po prawej),
`nad_blatem` w mm (półka, podstawka) i `zacisk_x` w mm, gdy monitor wisi na ramieniu.

Sprzęt pod blatem (listwa, zasilacz, hub): podaj `x` i `y`, żeby stał dokładnie tam. Bez nich miejsce wybierze aplikacja,
a pole `"miejsce"` zawęża je do rejonu patrząc z krzesła: lewy tył, tył, prawy tył, lewo, środek, prawo, lewy przód, przód, prawy przód.
Przy kablu wpisz `mam_mm`, jeśli znasz jego długość.
