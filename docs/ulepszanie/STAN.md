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
| K1 | Wybrany wariant ginie po odświeżeniu i w pliku, a odhaczone kroki przechodzą na inny układ | blokujące | przyjęta, zadanie A |
| K2, T2 | Odhaczone kroki zostają po zmianie układu, choć obejmują inne części | poważne | przyjęta, A |
| K8 | Wynik liczony od zera przy każdym otwarciu | poważne | przyjęta, A |
| K7 | „New desk” z późniejszego etapu liczy trasy pustego biurka | poważne | przyjęta, A |
| T3 | Kabel o identyfikatorze `constructor` dostaje funkcję zamiast portu | drobne | przyjęta, A |
| T4 | „Udostępnij link” może po cichu nic nie zrobić | drobne | przyjęta, A |
| T1 | Po zmniejszeniu biurka punkty przejścia i blokady trafiają w inne pola, układ jest odrzucany | poważne | przyjęta, B |
| K3 | Domyślny układ bywa gorszy od ukrytego wariantu; porównanie jest schowane | poważne | przyjęta, B (wybór) i C (porównanie) |
| K5 | Przy cienkim blacie lista każe kupić wkręty, które go przebiją | poważne | przyjęta, B |
| K9 | Zwój nadmiaru w miejscu, gdzie nie ma go do czego przypiąć | poważne | przyjęta, B |
| K11 | Kabel sieciowy z gniazda za routerem ma prawie 3 m | poważne | przyjęta do zbadania, B |
| K12 | Dwa warianty o tej samej nazwie | drobne | przyjęta, B |
| K15 | Ostrzeżenia bez rady | drobne | przyjęta, B |
| K4 | Zestaw próbny pojawia się za późno i bez szczegółów | poważne | przyjęta, C |
| K6 | Układ radzi zamienić kable, a lista każe kupić nowy | poważne | przyjęta, C |
| K13 | Długości nie da się poprawić w Układzie | drobne | przyjęta, C |
| K14 | Skróty „check” i „buy” niewyjaśnione | drobne | przyjęta, C |
| K10 | Rysunek przy układaniu kabla nie pokazuje numerów kanałów | poważne | przyjęta, D |
| K16 | Ramka zaznaczenia obróconego sprzętu jest za duża | drobne | przyjęta, D |
| K17 | Cale: bez ułamków przy wpisywaniu, niespójny odczyt | drobne | przyjęta, D |
| K18 | Na telefonie rysunek biurka jest mały | drobne | przyjęta, D |
| K19 | Drukarka wybrana z góry i łatwa do przeoczenia | drobne | przyjęta, D |
| K20 | PDF ma dużo stron w połowie pustych | drobne | odrzucona: duże rysunki kroków to celowa poprawka z serii 1 (1.2) |

## Sprawy dla Ciebie

- Przykład zaczyna się od ostrzeżenia, że „Center video” ledwo sięga (masz 2000 mm, z zapasem potrzeba 2111 mm). Krytyk uważa to za słabe pierwsze wrażenie. Danych nie zmieniam.
- Według krytyka przykład jest duży jak na pokaz (17 kabli, 87 części, 2,40 kg), więc nowa osoba długo czeka na wynik.
