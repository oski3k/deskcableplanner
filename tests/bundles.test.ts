import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { autowire } from '../src/data/autowire';
import { addDevice, tie, tieOffers } from '../src/data/connect';
import { cable, device } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
import { bundleable } from '../src/engine/bundles';
import { instructions } from '../src/engine/instructions';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { multiboard as pack } from '../src/systems/multiboard';
import { buildScene } from '../src/three/model';

const best = (p: Project): Solution => { const r = solve(p, undefined, 2); for (const s of r.solutions) expect(validate(p, s, pack)).toEqual([]); return r.solutions[0]; };
const all = (p: Project) => tieOffers(p).reduce((q, o) => tie(q, o.device.id, o.all.map(c => c.id)), p);
/** A computer with six cables: power, two video cables and three to a hub under the desktop. */
function withPc(zone: 'top' | 'floor'): Project {
  let p = benchProject(); p = { ...p, devices: p.devices.filter(d => d.id !== 'lap' && d.id !== 'dock'), cables: p.cables.filter(c => ![c.from.device, c.to.device].some(d => d === 'lap' || d === 'dock')) };
  p = autowire(addDevice(p, 'pc-floor').project).project; const pc = p.devices.find(d => d.template === 'pc-floor')!, used = new Set(p.cables.flatMap(c => [c.from, c.to]).filter(e => e.device === pc.id).map(e => e.port));
  if (zone === 'top') Object.assign(pc, { zone, x: 760, y: 200, w: 180, d: 200, h: 180, ports: pc.ports.map((o, i) => ({ ...o, side: 'back', offset: 15 + i * 18 })) });
  p.devices.push(device('hub', 'hx', 'Hub X', 0, 0)); const free = pc.ports.filter(o => !used.has(o.id) && o.kind !== 'power'), need = 6 - bundleable(p, pc.id).length;
  for (let i = 0; i < need; i++) p.cables.push(cable('usba', `u${i}`, `USB ${i}`, `${pc.id}.${free[i % free.length].id}`, i ? `hx.p${i}` : 'hx.up'));
  p.cables.forEach(c => { c.owned = null; }); return p;
}

describe('bundles', () => {
  const m = benchProject(), mon = m.devices.find(d => d.template === 'monitor')!, two = tie(m, mon.id, bundleable(m, mon.id).map(c => c.id)), s = best(two);
  it('offers tying when at least two cables leave a device, and ties nothing by itself', () => {
    expect(tieOffers(m).map(o => o.device.id)).toContain(mon.id); expect(tieOffers(m).every(o => o.all.length > 1 && !o.on.length)).toBe(true); expect(best(m).bundles).toEqual([]);
    expect(tie(two, mon.id, [two.bundles[0].cables[0]]).bundles).toEqual([]);
  });
  it('the cables of a monitor cross the desktop at the same point', () => {
    expect(s.bundles).toHaveLength(1); const b = s.bundles[0]; expect(b.cables).toEqual(two.bundles[0].cables);
    const through = b.cables.map(id => { const r = s.routes.find(q => q.id === id)!; return [...r.startFree, ...r.endFree].filter(q => q[2] === two.desk.thickness + 5).map(q => q.slice(0, 2).join()); }); // the bunch may go on sideways under the edge, so the place is where its path crosses the desktop
    const at = b.path.find(q => q[2] === two.desk.thickness + 5)!.slice(0, 2).join(); for (const l of through) expect(l).toContain(at);
  });
  it.each(['top', 'floor'] as const)('six cables from a computer (%s) enter as one bunch', zone => {
    const p = withPc(zone), pc = p.devices.find(d => d.template === 'pc-floor')!, l = bundleable(p, pc.id); expect(l.length).toBeGreaterThanOrEqual(6);
    const v = best(tie(p, pc.id, l.map(c => c.id))), b = v.bundles[0]; expect(b?.cables.length).toBe(l.length); expect(b.way === 'floor').toBe(zone === 'floor'); expect(v.failed).toEqual([]);
  });
  it('the model, parts list and instructions know the bundle, and a save restores it', () => {
    const b = s.bundles[0], row = s.bom.find(r => r.ids.includes(b.id))!; expect(row.group).toBe('buy'); const keys: string[] = [], box = new THREE.Box3(); buildScene(two, s, pack).traverse(o => { if (o.userData.kind === 'bundle') { keys.push(o.userData.key); box.expandByObject(o); } }); expect(keys).toEqual([row.key]); expect(box.max.z).toBeGreaterThan(two.desk.thickness); expect(box.min.z).toBeLessThan(0);
    expect(instructions(two, s, pack).some(x => x.ids.includes(b.id))).toBe(true); expect(readProject(JSON.parse(JSON.stringify(two))).bundles).toEqual(two.bundles); const { bundles: _, ...old } = two; expect(readProject(old).bundles).toEqual([]);
  });
  it('a cable that is too short and the “always apart” rule leave a cable out of the bundle with an explanation', () => {
    const [a, b] = two.bundles[0].cables, p = { ...two, rules: { ...two.rules, pairs: [{ a, b, rule: 'apart' as const }] } }, v = best(p); expect(v.bundles).toEqual([]); expect(v.issues.some(q => q.code === 'bundle-left')).toBe(true);
    const q = structuredClone(two); q.cables.find(c => c.id === a)!.owned = 300; expect(best(q).issues.some(x => x.code === 'bundle-left' && x.refs?.includes(a))).toBe(true);
  });
  it('a deleted cable disappears from the bundle', () => { const p = { ...two, cables: two.cables.filter(c => c.id !== two.bundles[0].cables[0]) }; expect(best(p).bundles).toEqual([]); });
  it('a locked route stays with the bundle', () => { const id = s.bundles[0].cables[0], r = s.routes.find(q => q.id === id)!, v = best({ ...two, locks: [{ id: 'l', kind: 'cable', cables: [id], cells: r.nodes, w: s.width }] }); expect(v.failed).toEqual([]); expect(v.bundles[0]?.cables).toContain(id); });
  it('validation detects a broken bundle', () => {
    for (const f of [(t: Solution) => { t.bundles[0].d = 3; }, (t: Solution) => { t.bundles[0].length = 10; }, (t: Solution) => { t.bundles[0].path[1][0] += 40; }, (t: Solution) => { t.bundles = []; }]) { const t = structuredClone(s); f(t); expect(validate(two, t, pack).length).toBeGreaterThan(0); }
    expect(all(m).bundles.length).toBeGreaterThan(1);
  });
});
