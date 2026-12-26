import { describe, expect, it } from 'vitest';
import { addDevice, connect, followNames, freeOutlets, guessCable, withoutStrip, withOutlets, withStrip } from '../src/data/connect';
import { myDesk } from '../src/data/myDesk';
import { DEVICES } from '../src/data/presets';
import { emptyProject, smallProject } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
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

/** A desk from a conversation: a computer, two monitors, 1.5 m and 3 m cables, everything plugged into a strip. */
function desk(first = 1500, second = 3000): Project {
  let p = emptyProject(); const id: Record<string, string> = {}, dev = (k: string, t: string) => { const r = addDevice(p, t); p = r.project; id[k] = r.id; }, join = (a: string, b: string, cable: string, owned: number | null) => { const r = connect(p, { from: id[a], to: id[b], cable, owned }); if (!r.ok) throw new Error(r.text); p = r.project; };
  dev('pc', 'pc-floor'); dev('m1', 'monitor'); dev('m2', 'monitor'); dev('wall', 'wall-power'); dev('strip', 'strip');
  join('pc', 'm1', 'dp', first); join('pc', 'm2', 'dp', second); join('wall', 'strip', 'strip-lead', 3000); join('strip', 'pc', 'c13', null); join('strip', 'm1', 'c13', null); join('strip', 'm2', 'c13', null);
  return p;
}
const best = (p: Project, n = 3): Solution => { const r = solve(p, undefined, n); for (const s of r.solutions) expect(validate(p, s, multiboard)).toEqual([]); return r.solutions[0]; };
const codes = (s: Solution) => s.issues.map(i => i.code), strip = (p: Project) => p.devices.find(d => d.strip)!;

describe('cable lengths', () => {
  it('a computer with monitors on 1.5 m and 3 m cables: both reach, and the spare length of the longer one has its coil', () => {
    const p = desk(), s = best(p), [a, b] = s.routes; expect(s.ok).toBe(true); expect(a.needed).toBeLessThanOrEqual(1500); expect(b.needed).toBeLessThanOrEqual(3000);
    expect(b.coil).toMatchObject({ spare: 3000 - b.needed }); expect(b.coil!.at).not.toBeNull(); expect(codes(s)).toContain('too-long');
    const step = instructions(p, s, multiboard).find(q => q.cables[0] === b.id)!; expect(step.lines.some(l => (l.includes('left over') && /strap it to (channel K|holder U)\d+/.test(l)) || l.includes('onto spool'))).toBe(true);
  });
  it('the length of a route is the real path from port to port', () => { for (const r of best(benchProject()).routes) expect(r.length).toBeCloseTo(r.channelLength + polyLen(r.startFree) + polyLen(r.endFree), 3); });
  it('a cable that is too short breaks the layout, says how much is missing and which one to buy', () => {
    const s = best(desk(700)), i = s.issues.find(q => q.code === 'too-short')!; expect(s.ok).toBe(false); expect(i.level).toBe('error'); expect(i.text).toContain('700 mm'); expect(i.fix!).toContain(`${shopLength(s.routes[0].needed)} mm`); expect(s.failed).toEqual([]);
  });
  it('mixed-up cables: the app advises swapping them, and when a swap does not help, gives the length to buy', () => {
    const p = desk(), [a, b] = best(p).routes, say = (x: number, y: number) => { p.cables[0].owned = x; p.cables[1].owned = y; return lengthIssues(p, [{ ...a, length: 1800, needed: 2000 }, { ...b, length: 800, needed: 1000 }]).find(i => i.code === 'too-short')!.fix!; };
    expect(say(1000, 2000)).toContain(`Swap it with “${p.cables[1].name}”`); expect(say(1000, 1500)).toContain('at least 2000 mm');
  });
  it('without a given length nothing is too short or too long', () => { const p = desk(); p.cables.forEach(c => { c.owned = null; }); const s = best(p); expect(s.ok).toBe(true); expect(s.routes.every(r => !r.coil)).toBe(true); expect(codes(s)).not.toContain('too-long'); });
  it('a cable outside the channels enters no channel', () => { const p = desk(); p.cables[0].way = 'free'; const s = best(p), r = s.routes.find(q => q.id === p.cables[0].id)!; expect(r).toMatchObject({ direct: true, why: 'chosen' }); expect(s.channels.some(c => c.cables.includes(r.id))).toBe(false); });
  it('lengths to buy are rounded up', () => { expect([499, 500, 501, 1300, 2100].map(shopLength)).toEqual([500, 500, 1000, 1500, 3000]); });
});

