import { describe, expect, it } from 'vitest';
import { addDevice, connect, followNames, freeOutlets, guessCable, withoutStrip, withOutlets, withStrip } from '../src/data/connect';
import { mojeBiurko } from '../src/data/mojeBiurko';
import { DEVICES } from '../src/data/presets';
import { emptyProject, smallProject } from '../src/data/sample';
import { benchProject } from './biurko';
import { clash } from '../src/engine/arrange';
import { footprint, inArea } from '../src/engine/devices';
import { instructions } from '../src/engine/instructions';
import { lengthIssues, shopLength } from '../src/engine/lengths';
import { solve } from '../src/engine/solve';
import type { Area, Project, Solution } from '../src/engine/types';
import { polyLen } from '../src/engine/util';
import { validate } from '../src/engine/validate';
import { decodeProject, encodeProject } from '../src/state/io';
import { multiboard } from '../src/systems/multiboard';

/** Biurko z rozmowy: komputer, dwa monitory, kable 1,5 m i 3 m, wszystko wpięte w listwę. */
function desk(first = 1500, second = 3000): Project {
  let p = emptyProject(); const id: Record<string, string> = {}, dev = (k: string, t: string) => { const r = addDevice(p, 'pl', t); p = r.project; id[k] = r.id; }, join = (a: string, b: string, cable: string, owned: number | null) => { const r = connect(p, 'pl', { from: id[a], to: id[b], cable, owned }); if (!r.ok) throw new Error(r.text.pl); p = r.project; };
  dev('pc', 'pc-floor'); dev('m1', 'monitor'); dev('m2', 'monitor'); dev('wall', 'wall-power'); dev('strip', 'strip');
  join('pc', 'm1', 'dp', first); join('pc', 'm2', 'dp', second); join('wall', 'strip', 'strip-lead', 3000); join('strip', 'pc', 'c13', null); join('strip', 'm1', 'c13', null); join('strip', 'm2', 'c13', null);
  return p;
}
const best = (p: Project, n = 3): Solution => { const r = solve(p, undefined, n); for (const s of r.solutions) expect(validate(p, s, multiboard)).toEqual([]); return r.solutions[0]; };
const codes = (s: Solution) => s.issues.map(i => i.code), strip = (p: Project) => p.devices.find(d => d.strip)!;

describe('długości kabli', () => {
  it('komputer z monitorami na kablach 1,5 m i 3 m: oba sięgają, nadmiar dłuższego ma swój zwój', () => {
    const p = desk(), s = best(p), [a, b] = s.routes; expect(s.ok).toBe(true); expect(a.needed).toBeLessThanOrEqual(1500); expect(b.needed).toBeLessThanOrEqual(3000);
    expect(b.coil).toMatchObject({ spare: 3000 - b.needed }); expect(b.coil!.at).not.toBeNull(); expect(codes(s)).toContain('too-long');
    const step = instructions(p, s, multiboard).find(q => q.cables[0] === b.id)!; expect(step.lines.some(l => (l.pl.includes('nadmiaru') && l.pl.includes('zepnij opaską')) || l.pl.includes('na szpulę'))).toBe(true);
  });
  it('długość trasy to prawdziwa droga od gniazda do gniazda', () => { for (const r of best(benchProject()).routes) expect(r.length).toBeCloseTo(r.channelLength + polyLen(r.startFree) + polyLen(r.endFree), 3); });
  it('za krótki kabel psuje układ, mówi ile brakuje i jaki kupić', () => {
    const s = best(desk(700)), i = s.issues.find(q => q.code === 'too-short')!; expect(s.ok).toBe(false); expect(i.level).toBe('error'); expect(i.text.pl).toContain('700 mm'); expect(i.fix!.pl).toContain(`${shopLength(s.routes[0].needed)} mm`); expect(s.failed).toEqual([]);
  });
  it('zamienione kable: aplikacja radzi je zamienić, a gdy zamiana nic nie da, podaje długość do kupienia', () => {
    const p = desk(), [a, b] = best(p).routes, say = (x: number, y: number) => { p.cables[0].owned = x; p.cables[1].owned = y; return lengthIssues(p, [{ ...a, length: 1800, needed: 2000 }, { ...b, length: 800, needed: 1000 }]).find(i => i.code === 'too-short')!.fix!.pl; };
    expect(say(1000, 2000)).toContain(`Zamień go z kablem „${p.cables[1].name}”`); expect(say(1000, 1500)).toContain('co najmniej 2000 mm');
  });
  it('bez podanej długości nic nie jest za krótkie ani za długie', () => { const p = desk(); p.cables.forEach(c => { c.owned = null; }); const s = best(p); expect(s.ok).toBe(true); expect(s.routes.every(r => !r.coil)).toBe(true); expect(codes(s)).not.toContain('too-long'); });
  it('kabel poza kanałami nie wchodzi do żadnego kanału', () => { const p = desk(); p.cables[0].way = 'free'; const s = best(p), r = s.routes.find(q => q.id === p.cables[0].id)!; expect(r).toMatchObject({ direct: true, why: 'chosen' }); expect(s.channels.some(c => c.cables.includes(r.id))).toBe(false); });
  it('długości do kupienia są w górę', () => { expect([499, 500, 501, 1300, 2100].map(shopLength)).toEqual([500, 500, 1000, 1500, 3000]); });
});

