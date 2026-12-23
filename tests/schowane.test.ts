import { describe, expect, it } from 'vitest';
import { addDevice } from '../src/data/connect';
import { autowire } from '../src/data/autowire';
import { sampleProject, smallProject } from '../src/data/sample';
import { runsHot } from '../src/engine/boxes';
import { threads } from '../src/engine/drops';
import { instructions } from '../src/engine/instructions';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';

/** Przykład z komputerem na podłodze zamiast laptopa; kable obrazu mają zapas na wspólne zejście. */
function withPc(): Project {
  let p = sampleProject(); p = { ...p, devices: p.devices.filter(d => d.id !== 'lap'), cables: p.cables.filter(c => c.from.device !== 'lap' && c.to.device !== 'lap') };
  const a = addDevice(p, 'pl', 'pc-floor'); p = autowire(a.project, 'pl', a.id).project; p.cables.forEach(c => { if (c.kind === 'video') c.owned = 3000; }); return p;
}
const best = (p: Project): Solution => { const r = solve(p, undefined, 3); for (const s of r.solutions) expect(validate(p, s, pack)).toEqual([]); return r.solutions[0]; };
const p = sampleProject(), s = best(p);

describe('zapas kabli w pudełkach', () => {
  it('każdy zwój z przykładu jest schowany, a pudełko ma dwie połówki z listy części', () => {
    const coils = s.routes.filter(r => r.coil); expect(coils.length).toBeGreaterThan(3);
    for (const r of coils) { expect(r.coil!.inside, r.id).toHaveLength(2); for (const id of r.coil!.inside!) expect(s.holders.find(h => h.id === id)!.cables).toContain(r.id); }
    const box = s.holders.find(h => h.spec.shut)!, row = s.bom.find(r => r.ids.includes(box.id))!; expect(row.info.settings).toEqual(expect.arrayContaining([['frontCutout', 'false'], ['cordCutout', 'true']]));
  });
  it('przewód listwy grzeje się w zwoju, więc nigdy nie trafia do zamkniętego pudełka', () => {
    for (const r of s.routes) { const c = p.cables.find(q => q.id === r.id)!; if (r.coil?.inside) for (const id of r.coil.inside) expect(s.holders.find(h => h.id === id)!.spec.shut).toBe(!runsHot(p, c)); }
    expect(runsHot(p, p.cables.find(c => c.id === 'k1')!)).toBe(true); expect(runsHot(p, p.cables.find(c => c.id === 'k7')!)).toBe(false);
  });
  it('kontrola wykrywa zepsute pudełko', () => {
    const spoil: ((t: Solution) => void)[] = [t => { t.holders.pop(); }, t => { t.routes.find(r => r.coil?.inside)!.coil!.r += 60; }, t => { t.holders.filter(h => h.cables).forEach(h => { h.spec = { ...h.spec, shut: true }; }); }];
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
  it('montaż opisuje każde pudełko i zejście', () => { const st = instructions(q, r, pack), ids = new Set(st.flatMap(x => x.ids)); for (const x of [...r.holders, ...r.drops]) expect(ids.has(x.id), x.id).toBe(true); });
});

it('wyłączone chowanie wraca do zwojów na opasce', () => { const q = sampleProject(); q.rules.hide = false; const t = best(q); expect(t.drops).toEqual([]); expect(t.holders.every(h => !h.cables)).toBe(true); expect(t.routes.some(r => r.coil?.at && !r.coil.inside)).toBe(true); });
