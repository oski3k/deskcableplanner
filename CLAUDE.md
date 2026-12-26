# Desk Cable Planner: zasady dla kolejnych sesji

Planer kabli pod biurkiem dla MultiBuild (Multiboard). Z użytkownikiem rozmawiaj po polsku.
Aplikacja: https://www.deskcableplanner.com/, repozytorium: https://github.com/oski3k/deskcableplanner. Dawna nazwa to GridRoute; `storageKey` w `src/config/brand.ts` zostaje stary, bo trzyma zapisane biurka.

## Twarde zasady
- Nie skrobiemy stron MultiBuild, nie pobieramy hurtowo, nie omijamy logowania, nie odtwarzamy ich generatorów. Dotyczy też subagentów.
- Oryginalne pliki nigdy w repo, aplikacji ani na serwerze. Do pomiaru tylko lokalnie w `pliki-multibuild/`, pobiera je użytkownik.
- Modele poglądowe tylko z wymiarów. Kodu Underware nie kopiujemy.
- Części opisujemy dokładną nazwą, bez masowych linków. Aplikacja ma mówić, że jest nieoficjalna.
- Niczego nie zgaduj po cichu: wymiar w `dims.ts` ma źródło i pewność (`measured`, `documented`, `assumed`).
- Nie podawaj nośności bez wiarygodnego źródła. Pisz „najlepszy znaleziony układ”.
- Niczego nie publikuj i z nikim się nie kontaktuj w imieniu użytkownika.

## Układ kodu
- `src/systems/`: wymienny pakiet systemu (rozstaw, katalog, wymiary). `src/engine/` nie może znać liczby 25 ani nazw części.
- `src/engine/`: czysty, deterministyczny silnik bez DOM. Wejście: `solve()`. `validate.ts` sprawdza gotowy wynik od zera; z silnika bierze tylko wzory (zgięcie, wypełnienie, zgodność kabli). `check.ts` uruchamia go w aplikacji.
- `src/engine/shape.ts` trzyma obrysy i bryły sprzętu pod dowolnym kątem, `arrange.ts` ustawianie: kolizje, wolne miejsce, przyciąganie, kierunek na osobę. Kąt `rot` rośnie w lewo, patrząc z góry; 0 to przód do osoby. `x, y` to róg obrysu po obrocie. Nowe miejsce lub kąt licz przez `turned`/`keepCentre`.
- Kable: `lengths.ts` (za krótki, na styk, zwoje), `spools.ts` (szpule na nadmiar: wybór, limit ciepła, nawijanie, przebieg kabla; szpula jest częścią trasy i szuka jej `router.ts`, każda zawija jeden kabel, inne najwyżej przechodzą prosto), `drops.ts` (wspólne zejścia do podłogi w osłonie na rzep, bez drukowanego łańcucha); o kolejności decyduje `stow()` w `solve.ts`, `bundles.ts` (plecionki: kable jednego sprzętu mijają blat w jednym miejscu), `ends.ts` (skąd kabel wchodzi pod blat), `devices.ts` (rejony i miejsce sprzętu), `groups.ts` (układ inteligentny: do której strony biurka należy kabel), `mouths.ts` (pomiar, czy kabel wychodzi z kanału na wprost wtyczki; `scripts/wejscia.ts`), `bend.ts` (łuk od wylotu kanału do wtyczki: wycenia go `awkward` w `router.ts`, rysuje `paths.ts`; `gentle` łączy dwa końce luzem). Krótki kabel idzie bez kanału (`hop` w `router.ts`), a mijany kanał przechodzi po pokrywie (`lifted` w `paths.ts`). Sprzęt bez stałego miejsca przestawia razem z kablami `settle()` w `solve.ts`. Łączenie sprzętu i przełączanie listwa/gniazdko to czyste funkcje w `src/data/connect.ts`, a ich interfejs jest w `Place.tsx`.
- Prowadzenie: `src/data/guide.ts` (puste biurko na start, dodanie sprzętu z typowymi kablami, zmiana celu kabla; czyste funkcje, test `przewodnik.test.ts`), kroki Sprzęt i Spód blatu (`desk`) w `Steps.tsx`, krok Kable w `Cables.tsx`, a w `App.tsx` trzy etapy z krokami (`PHASES`), ekran startowy (`Intro`) i przycisk „Dalej”. Jeden ekran to jedno pytanie i najwyżej jedno „Więcej ustawień”: nowe pole domyślnie chowaj tam albo pod „Szczegóły”; to, co aplikacja dodała sama, zgłaszaj w `notes`.
- Szybkość: etapy `solve()` są raz w `solveStages`; `stages.ts` liczy je po kolei (testy), `pool.ts` w kilku workerach. Wynik musi być identyczny (`tests/pula.test.ts`). `outlets.ts` dobiera gniazda listwy.
- `src/data/copy.ts`: kopiuj i wklej (Ctrl+C, Ctrl+V, „Duplicate”): miejsce obok pierwowzoru, bez kabli; skróty obsługuje `App.tsx`.
- `src/data/gaps.ts`: braki w podłączeniu (Kable, Układ, wydruk). `src/ui/shopping.ts`: jedna lista zakupów dla Parts, PDF i CSV. `src/state/shelf.ts`: poprzednie biurka, `src/ui/Crash.tsx`: granica błędów.
- Ustawianie sprzętu na blacie (`arrange.ts`) zostaje takie, jakie jest: użytkownik odrzucił monitory w rzędzie i automatyczne porządkowanie.
- `src/ui/`, `src/three/`, `src/state/`: interfejs, 3D, stan. Widok to jedno okno `Plan.tsx`: na dole model 3D (`world.ts` sceny i kamera, `stage.ts` renderer), na wierzchu `Drawing.tsx` z wymiarami i uchwytami. Wydruk (`PrintSheet.tsx`) bierze zdjęcia tego samego modelu z `thumbs.ts` i ten sam `Drawing.tsx`.
- Modele: `model.ts` składa scenę, `shapes.ts` kształty wydruków, `gear.ts` sprzęt i nogi, `materials.ts` drewno i warstwy druku. `tests/model.test.ts` pilnuje zgodności z listą części.
- Wygląd: tylko jasny motyw, minimalistyczny i realistyczny, bez zieleni; wydruk biały. Kolory i czasy ruchu są zmiennymi w `styles.css`, rysunek i widok w `drawing.css`. Jeden czarny przycisk główny na ekran, pola dotyku co najmniej 44 px na telefonie.
- Ruch: jedna krzywa i pomocniki w `src/ui/motion.tsx`. Nowa animacja musi działać też przy ograniczonym ruchu (`calm()`).
- Współrzędne wszędzie jak z góry: x w prawo, y od przodu do tyłu, z=0 spód blatu, w dół ujemne. Widok od spodu odbija tylko rysunek.
- Teksty: aplikacja jest tylko po angielsku, zwykły tekst stoi obok miejsca użycia. Wymiary i komunikaty silnika przez `useUnits()` (`len`, `msg`). Komentarze w kodzie zostają po polsku. `src/data/names.ts` tłumaczy nazwy w projektach zapisanych w wersji 1.

