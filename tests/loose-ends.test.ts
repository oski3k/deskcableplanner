import { expect, it } from 'vitest';
import { buildGrid } from '../src/engine/grid';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import type { P3 } from '../src/engine/types';
import { multiboard as pack } from '../src/systems/multiboard';
import { mixedProject, randomProject, tiedProject } from './helpers/random-desks';

const angle = (a: P3, b: P3, c: P3) => { const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - b[k]), l = Math.hypot(...u) * Math.hypot(...w); return l < 1e-6 ? 0 : Math.acos(Math.min(1, Math.max(-1, u.reduce((s, v, k) => s + v * w[k], 0) / l))); };

it.each([['losowe', randomProject], ['pod kątem', mixedProject], ['spięte', tiedProject]] as const)('wolne końce kabli nie przechodzą przez blat i nie zawracają w miejscu: %s', (_, make) => {
  let all = 0, sharp = 0;
  for (let i = 0; i < 4; i++) {
    const p = make(i), s = solve(p, undefined, 1).solutions[0]; if (!s) continue; const D = p.desk, n = D.notch, t = D.thickness, shapes = cableShapes(p, s, buildGrid(p, pack), pack);
    const open = (x: number, y: number) => x < 0 || y < 0 || x > D.width || y > D.depth || D.cutouts.some(o => x > o.x - 1 && x < o.x + o.w + 1 && y > o.y - 1 && y < o.y + o.d + 1) || (D.shape === 'L' && y < n.d + 1 && (n.side === 'left' ? x < n.w + 1 : x > D.width - n.w - 1));
    for (const [id, l] of shapes) l.forEach((v, k) => {
      for (const q of v) expect(Number.isFinite(q), `biurko ${i}, ${id}`).toBe(true); const b = l[k + 1], c = l[k + 2]; if (!b) return;
      if ((v[2] > t / 2) !== (b[2] > t / 2)) expect(open((v[0] + b[0]) / 2, (v[1] + b[1]) / 2), `biurko ${i}, ${id}, punkt ${k}`).toBe(true);
      if (c) { all++; if (angle(v, b, c) > 1.2) sharp++; }
    });
  }
  // ostre załamanie może zostać tylko tam, gdzie wtyczka nie ma przed sobą miejsca na żaden łuk
  expect(all).toBeGreaterThan(500); expect(sharp / all).toBeLessThan(0.002);
}, 180000);
