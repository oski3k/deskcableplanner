# Autonomiczne ulepszanie: stan

Gałąź `auto/ulepszenia`. Najwyżej 6 rund. **Teraz: runda 1.**

## Punkt odniesienia

- Baza: `a845865`, czyli scalenie, które inna sesja („Commit i scalenie do main”) właśnie wprowadza do `main`.
- `npm run build` z `tsc`: przechodzi, około 8 s. Lintera w projekcie nie ma. `npm audit`: 0 podatności.
- Testy: patrz niżej, sekcja „Testy”.

## Decyzje

1. Baza to `a845865`, a nie ówczesny `main` (`de20233`). Interfejs jest tam tylko po angielsku i bez stołów druku, zgodnie z tym, co kazałeś wcześniej. Praca na starym `main` dałaby konflikt w prawie każdym pliku.
2. Krytyk dostaje zbudowaną kopię aplikacji poza repozytorium, więc edycja kodu nie zmienia mu ekranu w trakcie.
3. Sterownik przeglądarki i Playwright są poza repozytorium, w katalogu tymczasowym.

## Uwagi

| Nr | Runda | Uwaga | Waga | Status |
|---|---|---|---|---|

## Testy

**Punkt odniesienia (`a845865`): 285 testów, 270 przechodzi, 15 nie.** Dwie grupy naraz, 11 min 45 s na komputerze używanym jednocześnie przez krytyka.

- 7 przekroczonych limitów czasu: `scisle-2`, `scisle-3`, `mieszane-1`, `mieszane-2`, `mieszane-3`, `przyklad` (kable wychodzą na blat dopiero przy sprzęcie), `silnik` (połączona sieć).
- 2 testy z polskim oczekiwaniem po zmianie języka: `blokady` (przecięta siatka), `kable` (pełna listwa odmawia).
- 6 niezgodności zachowania: `plecionki` (sześć kabli jedną żyłą), `pod-blatem` (przewód głośników), `schowane` (nadmiar na szpulach), `uprosc` (osobne płytki bez podanego miejsca), `wtyczki-inne` i `wtyczki` (kabel nie zaczyna się w gnieździe).

## Sprawy dla użytkownika
