import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FILES, prism } from '../scripts/test-set';

const MODEL = /\.(stl|3mf|step|stp|obj|amf|scad|f3d|gcode|blend|glb|gltf|ply|iges|igs)$/i, OWN = FILES.map(([f]) => `test-set/${f}`), /** our own gauges under their earlier names, still present in the history */ FORMER = ['zestaw-probny/przymiar-plytki.stl', 'zestaw-probny/przymiar-kanalu.stl', 'zestaw-probny/przymiar-kabli.stl'];
const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
/** Models can also be recognised by their content, in case someone changed the extension. */
const looksLikeModel = (f: string) => { const b = readFileSync(f), s = b.subarray(0, 400).toString('latin1'); return /^solid .*[\r\n]+\s*facet/.test(s) || /ISO-10303-21/.test(s) || (b.length > 84 && b.length === 84 + b.readUInt32LE(80) * 50) || (s.startsWith('PK') && b.includes('3D/3dmodel.model')); };

describe('no original files', () => {
  it('in the repository, including its history', () => {
    const now = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' }).trim().split('\n').filter(existsSync);
    expect(now.length).toBeGreaterThan(30); expect(now.filter(f => (MODEL.test(f) || looksLikeModel(f)) && !OWN.includes(f))).toEqual([]);
    expect(now.filter(f => f.startsWith('multibuild-files/') && !f.endsWith('README.md'))).toEqual([]);
    const ever = execSync('git log --all --name-only --pretty=format:', { encoding: 'utf8' }).split('\n').filter(Boolean);
    expect(ever.filter(f => MODEL.test(f) && ![...OWN, ...FORMER].includes(f))).toEqual([]);
  });
  it('in the built app, and there are few links', () => {
    const out = mkdtempSync(join(tmpdir(), 'desk-cable-planner-'));
    try {
      execSync(`npx vite build --outDir "${out}" --emptyOutDir --logLevel error`, { env: { ...process.env, NODE_ENV: 'production', VITEST: '' } });
      const all = walk(out); expect(all.some(f => f.endsWith('index.html'))).toBe(true);
      expect(all.filter(f => MODEL.test(f) || looksLikeModel(f))).toEqual([]);
      const links = new Set(all.filter(f => /\.(js|html|css)$/.test(f)).flatMap(f => readFileSync(f, 'utf8').match(/https?:\/\/[^"'`\s)]*(?:multibuild|multiboard|makerworld|printables|thangs)[^"'`\s)]*/gi) ?? [])); expect(links.size).toBeLessThan(20);
    } finally { rmSync(out, { recursive: true, force: true }); }
  });
});
describe('our own gauges', () => {
  it.each(FILES)('%s is a closed solid and matches the file', (f, poly, h) => {
    const b = prism(poly, h), n = b.readUInt32LE(80), e = new Map<string, number>(); let vol = 0;
    for (let i = 0; i < n; i++) {
      const v = [0, 1, 2].map(k => [0, 1, 2].map(a => b.readFloatLE(84 + i * 50 + 12 + k * 12 + a * 4))), k = v.map(q => q.map(x => x.toFixed(3)).join());
      vol += (v[0][0] * (v[1][1] * v[2][2] - v[1][2] * v[2][1]) - v[0][1] * (v[1][0] * v[2][2] - v[1][2] * v[2][0]) + v[0][2] * (v[1][0] * v[2][1] - v[1][1] * v[2][0])) / 6;
      for (let q = 0; q < 3; q++) { const a = k[q], c = k[(q + 1) % 3]; e.set(`${a}|${c}`, (e.get(`${a}|${c}`) ?? 0) + 1); }
    }
    for (const [k, c] of e) { const [a, z] = k.split('|'); expect(c).toBe(1); expect(e.get(`${z}|${a}`)).toBe(1); }
    const area = poly.reduce((s, [x, y], i) => { const [u, w] = poly[(i + 1) % poly.length]; return s + x * w - u * y; }, 0) / 2; expect(area).toBeGreaterThan(0); expect(vol).toBeCloseTo(area * h, 0);
    expect(readFileSync(`test-set/${f}`).equals(b)).toBe(true);
  });
});