describe('miejsce listwy', () => {
  it.each(['left-back', 'right-back', 'center-back', 'left-front', 'right-center'] as Area[])('rejon %s jest dotrzymany w każdym wariancie', a => {
    const p = desk(); strip(p).area = a; const r = solve(p, undefined, 3); for (const s of r.solutions) { expect(validate(p, s, multiboard)).toEqual([]); expect(s.failed).toEqual([]); expect(inArea(p, s.devices.find(d => d.id === strip(p).id)!.outer, a)).toBe(true); }
  });
  it('prawy tylny róg znaczy sam róg, a nie tylko prawą połowę', () => { const p = desk(); strip(p).area = 'right-back'; const r = best(p).devices.find(d => d.id === strip(p).id)!.outer; expect(p.desk.width - r.x - r.w).toBeLessThan(60); expect(p.desk.depth - r.y - r.d).toBeLessThan(60); });
  it('przypięta zostaje w miejscu, najwyżej dociągnięta do siatki', () => { const p = desk(), d = strip(p); Object.assign(d, { pinned: true, x: 1000, y: 560 }); for (const s of solve(p, undefined, 3).solutions) { const r = s.devices.find(q => q.id === d.id)!.rect; expect(Math.abs(r.x - 1000)).toBeLessThanOrEqual(12.5); expect(Math.abs(r.y - 560)).toBeLessThanOrEqual(12.5); } });
  it('zajęty rejon: mówi o tym i stawia obok', () => { const p = desk(); strip(p).area = 'right-back'; p.obstacles = [{ id: 'o', name: 'Szuflada', kind: 'drawer', x: 900, y: 440, w: 500, d: 260, h: 100, margin: 10 }]; const s = best(p); expect(codes(s)).toContain('area-far'); expect(s.failed).toEqual([]); });
  it('opis własnego biurka zna pole miejsce', () => {
    const raw = { blat: { szerokosc: 1400, glebokosc: 700, grubosc: 25 }, urzadzenia: [{ id: 'l', wzor: 'strip', miejsce: 'prawy tył' }], kable: [], drukarka: 'bambu-256' }, r = mojeBiurko(raw); expect(r.missing).toEqual(['kable: lista jest pusta']);
    expect(mojeBiurko({ ...raw, urzadzenia: [{ id: 'l', wzor: 'strip', miejsce: 'gdzieś' }] }).missing.join()).toContain('miejsce');
  });
});

describe('prąd bez listwy', () => {
  it('wszystko trafia do gniazdka, każdy kabel w osobne gniazdo, a długości zostają', () => {
    const p = benchProject(), r = withoutStrip(p, 'pl'), q = r.project; expect(q.devices.some(d => d.strip)).toBe(false); expect(q.cables).toHaveLength(p.cables.length - 1); expect(r.notes.length).toBe(1);
    const used = q.cables.filter(c => c.from.device === 'wall').map(c => c.from.port); expect(new Set(used).size).toBe(used.length); expect(used).toHaveLength(4); for (const c of q.cables) expect(c.owned).toBe(p.cables.find(o => o.id === c.id)!.owned);
    const s = best(q); expect(s.failed).toEqual([]); expect(s.issues.some(i => i.code === 'port-busy')).toBe(false); expect(instructions(q, s, multiboard).at(-1)!.lines.at(-1)!.pl).not.toContain('listwę');
  });
  it('tam i z powrotem: te same połączenia', () => {
    const p = withStrip(withoutStrip(desk(), 'pl').project, 'pl'), q = p.project; expect(q.devices.filter(d => d.strip)).toHaveLength(1); const id = strip(q).id;
    expect(q.cables.filter(c => c.from.device === id)).toHaveLength(3); expect(q.cables.filter(c => c.to.device === id)).toHaveLength(1); expect(p.notes.length).toBeGreaterThan(0); expect(best(q).failed).toEqual([]);
  });
  it('bez gniazdka w projekcie dodaje je i mówi o tym', () => { const p = desk(), w = p.devices.find(d => d.zone === 'wall')!; p.devices = p.devices.filter(d => d !== w); p.cables = p.cables.filter(c => c.from.device !== w.id); const r = withoutStrip(p, 'pl'); expect(r.project.devices.some(d => d.zone === 'wall')).toBe(true); expect(r.notes[0].pl).toContain('gniazdko'); });
  it('zajętych gniazd nie da się usunąć', () => { const p = desk(), d = withOutlets(p, strip(p), 1, 'pl'); expect(d.ports.filter(o => o.dir === 'out')).toHaveLength(3); const big = withOutlets(p, strip(p), 8, 'pl'), o = big.ports.filter(x => x.dir === 'out'); expect(o).toHaveLength(8); expect(new Set(o.map(x => x.id)).size).toBe(8); expect(Math.max(...o.map(x => x.offset))).toBeLessThan(big.w); });
});

