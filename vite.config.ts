import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { BRAND } from './src/config/brand';

/** Hash of the code the engine result depends on. A remembered layout is valid only for the same version. */
const engine = () => { const h = createHash('sha256'); for (const d of ['src/engine', 'src/systems']) for (const f of readdirSync(d, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts')).sort()) h.update(f).update(readFileSync(`${d}/${f}`)); return h.digest('hex').slice(0, 12); };

/** The name, title and description go into the HTML itself, so that search engines see them without running the app. */
const head = { name: 'brand-head', transformIndexHtml: (h: string) => h.replaceAll('%TITLE%', BRAND.title).replaceAll('%DESCRIPTION%', BRAND.description).replaceAll('%URL%', BRAND.url).replaceAll('%NAME%', BRAND.name) };

export default defineConfig(({ command }) => ({
  define: command === 'build' ? { __ENGINE__: JSON.stringify(engine()) } : {},
  base: './',
  plugins: [react(), head],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 120000 },
}));
