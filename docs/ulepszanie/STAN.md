# Autonomiczne ulepszanie: stan

Gałąź `auto/ulepszenia`. Jedna runda (użytkownik skrócił z 6 do 3, potem do 1). **Teraz: runda 1, poprawki A–D w toku.**

## Gdzie jesteśmy

Scalone na `auto/ulepszenia`: A (zakupy, wydruk, montaż), B (podpinanie, braki, monitory), C (formularze, siatka, podpisy), E (ochrona danych). W toku: D1 (szybkość), D2 (błędy silnika), poprawka E (linki nie wypychają biurek z listy), weryfikacja A, B, C i E. Narzędzia do podglądu i zasady dla wykonawców: `docs/ulepszanie/narzedzia/`.

## Punkt odniesienia

- Baza: `a961622` (`main` po scaleniu wersji angielskiej). Testy zmierzono na `a845865`; `a961622` poprawia trzy testy tekstowe i nie zmienia aplikacji.
- `npm run build` z `tsc`: przechodzi, około 8 s. Lintera w projekcie nie ma. `npm audit`: 0 podatności.
- Testy: patrz niżej, sekcja „Testy”.

## Decyzje

1. Baza to `main` po scaleniu, a nie wcześniejszy `de20233`. Interfejs jest tam tylko po angielsku i bez stołów druku, zgodnie z tym, co kazałeś wcześniej. Praca na starym `main` dałaby konflikt w prawie każdym pliku.
2. Krytyk dostaje zbudowaną kopię aplikacji poza repozytorium, więc edycja kodu nie zmienia mu ekranu w trakcie.
3. Sterownik przeglądarki i Playwright są poza repozytorium, w katalogu tymczasowym.
4. Wykonawcy pracują we własnych worktree, a ja przenoszę przyjęte zmiany na `auto/ulepszenia`. Zadania nie dzielą plików.
5. Uproszczona siatka będzie domyślna w nowych projektach: aplikacja ma dawać plan niskim kosztem. Zapisane projekty trzymają swój wybór.
6. Ustawianie sprzętu na blacie (monitory w rzędzie, symetryczne głośniki, porządkowanie po zmianie rozmiaru) wycofane na życzenie użytkownika. `arrange.ts` jest identyczny jak w `a961622`, a pozycje porównano na 24 zestawach i w przykładzie. Reszta zadania B zostaje.
7. Na życzenie użytkownika testów uruchamiamy mniej: tylko te, których dotyczy zmiana.

## Uwagi

