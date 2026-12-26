# Etap 1: ustalenia

Stan na 2026-12-23. Wymiary z ich pewnością są w [katalogu części](katalog-czesci.md), generowanym z danych aplikacji.

## MultiBuild ma dziś dwie generacje części

| | Original | Default („Simplicity Update”) |
|---|---|---|
| Płytka | Octagon Plate (dawniej Multiboard Tile) | Medium Plate / Large Plate |
| Duże otwory | ośmiokątne, z gwintem | bardziej kwadratowe, **bez gwintu** |
| Generator | `/tools/octagon-plate-generator-pro` (link z zadania) | Plate Generator |
| Snap z Underware 2.0 | zaprojektowany pod tę płytkę | zgodność nieopisana |

**Decyzja:** Desk Cable Planner planuje na Original Octagon Plate. To generator z zadania i płytka, pod którą powstało Underware 2.0.
MultiBuild pisze, że tylko część starych elementów działa z nowymi płytkami, i nie podaje które.

Źródła: [Simplicity Update](https://multibuild.io/knowledge-hub/simplicity-update-1010),
[generator Original](https://multibuild.io/tools/octagon-plate-generator-pro).

## Płytki

- Siatka 25 mm (1 MU). Duży otwór jest w środku pola, mały na styku czterech pól.
- Generator oferuje 16 układów obramowania. Bok bez obramowania ma zaczepy z małymi otworami po prawej i u góry.
- **Rozmiar prawdziwy:** z obramowaniem 25·n, z zaczepami 25·n + 8 mm. Generator pokazuje 100 mm i 108 mm dla 4 pól.
- Sprzeczność: publiczny projekt [multiboard-parametric-stacked](https://github.com/asciipip/multiboard-parametric-stacked)
  daje z geometrii 7,32 mm, a w opisie 8 mm. Przyjęte 8 mm: zgodne z generatorem i bezpieczniejsze dla stołu drukarki.
- Grubość 6,4 mm pochodzi z tego samego projektu (autor podaje, że mierzył oficjalne pliki do remiksów). Komentarz w Underware mówi „6 mm”.
- Masa: dokumentacja podaje 80,55 g dla płytki 8×8, czyli ok. 1,26 g na pole.

## Montaż do góry nogami

- Płytka płasko pod blat: cztery wkręty 4,0 × 15 mm w narożnych małych otworach
  ([Plate mounting](https://multibuild.io/knowledge-hub/plate-mounting-1007)).
- Snapy „weight bearing” trzymają w jednym kierunku i są pomyślane na ścianę. Do pracy w dół nie są właściwe.
- Kanały Underware trzyma Threaded Snap Connector, z odstępem 3 mm od płytki.
- **Nikt nie podaje nośności w dół.** Aplikacja jej nie wymyśla; o wieszaniu sprzętu pod blatem nie ostrzega.

## Prowadzenie kabli

MultiBuild nie ma jeszcze własnych kanałów. „Cable Management” i jego generator są w
[planach](https://multibuild.io/knowledge-hub/roadmap-1012), najpierw jako beta dla członków.
Dlatego kanały to **Underware 2.0** (Hands on Katie i BlackjackDuck, CC BY-NC-SA 4.0). Wymiary odczytane z
[publicznego kodu](https://github.com/AndyLevesque/QuackWorks) i zapisane jako liczby. Kod nie został skopiowany.

Autorzy Underware polecają dziś openGrid i nazywają wersję Multiboard „legacy”. Dlatego system jest w Desk Cable Planner
wymiennym pakietem danych (`src/systems`).

## Licencje

| Temat | Co mówi źródło | Skutek w Desk Cable Planner |
|---|---|---|
| Oryginalne pliki | nie wolno udostępniać ani kopiować | brak plików; test pilnuje repozytorium i buildu |
| Linki | zakaz zbiorów z ponad 100 linkami, plikami **lub odniesieniami** do projektów; dozwolone są pojedyncze linki | kilka linków do narzędzi i dokumentacji, części opisane nazwą |
| Strona | zakaz scrapowania, masowego pobierania i odtwarzania generatorów | strony czytane pojedynczo |
| Skojarzenie z marką | nie wolno sugerować powiązania | informacja „nieoficjalne” w aplikacji |
| Sprzedaż wydruków | wymaga subskrypcji komercyjnej | poza aplikacją |
| Underware | CC BY-NC-SA 4.0: autor, niekomercyjnie, ta sama licencja | podane przy każdej części |

Źródła: [licencja](https://multibuild.io/license) (pełny tekst z 19.12.2025), [regulamin](https://multibuild.io/terms-conditions) (28.08.2026).

### Do wyjaśnienia z autorami

Przed publikacją:
1. **MultiBuild:** czy lista części z planera to „zbiór odniesień do projektów”, gdy przekroczy 100 pozycji?
2. **MultiBuild:** czy można używać nazw „MultiBuild” i „Multiboard” w opisie narzędzia?
3. **MultiBuild:** czy uproszczone modele poglądowe z wymiarów są w porządku?
4. **Hands on Katie i BlackjackDuck:** czy zgadzają się na podawanie parametrów ich generatorów?

Przed zarabianiem (także z reklam):
1. **MultiBuild:** licencja mówi o sprzedaży wydruków, a o aplikacjach nic. Definicja użytku osobistego wyklucza przychód z reklam i płatnego dostępu.
2. **Underware:** licencja NC wyklucza użycie komercyjne. Potrzebna osobna zgoda albo inne kanały.

To opis, nie porada prawna.

## Inne planery

| | Robi dobrze | Czego nie robi |
|---|---|---|
| [UnderPlan](https://github.com/francycalle/underplan) (MIT) | Multiboard i openGrid, kolizje na żywo, lista części, CSV | brak automatu, 3D, portów; stan znika po odświeżeniu |
| [Underware Planner](https://github.com/mars-3dprints/underware-planner) (MIT) | prowadzi kable A*, punkty pośrednie, długość kabla, zapis | tylko openGrid, brak 3D, portów i drukarki |
| [Underware Customizer](https://github.com/fabbarix/underware-builder) (MIT) | podgląd 3D i pliki STL w przeglądarce | siatka Gridfinity 42 mm, ręczne układanie |

Planera o nazwie „Cable Planner” nie znalazłem. Kod żadnego z nich nie został użyty. Stron działających aplikacji nie testowałem, opis pochodzi z README.

## Co warto zmierzyć

Aplikacja działa bez tego. Pomiar zamieni założenia w pewne wymiary. Wrzuć pliki do `pliki-multibuild/`:
1. Octagon Plate 4×4 bez obramowania, z generatora Original: grubość i zaczep (6,4 i 8 mm).
2. Underware Snap Connector dla Multiboard: czy wchodzi w wydrukowaną płytkę.
