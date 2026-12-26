// node serve.mjs <dist-directory> <port>: serves the built version, independent of code edits
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [root, port] = process.argv.slice(2), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!path.resolve(p).startsWith(path.resolve(root))) { r.writeHead(403).end(); return; } if (p.endsWith(path.sep)) p += 'index.html'; fs.readFile(p, (e, d) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': T[path.extname(p)] ?? 'application/octet-stream' }).end(d)); }).listen(+port, '127.0.0.1');
