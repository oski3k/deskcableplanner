# Stan projektu

Stan na 2026-12-26.

## Nazwa i adresy

- Aplikacja nazywa się Desk Cable Planner (dawniej GridRoute). Nazwa, tytuł, opis i adres są w `src/config/brand.ts`, a `vite.config.ts` wstawia je do `index.html`.
- Aplikacja: https://www.deskcableplanner.com/ (Vercel). Repozytorium: https://github.com/oski3k/deskcableplanner
- Klucz zapisu w przeglądarce zostaje `gridroute`, inaczej zniknęłyby zapisane biurka.

## Do sprawdzenia

- Po serii 2 (2026-12-25) przechodzą wszystkie testy, także losowe, mieszane, ścisłe i spięte. `mieszane-0` i `mieszane-2` na obciążonym komputerze przekraczają limit 240 s. Przebieg i odłożone uwagi: `docs/ulepszanie/STAN.md`.

## Prowadzenie krok po kroku

- Trzy etapy w nagłówku (na telefonie na dolnym pasku): Twoje biurko (kroki Sprzęt, Kable, Spód blatu), Układ, Druk i montaż (Części, Montaż). Kroki bieżącego etapu są paskiem nad treścią, a powrót do etapu otwiera ostatnio oglądany krok. Układ oraz Druk i montaż są nieaktywne, dopóki nie ma żadnego kabla. Na dole panelu są „Wstecz” i jeden przycisk „Dalej”, a gdy nie działa, obok jest powód.
- Pierwsza wizyta zaczyna się od ekranu startowego (`Intro` w `App.tsx`): trzy etapy w trzech zdaniach oraz „Zaplanuj swoje biurko” i „Zobacz przykład”. Nie widzi go nikt, kto ma już własny sprzęt lub otwiera link. Potem jest puste biurko z listwą i gniazdkiem (`freshProject` w `src/data/guide.ts`). Przykład jest też w menu Projekt. Aplikacja pamięta krok.
- O rozmiar blatu pytamy raz, w kroku Sprzęt. Obok, zwinięte, są kształt i grubość blatu oraz źródło prądu z listwą i gniazdkami.
- Przykład (`sampleProject`) odwzorowuje biurko autora: 1770 × 750 mm, 17 kabli, bez huba USB, myszy i klawiatury. Miejsca sprzętu są takie, jak autor ustawił w aplikacji: komputer przy przedniej krawędzi, listwa z tyłu po prawej, gniazdami w dół.
  Od autora są też dwa DisplayPorty (3 m i 2 m), zasilanie głośników (1 m) i układ głośników: prawy jest główny (zasilanie i jack z komputera), a do lewego idzie z niego jeden przewód pod blatem. Miejsce obu zasilaczy wybiera aplikacja razem z kablami.
  Lampka na monitorze jest zasilana z USB komputera, odkąd nie ma huba: to założenie. Obok komputera zostaje około 100 mm, tamtędy idzie kabel mikrofonu.
  Pozostałych długości producenci nie podają, więc są nieznane, a aplikacja liczy, jakie są potrzebne. Grubość blatu (50 mm), wysokości, nogi, belka i część połączeń USB są ocenione na oko.
  Testy i `scripts/jakosc.ts` używają osobnego, stałego biurka z `tests/biurko.ts`.
- Sprzęt: jedno kliknięcie dodaje urządzenie razem z typowymi kablami (`addWired`). Kolejność klikania nie ma znaczenia. O zasilaczu, ładowarce
  i dodatkowych gniazdach, których użytkownik sam nie wybrał, aplikacja mówi w komunikacie. Druga listwa i gniazdko są pod „Coś innego”.
- Kable (`src/ui/Cables.tsx`): lista urządzeń, a przy każdym jego kable, każdy w jednym wierszu z celem i długością („auto” to długość, którą policzy aplikacja). Kliknięty kabel pokazuje trzy pola: jaki, dokąd i jak długi. Reszta jest pod „Szczegóły”.
  Wybrane urządzenie zostawia na rysunku i w 3D tylko swoje kable, a wybrany kabel tylko siebie. Bez wyboru widać wszystkie.
  W 3D ten krok patrzy z góry przez przezroczysty blat. Przed policzeniem układu kable biegną poglądowo (`draftShapes`), a sprzęt pod blatem stoi w miejscu wstępnym; po policzeniu widać prawdziwe trasy bez płytek i kanałów.
  Zmiana samego celu zostawia wymiary wpisane przez użytkownika. Przejście z prądu na sygnał i odwrotnie pyta o nowy cel.
