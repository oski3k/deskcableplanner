import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { runnerImport, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { BRAND } from './src/config/brand';

/** Hash of the code the engine result depends on. A remembered layout is valid only for the same version. */
const engine = () => { const h = createHash('sha256'); for (const d of ['src/engine', 'src/systems', 'src/i18n']) for (const f of readdirSync(d, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts')).sort()) h.update(f).update(readFileSync(`${d}/${f}`)); return h.digest('hex').slice(0, 12); };

/** The name, title and description go into the HTML itself, so that search engines see them without running the app. */
const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: BRAND.name, url: BRAND.url, description: BRAND.description, applicationCategory: 'DesignApplication', operatingSystem: 'Any (web browser)', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }).replaceAll('<', '\\u003c');
const head = { name: 'brand-head', transformIndexHtml: (h: string) => h.replaceAll('%JSONLD%', jsonLd).replaceAll('%TITLE%', BRAND.title).replaceAll('%DESCRIPTION%', BRAND.description).replaceAll('%URL%', BRAND.url).replaceAll('%NAME%', BRAND.name) };

/** The layout of the example is computed once, during the build, with the same engine the app gets. Nobody waits for it and it cannot go out of date. */
const example = (build: boolean): Plugin => ({
  name: 'ready-example', resolveId: id => (id === 'virtual:example' ? '\0example' : null),
  async load(id) {
    if (id !== '\0example') return null; if (!build) return 'export default null';
    const { module: m } = await runnerImport<typeof import('./scripts/ready-example')>('./scripts/ready-example.ts', { configFile: false, logLevel: 'error' });
    return `export default JSON.parse(${JSON.stringify(JSON.stringify(m.readyExample()))})`;
  },
});

export default defineConfig(({ command }) => ({
  define: { __VERSION__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'), ...(command === 'build' ? { __ENGINE__: JSON.stringify(engine()) } : {}) },
  base: './',
  plugins: [react(), head, example(command === 'build')],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.{ts,tsx}'], setupFiles: ['tests/helpers/english.ts'], testTimeout: 120000 },
}));
