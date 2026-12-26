import { describe, expect, it } from 'vitest';
import { cable, device, emptyProject, smallProject } from '../src/data/sample';
import { rearDoors, wayAround } from '../src/engine/around';
import { placedSolids, segPoly } from '../src/engine/shape';
import { solve } from '../src/engine/solve';
import type { Project } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';

/** Głośnik z przodu, a między nim i tylną krawędzią szeroka skrzynia. */
const desk = (): Project => {
  const p = emptyProject(); p.desk = { ...p.desk, width: 1600, depth: 800 };
  p.devices = [device('strip', 's', 'Strip', 600, 500, { pinned: true }), device('speaker', 'g', 'Speaker', 750, 250), device('speaker', 'box', 'Crate', 650, 550, { w: 300, d: 150, h: 200 })];
  p.cables = [cable('flat', 'k', 'Speaker power', 's.out1', 'g.ac')]; return p;
};

describe('kabel nad blatem a sprzęt', () => {
  it('omija bryłę między sprzętem a krawędzią i wychodzi z gniazda na zewnątrz', () => {
    const p = desk(), b = p.devices[2], S = placedSolids(b, { x: b.x, y: b.y, w: b.w, d: b.d }, 0), T = p.desk.thickness, r = solve(p, undefined, 2);
    for (const s of r.solutions) {
      expect(validate(p, s, multiboard)).toEqual([]); expect(s.failed).toEqual([]); const l = s.routes[0].endFree;
      l.forEach((q, i) => { if (i && Math.min(q[2], l[i - 1][2]) >= T) for (const o of S) expect(segPoly(l[i - 1][0], l[i - 1][1], q[0], q[1], o.p, 1)).toBe(false); });
    }
    expect(rearDoors(p, { p: [800, 460], u: [0, 1] }, 810).map(d => d.x < 650 || d.x > 950)).toEqual([true, true]);
    // z boku sprzętu kabel idzie najpierw w bok, a nie przez własną obudowę
    const way = wayAround(p, { p: [950, 600], u: [1, 0], own: 'box' }, { p: [600, 600] })!; expect(way.pts[0][0]).toBeGreaterThan(950); expect(way.len).toBeGreaterThan(350);
  });
  it('mówi, co zasłania tylną krawędź, a szparę wini tylko wtedy, gdy jest za mała', () => {
    const say = (f: (p: Project) => void) => { const p = smallProject(); f(p); const s = solve(p, undefined, 1).solutions[0], i = s.failed.map(q => q.issue).find(q => q.code === 'no-pass')!; expect(i.fix).toBeTruthy(); return i.text; };
    expect(say(p => { p.obstacles.push({ id: 'b', name: 'Rear beam', kind: 'beam', x: 0, y: 560, w: 1200, d: 40, h: 40, margin: 5 }); })).toMatch(/“Rear beam” covers the rear edge/);
    // szeroki kanał sięga po wejście osiem pól od krawędzi, więc tyle musi zniknąć; listwa stoi przed nimi
    expect(say(p => { p.devices[0].y = 300; for (let i = 0; i < 48; i++) for (let j = 16; j < 24; j++) p.removed.push(`${i},${j}`); })).toMatch(/no grid along the rear edge/);
    expect(say(p => { p.desk.wallGap = 5; })).toMatch(/gap behind the desk is only 5 mm/);
  });
});