describe('strip position', () => {
  it.each(['left-back', 'right-back', 'center-back', 'left-front', 'right-center'] as Area[])('area %s is respected in every variant', a => {
    const p = desk(); strip(p).area = a; const r = solve(p, undefined, 3); for (const s of r.solutions) { expect(validate(p, s, multiboard)).toEqual([]); expect(s.failed).toEqual([]); expect(inArea(p, s.devices.find(d => d.id === strip(p).id)!.outer, a)).toBe(true); }
  });
  it('the back right corner means the corner itself, not just the right half', () => { const p = desk(); strip(p).area = 'right-back'; const r = best(p).devices.find(d => d.id === strip(p).id)!.outer; expect(p.desk.width - r.x - r.w).toBeLessThan(60); expect(p.desk.depth - r.y - r.d).toBeLessThan(60); });
  it('a pinned one stays in place, at most aligned to the grid', () => { const p = desk(), d = strip(p); Object.assign(d, { pinned: true, x: 1000, y: 560 }); for (const s of solve(p, undefined, 3).solutions) { const r = s.devices.find(q => q.id === d.id)!.rect; expect(Math.abs(r.x - 1000)).toBeLessThanOrEqual(12.5); expect(Math.abs(r.y - 560)).toBeLessThanOrEqual(12.5); } });
  it('an occupied area: says so and puts it nearby', () => { const p = desk(); strip(p).area = 'right-back'; p.obstacles = [{ id: 'o', name: 'Drawer', kind: 'drawer', x: 900, y: 440, w: 500, d: 260, h: 100, margin: 10 }]; const s = best(p); expect(codes(s)).toContain('area-far'); expect(s.failed).toEqual([]); });
  it('the description of your own desk knows the area field', () => {
    const raw = { desktop: { width: 1400, depth: 700, thickness: 25 }, devices: [{ id: 'l', template: 'strip', area: 'back right' }], cables: [], printer: 'bambu-256' }, r = myDesk(raw); expect(r.missing).toEqual(['cables: the list is empty']);
    expect(myDesk({ ...raw, devices: [{ id: 'l', template: 'strip', area: 'somewhere' }] }).missing.join()).toContain('area');
  });
});

describe('power without a strip', () => {
  it('everything goes to the outlet, every cable to its own socket, and the lengths stay', () => {
    const p = benchProject(), r = withoutStrip(p), q = r.project; expect(q.devices.some(d => d.strip)).toBe(false); expect(q.cables).toHaveLength(p.cables.length - 1); expect(r.notes.length).toBe(1);
    const used = q.cables.filter(c => c.from.device === 'wall').map(c => c.from.port); expect(new Set(used).size).toBe(used.length); expect(used).toHaveLength(4); for (const c of q.cables) expect(c.owned).toBe(p.cables.find(o => o.id === c.id)!.owned);
    const s = best(q); expect(s.failed).toEqual([]); expect(s.issues.some(i => i.code === 'port-busy')).toBe(false); expect(instructions(q, s, multiboard).at(-1)!.lines.at(-1)!).not.toContain('strip');
  });
  it('there and back: the same connections', () => {
    const p = withStrip(withoutStrip(desk()).project), q = p.project; expect(q.devices.filter(d => d.strip)).toHaveLength(1); const id = strip(q).id;
    expect(q.cables.filter(c => c.from.device === id)).toHaveLength(3); expect(q.cables.filter(c => c.to.device === id)).toHaveLength(1); expect(p.notes.length).toBeGreaterThan(0); expect(best(q).failed).toEqual([]);
  });
  it('without an outlet in the project adds one and says so', () => { const p = desk(), w = p.devices.find(d => d.zone === 'wall')!; p.devices = p.devices.filter(d => d !== w); p.cables = p.cables.filter(c => c.from.device !== w.id); const r = withoutStrip(p); expect(r.project.devices.some(d => d.zone === 'wall')).toBe(true); expect(r.notes[0]).toContain('outlet'); });
  it('sockets in use cannot be removed', () => { const p = desk(), d = withOutlets(p, strip(p), 1); expect(d.ports.filter(o => o.dir === 'out')).toHaveLength(3); const big = withOutlets(p, strip(p), 8), o = big.ports.filter(x => x.dir === 'out'); expect(o).toHaveLength(8); expect(new Set(o.map(x => x.id)).size).toBe(8); expect(Math.max(...o.map(x => x.offset))).toBeLessThan(big.w); });
});

