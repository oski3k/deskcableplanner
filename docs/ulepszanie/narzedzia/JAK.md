# Jak obsługiwać aplikację
Aplikacja działa w przeglądarce pod adresem podanym w zadaniu. Steruj nią przez Playwright; przeglądarka działa między wywołaniami, więc stan zostaje.

    U="C:/Users/rybam/AppData/Local/Temp/claude/s/336283517787/scratchpad/ui"
    node $U/ui.mjs <port-CDP> <adres> - <<'JS'
    await page.getByRole('button', { name: 'Plan your desk' }).click();
    await shot('nazwa');              // zrzut PNG, ścieżka jest w wyniku; obejrzyj go narzędziem Read
    log(await page.innerText('body'));
    JS

- W kodzie są: `page`, `context`, `shot(nazwa)`, `sleep(ms)`, `log(...)`, `url`. Błędy konsoli wypisują się same.
- Ekran 1440 × 900. Telefon 390 × 844: dopisz `mobile` jako czwarty argument (po `-`), przy każdym wywołaniu.
- Czysty start: `await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(url);`
- Jedno wywołanie ma trwać do minuty. Czekaj na konkretny element zamiast długiego sleep.
- Na koniec: `node $U/stop.mjs <port-CDP>`. Nie zamykaj innych procesów.