- Rzadziej potrzebne ustawienia są zwinięte pod jednym „Więcej ustawień” na krok: w Kablach wspólne prowadnice i plecionki, zasady układania i obszary do omijania, w Spodzie blatu siatka i wymiary drukarki. Sam wybór drukarki stoi na górze kroku Spód blatu, a Układ mówi, pod jaką są części. W calach pola i wymiary pokazują ułamki do 1/16 („47 1/4”) i tak można je wpisywać; wymiary drukarki i długości części zostają w mm. Porty, waga i moc są pod „Więcej” przy urządzeniu.
- Układ pokazuje wynik, porównanie wariantów (części, masa, problemy i ostrzeżenia, kabel na widoku; zawsze z widocznej siatki), błędy i ostrzeżenia. Rady przy błędach i dwóch pierwszych ostrzeżeniach są od razu rozwinięte (na telefonie przy błędach i pierwszym ostrzeżeniu). Lista kabli z długościami, zmiana układu (miejsce listwy i zasilaczy, prowadnice, plecionki) i uwagi są zwinięte, a wskazanie czegoś na rysunku samo otwiera właściwą listę.
- Długość posiadanego kabla można poprawić w jego wierszu w Układzie; układ liczy się od nowa po przycisku. Gdy dwa posiadane kable wystarczy zamienić, rada w Układzie, Części, wydruk i CSV mówią o zamianie, a nie o kupnie (`cableSwaps` w `src/engine/swap.ts`), i jest do tego przycisk. Przewodu listwy i wyjść zasilaczy aplikacja nie zamienia. Nie wie, czy pozostałe przewody da się odłączyć od sprzętu.
- „Print these first” na początku Części, wydruku i CSV (`trial` w `shopping.ts`): po sztuce z własnej listy osoby, z ustawieniami i tym, co sprawdzić. To te same sztuki, więc sumy się nie zmieniają. Własnych przymiarów STL z `zestaw-probny/` aplikacja nie podaje.
- Na telefonie działa wszystko, także edycja i Cofnij.

## Działa i jest sprawdzane testami

- Siatka z resztą na brzegach, kształt L, przelotki, przeszkody z marginesem, ręczne usuwanie pól.
- „Uprość siatkę” w kroku Układ zostawia płytki tylko pod kanałami, uchwytami i szpulami, bez liczenia tras od nowa: `solve()` daje każdemu układowi obie siatki (`twin`), a widać tę z `rules.minimalGrid`. Zbyt małe płytki rosną (`firmCells`), żeby miały dwa otwory na wkręty, a instrukcja podaje miejsce płytek stojących osobno.
- Rozmieszczanie listwy, zasilaczy i huba oraz prowadzenie kabli na 320 losowych biurkach. Osobny program kontrolny
  szuka kolizji, przerw, przepełnienia, zbyt ciasnych zakrętów i elementów za dużych na drukarkę.
- Cel „Połączona sieć” (domyślny w nowych projektach): wspólny kanał z zakrętami L i C, trójnikami T i krzyżakami X zamiast osobnych
  kawałków. Kable są średnio o kilkanaście procent dłuższe niż w „Najkrótsze kable”. Starsze projekty zachowują swój zapisany cel.
- Układ jest zwarty w każdym celu: płaci się za każdy milimetr kanału, za nadłożoną drogę, za kanał w przedniej części blatu i za każde nowe miejsce,
  w którym kable wychodzą z kanału. Kabel, który nadkłada ponad 400 mm, układany jest od nowa przed pozostałymi. Na przykładzie „Połączona sieć” ma dzięki temu
  około 5600 mm kanału, a na wierzchu zostają tylko krótkie odcinki przy sprzęcie. Zapas poza szpulą kosztuje tyle samo w każdym celu. Kabel bez podanej długości ma długość w sam raz dla układu: idzie pod blatem, niczego nie zwijamy, a aplikacja mówi, ile kupić.