## Praca
- Po zmianie: `npm run typecheck`, `npm test`, a przy interfejsie obejrzyj zrzuty (komputer, tablet, telefon, PDF).
- Zmiana algorytmu: porównaj `npx vite-node scripts/jakosc.ts 0 8` przed i po oraz przejdź `npx vite-node scripts/losowe.ts 0 40`, a potem to samo ze słowem `mieszane` (kąty, długości i rejony naraz) i `spiete` (plecionki).
- Podgląd układu przykładu od spodu z trasami i uwagami: `npx vite-node scripts/podglad.ts <plik.svg>`.
- Po zmianie wymiarów: `npm run katalog` i `npm run zestaw-probny`.
- Małe opisane commity. Stan i braki: `docs/03-stan.md`.

## Graf wiedzy (graphify)
- `graphify-out/` to lokalny graf kodu i dokumentów (poza gitem). Gdy istnieje, pytania o budowę kodu zaczynaj od `graphify query "<pytanie>"`, `graphify explain "<symbol>"`, `graphify path "<A>" "<B>"` albo `graphify affected "<symbol>"`. Pytaj nazwami z kodu, a przed zmianą sprawdź plik: graf bywa nieaktualny.
- Po zmianie kodu: `graphify update .` (lokalnie, bez modelu językowego). Po zmianie dokumentów: `/graphify --update`, ale bez Gemini, bo wysyła treść do Google. Z tego powodu nie uruchamiaj też `graphify label` ani `graphify extract`.
- Zakres wyznacza `.graphifyignore`. `pliki-multibuild/` i `moje-biurko/` nigdy nie trafiają do grafu.
