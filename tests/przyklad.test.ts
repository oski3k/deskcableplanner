import { describe, expect, it } from 'vitest';
import { namesIn } from '../src/data/names';
import { isOldSample, sampleProject, smallProject } from '../src/data/sample';
import { arrangeIssues, facing, onMonitor } from '../src/engine/arrange';
import { footprint, portWorld, topLead } from '../src/engine/devices';
import { norm, outline, placedSolids, segPoly } from '../src/engine/shape';
import { netsOf, solve } from '../src/engine/solve';
import type { Preference, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { getSystem } from '../src/systems';
import { benchProject } from './biurko';

describe('przykład na start', () => {
  const p = sampleProject(), done = new Map<string, Solution[]>();
  /** Układy przykładu, liczone raz na cel. */
  const layouts = (preference: Preference = p.rules.preference) => { const l = done.get(preference) ?? solve({ ...p, rules: { ...p.rules, preference } }).solutions; done.set(preference, l); return l; };
  it('ma wymiary i długości podane przez autora, a reszty nie zgaduje', () => {
    expect([p.desk.width, p.desk.depth]).toEqual([1770, 650]);
    expect(p.cables.filter(c => c.owned !== null).map(c => [c.to.device, c.owned])).toEqual([['mon1', 3000], ['mon2', 2000]]);
  });
  it('każdy kabel ma istniejące końce, a żaden port nie jest zajęty dwa razy', () => {
    const ends = p.cables.flatMap(c => [c.from, c.to]); for (const e of ends) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port), `${e.device}.${e.port}`).toBe(true);
    expect(new Set(ends.map(e => `${e.device}.${e.port}`)).size).toBe(ends.length);
  });
  it('nic na siebie nie wchodzi i zapis odtwarza projekt', () => { expect(arrangeIssues(p)).toEqual([]); expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); });
  it('głośniki i laptop patrzą na osobę, a lampkę trzyma monitor', () => {
    for (const id of ['spk1', 'spk2', 'lap']) { const d = p.devices.find(q => q.id === id)!; expect(Math.abs(norm(d.rot - facing(p, d) + 180) - 180), id).toBeLessThanOrEqual(1); }
    expect(p.devices.filter(d => onMonitor(p, d)).map(d => d.id)).toEqual(['bar']);
  });
  it('kable monitorów na ramieniu nie przechodzą przez ekran', () => {
    for (const d of p.devices.filter(q => q.arm)) for (const o of d.ports) {
      const l = topLead(p, d, portWorld(d, o, { x: d.x, y: d.y, ...footprint(d) }, d.rot)), S = placedSolids(d, { x: d.x, y: d.y, ...footprint(d) }, d.rot), t = p.desk.thickness;
      l.slice(1).forEach((b, i) => { const a = l[i]; for (const s of S) if (Math.max(a[2], b[2]) - t > s.z0 + 1 && Math.min(a[2], b[2]) - t < s.z1) expect(segPoly(a[0], a[1], b[0], b[1], s.p, 1), `${d.id}.${o.id}`).toBe(false); });
    }
  });
  it('głośniki są takie same i stoją pionowo, prawy jest główny, a przewód do lewego omija sprzęt na blacie', () => {
    const size = (id: string) => { const d = p.devices.find(q => q.id === id)!; return [d.w, d.d, d.h]; }; expect(size('spk1')).toEqual(size('spk2')); expect(size('spk1')[2]).toBeGreaterThan(size('spk1')[0]);
    const at = (id: string) => p.cables.filter(c => [c.from.device, c.to.device].includes(id)).map(c => [c.from.device, c.to.device].find(d => d !== id)).sort();
    expect(at('spk2')).toEqual(['pc', 'spk1', 'strip']); expect(at('spk1')).toEqual(['spk2']);
    const l = layouts()[0].routes.find(r => r.id === 'k11')!.startFree, low = p.devices.filter(d => d.zone === 'top' && !d.arm && d.lift < 12 && !d.id.startsWith('spk'));
    for (const d of low) l.slice(1).forEach((b, i) => expect(segPoly(l[i][0], l[i][1], b[0], b[1], outline(d, { x: d.x, y: d.y, ...footprint(d) }, d.rot)), d.id).toBe(false));
  });
  it('po angielsku nie zostają polskie nazwy', () => { const en = namesIn('en', p); for (const q of [en, ...en.obstacles, ...en.devices, ...en.cables, ...en.devices.flatMap(d => d.ports)]) expect(q.name).not.toMatch(/[ąćęłńóśźż]|Zasil|Monitor (lewy|prawy)|Mikrofon|Komputer|Gniazdo|Listwa/i); });
  it('rozpoznaje zapamiętany stary przykład, a cudzych projektów nie rusza', () => {
    const o = benchProject(); expect([o, namesIn('en', o), { ...p, cables: p.cables.map(c => (c.id === 'k11' ? { ...c, way: 'auto' as const } : c)) }].map(isOldSample)).toEqual([true, true, true]);
    expect([p, smallProject(), { ...o, name: 'Moje' }, { ...o, desk: { ...o.desk, width: 1500 } }, { ...o, cables: o.cables.slice(1) }].some(isOldSample)).toBe(false);
  });
  it('układ jest zwarty: żaden kabel nie okrąża biurka, przód jest wolny, a zapas leży na szpulach', () => {
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) {
      const cells = [...new Set(s.channels.flatMap(c => c.cells.map(String)))].map(q => q.split(',').map(Number)); expect(cells.length * 25, s.id).toBeLessThan(2500);
      expect(cells.filter(q => q[1] * 25 < p.desk.depth * 0.4), s.id).toEqual([]); for (const r of s.routes) expect(r.channelLength, `${s.id} ${r.id}`).toBeLessThan(1000);
      expect(s.routes.find(r => r.id === 'k7')!.coil!.spools.length, s.id).toBeGreaterThan(0);
    }
    expect(netsOf(layouts('tidy')[0].channels)).toBeLessThan(netsOf(layouts('shortest')[0].channels));
  });
  it('mówi, że bez długości kabla nie dobierze szpuli', () => { expect(layouts()[0].issues.find(i => i.code === 'length-unknown')?.refs).toContain('k15'); });
  it('wszystkie kable mają drogę i układ przechodzi kontrolę', () => {
    for (const s of layouts()) { expect(s.failed.map(f => f.cable)).toEqual([]); expect(s.issues.filter(i => i.level === 'error')).toEqual([]); expect(validate(p, s, getSystem(p.system))).toEqual([]); }
  });
});