- Kabel mija krawędź blatu tuż przy sprzęcie (`TOPSIDE` w `ends.ts`): droga w bok poza kanałem kosztuje więcej niż nowy kanał, a wariant z dużo dłuższą taką drogą nie jest
  pokazywany. Gdy pod blatem nie ma przejścia, kabel idzie w bok za krawędzią, poniżej wierzchu, a układ wymienia go w uwagach (`behind-edge`). Po samym blacie może iść tylko do przelotki (`on-desk`).
- Kabel na styk zostaje pod blatem. Bez kanału idzie tylko taki, który pod blatem w ogóle nie sięga: najpierw po tylnej krawędzi, w połowie jej grubości (`rim` w `freePath`), a po wierzchu dopiero, gdy i to za daleko
  albo za biurkiem nie ma miejsca na wtyczkę. Zostają też kable, które użytkownik sam ustawił poza kanałem, w przykładzie krótki USB-C od stacji do laptopa.
- W kroku Kable w 3D odcinki pod blatem prześwitują przez drewno, a pełny kolor mają tylko te poza nim.
- Sprzęt z przodu przy boku blatu (do 400 mm od boku i bliżej niż do tyłu) dostaje kabel przez boczną krawędź (`SIDE` w `ends.ts`). Tak samo jest z tyłu, gdy listwa lub inny sprzęt pod blatem zasłania tylną krawędź (`SHUT`). Układ i instrukcja o tym mówią (`side-exit`), bo nie wiemy, czy z boku nie ma ściany.
  Kanał za nogą, od strony boku, nie liczy się jako miejsce na kolana.
- Kable, które wyszły na blat albo nadkładają drogi, są układane od nowa przed pozostałymi, do pięciu razy (`UNTANGLE` w `solve.ts`). Wariant z kablem na blacie albo z kanałem przy kolanach odpada, gdy znamy układ bez nich, więc bywa, że zostaje jeden wariant.
- Kabel na styk nie wisi pod blatem długim odcinkiem tylko po to, żeby zyskać trochę luzu: kawałek ponad 300 mm (`HANG_SAY` w `solve.ts`) liczy się przy wyborze jego drogi jak brak zapasu.
  Gdy mimo to zostaje, układ wymienia taki kabel w uwagach (`hanging`). Kolejny wariant, który chowa wyraźnie mniej zapasu niż najlepszy układ, nie jest pokazywany.
- `scripts/widocznosc.ts` mierzy, ile każdego kabla widać na blacie i luzem pod nim oraz czy coś wystaje poza biurko.
- Sprzęt z automatycznym miejscem jest przestawiany razem z kablami (`settle` w `solve.ts`): aplikacja próbuje różnych miejsc i przejść plecionek, układa od nowa tylko dotknięte kable i zostawia zmianę, gdy cały układ jest lepszy. Nie oddala przy tym sprzętu od rejonu wskazanego przez użytkownika.
- Przy każdym wylocie liczony jest prawdziwy łuk do wtyczki (`src/engine/bend.ts`): o ile kabel skręca i czy zmieści się w dopuszczalnym zgięciu. Skręt o ponad 90° i łuk za ciasny dla grubego kabla kosztują najwięcej. Ten sam łuk widać na rysunku.
- Kabel wchodzi do kanału na wprost wtyczki, jeśli jest na to miejsce: skręt przy wylocie kosztuje tym więcej, im jest ostrzejszy, a gotowe trasy przechodzą jeszcze szlif, który przesuwa wyloty i wspólne odcinki.
  Szlif nie może wyprowadzić na blat więcej kabla, niż dopuszcza wybór wariantów. Mierzy to `scripts/wejscia.ts`: na 40 losowych biurkach, w pomiarze sprzed ostatnich poprawek, wejść krzywych o ponad 45° było 17 zamiast 63, a o ponad 75° jedno zamiast pięciu.
- We wszystkich celach kabel wchodzi do prowadnicy przez otwarty koniec, T albo X. Wycięcie boczne zostaje tylko dla kabla, który inaczej
  nie ma drogi, i układ mówi o tym w uwagach. Luźny odcinek nad cudzą prowadnicą kosztuje, więc zdarza się rzadko, ale nie jest zakazany.
