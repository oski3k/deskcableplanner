# Autonomiczne ulepszanie: stan (seria 2)

Gałąź `auto/ulepszenia`, od `38cc6d2`. Dokładnie jedna seria. Poprzednia: `STAN-seria-1.md`.

## Stanowisko przykładowe: nie zmieniać

- Dane: `src/data/sample.ts` (`sampleProject`, `SAMPLE`, `isOldSample`). Korzysta z wzorów w `src/data/presets.ts` (`DEVICES`, `CABLES`, `ARM`, `printer`) i z `emptyProject`, więc zmiana wzoru też może zmienić przykład.
- Otwiera je `openSample` w `src/state/store.ts`.
- Zamrożona kopia: `tests/przyklad-dane.json`, pilnuje jej `tests/przyklad-dane.test.ts`. Suma SHA-256 kopii: `ab264137a9cf20f60a1e209dc3b5ed41675564deda395bdc8966e31a48775b3d`.
- Zrzut wyjściowy: `zrzuty/przyklad-przed.png`.

## Punkt odniesienia

- Build z `tsc`: przechodzi. Lintera w projekcie nie ma. `npm audit`: 0 podatności.
- Testy: w toku.

## Decyzje

1. Praca na `auto/ulepszenia`, jak kazałeś, a nie na gałęzi przydzielonej sesji. Niczego nie wypycham.
2. Role subagentów z poprzedniej serii są w `.claude/agents/` i zostają.
3. Krytyk dostaje zbudowaną kopię aplikacji spoza repozytorium, bez dostępu do notatek.
4. Narzędzia w `narzedzia/` działają teraz także na Linuksie.

## Uwagi

| Nr | Uwaga | Waga | Status |
|---|---|---|---|

## Sprawy dla Ciebie

