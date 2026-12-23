# GridRoute: zasady dla kolejnych sesji

Planer kabli pod biurkiem dla MultiBuild (Multiboard). Z użytkownikiem rozmawiaj po polsku.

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
- `src/ui/`, `src/three/`, `src/state/`: interfejs, 3D, stan. `Drawing.tsx` rysuje i ekran, i wydruk.
- Współrzędne wszędzie jak z góry: x w prawo, y od przodu do tyłu, z=0 spód blatu, w dół ujemne. Widok od spodu odbija tylko rysunek.
- Teksty: `t('pl', 'en')` obok miejsca użycia, komunikaty silnika przez `msg()`.

## Praca
- Po zmianie: `npm run typecheck`, `npm test`, a przy interfejsie obejrzyj zrzuty (komputer, tablet, telefon, PDF).
- Zmiana algorytmu: porównaj `npx vite-node scripts/jakosc.ts 0 8` przed i po oraz przejdź `npx vite-node scripts/losowe.ts 0 40`.
- Po zmianie wymiarów: `npm run katalog` i `npm run zestaw-probny`.
- Małe opisane commity. Stan i braki: `docs/03-stan.md`.
