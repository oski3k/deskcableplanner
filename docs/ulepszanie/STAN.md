# Autonomiczne ulepszanie: stan (seria 2)

Gałąź `auto/ulepszenia`, od `38cc6d2`. Dokładnie jedna seria. Poprzednia: `STAN-seria-1.md`.

## Stanowisko przykładowe: nie zmieniać

- Dane: `src/data/sample.ts` (`sampleProject`, `SAMPLE`, `isOldSample`). Korzysta z wzorów w `src/data/presets.ts` (`DEVICES`, `CABLES`, `ARM`, `printer`) i z `emptyProject`, więc zmiana wzoru też może zmienić przykład.
- Otwiera je `openSample` w `src/state/store.ts`.
- Zamrożona kopia: `tests/przyklad-dane.json`, pilnuje jej `tests/przyklad-dane.test.ts`. Suma SHA-256 kopii: `ab264137a9cf20f60a1e209dc3b5ed41675564deda395bdc8966e31a48775b3d`.
- Zrzut wyjściowy: `zrzuty/przyklad-przed.png`.

## Punkt odniesienia

- Build z `tsc`: przechodzi. Lintera w projekcie nie ma. `npm audit`: 0 podatności.
- Testy: 357, przechodzi 353, 4 przekroczyły limit czasu przy obciążonej maszynie (`mieszane-0`, `-2`, `-3` i `przyklad`: „kable wychodzą na blat dopiero przy sprzęcie”). Żaden nie zwrócił złego wyniku. 50 minut na dwóch procesach.

## Decyzje

1. Praca na `auto/ulepszenia`, jak kazałeś, a nie na gałęzi przydzielonej sesji. Niczego nie wypycham.
2. Role subagentów z poprzedniej serii są w `.claude/agents/` i zostają.
3. Krytyk dostaje zbudowaną kopię aplikacji spoza repozytorium, bez dostępu do notatek.
4. Narzędzia w `narzedzia/` działają teraz także na Linuksie.

5. Wspólna przyczyna K1, K2, K8 i T2: aplikacja nie wie, który układ użytkownik buduje. Projekt zapamięta wybrany układ, gotowy wynik zostanie w przeglądarce, a odhaczenie będzie zależeć od treści kroku.
6. Kolejność: A, B i D równolegle w osobnych worktree, potem C, bo korzysta ze zmian A i B w tych samych plikach.

## Uwagi

| Nr | Uwaga | Waga | Status |
|---|---|---|---|
| K1 | Wybrany wariant ginie po odświeżeniu i w pliku, a odhaczone kroki przechodzą na inny układ | blokujące | **naprawiona**, sprawdzona i scalona |
| K2, T2 | Odhaczone kroki zostają po zmianie układu, choć obejmują inne części | poważne | **naprawiona**, sprawdzona i scalona |
| K8 | Wynik liczony od zera przy każdym otwarciu | poważne | **naprawiona**, sprawdzona i scalona |
| K7 | „New desk” z późniejszego etapu liczy trasy pustego biurka | poważne | **naprawiona**, sprawdzona i scalona |
| T3 | Kabel o identyfikatorze `constructor` dostaje funkcję zamiast portu | drobne | **naprawiona**, sprawdzona i scalona |
| T4 | „Udostępnij link” może po cichu nic nie zrobić | drobne | **naprawiona**, sprawdzona i scalona |
| T1 | Po zmniejszeniu biurka punkty przejścia i blokady trafiają w inne pola, układ jest odrzucany | poważne | B: silnik sprawdzony, nie scalony |
| K3 | Domyślny układ bywa gorszy od ukrytego wariantu; porównanie jest schowane | poważne | B (wybór) i C (porównanie): silnik sprawdzony, nie scalony |
| K5 | Przy cienkim blacie lista każe kupić wkręty, które go przebiją | poważne | B: silnik sprawdzony, nie scalony |
| K9 | Zwój nadmiaru w miejscu, gdzie nie ma go do czego przypiąć | poważne | B: raz odrzucona, druga poprawka czeka na weryfikację |
| K11 | Kabel sieciowy z gniazda za routerem ma prawie 3 m | poważne | B: raz odrzucona, druga poprawka czeka na weryfikację |
| K12 | Dwa warianty o tej samej nazwie | drobne | B: silnik sprawdzony, nie scalony |
| K15 | Ostrzeżenia bez rady | drobne | B: raz odrzucona, druga poprawka czeka na weryfikację |
| K4 | Zestaw próbny pojawia się za późno i bez szczegółów | poważne | C: gotowa, weryfikacja przerwana |
| K6 | Układ radzi zamienić kable, a lista każe kupić nowy | poważne | C: gotowa, weryfikacja przerwana |
| K13 | Długości nie da się poprawić w Układzie | drobne | C: gotowa, weryfikacja przerwana |
| K14 | Skróty „check” i „buy” niewyjaśnione | drobne | C: gotowa, weryfikacja przerwana |
| K10 | Rysunek przy układaniu kabla nie pokazuje numerów kanałów | poważne | **naprawiona**, sprawdzona i scalona |
| K16 | Ramka zaznaczenia obróconego sprzętu jest za duża | drobne | **naprawiona**, sprawdzona i scalona |
| K17 | Cale: bez ułamków przy wpisywaniu, niespójny odczyt | drobne | **naprawiona**, sprawdzona i scalona |
| K18 | Na telefonie rysunek biurka jest mały | drobne | **naprawiona**, sprawdzona i scalona |
| K19 | Drukarka wybrana z góry i łatwa do przeoczenia | drobne | **naprawiona**, sprawdzona i scalona |
| K20 | PDF ma dużo stron w połowie pustych | drobne | odrzucona: duże rysunki kroków to celowa poprawka z serii 1 (1.2) |

## Sprawy dla Ciebie

- Przykład zaczyna się od ostrzeżenia, że „Center video” ledwo sięga (masz 2000 mm, z zapasem potrzeba 2111 mm). Krytyk uważa to za słabe pierwsze wrażenie. Danych nie zmieniam.
- Według krytyka przykład jest duży jak na pokaz (17 kabli, 87 części, 2,40 kg), więc nowa osoba długo czeka na wynik.
