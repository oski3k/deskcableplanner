import { describe, expect, it } from 'vitest';
import { addDevice, onWall } from '../src/data/connect';
import { addWired, freshProject } from '../src/data/guide';
import { autowire } from '../src/data/autowire';
import { smallProject } from '../src/data/sample';
import { benchProject } from './biurko';
import { threads } from '../src/engine/drops';
import { buildGrid } from '../src/engine/grid';
import { instructions } from '../src/engine/instructions';
import { openLength } from '../src/engine/lengths';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';

/** Przykład z komputerem na podłodze zamiast laptopa; kable obrazu mają zapas na wspólne zejście. */
function withPc(): Project {
  let p = benchProject(); p = { ...p, devices: p.devices.filter(d => d.id !== 'lap'), cables: p.cables.filter(c => c.from.device !== 'lap' && c.to.device !== 'lap') };
  const a = addDevice(p, 'pc-floor'); p = autowire(a.project, a.id).project; p.cables.forEach(c => { if (c.kind === 'video') c.owned = 3000; }); return p;
}
const best = (p: Project, n = 3): Solution => { const r = solve(p, undefined, n); for (const s of r.solutions) expect(validate(p, s, pack)).toEqual([]); return r.solutions[0]; };
const p = benchProject(), s = best(p, 8);

describe('kable schowane pod blatem', () => {
  it('cały nadmiar z przykładu leży na szpulach stojących na trasach, a pudełek na kable nie ma', () => {
    const coils = s.routes.filter(r => r.coil); expect(coils.length).toBeGreaterThan(3); expect(s.spools.every(q => q.inline)).toBe(true);
    for (const r of coils) { expect(r.coil!.spools.length, r.id).toBeGreaterThan(0); for (const w of r.coil!.spools) expect(s.spools.find(q => q.id === w.id)!.cable).toBe(r.id); }
    expect(s.holders.every(h => p.devices.some(d => d.id === h.device))).toBe(true);
  });
  it('każda szpula zawija jeden kabel, a inne najwyżej przechodzą prosto', () => {
    expect(s.spools.flatMap(q => s.routes.filter(r => r.coil?.spools.some(w => w.id === q.id)))).toHaveLength(s.spools.length); for (const q of s.spools) expect(q.pass).not.toContain(q.cable);
  });
  it('kable idą w kanałach od wtyczki do wtyczki', () => {
    const g = buildGrid(p, pack); expect(s.routes.every(r => !r.direct)).toBe(true); for (const r of s.routes) expect(openLength(p, g, r, 1), r.id).toBeLessThan(150);
  });
  it('kontrola wykrywa szpulę z dwoma kablami i zgubiony kabel przechodzący', () => {
    const a = s.routes.filter(r => r.coil), spoil: ((t: Solution) => void)[] = [t => { t.routes.find(r => r.id === a[0].id)!.coil!.spools = structuredClone(a[1].coil!.spools); }, t => { t.spools[0].pass.push(t.spools[0].cable); }, t => { t.spools.pop(); }];
    for (const f of spoil) { const t = structuredClone(s); f(t); expect(validate(p, t, pack).length).toBeGreaterThan(0); }
  });
});

describe('zejścia do podłogi i ściany', () => {
  const q = withPc(), r = best(q);
  it('kable obrazu idą wspólnym łańcuchem, a prąd w osłonie rozpinanej', () => {
    const video = q.cables.filter(c => c.kind === 'video' && c.from.device !== 'dock').map(c => c.id); expect(video).toHaveLength(2);
    const chain = r.drops.find(d => d.kind === 'chain')!; expect(chain.cables).toEqual(video); expect(chain.links * pack.drop.chain.pitch).toBeGreaterThan(-chain.foot - pack.plate.thickness);
    expect(r.drops.find(d => d.cables.includes('k1'))!.kind).toBe('sleeve'); expect(threads(q, q.cables.find(c => c.id === 'k1')!, pack.drop.chain.inner)).toBe(false);
  });
  it('biurko bez regulacji dostaje samą osłonę', () => { const d = best(smallProject()).drops; expect(d).toHaveLength(1); expect(d[0].kind).toBe('sleeve'); });
  it('kontrola wykrywa zepsute zejście', () => { for (const f of [(t: Solution) => { t.drops[0].length = 100; t.drops[0].links = 1; }, (t: Solution) => { t.drops[0].cells = t.channels[0].cells.slice(0, 1) as typeof t.drops[0]['cells']; }, (t: Solution) => { t.drops[0].rect.x += 100; }]) { const t = structuredClone(r); f(t); expect(validate(q, t, pack).length).toBeGreaterThan(0); } });
  it('montaż opisuje każdy uchwyt i zejście', () => { const st = instructions(q, r, pack), ids = new Set(st.flatMap(x => x.ids)); for (const x of [...r.holders, ...r.drops]) expect(ids.has(x.id), x.id).toBe(true); });
});

it('wyłączone chowanie wraca do zwojów na opasce', () => { const q = benchProject(); q.rules.hide = false; const t = best(q); expect(t.drops).toEqual([]); expect(t.spools).toEqual([]); expect(t.routes.some(r => r.coil?.at)).toBe(true); });
it('gniazdko tuż za routerem ma własną osłonę, zamiast iść do odległego łańcucha i wracać', () => {
  let q = freshProject(); q.desk = { ...q.desk, width: 1200, depth: 1219, shape: 'L', notch: { side: 'left', w: 610, d: 610 }, sitStand: true, heightMin: 720, heightMax: 1180 }; q = onWall(q); for (const t of ['pc-floor', 'monitor', 'speaker', 'printer', 'router', 'wall-lan', 'hub']) q = addWired(q, t).project;
  const t = best(q, 1), c = q.cables.find(o => q.devices.find(d => d.id === o.from.device)!.template === 'wall-lan' || q.devices.find(d => d.id === o.to.device)!.template === 'wall-lan')!; expect(t.routes.find(r => r.id === c.id)!.length).toBeLessThan(1500);
  expect(t.drops.find(d => d.cables.includes(c.id))).toMatchObject({ kind: 'sleeve', cables: [c.id] }); expect(t.drops.find(d => d.kind === 'chain')!.cables.length).toBeGreaterThan(3);
});
it('na zwykłym biurku też, choć nadkład nie ma metra, a kable komputera zostają razem', () => {
  const make = (gear: string[]) => { let q = freshProject(); q.desk = { ...q.desk, width: 1600, depth: 800, sitStand: true, heightMin: 700, heightMax: 1150 }; q = onWall(q); for (const t of gear) q = addWired(q, t).project; return q; };
  const q = make(['pc-floor', 'monitor', 'router', 'wall-lan']), t = best(q, 1), jack = q.devices.find(d => d.template === 'wall-lan')!.id, c = q.cables.find(o => o.from.device === jack || o.to.device === jack)!;
  expect(t.routes.find(r => r.id === c.id)!.length).toBeLessThan(1700); expect(t.drops.find(d => d.cables.includes(c.id))!.cables).toEqual([c.id]); expect(t.drops.find(d => d.kind === 'chain')!.cables.length).toBeGreaterThan(1);
  const p = make(['pc-floor', 'monitor', 'monitor', 'speaker', 'speaker', 'printer']); expect(best(p, 1).drops.find(d => d.kind === 'chain')!.cables.length).toBeGreaterThan(3);
});
