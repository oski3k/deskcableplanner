import { describe, expect, it } from 'vitest';
import { bestArc } from '../src/engine/bend';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { cable, device, emptyProject } from '../src/data/sample';
import { getSystem } from '../src/systems';

const deg = (v: number) => v * 180 / Math.PI;
describe('the arc from the mouth to the plug', () => {
  it('straight ahead does not turn, from the side turns by a right angle, and backwards turns back', () => {
    const tip = { p: [200, 0, -20] as [number, number, number], u: [-1, 0, 0] as [number, number, number], r: 20 };
    expect(deg(bestArc([0, 0, -20], [1, 0], tip).turn)).toBeLessThan(1);
    expect(deg(bestArc([120, -80, -20], [0, 1], tip).turn)).toBeGreaterThan(80); expect(deg(bestArc([120, -80, -20], [0, 1], tip).turn)).toBeLessThan(120);
    expect(deg(bestArc([120, 0, -20], [-1, 0], tip).turn)).toBeGreaterThan(170);
  });
  it('a thick cable has less room than a thin one on the same arc', () => {
    const at = (r: number) => bestArc([0, 0, -20], [0, 1], { p: [60, 60, -20], u: [-1, 0, 0], r }).ease; expect(at(10) / at(40)).toBeGreaterThan(2);
  });
  it('starts at the mouth and ends at the plug', () => { const a = bestArc([0, 0, -20], [1, 0], { p: [150, 40, -23], u: [-1, 0, 0], r: 20 }); expect(a.pts[0]).toEqual([0, 0, -20]); a.pts[a.pts.length - 1].forEach((v, i) => expect(v).toBeCloseTo([150, 40, -23][i], 6)); });
});

describe('the place of a power brick together with its cables', () => {
  const make = (short: number | null) => {
    const p = emptyProject(); p.desk = { ...p.desk, width: 1400, depth: 700 };
    p.devices = [device('strip', 'strip', 'Power strip', 100, 600, { pinned: true }), device('psu', 'psu', 'Power brick', 0, 0), device('monitor', 'mon', 'Monitor', 700, 450)];
    const out = p.devices[0].ports.find(o => o.dir === 'out')!.id, dc = p.devices[2].ports.find(o => o.kind === 'power')!.id;
    p.cables = [cable('flat', 'a', 'To power brick', `strip.${out}`, 'psu.ac', { owned: short }), cable('dc', 'b', 'To monitor', 'psu.dc', `mon.${dc}`)]; return p;
  };
  it('puts it so that both cables have a route and the given length is enough', () => {
    for (const own of [null, 600]) {
      const p = make(own), s = solve(p, undefined, 2).solutions[0]; expect(s.failed).toEqual([]); expect(validate(p, s, getSystem(p.system))).toEqual([]);
      if (own) expect(s.routes.find(r => r.id === 'a')!.length).toBeLessThanOrEqual(own);
    }
  });
  it('does not move one placed by hand', () => { const p = make(null); p.devices[1] = { ...p.devices[1], pinned: true, x: 600, y: 300 }; const at = solve(p, undefined, 2).solutions[0].devices.find(d => d.id === 'psu')!.rect; expect(Math.hypot(at.x - 600, at.y - 300)).toBeLessThan(getSystem(p.system).pitch); });
});