- Długość kabla, który masz: aplikacja liczy prawdziwą drogę od gniazda do gniazda i układa sprzęt pod blatem tak, żeby kabel sięgnął.
  Gdy nie sięga kanałem, próbuje krótszej drogi poza kanałem. Gdy i to nie wystarcza, układ ma błąd z brakującą długością i radą, co kupić
  albo z którym kablem zamienić. Nadmiar od 300 mm trafia na szpule, a gdy się nie da, w luźny zwój pod blatem. Gdy nie ma miejsca i na zwój, aplikacja to mówi.
- Luźny zwój leży tuż przy kanale albo uchwycie (`tie` w `Coil`), a instrukcja podaje jego numer: opaska przechodzi szczeliną za tą częścią. Płytka leży płasko na blacie, więc zwoju nie utrzyma. `tie` jest puste tylko wtedy, gdy żaden bok zwoju nie dotyka kanału ani uchwytu (pilnuje tego `validate.ts`); wtedy uwagi (`coil-loose`) i instrukcja mówią o uchwycie samoprzylepnym.
- Szpule: Underware Cable Spool 3×3 i 3×6 (JoshPrints, MakerWorld). Szpula stoi na trasie: kabel wchodzi prostym bokiem, nawija się i idzie dalej
  kanałem. Każda szpula zawija jeden kabel. Inne kable, które wolno prowadzić razem, mogą przez nią najwyżej przejść prosto, więc dwie szpule obok
  siebie obsługują dwa kable. Duży nadmiar dzieli się na 2–4 szpule. Dopiero gdy na trasie nie ma miejsca, szpula staje obok, na wylocie kanału.
  Luźny zwój zostaje dla kabli za sztywnych, zbyt grzejących się i z nadmiarem większym niż cztery szpule. Powód jest w uwagach.
- Przewody zasilające też idą na szpule, ale ich długość na szpuli ogranicza szacunek ciepła: moc sprzętu (dla listwy jej limit), opór żyły według
  IEC 60228 i najwyżej 15°C ogrzania ścianki. Aplikacja ostrzega o tym i radzi krótszy przewód. Dla niskiego napięcia zostaje próg 200 W.
- Kable są przykryte od wtyczki do wtyczki: odcinek na widoku kosztuje przy wyborze układu wielokrotnie więcej niż ten sam odcinek w kanale. Sąsiednie
  urządzenia też łączy kanał, a wprost idą tylko krótkie przeskoki. Kable są przez to dłuższe (o około 15% na losowych biurkach), a zakrętów jest więcej.
- Krótki przeskok (`hop` w `router.ts`, `isHop` w `lengths.ts`): gdy pod blatem jest do 225 mm luzem (350 mm, gdy kabel dostałby samotny kanał o jednym polu), kabel idzie wprost, bez kanału.
  Kanału o jednym polu nie stosujemy: niczego nie chował, a kabel ocierał się o jego ścianki. Granice są dobrane próbami na przykładzie i losowych biurkach.
- Kabel, który luzem mija kanał albo cudzą szpulę, leży na ich pokrywie (`lifted` w `paths.ts`), a instrukcja każe najpierw założyć tę pokrywę (`crossed` w `mouths.ts`).
  Ze szpuli kabel wychodzi na wprost i dopiero dalej skręca jednym łukiem (`gentle` w `bend.ts`); bryłę na drodze obchodzi za rogiem (`around` w `spools.ts`).
- Zejścia do podłogi i ściany (`src/engine/drops.ts`): kable, które wolno prowadzić razem, schodzą wspólnie w osłonie na rzep.
  Drukowanego łańcucha (Cable Drag Chain) nie stosujemy: użytkownik go odrzucił. Kabel za krótki na wspólne zejście zostaje poza nim i jest w uwagach.
  Kabel, który przez wspólne zejście byłby ponad 1,5 raza dłuższy niż przez własne (`FAR`, co najmniej 30 cm nadkładu), dostaje własną osłonę blisko siebie, na przykład gniazdko sieciowe tuż za routerem.
