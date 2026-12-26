# Driving the app in a browser

Small Playwright helpers for reviewing the built app. Playwright is not a dependency of this project; install it wherever you copy these files.
The browser keeps running between calls, so its state is preserved.

```bash
node serve.mjs <dist-directory> <port>
```

```bash
node ui.mjs <cdp-port> <url> - <<'JS'
await page.getByRole('button', { name: 'Plan your desk' }).click();
await shot('name');               // PNG screenshot, its path is printed
log(await page.innerText('body'));
JS
```

- Available in the code: `page`, `context`, `shot(name)`, `sleep(ms)`, `log(...)`, `errors`, `url`. Console errors are printed automatically.
- The screen is 1440 × 900. For a 390 × 844 phone add `mobile` as the fourth argument (after `-`) in every call.
- Clean start: `await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(url);`
- Keep a call under a minute. Wait for a specific element rather than sleeping.
- When finished, run `node stop.mjs <cdp-port>`. Do not close other processes.
