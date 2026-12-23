# Biblioteki i narzędzia

## W aplikacji

| Biblioteka | Po co | Licencja |
|---|---|---|
| React, React DOM | interfejs | MIT |
| three | model 3D i miniatury | MIT |
| zustand | stan, cofanie, autozapis | MIT |
| @fontsource/barlow, barlow-semi-condensed | krój pisma bez zewnętrznego serwera | OFL-1.1 |

## Do pracy nad kodem

| Narzędzie | Po co | Licencja |
|---|---|---|
| Vite, @vitejs/plugin-react | serwer i budowanie | MIT |
| Vitest, vite-node | testy i skrypty | MIT |
| TypeScript | kontrola typów | Apache-2.0 |
| @types/* | typy | MIT |

Skille: żaden nie został dodany do projektu. Do zrzutów ekranu użyto Chromium, które było już na komputerze.

## Dlaczego tak

- **Aplikacja w przeglądarce bez serwera:** nie ma konta ani kosztów, a projekt nie opuszcza komputera.
- **Własny algorytm:** A* na siatce z ponownym prowadzeniem kabli, które sobie przeszkadzają. Gotowe biblioteki nie znają promienia zgięcia, wypełnienia kanału ani prawdziwych elementów. Te same dane zawsze dają ten sam wynik.
- **Osobny program kontrolny:** sprawdza gotowy wynik od zera: pola, złącza, mocowania, wypełnienie. Wspólne z algorytmem są tylko wzory na zgięcie, limit wypełnienia i zgodność kabli, więc błędu w samym wzorze nie wykryje.
- **Obliczenia w Web Workerze:** ekran nie zamiera, a obliczenia można przerwać.