- Długość wkrętów zależy od grubości blatu (`src/engine/screws.ts`): zwykłe 15 mm, a przy cienkim blacie 12 mm, tak samo na liście, w instrukcji i w modelu. Gdy i ten jest za długi, lista, instrukcja i uwagi mówią wprost, żeby nie wkręcać, i podają klejenie, bez nośności. Takie wkręty stoją w Częściach, wydruku i CSV pod „Do not use”, bez ilości, a w zakupach zastępuje je mocowanie klejone. Krótsze długości i 3 mm zapasu pod czubkiem to nasze założenia (`dims.ts`).
- Kolejność wariantów ustala na końcu `firstOf` w `solve.ts` na gotowych układach z obiema siatkami: pierwszy zostaje układ najlepszy dla celu osoby, chyba że podobny ma wyraźnie mniej ostrzeżeń, części lub filamentu, a niczego więcej. `nameThem` nadaje nazwy, które mówią, w czym wariant jest najlepszy, i się nie powtarzają. Liczby do porównania w `Solution`: `metrics`, `warnings`, `exposed`.
- Zmiana wymiarów biurka usuwa punkty przejścia i blokady spoza siatki i mówi o tym (`fitDesk` w `connect.ts`). Jeśli taki punkt przyjdzie z pliku, układ zgłasza błąd z nazwą kabla.
- Szpule, kanały między sąsiadami i zejścia włącza „Schowaj zapas i zejścia kabli” w siatce pod blatem (domyślnie tak). Po wyłączeniu wracają zwoje na opasce.
- Plecionki (`src/engine/bundles.ts`): co najmniej dwa kable z jednego sprzętu można spiąć w oplot. Idą wtedy razem i mijają blat w jednym
  miejscu: przez przelotkę, za tylną krawędzią albo prosto z podłogi pod blat. Rozchodzą się dopiero przy kanałach. Aplikacja proponuje to w kroku Kable
  dla każdego sprzętu, z którego wychodzą co najmniej dwa kable, i nic nie spina sama. Pojedynczy kabel można wyjąć. To samo jest w Układzie
  pod „Spięte kable”. Oplot jest na liście części, w modelu 3D, na rysunku, w instrukcji i na wydruku.
- Kabel, który jest za krótki albo nie mieści się w przelotce, zostaje poza plecionką i układ o tym mówi. Kabel, który sięga na styk, zostaje spięty.
- W przykładzie są trzy plecionki: lewy monitor, środkowy monitor i stacja dokująca. USB-C ze stacji do laptopa leży na blacie, więc do plecionki nie należy.
- Sprzęt pod blatem ma opcję „Ustal miejsce automatycznie”, domyślnie zaznaczoną. Odznaczenie zatrzymuje go tam, gdzie stoi, i odsłania położenie i obrót. Zasilacz i ładowarka mają od razu pod spodem długości obu kabli: od listwy i do sprzętu.
- Miejsce listwy, zasilacza i huba: pod całym blatem, w jednym z 9 rejonów albo na stałe. Rejon jest dotrzymany w każdym wariancie, a gdy sprzęt
  się w nim nie mieści, staje najbliżej i pojawia się ostrzeżenie. W kroku Układ można go też przeciągnąć.
- Prąd z listwy albo prosto z gniazdka. Zmiana przepina kable w obie strony i mówi, ile gniazd potrzeba.
- Dodawanie kabla: z czego, do czego, jaki i jak długi. Wzór i porty podpowiada aplikacja, brakujący port dopisuje i mówi o tym.
- Te same zasady są sprawdzane na 80 losowych biurkach z podanymi długościami, rejonami i bez listwy.
- Układ inteligentny (`rules.mode: 'smart'`, domyślny w nowych projektach, zapisane projekty trzymają swój wybór): `src/engine/groups.ts` przypisuje każdy kabel do lewej, środkowej albo prawej strony biurka
  według sprzętu, któremu kabel służy. Kable jednej strony dzielą kanały, a wspólny kanał z inną stroną jest dużo droższy, ale nie zakazany, bo w wąskim przejściu bywa jedyną drogą. Na 40 losowych biurkach kable z różnych stron
  dzielą 18 pól kanałów zamiast 96, a liczba ułożonych kabli jest taka sama. W przykładzie wąsko jest przy komputerze i listwie, więc część odcinków zostaje tam wspólna.
