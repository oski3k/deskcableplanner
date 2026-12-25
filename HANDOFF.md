# Przekazanie pracy: autonomiczne ulepszanie GridRoute, seria 2

Przerwane 2026-12-25 około 20:00 (Europe/Warsaw) z powodu limitu użycia. Pełny stan uwag i decyzji: `docs/ulepszanie/STAN.md`. Zasady projektu: `CLAUDE.md`.

## Cel i wymagania użytkownika
- Dokładnie **jedna** seria ulepszeń: krytyk i audytor (zrobione) → ocena uwag → wykonawcy → weryfikator → końcowe sprawdzenie → raport. Bez drugiego krytyka i bez kolejnej serii.
- Główna sesja jest dyrygentem: planuje, zleca, ocenia, commituje. Nie pisze kodu aplikacji i nie zadaje pytań; decyzje zapisuje w `STAN.md`.
- **Stanowisko przykładowe jest nietykalne**: `src/data/sample.ts`, dane z `presets.ts`, `tests/przyklad-dane.json`. Trasy i lista części mogą się zmienić tylko przez lepszy algorytm. Uwagi do samego stanowiska to sprawy dla użytkownika.
- Role są w `.claude/agents/`. Model podawać jawnie: Opus do trudnych zadań, Sonnet dla wykonawców i weryfikatora, Haiku do prostych. Weryfikator to nigdy autor poprawki.
- Po dwóch odrzuceniach zmiana podejścia i mocniejszy model, po trzecim cofnięcie i odłożenie.
- Przyjęte zmiany commitować osobno. Gałąź `auto/ulepszenia`. Do `main` niczego nie scalać, robi to użytkownik. Bez PR.
- Push: pierwotnie zakazany. Przy tym przekazaniu użytkownik kazał wypchnąć WIP tylko na gałąź roboczą.
- Raport końcowy po polsku, krótko: co się poprawiło dla użytkownika, duże zmiany i powody, testy przed i po, potwierdzenie nienaruszonego przykładu, co odrzucone lub odłożone, czego nie sprawdzono, decyzje dla użytkownika.

## Zrobione (scalone w `auto/ulepszenia`, sprawdzone przez weryfikatora)
- **A** (K1, K2, K7, K8, T2, T3, T4): aplikacja pamięta budowany układ i odhaczenia, wynik wraca od razu po odświeżeniu, puste biurko nie jest trasowane.
- **D** (K10, K16–K19): numery kanałów przy układaniu kabla, obrócona ramka, ułamki cala, większe biurko na telefonie, pytanie o drukarkę.
- Zamrożone dane przykładu z testem, narzędzia przeglądarki działające na Linuksie.

## W trakcie (NIE scalone)
Gałęzie lokalne i worktree w `.claude/worktrees/{B,C}`. Gdyby kontener przepadł, te same zmiany są w `docs/ulepszanie/wip/`.
- **B**, gałąź `zadanie/B` (silnik). T1, K3, K5, K12 przyjęte. K9, K11, K15 były raz odrzucone. Druga poprawka jest napisana i kompiluje się, ale autora zatrzymano w trakcie pełnej serii testów i nie oddał raportu. Zmieniono też teksty wkrętów przy blacie poniżej 12 mm.
- **C**, gałąź `zadanie/C` (K3, K4, K5, K6, K13, K14, K15 w interfejsie). Autor skończył: 103 testy w 8 plikach przechodzą. Weryfikację przerwano w połowie, bez werdyktu. C wychodzi z A + D + pierwszej wersji B (`fa6d4c2`), więc nie ma drugiej poprawki B.

Odtworzenie z łatek, tylko gdy brakuje gałęzi: `git checkout -b zadanie/B 62a1d19 && git apply docs/ulepszanie/wip/B.patch` (łatkę najpierw skopiować poza repozytorium). C.patch nakłada się na scalenie `auto/ulepszenia` z pierwszą wersją B; bez niej nałożyć C na `auto/ulepszenia` + całe B i rozwiązać konflikty.

## Zostało
1. Weryfikacja drugiej poprawki B. Przypadki z odrzucenia:
   - K9: `tie` puste tylko wtedy, gdy obok zwoju nie ma kanału ani uchwytu (losowe biurka 175, 108, 129).
   - K11: biurko 1600×800 z regulacją, PC na podłodze, monitor, router i gniazdko sieciowe za nim: było 2519 mm, ma być wyraźnie mniej. Zwykłe biurka zachowują wspólne zejście.
   - K15: rada przy `plate-mount` prawdziwa dla danego wyniku (losowe biurko 118).
   - Testy silnika oraz `jakosc.ts 0 8`, `losowe.ts 0 12`, po 6 `mieszane` i `spiete`.
2. Weryfikacja C od nowa (lista kryteriów w `STAN.md` przy K3–K6, K13–K15).
3. Scalenie B, potem C do `auto/ulepszenia`. Spodziewane konflikty: importy w `src/state/store.ts` (`dropRefs, fitDesk, followNames, onWall` i `freshProject, ownGear, routable`), możliwe w `lengths.ts`, `instructions.ts`, `Result.tsx` (B dodaje `avoid` do wkrętów, C przebudowuje te same listy).
4. Końcowe sprawdzenie przez weryfikatora: build, typecheck, pełne testy, główne ścieżki na komputerze i telefonie, porównanie przykładu ze stanem wyjściowym (`docs/ulepszanie/zrzuty/przyklad-przed.png`).
5. Porządki: usunąć `docs/ulepszanie/wip/`, `HANDOFF.md`, worktree i gałęzie `zadanie/*`; uzupełnić `STAN.md` i `docs/03-stan.md`.
6. Raport końcowy.

## Znane błędy i zastrzeżenia
- K3: na losowym biurku 8 drugi wariant bywa trochę lepszy od pierwszego, bo próg przewagi wynosi 10%.
- C: aplikacja może zaproponować zamianę kabla na stałe wbudowanego w sprzęt. Zapisane w `docs/03-stan.md` na gałęzi C.
- Komputer: wymiary zaznaczonej klawiatury potrafią na siebie nachodzić. Telefon: uchwyt obrotu przy tylnej krawędzi wystaje kilka pikseli poza widok.
- `zestaw-probny/CZYTAJ.md` podaje na sztywno wkręty 4 × 15 mm, bez uwagi o cienkim blacie.
- Nie sprawdzano prawdziwego dotyku, Safari ani Firefoksa.

## Jak sprawdzić wynik
- `npm run build`, `npm run typecheck`, `npm test` (357 testów w punkcie odniesienia: 353 przeszły, a 4 przekroczyły limit czasu na obciążonej maszynie: `mieszane-0`, `-2`, `-3` i jeden w `przyklad`; pełna seria trwa około 50 minut na dwóch procesach).
- `npx vitest run tests/przyklad-dane.test.ts` i `git diff 38cc6d2 -- src/data/sample.ts src/data/presets.ts` (ma być pusty).
- Wynik przykładu na początku: 87 części, około 2,40 kg, 17/17 kabli, 1 ostrzeżenie.
- Obsługa przeglądarki: `docs/ulepszanie/narzedzia/JAK.md`. Lintera w projekcie nie ma.
