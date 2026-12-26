import { describe, expect, it } from 'vitest';
import { cable, device, emptyProject, sampleProject } from '../src/data/sample';
import { gentle } from '../src/engine/bend';
import { buildGrid } from '../src/engine/grid';
import { isHop } from '../src/engine/lengths';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import { around, placeSpool, windCoil } from '../src/engine/spools';
import type { P3, Project } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';
import { randomProject } from './random';

/** Kąt między dwoma kierunkami w stopniach. */
const turn = (a: P3, b: P3, c: P3) => { const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - b[k]), l = Math.hypot(...u) * Math.hypot(...w) || 1; return Math.acos(Math.min(1, Math.max(-1, u.reduce((s, v, k) => s + v * w[k], 0) / l))) * 180 / Math.PI; };
const cases: [string, Project, number | undefined][] = [['przykład', sampleProject(), undefined], ['losowe 3', randomProject(3), 2], ['losowe 4', randomProject(4), 2], ['losowe 6', randomProject(6), 2]];

describe.each(cases)('kable luzem: %s', (_, p, seeds) => {
  const g = buildGrid(p, pack), list = solve(p, undefined, seeds).solutions;
  it('krótki kabel idzie wprost, a nie przez samotny kanał o jednym polu', () => {
    let hops = 0;
    for (const s of list) {
      for (const r of s.routes) { expect(r.nodes.length, `${s.id} ${r.id}`).not.toBe(1); if (isHop(r)) { hops++; expect(s.channels.some(c => c.cables.includes(r.id)), r.id).toBe(false); } }
      expect(validate(p, s, pack)).toEqual([]);
    }
    expect(hops).toBeGreaterThan(0);
  });
  it('kabel, który luzem mija kanał, leży na jego pokrywie, a nie przechodzi przez ściankę', () => {
    const top = -(pack.plate.thickness + pack.channel.standoff);
    for (const s of list) {
      const low = new Map(s.channels.flatMap(c => c.cells.map(n => [String(n), { z: top - pack.channel.outerHeight(c.spec.h), c }] as const)));
      for (const [id, l] of cableShapes(p, s, g, pack)) {
        const r = s.routes.find(q => q.id === id)!; if (!isHop(r)) continue; // reszta wchodzi do kanałów przez otwarte końce
        for (const [x, y, z] of l) { const q = low.get(String([Math.floor((x - g.ox) / g.p), Math.floor((y - g.oy) / g.p)])); if (q && z < 0) expect(z, `${s.id} ${id} nad ${q.c.id}`).toBeLessThan(q.z + 0.5); }
      }
    }
  });
});
describe('szpula obok trasy', () => {
  it('kabel wychodzi ze szpuli łagodnie, bez załamania', () => {
    // dwa huby obok siebie: przeskok bez kanału; szpulę stawiamy ręcznie w kilku miejscach po stronie wtyczek
    const p = emptyProject(); p.devices = [device('hub', 'a', 'A', 500, 330, { pinned: true }), device('hub', 'b', 'B', 610, 330, { pinned: true })]; p.cables = [cable('usbc', 'k', 'C', 'a.p1', 'b.p1')];
    const g = buildGrid(p, pack), s = solve(p, undefined, 1).solutions[0], r = s.routes[0], c = p.cables[0], z = -(pack.plate.thickness + pack.channel.standoff); expect(isHop(r)).toBe(true);
    const mid = r.endFree[0], cx = Math.floor((mid[0] - g.ox) / g.p), cy = Math.floor((mid[1] - g.oy) / g.p);
    for (const dy of [-10, -8, -6]) for (const dx of [-4, 0, 3]) {
      const q = { ...placeSpool(pack, { spec: { n: 3 }, at: [cx + dx, cy + dy], dir: 0, end: 'a', link: [[], []], score: 0 }, 'k'), id: 'S1' }, coil = windCoil(p, pack, g, [q], c, 400), l = cableShapes(p, { ...s, spools: [q], routes: [{ ...r, coil }] }, g, pack).get('k')!;
      for (let i = 1; i + 1 < l.length; i++) if (l[i][2] < z) expect(turn(l[i - 1], l[i], l[i + 1]), `${dx},${dy}: ${l[i].map(Math.round)}`).toBeLessThan(40);
    }
  });
  it('łuk zaczyna się i kończy w kierunku obu końców', () => {
    const { pts } = gentle({ p: [0, 0, 0], u: [1, 0, 0], r: 15 }, { p: [120, 80, 0], u: [0, -1, 0], r: 15 }), n = pts.length;
    expect(turn([-1, 0, 0], pts[0], pts[1])).toBeLessThan(12); expect(turn(pts[n - 2], pts[n - 1], [120, 81, 0])).toBeLessThan(12);
    for (let i = 1; i + 1 < n; i++) expect(turn(pts[i - 1], pts[i], pts[i + 1])).toBeLessThan(25);
  });
  it('wolny odcinek obchodzi bryłę za rogiem albo mówi, że się nie da', () => {
    const box = { x: 48, y: -20, w: 4, d: 40 }; expect(around([], [0, 0], [100, 0], 8)).toHaveLength(2);
    const l = around([box], [0, 0], [100, 0], 8)!; expect(l).toHaveLength(3); expect(Math.abs(l[1][1])).toBeCloseTo(28);
    expect(around([box, { x: 95, y: -500, w: 2, d: 1000 }], [0, 0], [100, 0], 8)).toBeNull();
  });
});