- Wybór przed układaniem: inteligentnie, kilka kabli w jednej prowadnicy albo każdy we własnej. Jest w kroku Kable pod „Więcej ustawień”, „Wspólne prowadnice i plecionki” oraz w Układzie, a pojedynczy kabel
  może mieć wyjątek (`Cable.solo`). Osobne prowadnice mogą się tylko krzyżować przez X.
- Typowe kable (`src/data/autowire.ts`) dodawane razem z urządzeniem albo przyciskiem „Dodaj typowe kable” w kroku Kable: prąd, monitory, stacja z laptopem,
  dźwięk, urządzenia USB, sieć i tablet z ładowarki. Klawiatury i myszy pomija, bo często są bezprzewodowe. Kable od stacji bez laptopa przepina na komputer.
- Zasilanie z dala od danych, pary kabli.
- Zablokowane odcinki zostają na miejscu po przeliczeniu.
- Lista części zgadza się z modelem 3D sztuka w sztukę. Mniejsza drukarka zmienia podział.
- Strony w liście i instrukcji są takie same w widoku z góry i od spodu.
- Zapis, wczytanie i link odtwarzają projekt bez zmian. Cofnięcie do poprzedniego projektu oddaje też jego odhaczone kroki, a usunięcie kabla lub sprzętu usuwa blokady, pary i plecionki, które go dotyczyły.
- Projekt pamięta wybrany wariant i układ, przy którym coś odhaczono (`chosen`, `built`: odciski z `src/engine/imprint.ts`, w pamięci, pliku i linku, w linku bez `built`). Odhaczony krok i zamontowana część liczą się tylko dla tej samej treści i miejsca, a liczniki wydruku zostają przy rodzaju części.
- Osiem ostatnich układów czeka w IndexedDB (`src/state/cache.ts`), więc odświeżenie nie liczy od nowa. Klucz zawiera odcisk kodu silnika z chwili budowania. Plik projektu nie niesie układu: w innej wersji silnika może wyjść inny i aplikacja wtedy to mówi.
- Gniazdka i sprzęt na ścianie trzymają się ściany po zmianie głębokości blatu lub odstępu, także w starszych zapisach (`onWall` w `connect.ts`).
- Po zmianie kroku fokus klawiatury trafia na tytuł nowego ekranu, Esc zamyka menu, a Cofnij działa też w polach liczb.
- Repozytorium, jego historia i zbudowana aplikacja nie zawierają cudzych modeli.
- Silnik działa też na sztucznej siatce 28 mm, więc openGrid wymaga nowego pakietu danych, nie zmian w algorytmie.

- Sprzęt na blacie i mocowany po swojemu obraca się o dowolny kąt wokół środka. Porty, wtyczki i kolizje liczą się z prawdziwego obrysu. Kolizje uwzględniają wysokość: klawiatura pod ekranem jest w porządku.
- Nowy sprzęt sam znajduje wolne miejsce, a drugi monitor staje obok pierwszego, skierowany do osoby przy biurku.
- Gdy dwa monitory się nie mieszczą, aplikacja odsuwa pierwszy, chyba że użytkownik już go ruszył.
- Zacisk ramienia monitora zajmuje też miejsce pod blatem i kanały go omijają.
- Długość kabla uwzględnia wysokość monitora nad blatem i drogę za ekranem do zacisku ramienia.
- Kolejne 80 losowych biurek łączy długości i rejony z kątami, podniesieniami i ramionami.

- Kontrola działa też w aplikacji: układ z błędem nie jest pokazywany jako gotowy. Z algorytmem dzieli tylko kilka wzorów (zgięcie, wypełnienie, zgodność kabli).

## Sprawdzone ręcznie na zrzutach

Komputer, tablet 1024 px, telefon 390 px, wydruk do PDF, milimetry i cale. Tylko w Chromium. Od usunięcia polskiej wersji aplikacja jest tylko po angielsku.

## Wygląd i ruch

