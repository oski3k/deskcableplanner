import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

/** Odcisk kodu, od którego zależy wynik silnika. Zapamiętany układ jest ważny tylko dla tej samej wersji. */
const engine = () => { const h = createHash('sha256'); for (const d of ['src/engine', 'src/systems']) for (const f of readdirSync(d, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts')).sort()) h.update(f).update(readFileSync(`${d}/${f}`)); return h.digest('hex').slice(0, 12); };

export default defineConfig(({ command }) => ({
  define: command === 'build' ? { __ENGINE__: JSON.stringify(engine()) } : {},
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 },
}));
