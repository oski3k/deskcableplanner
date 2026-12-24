import { describe, expect, it } from 'vitest';
import { cablesOf, addWired, freshProject, otherEnd, ownGear, rewire, targets, wiredGear } from '../src/data/guide';
import { readProject } from '../src/state/io';
import type { Project } from '../src/engine/types';

const add = (...t: string[]) => t.reduce((p, k) => addWired(p, 'pl', k).project, freshProject('pl'));
const tpl = (p: Project, id: string) => p.devices.find(d => d.id === id)!.template;
const pairs = (p: Project) => p.cables.map(c => `${tpl(p, c.from.device)}>${tpl(p, c.to.device)}`).sort();
const sound = (p: Project) => { const ends = p.cables.flatMap(c => [c.from, c.to]); expect(new Set(ends.map(e => `${e.device}.${e.port}`)).size).toBe(ends.length); for (const e of ends) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port)).toBe(true); };

describe('prowadzenie krok po kroku', () => {
  it('nowe biurko ma listwę i gniazdko, ale żadnego sprzętu użytkownika', () => {
    const p = freshProject('pl'); expect(ownGear(p)).toEqual([]); expect(pairs(p)).toEqual(['wall-power>strip']); expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('kolejność dodawania nie zmienia kabli', () => {
    const want = ['pc-floor>monitor', 'pc-floor>monitor', 'strip>monitor', 'strip>monitor', 'strip>pc-floor', 'wall-power>strip'];
    for (const l of [['pc-floor', 'monitor', 'monitor'], ['monitor', 'monitor', 'pc-floor'], ['monitor', 'pc-floor', 'monitor']]) { const p = add(...l); expect(pairs(p)).toEqual(want); sound(p); }
  });
  it('laptop dostaje zasilacz i aplikacja o tym mówi', () => {
    const r = addWired(freshProject('pl'), 'pl', 'laptop'); expect(pairs(r.project)).toEqual(['psu>laptop', 'strip>psu', 'wall-power>strip']); expect(r.notes[0].pl).toContain('zasilacz laptopa');
    expect(add('dock', 'laptop').devices.some(d => d.template === 'psu')).toBe(false); expect(pairs(add('laptop', 'dock'))).toEqual(pairs(add('dock', 'laptop'))); expect(pairs(add('dock', 'monitor', 'laptop'))).toEqual(pairs(add('laptop', 'monitor', 'dock')));
  });
  it('stacja dodana po laptopie przejmuje monitor, ale nie rusza kabla z wpisaną długością', () => {
    const a = add('laptop', 'monitor'), b = addWired(a, 'pl', 'dock').project; expect(pairs(b)).toContain('dock>monitor'); expect(pairs(b)).toContain('dock>laptop'); expect(pairs(b)).not.toContain('laptop>monitor'); sound(b);
    const own = { ...a, cables: a.cables.map(c => (c.kind === 'video' ? { ...c, owned: 2000 } : c)) }; expect(pairs(addWired(own, 'pl', 'dock').project)).toContain('laptop>monitor');
  });
  it('gdy brakuje gniazd, listwa rośnie i aplikacja to mówi', () => {
    let p = freshProject('pl'), said = false; for (let i = 0; i < 8; i++) { const r = addWired(p, 'pl', 'lamp'); p = r.project; said ||= r.notes.some(n => n.pl.includes('gniazd')); }
    expect(p.cables.filter(c => tpl(p, c.to.device) === 'lamp')).toHaveLength(8); expect(said).toBe(true); sound(p);
  });
  it('usunięty kabel nie wraca przy dodaniu czegoś innego', () => {
    const p = add('monitor', 'lamp'), q = { ...p, cables: p.cables.filter(c => tpl(p, c.to.device) !== 'lamp') }; expect(pairs(addWired(q, 'pl', 'speaker').project)).not.toContain('strip>lamp');
  });
  it('każdy kabel widać przy co najmniej jednym urządzeniu', () => {
    const p = add('laptop', 'monitor', 'dock', 'wall-lan', 'router', 'speaker'), seen = new Set(wiredGear(p).flatMap(d => cablesOf(p, d).map(c => c.id))); expect(p.cables.filter(c => !seen.has(c.id))).toEqual([]);
  });
  it('zmiana rodzaju i celu: porty pasują, długość i ręczna nazwa zostają', () => {
    const p0 = add('pc-floor', 'monitor', 'lamp'), v = p0.cables.find(c => c.kind === 'video')!, p = { ...p0, cables: p0.cables.map(c => (c.id === v.id ? { ...c, owned: 1500, name: 'Mój kabel' } : c)) }, r = rewire(p, 'pl', v.id, v.to.device, { to: v.from.device, cable: 'hdmi' });
    expect(r.ok).toBe(true); if (!r.ok) return; const c = r.project.cables.find(x => x.id === v.id)!; expect([c.owned, c.name, c.diameter]).toEqual([1500, 'Mój kabel', 7]); expect(r.project.devices.find(d => d.id === c.from.device)!.ports.find(o => o.id === c.from.port)!.name).toMatch(/HDMI/); sound(r.project);
    const lamp = p.devices.find(d => d.template === 'lamp')!, pw = cablesOf(p, lamp)[0], wall = p.devices.find(d => d.template === 'wall-power')!, w = rewire(p, 'pl', pw.id, lamp.id, { to: wall.id, cable: 'flat' }); expect(w.ok && otherEnd(w.project.cables.find(x => x.id === pw.id)!, lamp.id)).toBe(wall.id); if (w.ok) sound(w.project);
  });
  it('zmiana samego celu nie rusza wymiarów wpisanych przez użytkownika', () => {
    const p0 = add('lamp'), lamp = p0.devices.find(d => d.template === 'lamp')!, wall = p0.devices.find(d => d.template === 'wall-power')!, id = cablesOf(p0, lamp)[0].id, own = { diameter: 6.4, minBend: 51, bendKnown: true, owned: 1700 }, p = { ...p0, cables: p0.cables.map(c => (c.id === id ? { ...c, ...own } : c)) };
    const r = rewire(p, 'pl', id, lamp.id, { to: wall.id }); expect(r.ok).toBe(true); if (!r.ok) return; const was = p.cables.find(c => c.id === id)!, c = r.project.cables.find(x => x.id === id)!;
    expect(c).toMatchObject({ ...own, kind: 'power', plugA: was.plugA, plugB: was.plugB, color: was.color }); expect(otherEnd(c, lamp.id)).toBe(wall.id); expect(r.notes).toEqual([]); sound(r.project);
  });
  it('drugi laptop dostaje własny zasilacz, a wolny zasilacz wystarcza', () => {
    for (const l of [['laptop', 'laptop'], ['tablet', 'laptop'], ['dock', 'laptop', 'laptop'], ['psu', 'laptop']]) {
      const p = add(...l); for (const d of p.devices.filter(x => ['laptop', 'tablet'].includes(x.template))) expect(cablesOf(p, d).filter(c => ['psu', 'charger', 'dock'].includes(tpl(p, otherEnd(c, d.id)))), l.join()).toHaveLength(1); sound(p);
    }
    expect(add('psu', 'laptop').devices.filter(d => d.template === 'psu')).toHaveLength(1); const n = add('laptop', 'laptop').devices.map(d => d.name); expect(new Set(n).size).toBe(n.length);
  });
  it('druga listwa bierze prąd ze ściany, także gdy gniazdko usunięto', () => {
    const p = add('strip', 'strip'); expect(pairs(p)).toEqual(['wall-power>strip', 'wall-power>strip', 'wall-power>strip']); sound(p);
    const f = freshProject('pl'), bare = { ...f, devices: f.devices.filter(d => d.strip), cables: [] }; expect(pairs(addWired(bare, 'pl', 'strip').project)).toContain('wall-power>strip'); expect(pairs(addWired(bare, 'pl', 'wall-power').project)).toEqual(['wall-power>strip']);
  });
  it('zasilanie prowadzi tylko do źródeł prądu, a obraz nie do listwy', () => {
    const p = add('pc-floor', 'monitor', 'mat'), m = p.devices.find(d => d.template === 'monitor')!; expect(targets(p, m, true).map(d => d.template).sort()).toEqual(['strip', 'wall-power']); expect(targets(p, m, false).map(d => d.template)).toEqual(['pc-floor']);
  });
});