- Jedyny motyw jest jasny, niezależnie od ustawień systemu. Wydruk i PDF są białe.
- Rysunek z góry, od spodu i widok 3D to ten sam model: drewniany blat, wydruki z widocznymi warstwami, gwinty, profile kanałów, sprzęt. Na wierzchu leżą wymiary, linijka i podpisy.
- Na telefonie trzy etapy są na dolnym pasku, a kroki etapu pod nagłówkiem. W krokach z formularzem rysunek jest u góry, a w Układzie i Montażu blat stoi pionowo.
- Obraz najpierw pojawia się w wersji szybkiej, a po chwili bezruchu wygładza krawędzie. Cieni nie ma, bo migotały i spowalniały widok.
- Przy systemowym ograniczeniu ruchu animacje są wyłączone.
- Bez WebGL zostaje płaski rysunek.
- Wydruk przykładowego biurka to 44 kroki na 38 stronach A4: zwykłe kroki mieszczą się po dwa na stronie, a krok z wieloma numerami ma rysunek na całą szerokość. Bez karty graficznej przygotowanie zdjęć trwa około 2 minut; na zwykłej karcie nie było mierzone po tej zmianie.

## Płynność

- Renderer (`src/three/stage.ts`) mierzy, ile karta liczy klatkę, i w ruchu dobiera jeden z pięciu poziomów jakości. Po zatrzymaniu obraz
  zawsze dochodzi do pełnej rozdzielczości. Na sprawnej karcie poziom się nie zmienia, a obraz po zatrzymaniu jest praktycznie taki jak przedtem.
- Gdy przeglądarka rysuje bez karty graficznej („Microsoft Basic Render Driver”, SwiftShader), renderer rozpoznaje to po nazwie: startuje
  z niższego poziomu, przesuwa gotowy obraz zamiast liczyć nowy, bierze słoje blatu z obrazka i liczy dokładny obraz pasami, z 24 próbek zamiast 96.
  W ruchu obraz jest wtedy wyraźnie bardziej miękki, a model odświeża się około 10–30 razy na sekundę.
- Geometria części, shadery i obrysy kabli są zapamiętywane, a zwinięte karty nie są budowane. Projekt zapisuje się 250 ms po ostatniej zmianie
  oraz od razu przy zamknięciu lub schowaniu karty.
- Czas klatki mierzy zegar samej karty (`EXT_disjoint_timer_query_webgl2`), a gdy go brak, strona. Zegar strony zawyżał wynik na szybkich
  monitorach, więc klatki były pomijane, a sprawna karta trafiała czasem do trybu dla słabych.
- Kółko myszy zmienia tylko cel, a kadr dojeżdża do niego klatka po klatce (`chase` w `motion.tsx`), w 2D i w 3D.
- Chwycony rysunek 2D przesuwa się jako gotowa warstwa. Nowy `viewBox` dostaje po puszczeniu, a `Drawing` i jego części niezależne od skali są zapamiętane.
- Przeciągany sprzęt widać od razu, a projekt i panel z boku dostają zmianę co 120 ms i przy puszczeniu (`stir` i `settle` w `Plan.tsx`).
- Zostały pojedyncze dłuższe klatki (około 50–210 ms) przy zmianie kroku i pokrywach na wolnym komputerze.

## Założenia

- Części: płytki Original Octagon i kanały Underware 2.0. Nowe płytki MultiBuild nie mają gwintu i nie są obsługiwane.
- Sprzęt w drukowanym uchwycie obraca się tylko co 90°, bo uchwyt musi trafić w siatkę. Gniazdka są na ścianie za biurkiem.
- Zacisk ramienia monitora (60 × 90 mm) i nowe wzory sprzętu mają typowe wymiary, nie zmierzone.
- Domyślnie osoba siedzi na środku, 250 mm przed blatem. Znacznik można przesunąć.
- Najwyżej 3 pola między snapami. To nasza ostrożność, bo autorzy nie podają odstępu.
- Największa płytka to 12 pól. Limitu generatora nie sprawdzono.
- Masa filamentu to szacunek z wymiarów, bez podpór i odpadów.
- Wymiary urządzeń, średnice kabli i promienie zgięcia we wzorach to typowe wartości. Wymiary sprzętu popraw na swoje. Średnicy, promienia i wtyczek kabla nie wpisuje się w aplikacji: wynikają z wybranego rodzaju, a wartości z dawnych projektów zostają.
- Kabel „na styk” to taki, który ma długość drogi, ale nie ma pełnego zapasu przy obu wtyczkach (domyślnie po 100 mm).
- Wysokości portów nad blatem i podłogą wynikają z wysokości i miejsca sprzętu, nie z pomiaru. Kable do podłogi i ściany są liczone dla
  najwyższego położenia biurka, więc na niższym mają luz.
