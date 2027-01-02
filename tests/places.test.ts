import { describe, expect, it } from 'vitest';
import { onWall } from '../src/data/connect';
import { addWired, freshProject, moveTo } from '../src/data/guide';
import { DEVICES, OFFERED, placesOf } from '../src/data/presets';
import { arrangeIssues } from '../src/engine/arrange';
import { buildGrid } from '../src/engine/grid';
import { flush, isHigh } from '../src/engine/heights';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { getSystem } from '../src/systems';
import type { Device, Project, Zone } from '../src/engine/types';

const start = (over: Partial<Project['desk']> = {}) => { const f = freshProject(); return onWall({ ...f, desk: { ...f.desk, width: 1800, depth: 800, ...over } }); };
const add = (p: Project, ...t: string[]) => t.reduce((q, k) => addWired(q, k).project, p), of = (p: Project, t: string) => p.devices.find(d => d.template === t)!;
const put = (p: Project, t: string, z: Zone) => moveTo(p, of(p, t), z).project;
/** Solves the desk, checks the result and that no cable goes through the desktop or the wall. */
function sound(p: Project, name: string) {
  const s = solve(p).solutions[0], pack = getSystem(p.system), D = p.desk; expect(s.failed, name).toEqual([]); expect(validate(p, s, pack), name).toEqual([]);
  for (const [id, l] of cableShapes(p, s, buildGrid(p, pack), pack)) for (const [x, y, z] of l) {
    expect(Number.isFinite(x + y + z), `${name} ${id}`).toBe(true); expect(y, `${name} ${id} in the wall`).toBeLessThan(D.depth + D.wallGap + 15);
    expect(z > 1 && z < D.thickness - 1 && x > 1 && x < D.width - 1 && y > 1 && y < D.depth - 1 && !D.cutouts.some(c => x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.d), `${name} ${id} through the desktop at ${[x, y, z].map(Math.round)}`).toBe(false);
  }
  return s;
}

describe('where a device can be', () => {
  it('every preset starts in its usual place', () => { for (const t of OFFERED) { const d = t.make(); expect(placesOf(d.template)[0] === d.zone || (d.template === 'custom' && d.zone === 'top'), t.id).toBe(true); } });
  it('a laptop, a keyboard and a mouse are only on the desk, a monitor also on the wall', () => {
    for (const t of ['laptop', 'keyboard', 'mouse', 'mat', 'tablet', 'mic']) expect(placesOf(t)).toEqual(['top']);
    expect(placesOf('monitor')).toEqual(['top', 'wall']); for (const t of ['pc-floor', 'pc-under', 'console', 'router']) expect([...placesOf(t)].sort()).toEqual(['floor', 'top', 'under', 'wall']);
  });
  it('a saved desk keeps a device in a place that is no longer offered', () => {
    const p = add(start(), 'laptop'), q = { ...p, devices: p.devices.map((d): Device => (d.template === 'laptop' ? { ...d, zone: 'under' } : d)) }; expect(of(readProject(JSON.parse(JSON.stringify(q))), 'laptop').zone).toBe('under');
    expect(DEVICES.some(d => d.id === 'pc-desk')).toBe(true); expect(OFFERED.some(d => d.id === 'pc-desk')).toBe(false);
  });
  it('a heavy computer under the desktop is not put into a printed holder', () => { const p = add(start(), 'pc-floor', 'monitor'), r = moveTo(p, of(p, 'pc-floor'), 'under'); expect(of(r.project, 'pc-floor').mount).toBe('own'); expect(r.notes.join()).toContain('your own mounting'); });
});
describe('devices on the wall', () => {
  it('hang in front of it and above the desk, and a return to the desk puts them back', () => {
    for (const t of OFFERED) {
      const tp = t.make().template; if (!placesOf(tp).includes('wall') || t.make().zone === 'wall') continue;
      const p = add(start(), t.id), id = p.devices.filter(d => d.template === tp).pop()!, q = moveTo(p, id, 'wall').project, d = q.devices.find(o => o.id === id.id)!;
      expect(flush(d), t.id).toBe(false); expect(d.y + d.d, t.id).toBeLessThanOrEqual(850); expect(arrangeIssues(q).filter(i => i.refs?.includes(d.id)), t.id).toEqual([]); expect(isHigh(q, d), t.id).toBe(tp !== 'strip');
      expect(readProject(JSON.parse(JSON.stringify(q)))).toEqual(q); const back = moveTo(q, d, 'top').project.devices.find(o => o.id === d.id)!; expect([back.zone, back.z, back.out], t.id).toEqual(['top', 0, undefined]);
    }
  });
  it('a monitor takes its camera along', () => { const p = put(add(start(), 'laptop', 'monitor', 'webcam'), 'monitor', 'wall'), m = of(p, 'monitor'), c = of(p, 'webcam'); expect([c.zone, c.z]).toEqual(['wall', m.z + m.h]); expect(arrangeIssues(p)).toEqual([]); const b = put(p, 'monitor', 'top'); expect([of(b, 'webcam').zone, of(b, 'webcam').lift]).toEqual(['top', 450]); });
  it('warn when they run into the desktop, also one that moves up and down', () => {
    const p = put(add(start(), 'pc-floor', 'monitor'), 'monitor', 'wall'), low = (q: Project, z: number) => arrangeIssues({ ...q, devices: q.devices.map(d => (d.template === 'monitor' ? { ...d, z } : d)) }).filter(i => i.code === 'clash');
    expect(low(p, 860)).toEqual([]); expect(low(p, 500)).toHaveLength(1); const up = { ...p, desk: { ...p.desk, sitStand: true, heightMin: 700, heightMax: 1200 } }; expect(low(up, 860)).toHaveLength(1); expect(low(up, 1300)).toEqual([]);
  });
  it('cables of a monitor and a computer on the wall reach the grid', () => {
    sound(put(add(start(), 'laptop', 'monitor'), 'monitor', 'wall'), 'monitor'); sound(put(put(add(start(), 'pc-floor', 'monitor'), 'pc-floor', 'wall'), 'monitor', 'wall'), 'both');
  }, 60000);
  it('cables of a router, a speaker, a console and a strip on the wall reach the grid', () => {
    let p = add(start(), 'laptop', 'monitor', 'console', 'router', 'speaker', 'lamp'); for (const t of ['console', 'router', 'speaker', 'lamp']) p = put(p, t, 'wall'); sound(p, 'shelves'); sound(put(add(start(), 'laptop', 'monitor'), 'strip', 'wall'), 'strip');
  }, 90000);
  it('a desk pushed against the wall needs a grommet', () => {
    const desk = add(start({ wallGap: 0 }), 'laptop', 'monitor'), tight = put(desk, 'monitor', 'wall'); expect(solve(tight).solutions[0].failed).toEqual(solve(desk).solutions[0].failed);
    const hole = { ...tight, desk: { ...tight.desk, cutouts: [{ id: 'g', name: 'Grommet', kind: 'grommet' as const, round: true, x: 860, y: 650, w: 80, d: 80 }] } }; sound(hole, 'grommet');
  }, 90000);
  it('a standing desk needs longer cables', () => {
    const up = put(add(start({ sitStand: true, heightMin: 700, heightMax: 1200 }), 'laptop', 'monitor'), 'monitor', 'wall'), m = of(up, 'monitor').id, r = solve(up).solutions[0].routes.find(q => up.cables.find(c => c.id === q.id)!.to.device === m)!; expect(r.needed).toBeGreaterThanOrEqual(r.length + 700);
  }, 90000);
});