| Nr | Runda | Uwaga | Waga | Status |
|---|---|---|---|---|
| 1.1 | 1 | Lista zakupów kabli bez typu kabla; na ekranie Parts i w CSV kabli nie ma | poważne | przyjęta, zadanie A |
| 1.2 | 1 | Rysunki kroków w PDF za małe, etykiety zasłaniają części | poważne | przyjęta, A |
| 1.3 | 1 | „Remove edge diamonds marked on the plan” odsyła do oznaczenia, którego nie ma | poważne | przyjęta, A |
| 1.4 | 1 | Drugi monitor bez obrazu, a układ brzmi jak sukces | poważne | przyjęta, B (dane) i A (Układ) |
| 1.5 | 1 | Router bez sieci, głośniki bez dźwięku, bez informacji | poważne | przyjęta, B |
| 1.6 | 1 | Domyślna pełna siatka zużywa dwa razy więcej filamentu | poważne | przyjęta, C |
| 1.7 | 1 | Na telefonie kierunki w instrukcji nie zgadzają się z obróconym rysunkiem | poważne | przyjęta, A |
| 1.8 | 1 | Drugi monitor staje pod kątem 46° i wystaje za blat | poważne | wycofana na życzenie użytkownika: ustawianie sprzętu na blacie jest takie jak na początku |
| 1.9 | 1 | Kabel lampki okrąża listwę, choć wystarczy inne gniazdo | drobne | przyjęta, D2 |
| 1.10 | 1 | Piąty odbiornik trafia po cichu do ściany zamiast powiększyć listwę | drobne | przyjęta, B |
| 1.11 | 1 | „Buy” przy kablach, które sprzęt zwykle ma na stałe | drobne | przyjęta, A |
| 1.12–1.14 | 1 | Kafelki części bez numerów i bez oznak klikalności, miniatury bez numerów, niespójne litery | drobne | przyjęta, A |
| 1.15 | 1 | Pokrywy zasłaniają trasy zaraz po ułożeniu | drobne | przyjęta, C |
| 1.16 | 1 | Złe wartości w polach poprawiane bez słowa | drobne | przyjęta, C |
| 1.17 | 1 | Lista „Where to” pozwala połączyć siecią router z lampką | drobne | przyjęta, B |
| 1.18 | 1 | Uproszczona siatka zostawia płytki, których nie da się dobrze przykręcić | drobne | przyjęta, D2 |
| 1.19–1.21 | 1 | Polski tekst w About, komunikat zasłania przełącznik widoku, brak podpisów sprzętu | drobne | przyjęta, C |
| 1.22 | 1 | Ekran startowy pokazuje pusty blat zamiast gotowego planu | drobne | przyjęta, runda 2 razem z gotowym wynikiem przykładu |
| A.1 | 1 | Audyt: otwarcie linku, nowe biurko i wczytanie pliku trwale kasują poprzedni projekt | poważne | przyjęta, E (po C) |
| A.2 | 1 | Audyt: kabel do nieistniejącego sprzętu daje trwale białą stronę | poważne | przyjęta, E |
| A.3 | 1 | Audyt: druga karta po cichu nadpisuje nowszy zapis | poważne | przyjęta, E |
| A.4 | 1 | Audyt: nieudany zapis bez słowa, uszkodzony zapis nadpisywany | poważne | przyjęta, E |
| A.5 | 1 | Audyt: przerwany druk wisi i wraca sam po następnym układzie | poważne | przyjęta, E |
| A.6 | 1 | Audyt: link wklejony w otwartej karcie nic nie robi | poważne | przyjęta, E |
| A.7–A.10 | 1 | Audyt: brak limitu punktów pośrednich i rozmiaru linku, zdjęcia druku w pamięci, pusta miniatura | drobne | przyjęta, E |
| T.2 | 1 | Układanie trwa około 30 s: podział na kilka workerów i leniwe odległości | poważne | przyjęta, D1 (Opus) |
| T.1 | 1 | 7 testów silnika nie przechodzi, układanie trwa zbyt długo | poważne | przyjęta, D2 (Opus) |

## Testy

**Punkt odniesienia (`a845865`): 285 testów, 270 przechodzi, 15 nie.** Dwie grupy naraz, 11 min 45 s na komputerze używanym jednocześnie przez krytyka.

- 7 przekroczonych limitów czasu: `scisle-2`, `scisle-3`, `mieszane-1`, `mieszane-2`, `mieszane-3`, `przyklad` (kable wychodzą na blat dopiero przy sprzęcie), `silnik` (połączona sieć).
- 2 testy z polskim oczekiwaniem po zmianie języka: `blokady` (przecięta siatka), `kable` (pełna listwa odmawia).
- 6 niezgodności zachowania: `plecionki` (sześć kabli jedną żyłą), `pod-blatem` (przewód głośników), `schowane` (nadmiar na szpulach), `uprosc` (osobne płytki bez podanego miejsca), `wtyczki-inne` i `wtyczki` (kabel nie zaczyna się w gnieździe).
- Po `a961622` zostaje 7 prawdziwych błędów silnika, opisanych w `docs/03-stan.md`; pozostałe limity czasu wynikały z obciążenia.

## Sprawy dla użytkownika

- Audytor, testując w panelu przeglądarki aplikacji Claude, nadpisał zapis GridRoute pod `localhost:5199` projektem testowym „INNE”. Jeśli miałeś tam własne biurko, tej kopii w panelu już nie ma. Danych w Chrome to nie dotyczy. Zakazałem używania tego panelu następnym agentom.
