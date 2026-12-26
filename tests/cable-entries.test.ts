import { describe, expect, it } from 'vitest';
import { creatorProject } from '../src/data/sample';
import { buildGrid } from '../src/engine/grid';
import { mouths, type Mouth } from '../src/engine/mouths';
import { cableShapes } from '../src/engine/paths';
import { awkward, type Cand, type Weights } from '../src/engine/router';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';
import { randomProject } from './helpers/random-desks';

const look = (p: Project, s: Solution) => mouths(buildGrid(p, pack), s.routes, s.channels, s.width);
const part = (l: Mouth[], f: (m: Mouth) => boolean) => l.filter(f).length / l.length;
const sample = creatorProject(), best = solve(sample, undefined, 4).solutions[0];

describe('cables enter the channels naturally', () => {
  it('a mouth facing the plug costs nothing, sideways costs, and backwards costs the most', () => {
    const w = { side: 100, back: 500 } as Weights, port = (dir: [number, number], u: [number, number]): Cand => ({ n: 0, cost: 0, path: [], over: [], dir, u });
    // a computer with its ports at the back: the cable leaves it towards +y, and the mouth should face down, at the computer
    const pc = port([0, -1], [0, 1]); expect(awkward(pc, 3, w)).toBe(0); expect(awkward(pc, 1, w)).toBe(500); expect(awkward(pc, 0, w)).toBeGreaterThanOrEqual(100); expect(awkward(pc, 0, w)).toBeLessThan(500);
  });
  it('in the example the mouths at the computer face the computer, and no cable to it turns back', () => {
    expect(validate(sample, best, pack)).toEqual([]); const pc = new Set(sample.cables.flatMap(c => (c.from.device === 'pc' ? [`${c.id}a`] : c.to.device === 'pc' ? [`${c.id}b`] : [])));
    const l = look(sample, best), near = l.filter(m => pc.has(m.cable + m.end)); expect(near.length).toBeGreaterThan(5); for (const m of near) expect(m.turn ?? 0, m.cable).toBeLessThan(100);
    expect(l.filter(m => (m.turn ?? 0) > 105).length).toBeLessThanOrEqual(1);
  });
  it('on random desks few cables leave sideways, backwards or over a channel', () => {
    const l = Array.from({ length: 16 }, (_, i) => randomProject(i)).flatMap(p => look(p, solve(p, undefined, 2).solutions[0]));
    expect(part(l, m => (m.turn ?? 0) > 105)).toBeLessThan(0.02); expect(part(l, m => (m.turn ?? 0) > 75)).toBeLessThan(0.06); expect(part(l, m => m.over > 0)).toBeLessThan(0.06);
  });
  it('a drawn cable leaves through the open end of a channel, not through its wall', () => {
    const g = buildGrid(sample, pack), shapes = cableShapes(sample, best, g, pack); let seen = 0;
    for (const r of best.routes) { const N = r.nodes; if (r.direct || r.coil || N.length < 2) continue; const l = shapes.get(r.id)!;
      for (const [at, next] of [[N[0], N[1]], [N[N.length - 1], N[N.length - 2]]]) {
        const out = [at[0] - next[0], at[1] - next[1]], x = g.ox + (at[0] + 0.5 + out[0] * 0.5) * g.p, y = g.oy + (at[1] + 0.5 + out[1] * 0.5) * g.p; seen++;
        expect(Math.min(...l.filter(p => p[2] < 0).map(p => Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)))), `${r.id} at ${at}`).toBeLessThan(g.p / 2);
      } }
    expect(seen).toBeGreaterThan(20);
  });
});
