# Desk Cable Planner

[English](README.md) | Polski

**Otwórz aplikację: [www.deskcableplanner.com](https://www.deskcableplanner.com/)**

Planer kabli pod biurkiem dla systemu MultiBuild (Multiboard). Podajesz biurko, sprzęt, kable i drukarkę 3D.
Desk Cable Planner układa kable na siatce 25 mm i podaje listę części do wydrukowania oraz instrukcję montażu krok po kroku.

![Najlepszy znaleziony układ przykładowego biurka, widok od spodu](docs/img/layout-en.jpg)

> **Wczesna wersja.** Niczego jeszcze nie wydrukowano i żaden wymiar nie jest sprawdzony na prawdziwej części.
> Zanim wydrukujesz całe biurko, wydrukuj [zestaw próbny](zestaw-probny/CZYTAJ.md).

Desk Cable Planner jest **nieoficjalny**. Nie stoją za nim MultiBuild ani autorzy Underware i nie ma tu ich plików.

## Co robi

- Dodaje urządzenie razem z typowymi kablami, które możesz potem zmienić.
- Liczy, jak długi musi być każdy kabel. Gdy podasz długość, którą masz, powie, że kabel jest za krótki.
- Znajduje miejsce pod blatem dla listwy, zasilaczy i huba USB, a kable prowadzi wspólnymi kanałami.
- Nadmiar kabla nawija na szpule, a kable do podłogi sprowadza razem.
- Dzieli części tak, żeby zmieściły się na Twojej drukarce.
- Pokazuje wynik z góry, od spodu i w 3D. Możesz go wydrukować lub zapisać jako PDF.
- Działa w przeglądarce, bez konta i serwera. Interfejs po angielsku, w milimetrach lub calach.

Wynik to najlepszy układ znaleziony w wielu próbach, a nie dowód, że lepszego nie ma.

| Kable | Części | Montaż |
|---|---|---|
| ![Wybór, dokąd idzie każdy kabel](docs/img/cables-en.jpg) | ![Lista części do wydrukowania](docs/img/parts-en.jpg) | ![Jeden krok instrukcji montażu](docs/img/assembly-en.jpg) |

## Uruchomienie

Żeby używać aplikacji, otwórz [www.deskcableplanner.com](https://www.deskcableplanner.com/). Żeby uruchomić ją u siebie, potrzebujesz kodu i Node.js 22.12 lub nowszego.

```bash
git clone https://github.com/oski3k/deskcableplanner.git
```

```bash
cd deskcableplanner
```

```bash
npm install
```

```bash
npm run dev
```

Otwórz adres z terminala. Ekran startowy pozwala zaplanować swoje biurko albo zobaczyć gotowy przykład.

| Polecenie | Co robi |
|---|---|
| `npm run build` | buduje statyczną wersję do `dist/` |
| `npm run preview` | uruchamia zbudowaną wersję |
| `npm test` | wszystkie testy, w tym setki losowych biurek (trwa kilka minut) |
| `npm run typecheck` | sprawdza typy |
| `npm run moje-biurko` | układa biurko opisane w `moje-biurko/biurko.json` lub wypisuje braki |
| `npm run katalog` | odświeża `docs/katalog-czesci.md` |
| `npm run zestaw-probny` | odświeża `zestaw-probny/` |

## Ograniczenia

- Planuje na płytkach Original Octagon i kanałach Underware 2.0. Nowsze płytki MultiBuild nie mają gwintu i nie są obsługiwane.
- Nikt nie podaje, ile te części utrzymają zawieszone pod blatem, więc Desk Cable Planner też nie podaje żadnej liczby. Listwę i cięższe urządzenia zamocuj dodatkowo.
- Wiele wymiarów sprzętu, średnic kabli i promieni zgięcia to typowe wartości. Wymiary sprzętu popraw na swoje.
- Na razie sprawdzono tylko Chromium, bez Safari, Firefoksa i prawdziwego telefonu.

## Dokumenty

- [Co działa, co jest założeniem, co zostało](docs/03-stan.md)
- [Katalog części ze źródłami i pewnością wymiarów](docs/katalog-czesci.md)
- [Ustalenia, licencje, pytania do autorów](docs/01-ustalenia.md)
- [Plan, decyzje i ryzyka](docs/02-plan-i-ryzyka.md)
- [Biblioteki i narzędzia](docs/04-narzedzia.md)

Nazwę aplikacji zmienisz w `src/config/brand.ts`.

## Licencja

Kod Desk Cable Planner jest na [licencji MIT](LICENSE).

Nie obejmuje ona części, które Desk Cable Planner planuje. Pobierasz je od autorów, na ich warunkach: Underware 2.0
(Hands on Katie i BlackjackDuck) ma licencję CC BY-NC-SA 4.0, a płytki licencję MultiBuild. Autora i licencję każdej
części podaje aplikacja. Nazwy produktów należą do ich właścicieli.
