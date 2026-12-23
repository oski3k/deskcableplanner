# GridRoute

Planer kabli pod biurkiem dla systemu MultiBuild (Multiboard). Podajesz biurko, sprzęt, kable i drukarkę.
Aplikacja układa kable na siatce 25 mm i podaje części do wydrukowania, stoły druku oraz instrukcję montażu.

Narzędzie jest **nieoficjalne** i niezwiązane z MultiBuild ani autorami Underware. Nie zawiera ich plików.

## Uruchomienie

Potrzebny jest Node.js 22.12 lub nowszy.

```bash
npm install
```

```bash
npm run dev
```

Otwórz adres z terminala. Na start zobaczysz gotowe przykładowe biurko.

| Polecenie | Co robi |
|---|---|
| `npm run build` | buduje statyczną wersję do `dist/` |
| `npm run preview` | uruchamia zbudowaną wersję |
| `npm test` | wszystkie testy, w tym 320 losowych biurek (ok. 30 s) |
| `npm run moje-biurko` | układa biurko opisane w `moje-biurko/biurko.json` lub wypisuje braki |
| `npm run katalog` | odświeża `docs/katalog-czesci.md` |
| `npm run zestaw-probny` | odświeża `zestaw-probny/` |

## Dokumenty

- [Co działa, co jest założeniem, co zostało](docs/03-stan.md)
- [Katalog części ze źródłami i pewnością wymiarów](docs/katalog-czesci.md)
- [Zestaw próbny do wydrukowania](zestaw-probny/CZYTAJ.md)
- [Ustalenia, licencje, pytania do autorów](docs/01-ustalenia.md)
- [Plan, decyzje i ryzyka](docs/02-plan-i-ryzyka.md)
- [Biblioteki i narzędzia](docs/04-narzedzia.md)

Nazwę aplikacji zmienisz w `src/config/brand.ts`.
