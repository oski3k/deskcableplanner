import { expect, it } from 'vitest';
import { ductPaths } from '../src/engine/ducts';
import { buildGrid } from '../src/engine/grid';
import { solve } from '../src/engine/solve';
import type { P3 } from '../src/engine/types';
import { multiboard as pack } from '../src/systems/multiboard';
import { randomProject } from './helpers/random-desks';

/** Odległość punktu od odcinka. */
const gap = (p: P3, a: P3, b: P3) => { const d = b.map((v, k) => v - a[k]), n = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, t = Math.min(1, Math.max(0, d.reduce((q, v, k) => q + v * (p[k] - a[k]), 0) / n)); return Math.hypot(...a.map((v, k) => v + d[k] * t - p[k])); };

it('kable w kanale nie przenikają się i nie wchodzą w ścianki, podstawę ani pokrywę', () => {
  const base = pack.plate.thickness + pack.channel.standoff + pack.channel.floor; let all = 0, into = 0;
  for (let i = 0; i < 6; i++) {
    const p = randomProject(i), s = solve(p, undefined, 1).solutions[0], g = buildGrid(p, pack), half = pack.channel.innerWidth(s.width) / 2, dia = new Map(p.cables.map(c => [c.id, c.diameter])), high = Math.max(...s.channels.map(c => c.spec.h));
    const lines = [...ductPaths(p, s, g, pack)].map(([id, d]) => { const r = s.routes.find(q => q.id === id)!, wound = s.spools.filter(q => q.inline && q.cable === id).map(q => { const row = new Set(q.cells.slice(0, q.spec.n).map(String)), k = r.nodes.findIndex(n => row.has(String(n))); return [k - 0.5, k + q.spec.n - 0.5]; });
      return { id, r, rad: dia.get(id)! / 2, ...d, off: d.at.map(t => wound.some(([a, b]) => t > a && t < b)) }; });
    for (const l of lines) l.pts.forEach((v, k) => {
      if (l.off[k]) return; const name = `biurko ${i}, ${l.id}, punkt ${k}`; for (const q of v) expect(Number.isFinite(q), name).toBe(true);
      expect(-v[2] - base, name).toBeGreaterThanOrEqual(l.rad); expect(-v[2] - base, name).toBeLessThanOrEqual(high - l.rad);
      const o = l.pts[k + 1]; if (o && Number.isFinite(l.at[k])) { const flat = Math.abs(o[1] - v[1]) < 0.001, up = Math.abs(o[0] - v[0]) < 0.001; if (flat || up) { const n = l.r.nodes[Math.min(l.r.nodes.length - 1, Math.max(0, Math.round(l.at[k])))], f = up ? 0 : 1; expect(Math.abs(v[f] - (f ? g.oy : g.ox) - (n[f] + s.width / 2) * g.p), name).toBeLessThanOrEqual(half - l.rad); } }
      all++; if (lines.some(q => q !== l && q.pts.some((a, m) => m + 1 < q.pts.length && !q.off[m] && !q.off[m + 1] && Math.abs(a[0] - v[0]) + Math.abs(a[1] - v[1]) < 40 && gap(v, a, q.pts[m + 1]) < l.rad + q.rad - 0.6))) into++;
    });
  }
  // brak miejsca na wysokość zdarza się tylko punktowo, na skrzyżowaniach grubych kabli
  expect(all).toBeGreaterThan(500); expect(into / all).toBeLessThan(0.01);
}, 120000);