describe('dodawanie kabla', () => {
  const pair = (a: string, b: string) => { let p = emptyProject(); const x = addDevice(p, 'pl', a); p = x.project; const y = addDevice(p, 'pl', b); return { p: y.project, a: x.id, b: y.id }; }, dev = (p: Project, id: string) => p.devices.find(d => d.id === id)!;
  it('podpowiada kabel do pary urządzeń', () => { for (const [a, b, c] of [['pc-floor', 'monitor', 'dp'], ['laptop', 'monitor', 'hdmi'], ['strip', 'monitor', 'c13'], ['wall-power', 'strip', 'strip-lead'], ['psu', 'laptop', 'dc'], ['strip', 'lamp', 'flat'], ['dock', 'laptop', 'usbc'], ['router', 'pc-floor', 'lan'], ['pc-floor', 'speaker', 'audio'], ['pc-floor', 'hub', 'usba']]) { const q = pair(a, b); expect(guessCable(dev(q.p, q.a), dev(q.p, q.b)), `${a} ${b}`).toBe(c); expect(guessCable(dev(q.p, q.b), dev(q.p, q.a)), `${b} ${a}`).toBe(c); } });
  it('każdą parę da się połączyć podpowiedzianym kablem albo jest jasny powód', () => {
    for (const a of DEVICES) for (const b of DEVICES) { const q = pair(a.id, b.id), r = connect(q.p, 'pl', { from: q.a, to: q.b, cable: guessCable(dev(q.p, q.a), dev(q.p, q.b)), owned: 2000 }); if (!r.ok) { expect(r.text.pl.length).toBeGreaterThan(20); continue; } const c = r.project.cables[0]; for (const e of [c.from, c.to]) expect(dev(r.project, e.device).ports.some(o => o.id === e.port), `${a.id} ${b.id}`).toBe(true); }
  });
  it('kolejność wyboru nie zmienia kierunku zasilania', () => { const q = pair('monitor', 'strip'), r = connect(q.p, 'pl', { from: q.a, to: q.b, cable: 'c13', owned: null }); expect(r.ok && r.project.cables[0].from.device).toBe(q.b); });
  it('brakujący port dopisuje i mówi o tym, zajętego zasilania nie dubluje', () => {
    const p = desk(), pc = p.devices.find(d => d.template === 'pc-floor')!, m = p.devices.find(d => d.template === 'monitor')!, r = connect(p, 'pl', { from: pc.id, to: m.id, cable: 'hdmi', owned: null }); if (!r.ok) throw new Error(); expect(r.notes).toHaveLength(2); expect(dev(r.project, m.id).ports.some(o => o.name === 'HDMI')).toBe(true);
    expect(connect(p, 'pl', { from: strip(p).id, to: m.id, cable: 'c13', owned: null })).toMatchObject({ ok: false });
  });
  it('pełna listwa odmawia, zamiast wpiąć dwa kable w jedno gniazdo', () => { let p = desk(); while (freeOutlets(p, strip(p)).length) { const l = addDevice(p, 'pl', 'lamp'), r = connect(l.project, 'pl', { from: strip(p).id, to: l.id, cable: 'flat', owned: null }); if (!r.ok) throw new Error(); p = r.project; } const l = addDevice(p, 'pl', 'lamp'), r = connect(l.project, 'pl', { from: strip(p).id, to: l.id, cable: 'flat', owned: null }); expect(r.ok).toBe(false); if (!r.ok) expect(r.text.pl).toContain('wolnego gniazda'); });
  it('dwa monitory stają obok siebie, nie jeden na drugim', () => { const [a, b] = desk().devices.filter(d => d.template === 'monitor'); expect(clash(a, b)).toBe(false); for (const d of [a, b]) { expect(d.x).toBeGreaterThanOrEqual(0); expect(d.x + footprint(d).w).toBeLessThanOrEqual(1400); } });
  it('nazwy kabli idą za urządzeniami, własne zostają', () => {
    const p = desk(); p.cables[1].name = 'Mój kabel'; const m = p.devices.filter(d => d.template === 'monitor'), q = followNames(p, { ...p, devices: p.devices.map(d => (m.includes(d) ? { ...d, name: 'Ekran' } : d)) }); expect(q.cables[0].name).toBe('Komputer na podłodze → Ekran'); expect(q.cables[1].name).toBe('Mój kabel');
    const w = followNames(p, withoutStrip(p, 'pl').project); expect(w.cables.some(c => c.name.includes('Listwa'))).toBe(false);
  });
});

it('nowe pola wracają z linku bez zmian', async () => { const p = desk(); Object.assign(strip(p), { area: 'right-back', anyRot: false, rot: 90 }); p.cables[0].way = 'free'; expect(await decodeProject(await encodeProject(p))).toEqual(p); const old = JSON.parse(JSON.stringify(smallProject())); old.devices.forEach((d: Record<string, unknown>) => { delete d.area; delete d.anyRot; }); old.cables.forEach((c: Record<string, unknown>) => { delete c.way; }); expect(await decodeProject(await encodeProject(old))).toEqual(smallProject()); });