describe('adding a cable', () => {
  const pair = (a: string, b: string) => { let p = emptyProject(); const x = addDevice(p, a); p = x.project; const y = addDevice(p, b); return { p: y.project, a: x.id, b: y.id }; }, dev = (p: Project, id: string) => p.devices.find(d => d.id === id)!;
  it('suggests a cable for a pair of devices', () => { for (const [a, b, c] of [['pc-floor', 'monitor', 'dp'], ['laptop', 'monitor', 'hdmi'], ['strip', 'monitor', 'c13'], ['wall-power', 'strip', 'strip-lead'], ['psu', 'laptop', 'dc'], ['strip', 'lamp', 'flat'], ['dock', 'laptop', 'usbc'], ['router', 'pc-floor', 'lan'], ['pc-floor', 'speaker', 'audio'], ['pc-floor', 'hub', 'usba']]) { const q = pair(a, b); expect(guessCable(dev(q.p, q.a), dev(q.p, q.b)), `${a} ${b}`).toBe(c); expect(guessCable(dev(q.p, q.b), dev(q.p, q.a)), `${b} ${a}`).toBe(c); } });
  it('every pair can be connected with the suggested cable, or there is a clear reason', () => {
    for (const a of DEVICES) for (const b of DEVICES) { const q = pair(a.id, b.id), r = connect(q.p, { from: q.a, to: q.b, cable: guessCable(dev(q.p, q.a), dev(q.p, q.b)), owned: 2000 }); if (!r.ok) { expect(r.text.length).toBeGreaterThan(20); continue; } const c = r.project.cables[0]; for (const e of [c.from, c.to]) expect(dev(r.project, e.device).ports.some(o => o.id === e.port), `${a.id} ${b.id}`).toBe(true); }
  });
  it('the order of selection does not change the direction of power', () => { const q = pair('monitor', 'strip'), r = connect(q.p, { from: q.a, to: q.b, cable: 'c13', owned: null }); expect(r.ok && r.project.cables[0].from.device).toBe(q.b); });
  it('adds a missing port and says so, does not duplicate an occupied power input', () => {
    const p = desk(), pc = p.devices.find(d => d.template === 'pc-floor')!, m = p.devices.find(d => d.template === 'monitor')!, r = connect(p, { from: pc.id, to: m.id, cable: 'hdmi', owned: null }); if (!r.ok) throw new Error(); expect(r.notes).toHaveLength(2); expect(dev(r.project, m.id).ports.some(o => o.name === 'HDMI')).toBe(true);
    expect(connect(p, { from: strip(p).id, to: m.id, cable: 'c13', owned: null })).toMatchObject({ ok: false });
  });
  it('a full strip refuses instead of plugging two cables into one socket', () => { let p = desk(); while (freeOutlets(p, strip(p)).length) { const l = addDevice(p, 'lamp'), r = connect(l.project, { from: strip(p).id, to: l.id, cable: 'flat', owned: null }); if (!r.ok) throw new Error(); p = r.project; } const l = addDevice(p, 'lamp'), r = connect(l.project, { from: strip(p).id, to: l.id, cable: 'flat', owned: null }); expect(r.ok).toBe(false); if (!r.ok) expect(r.text).toContain('no free socket'); });
  it('two monitors stand side by side, not on top of each other', () => { const [a, b] = desk().devices.filter(d => d.template === 'monitor'); expect(clash(a, b)).toBe(false); for (const d of [a, b]) { expect(d.x).toBeGreaterThanOrEqual(0); expect(d.x + footprint(d).w).toBeLessThanOrEqual(1400); } });
  it('cable names follow the devices, custom ones stay', () => {
    const p = desk(); p.cables[1].name = 'My cable'; const m = p.devices.filter(d => d.template === 'monitor'), q = followNames(p, { ...p, devices: p.devices.map(d => (m.includes(d) ? { ...d, name: 'Screen' } : d)) }); expect(q.cables[0].name).toBe('Desktop PC on the floor → Screen'); expect(q.cables[1].name).toBe('My cable');
    const w = followNames(p, withoutStrip(p).project); expect(w.cables.some(c => c.name.includes('strip'))).toBe(false);
  });
});

it('new fields come back from a link unchanged', async () => { const p = desk(); Object.assign(strip(p), { area: 'right-back', anyRot: false, rot: 90 }); p.cables[0].way = 'free'; expect(await decodeProject(await encodeProject(p))).toEqual(p); const old = JSON.parse(JSON.stringify(smallProject())); old.devices.forEach((d: Record<string, unknown>) => { delete d.area; delete d.anyRot; }); old.cables.forEach((c: Record<string, unknown>) => { delete c.way; }); expect(await decodeProject(await encodeProject(old))).toEqual(smallProject()); });
