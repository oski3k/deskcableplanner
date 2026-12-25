import { describe, expect, it } from 'vitest';
import { namesIn } from '../src/data/names';
import { device, isOldSample, sampleProject, smallProject } from '../src/data/sample';
import { arrangeIssues, facing, onMonitor } from '../src/engine/arrange';
import { bestArc } from '../src/engine/bend';
import { bundleable } from '../src/engine/bundles';
import { footprint, portWorld, topLead } from '../src/engine/devices';
import { norm, placedSolids, segPoly } from '../src/engine/shape';
import { netsOf, solve } from '../src/engine/solve';
import type { P3, Preference, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { getSystem } from '../src/systems';
import { benchProject } from './biurko';

describe('przykład na start', () => {
  const p = sampleProject(), done = new Map<string, Solution[]>();
  /** Układy przykładu, liczone raz na cel. */
  const layouts = (preference: Preference = p.rules.preference) => { const l = done.get(preference) ?? solve({ ...p, rules: { ...p.rules, preference } }).solutions; done.set(preference, l); return l; };
  it('ma wymiary i długości podane przez autora, a reszty nie zgaduje', () => {
    expect([p.desk.width, p.desk.depth]).toEqual([1770, 750]);
    expect(p.cables.filter(c => c.owned !== null).map(c => [c.to.device, c.owned])).toEqual([['mon1', 3000], ['mon2', 2000], ['spk2', 1000]]);
    expect(p.cables.find(c => c.id === 'k9')).toMatchObject({ from: { device: 'strip' }, to: { device: 'spk2' }, owned: 1000 });
  });
  it('nie ma myszy ani klawiatury, a listwa leży w tylnym prawym rogu', () => {
    expect(p.devices.filter(d => ['mouse', 'keyboard'].includes(d.template))).toEqual([]);
    const s = p.devices.find(d => d.id === 'strip')!; expect(p.desk.width - s.x - s.w).toBeLessThan(80); expect(p.desk.depth - s.y - s.d).toBeLessThan(80);
  });
  it('każdy kabel ma istniejące końce, a żaden port nie jest zajęty dwa razy', () => {
    const ends = p.cables.flatMap(c => [c.from, c.to]); for (const e of ends) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port), `${e.device}.${e.port}`).toBe(true);
    expect(new Set(ends.map(e => `${e.device}.${e.port}`)).size).toBe(ends.length);
  });
  it('nic na siebie nie wchodzi i zapis odtwarza projekt', () => { expect(arrangeIssues(p)).toEqual([]); expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); });
  it('głośniki i laptop patrzą na osobę, a lampkę trzyma monitor', () => {
    for (const id of ['spk1', 'spk2', 'lap']) { const d = p.devices.find(q => q.id === id)!; expect(Math.abs(norm(d.rot - facing(p, d) + 180) - 180), id).toBeLessThanOrEqual(12); }
    expect(p.devices.filter(d => onMonitor(p, d)).map(d => d.id)).toEqual(['bar']);
  });
  it('kable monitorów na ramieniu nie przechodzą przez ekran', () => {
    for (const d of p.devices.filter(q => q.arm)) for (const o of d.ports) {
      const l = topLead(p, d, portWorld(d, o, { x: d.x, y: d.y, ...footprint(d) }, d.rot)), S = placedSolids(d, { x: d.x, y: d.y, ...footprint(d) }, d.rot), t = p.desk.thickness;
      l.slice(1).forEach((b, i) => { const a = l[i]; for (const s of S) if (Math.max(a[2], b[2]) - t > s.z0 + 1 && Math.min(a[2], b[2]) - t < s.z1) expect(segPoly(a[0], a[1], b[0], b[1], s.p, 1), `${d.id}.${o.id}`).toBe(false); });
    }
  });
  it('głośniki są takie same i stoją pionowo, prawy jest główny, a przewód do lewego idzie pod blatem', () => {
    const size = (id: string) => { const d = p.devices.find(q => q.id === id)!; return [d.w, d.d, d.h]; }; expect(size('spk1')).toEqual(size('spk2')); expect(size('spk1')[2]).toBeGreaterThan(size('spk1')[0]);
    const at = (id: string) => p.cables.filter(c => [c.from.device, c.to.device].includes(id)).map(c => [c.from.device, c.to.device].find(d => d !== id)).sort();
    expect(at('spk2')).toEqual(['pc', 'spk1', 'strip']); expect(at('spk1')).toEqual(['spk2']);
    const r = layouts()[0].routes.find(q => q.id === 'k11')!; expect(r.direct).toBe(false); expect(r.channelLength).toBeGreaterThan(1500);
  });
  it('kable wychodzą na blat dopiero przy sprzęcie, a nie biegną po nim w bok', () => {
    const t = p.desk.thickness, side = (l: P3[]) => l.reduce((a, q, i) => a + (i && Math.abs(q[2] - t - 5) < 1 && Math.abs(l[i - 1][2] - t - 5) < 1 ? Math.abs(q[0] - l[i - 1][0]) : 0), 0);
    for (const preference of ['tidy', 'shortest'] as const) for (const r of layouts(preference)[0].routes.filter(q => !q.direct)) expect(side(r.startFree) + side(r.endFree), `${preference} ${r.id}`).toBeLessThan(150);
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) expect(s.issues.filter(i => ['on-desk', 'behind-edge'].includes(i.code)), s.id).toEqual([]);
    // poza kanałami zostaje tylko krótki kabel stacji do laptopa: oba stoją na blacie obok siebie
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) expect(s.routes.filter(r => r.direct).map(r => r.id), s.id).toEqual(['k13']);
  });
  it('kabel mikrofonu idzie pod blatem obok komputera do przodu i wychodzi boczną krawędzią przy mikrofonie', () => {
    const pc = p.devices.find(d => d.id === 'pc')!; expect(p.desk.width - pc.x - pc.w).toBeGreaterThanOrEqual(75);
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) {
      const r = s.routes.find(q => q.id === 'k17')!, t = p.desk.thickness, up = r.endFree.filter(q => q[2] > 0); expect(r.direct).toBe(false);
      expect(r.nodes.some(n => n[0] * 25 > pc.x + pc.w - 25 && n[1] * 25 < pc.y + pc.d / 2), s.id).toBe(true);
      expect(up[0][0], s.id).toBeGreaterThan(p.desk.width); expect(up.filter(q => q[2] < t + 10).reduce((a, q, i, l) => a + (i ? Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0), s.id).toBeLessThan(150);
      expect(s.issues.find(i => i.code === 'side-exit')?.refs).toContain('k17');
    }
  });
  it('po angielsku nie zostają polskie nazwy', () => { const en = namesIn('en', p); for (const q of [en, ...en.obstacles, ...en.devices, ...en.cables, ...en.devices.flatMap(d => d.ports)]) expect(q.name).not.toMatch(/[ąćęłńóśźż]|Zasil|Monitor (lewy|prawy)|Mikrofon|Komputer|Gniazdo|Listwa/i); });
  it('rozpoznaje zapamiętany stary przykład, a cudzych projektów nie rusza', () => {
    const o = benchProject(), shallow = { ...p, desk: { ...p.desk, depth: 650 } }, hub = { ...p, devices: [...p.devices, device('hub', 'hub', 'Hub USB', 0, 0)] }, turnedAway = { ...p, devices: p.devices.map(d => (d.id === 'spk1' ? { ...d, rot: 314 } : d)) };
    expect([o, namesIn('en', o), shallow, { ...shallow, devices: [...shallow.devices, device('mouse', 'd16', 'Mysz', 640, 265)] }, hub, turnedAway].map(isOldSample)).toEqual([true, true, true, true, true, true]);
    expect([p, { ...p, devices: p.devices.map(d => (d.id === 'psu1' ? { ...d, pinned: true } : d)) }, smallProject(), { ...o, name: 'Moje' }, { ...o, desk: { ...o.desk, width: 1500 } }, { ...o, cables: o.cables.slice(1) }].some(isOldSample)).toBe(false);
  });
  it('układ jest zwarty: żaden kabel nie okrąża biurka, przód jest wolny, a zapas leży na szpulach', () => {
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) {
      const cells = [...new Set(s.channels.flatMap(c => c.cells.map(String)))].map(q => q.split(',').map(Number)); /* osobne kanały dla stron biurka są razem trochę dłuższe niż wspólne */ expect(cells.length * 25, s.id).toBeLessThan(6000);
      const leg = p.obstacles.find(o => o.id === 'o2')!; expect(cells.filter(q => q[1] * 25 < p.desk.depth * 0.4 && q[0] * 25 < leg.x + leg.w), s.id).toEqual([]);
      // przewód między głośnikami sam z siebie idzie przez całe biurko, więc liczymy mu tylko nadłożoną drogę: omija listwę, komputer i zacisk ramion
      for (const r of s.routes) { const a = r.startFree[0], b = r.endFree[r.endFree.length - 1]; expect(r.channelLength, `${s.id} ${r.id}`).toBeLessThan(r.id === 'k11' ? Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + 800 : p.desk.width); }
      // spięty kabel lewego monitora idzie dłuższą drogą; szpula jest potrzebna dopiero przy 300 mm nadmiaru
      const k7 = s.routes.find(r => r.id === 'k7')!; if (3000 - k7.needed >= 300) expect(k7.coil!.spools.length, s.id).toBeGreaterThan(0);
    }
    expect(netsOf(layouts('tidy')[0].channels)).toBeLessThanOrEqual(netsOf(layouts('shortest')[0].channels));
  });
  it('oba monitory i stacja mają po jednej plecionce ze wszystkimi kablami, które idą pod blat', () => {
    expect(p.rules.mode).toBe('smart'); expect(p.bundles.map(b => b.device)).toEqual(['mon1', 'mon2', 'dock']); for (const b of p.bundles) expect(bundleable(p, b.device).map(c => c.id)).toEqual(b.cables);
    const s = layouts()[0], tied = (l: { device: string; cables: string[] }[]) => l.map(b => `${b.device}: ${b.cables}`).sort(); expect(tied(s.bundles)).toEqual(tied(p.bundles)); expect(s.issues.filter(i => i.code === 'bundle-left')).toEqual([]);
  });
  it('mówi, że bez długości kabla nie dobierze szpuli', () => { expect(layouts()[0].issues.find(i => i.code === 'length-unknown')?.refs).toContain('k16'); });
  it('nie ma huba, komputer stoi przy przedniej krawędzi, a miejsce zasilaczy wybiera aplikacja', () => {
    expect(p.devices.some(d => d.template === 'hub')).toBe(false); expect(p.devices.find(d => d.id === 'pc')!.y).toBe(0);
    for (const id of ['psu1', 'psu2']) expect(p.devices.find(d => d.id === id)).toMatchObject({ zone: 'under', pinned: false, anyRot: true, area: null });
  });
  it('kable wychodzą z kanałów w stronę wtyczek: żaden przy sprzęcie pod blatem nie zawraca i nie zgina się ciaśniej, niż może', () => {
    const s = layouts()[0], under = new Set(p.devices.filter(d => d.zone === 'under' && !d.strip).map(d => d.id)); let seen = 0;
    for (const r of s.routes.filter(q => q.nodes.length > 1)) for (const [e, l, at, next] of [[p.cables.find(c => c.id === r.id)!.from, [...r.startFree].reverse(), r.nodes[0], r.nodes[1]], [p.cables.find(c => c.id === r.id)!.to, r.endFree, r.nodes[r.nodes.length - 1], r.nodes[r.nodes.length - 2]]] as const) {
      if (!under.has(e.device)) continue; const out = [Math.sign(at[0] - next[0]), Math.sign(at[1] - next[1])] as const, [c, tip, port] = l, k = Math.hypot(...tip.map((v, i) => v - port[i])) || 1;
      const arc = bestArc([c[0] + out[0] * 12.5, c[1] + out[1] * 12.5, c[2]], out, { p: tip, u: tip.map((v, i) => (v - port[i]) / k) as P3, r: p.cables.find(q => q.id === r.id)!.minBend });
      seen++; expect(arc.turn * 180 / Math.PI, `${r.id} ${e.device}`).toBeLessThan(120); expect(arc.ease, `${r.id} ${e.device}`).toBeGreaterThan(0.6);
    }
    expect(seen).toBeGreaterThan(5);
  });
  it('wszystkie kable mają drogę i układ przechodzi kontrolę', () => {
    for (const s of layouts()) { expect(s.failed.map(f => f.cable)).toEqual([]); expect(s.issues.filter(i => i.level === 'error')).toEqual([]); expect(validate(p, s, getSystem(p.system))).toEqual([]); }
  });
});
