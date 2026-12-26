// Usage: node ui.mjs <cdp-port> <url> <file.js|-> [mobile]   (reads the code from standard input for “-”)
// The browser keeps running between calls. Available in the code: page, context, shot(name), sleep(ms), log(...), errors (console errors).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const [port, url, file, mode] = process.argv.slice(2), here = path.dirname(process.argv[1]), dir = path.join(here, 'out-' + port);
fs.mkdirSync(dir, { recursive: true });
const up = async () => { try { return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok; } catch { return false; } };
if (!await up()) {
  spawn((process.env.CHROME ?? chromium.executablePath()), [`--remote-debugging-port=${port}`, `--user-data-dir=${path.join(dir, 'profile')}`, '--headless=new', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), '--no-first-run', '--window-size=1440,900', '--lang=en-US', 'about:blank'], { detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 60 && !await up(); i++) await new Promise(r => setTimeout(r, 250));
}
const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`), context = b.contexts()[0];
let page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(8000);
const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(String(e)));
if (mode === 'mobile') { const c = await context.newCDPSession(page); await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await c.send('Emulation.setTouchEmulationEnabled', { enabled: true }); }
else await page.setViewportSize({ width: 1440, height: 900 });
if (page.url() === 'about:blank') await page.goto(url);
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x, null, 1)));
const shot = async (n, o = {}) => { const p = path.join(dir, n + '.png'); await page.screenshot({ path: p, ...o }); log('screenshot: ' + p); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), code = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
let bad = 0;
try { const F = Object.getPrototypeOf(async function () {}).constructor; await new F('page', 'context', 'shot', 'sleep', 'log', 'errors', 'url', code)(page, context, shot, sleep, log, errors, url); } catch (e) { bad = 1; log('ERROR: ' + e.message); }
if (errors.length) log('console:', errors.slice(0, 10));
process.exit(bad);
