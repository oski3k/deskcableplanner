import { describe, expect, it } from 'vitest';
import { addDevice, onWall } from '../src/data/connect';
import { addWired, freshProject } from '../src/data/guide';
import { autowire } from '../src/data/autowire';
import { smallProject } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
import { threads } from '../src/engine/drops';
import { buildGrid } from '../src/engine/grid';
import { instructions } from '../src/engine/instructions';
import { openLength } from '../src/engine/lengths';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';

/** The example with a computer on the floor instead of the laptop; the video cables have spare length for a shared drop. */
function withPc(): Project {
  let p = benchProject(); p = { ...p, devices: p.devices.filter(d => d.id !== 'lap'), cables: p.cables.filter(c => c.from.device !== 'lap' && c.to.device !== 'lap') };
  const a = addDevice(p, 'pc-floor'); p = autowire(a.project, a.id).project; p.cables.forEach(c => { if (c.kind === 'video') c.owned = 3000; }); return p;
}
const best = (p: Project, n = 3): Solution => { const r = solve(p, undefined, n); for (const s of r.solutions) expect(validate(p, s, pack)).toEqual([]); return r.solutions[0]; };
const p = benchProject(), s = best(p, 8);

describe('cables hidden under the desktop', () => {
  it('all the spare length in the example lies on spools standing on the routes, and there are no cable boxes', () => {
    const coils = s.routes.filter(r => r.coil); expect(coils.length).toBeGreaterThan(3); expect(s.spools.every(q => q.inline)).toBe(true);
    for (const r of coils) { expect(r.coil!.spools.length, r.id).toBeGreaterThan(0); for (const w of r.coil!.spools) expect(s.spools.find(q => q.id === w.id)!.cable).toBe(r.id); }
    expect(s.holders.every(h => p.devices.some(d => d.id === h.device))).toBe(true);
  });
  it('every spool winds one cable, and others at most pass straight through', () => {
    expect(s.spools.flatMap(q => s.routes.filter(r => r.coil?.spools.some(w => w.id === q.id)))).toHaveLength(s.spools.length); for (const q of s.spools) expect(q.pass).not.toContain(q.cable);
  });
  it('cables run in channels from plug to plug', () => {
    const g = buildGrid(p, pack); expect(s.routes.every(r => !r.direct)).toBe(true); for (const r of s.routes) expect(openLength(p, g, r, 1), r.id).toBeLessThan(150);
  });
  it('validation detects a spool with two cables and a lost passing cable', () => {
    const a = s.routes.filter(r => r.coil), spoil: ((t: Solution) => void)[] = [t => { t.routes.find(r => r.id === a[0].id)!.coil!.spools = structuredClone(a[1].coil!.spools); }, t => { t.spools[0].pass.push(t.spools[0].cable); }, t => { t.spools.pop(); }];
    for (const f of spoil) { const t = structuredClone(s); f(t); expect(validate(p, t, pack).length).toBeGreaterThan(0); }
  });
});

describe('drops to the floor and wall', () => {
  const q = withPc(), r = best(q);
  it('video cables take a shared chain, and power an opening sleeve', () => {
    const video = q.cables.filter(c => c.kind === 'video' && c.from.device !== 'dock').map(c => c.id); expect(video).toHaveLength(2);
    const chain = r.drops.find(d => d.kind === 'chain')!; expect(chain.cables).toEqual(video); expect(chain.links * pack.drop.chain.pitch).toBeGreaterThan(-chain.foot - pack.plate.thickness);
    expect(r.drops.find(d => d.cables.includes('k1'))!.kind).toBe('sleeve'); expect(threads(q, q.cables.find(c => c.id === 'k1')!, pack.drop.chain.inner)).toBe(false);
  });
  it('a desk without height adjustment gets just a sleeve', () => { const d = best(smallProject()).drops; expect(d).toHaveLength(1); expect(d[0].kind).toBe('sleeve'); });
  it('validation detects a broken drop', () => { for (const f of [(t: Solution) => { t.drops[0].length = 100; t.drops[0].links = 1; }, (t: Solution) => { t.drops[0].cells = t.channels[0].cells.slice(0, 1) as typeof t.drops[0]['cells']; }, (t: Solution) => { t.drops[0].rect.x += 100; }]) { const t = structuredClone(r); f(t); expect(validate(q, t, pack).length).toBeGreaterThan(0); } });
  it('the assembly describes every holder and drop', () => { const st = instructions(q, r, pack), ids = new Set(st.flatMap(x => x.ids)); for (const x of [...r.holders, ...r.drops]) expect(ids.has(x.id), x.id).toBe(true); });
});

it('with hiding turned off, strapped coils come back', () => { const q = benchProject(); q.rules.hide = false; const t = best(q); expect(t.drops).toEqual([]); expect(t.spools).toEqual([]); expect(t.routes.some(r => r.coil?.at)).toBe(true); });
it('an outlet right behind the router has its own sleeve instead of going to a distant chain and back', () => {
  let q = freshProject(); q.desk = { ...q.desk, width: 1200, depth: 1219, shape: 'L', notch: { side: 'left', w: 610, d: 610 }, sitStand: true, heightMin: 720, heightMax: 1180 }; q = onWall(q); for (const t of ['pc-floor', 'monitor', 'speaker', 'printer', 'router', 'wall-lan', 'hub']) q = addWired(q, t).project;
  const t = best(q, 1), c = q.cables.find(o => q.devices.find(d => d.id === o.from.device)!.template === 'wall-lan' || q.devices.find(d => d.id === o.to.device)!.template === 'wall-lan')!; expect(t.routes.find(r => r.id === c.id)!.length).toBeLessThan(1500);
  expect(t.drops.find(d => d.cables.includes(c.id))).toMatchObject({ kind: 'sleeve', cables: [c.id] }); expect(t.drops.find(d => d.kind === 'chain')!.cables.length).toBeGreaterThan(3);
});
it('on an ordinary desk too, although the detour is under a metre, and the computer cables stay together', () => {
  const make = (gear: string[]) => { let q = freshProject(); q.desk = { ...q.desk, width: 1600, depth: 800, sitStand: true, heightMin: 700, heightMax: 1150 }; q = onWall(q); for (const t of gear) q = addWired(q, t).project; return q; };
  const q = make(['pc-floor', 'monitor', 'router', 'wall-lan']), t = best(q, 1), jack = q.devices.find(d => d.template === 'wall-lan')!.id, c = q.cables.find(o => o.from.device === jack || o.to.device === jack)!;
  expect(t.routes.find(r => r.id === c.id)!.length).toBeLessThan(1700); expect(t.drops.find(d => d.cables.includes(c.id))!.cables).toEqual([c.id]); expect(t.drops.find(d => d.kind === 'chain')!.cables.length).toBeGreaterThan(1);
  const p = make(['pc-floor', 'monitor', 'monitor', 'speaker', 'speaker', 'printer']); expect(best(p, 1).drops.find(d => d.kind === 'chain')!.cables.length).toBeGreaterThan(3);
});