- Szpula: autor nie podaje wysokości ani pojemności. 27 mm wysokości, ścianka i rdzeń są ocenione z podglądu na stronie, a wypełnienie kablem
  (70%), próg 200 W, 15°C ogrzania i oddawanie ciepła (10 W/m²K) to nasza ostrożność, nie pomiar.
  Zakładamy też, że podstawa szpuli łączy się z kanałem każdej wysokości, a pokrywy mogą tworzyć schodek. Zmierz wydruk i popraw `spool…` w `dims.ts`.
- Oplot: zwykły, rozcinany wzdłuż, do kupienia. Średnice i zapas miejsca (kable zajmują najwyżej połowę przekroju) to założenia, nie dane producenta.
  Kable zbierają się w pęk 45 mm za sprzętem.
- W plecionce zasilanie może leżeć obok danych, bo to świadomy wybór użytkownika. Układ o tym uprzedza. Pary ustawione jako „osobno” zostają rozdzielone.
- Kabel na szpuli może zgiąć się do 4 średnic, a przewód zasilający do 3 średnic od wewnątrz (HD 516, ułożenie na stałe). Zalecenia producentów bardzo się różnią, więc aplikacja o tym mówi.
- Luźny zwój jest rysowany jako okrąg z promieniem nie mniejszym niż dopuszczalne zgięcie kabla. Opaska jest poglądowa i nie ma jej na liście wydruków.
- „Najlepszy znaleziony układ” to najlepszy z wielu prób, nie dowód, że lepszego nie ma.

## Nie sprawdzono fizycznie

- Niczego nie wydrukowano. Żaden wymiar nie jest zmierzony na prawdziwej części.
- Pasowanie snapu Underware do dzisiejszej płytki z generatora Original.
- Nośność w dół. Nikt jej nie publikuje, dlatego listwa i cięższe urządzenia dostają ostrzeżenie o drugim mocowaniu.
- Nazwy pól w generatorze płytek mogły się zmienić. Pochodzą z publicznych stron, bez logowania.
- Safari, Firefox i prawdziwy telefon.
- Twoje biurko: folder `moje-biurko` nie zawiera danych.

## Do szlifu

- W przykładzie przewód między głośnikami nadkłada około 700 mm, bo omija listwę i zacisk ramion, a kanał dzieli z obrazem lewego monitora. Szukanie nie jest dokładne: różne nasiona dają układy, których ocena różni się o kilka procent.
- Bardzo duży blat liczy się długo: 4000 × 3000 mm z 8 kablami to około 50 sekund. Można przerwać.
- Kabla na blacie, od krawędzi do monitora, aplikacja nie chowa. Pomaga ustawienie portów tyłem do krawędzi albo przelotka.
- Między wtyczką a wylotem kanału zostaje kilka centymetrów kabla: samo złącze i łuk. Przy listwie gniazda są gęściej niż trójniki, więc dwa kable dzielą jeden wylot.
- Układanie przykładu trwa około pół minuty, a na obciążonym komputerze do minuty, bo aplikacja przestawia zasilacze razem z kablami, a wyszukiwarka tras szuka też miejsca na szpule i wejść do kanału głębiej niż w pierwszym rzędzie.
- Kabel po blacie i do gniazdka idzie najkrótszą drogą przy krawędzi, bez omijania rzeczy na blacie. Jego długość ma zapas.
- Wysokość gniazd nad blatem to założenie: w monitorze 44% wysokości, w innym sprzęcie najwyżej 60 mm.
- Skrzyżowania dwóch osobnych kanałów są omijane, nie budowane jako mostek.
- Kształty S, Y, ukośne i Branch Split są w katalogu, ale planer ich nie układa: nie mamy potwierdzonych obrysów.
- Modele 3D są nasze, zrobione z wymiarów. Drobne szczegóły (zatrzaski, faza gwintu, kształt sprzętu) są poglądowe.
- Projekty zapisane w wersji 1 (z polskimi nazwami) dostają angielskie nazwy raz, przy pierwszym otwarciu. Nazwy spoza tabeli w `src/data/names.ts` zostają.
