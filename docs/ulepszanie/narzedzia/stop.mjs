// node stop.mjs <port-CDP>: zamyka przeglądarkę uruchomioną przez ui.mjs
import { chromium } from 'playwright';
const b = await chromium.connectOverCDP(`http://127.0.0.1:${process.argv[2]}`); const s = await b.newBrowserCDPSession(); await s.send('Browser.close').catch(() => {}); process.exit(0);
