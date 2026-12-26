import { describe, expect, it } from 'vitest';
import { inEnglish } from '../src/data/names';
import { creatorProject, device, isOldSample, sampleProject, smallProject } from '../src/data/sample';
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
import { benchProject } from './helpers/bench-desk';

describe('the starting example', () => {
  const p = creatorProject(), done = new Map<string, Solution[]>();
  /** Layouts of the example, computed once per goal. */
  const layouts = (preference: Preference = p.rules.preference) => { const l = done.get(preference) ?? solve({ ...p, rules: { ...p.rules, preference } }).solutions; done.set(preference, l); return l; };
  it('has the dimensions and lengths given by the author and does not guess the rest', () => {
    expect([p.desk.width, p.desk.depth]).toEqual([1770, 750]);
    expect(p.cables.filter(c => c.owned !== null).map(c => [c.to.device, c.owned])).toEqual([['mon1', 3000], ['mon2', 2000], ['spk2', 1000]]);
    expect(p.cables.find(c => c.id === 'k9')).toMatchObject({ from: { device: 'strip' }, to: { device: 'spk2' }, owned: 1000 });
  });
  it('has a wireless mouse and keyboard without cables, and the strip lies in the back right corner', () => {
    const io = p.devices.filter(d => ['mouse', 'keyboard'].includes(d.template)); expect(io.map(d => d.ports.length)).toEqual([0, 0]); expect(p.cables.filter(c => io.some(d => d.id === c.from.device || d.id === c.to.device))).toEqual([]);
    const s = p.devices.find(d => d.id === 'strip')!; expect(p.desk.width - s.x - s.w).toBeLessThan(80); expect(p.desk.depth - s.y - s.d).toBeLessThan(80);
  });
  it('every cable has existing ends, and no port is used twice', () => {
    const ends = p.cables.flatMap(c => [c.from, c.to]); for (const e of ends) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port), `${e.device}.${e.port}`).toBe(true);
    expect(new Set(ends.map(e => `${e.device}.${e.port}`)).size).toBe(ends.length);
  });
  it('nothing overlaps, and a save restores the project', () => { expect(arrangeIssues(p)).toEqual([]); expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); });
  it('the speakers and the laptop face the person, and the monitor holds the light', () => {
    for (const id of ['spk1', 'spk2', 'lap']) { const d = p.devices.find(q => q.id === id)!; expect(Math.abs(norm(d.rot - facing(p, d) + 180) - 180), id).toBeLessThanOrEqual(12); }
    expect(p.devices.filter(d => onMonitor(p, d)).map(d => d.id)).toEqual(['bar']);
  });
  it('the cables of monitors on an arm do not pass through the screen', () => {
    for (const d of p.devices.filter(q => q.arm)) for (const o of d.ports) {
      const l = topLead(p, d, portWorld(d, o, { x: d.x, y: d.y, ...footprint(d) }, d.rot)), S = placedSolids(d, { x: d.x, y: d.y, ...footprint(d) }, d.rot), t = p.desk.thickness;
      l.slice(1).forEach((b, i) => { const a = l[i]; for (const s of S) if (Math.max(a[2], b[2]) - t > s.z0 + 1 && Math.min(a[2], b[2]) - t < s.z1) expect(segPoly(a[0], a[1], b[0], b[1], s.p, 1), `${d.id}.${o.id}`).toBe(false); });
    }
  });
  it('the speakers are the same and stand upright, the right one is the main one, and the wire to the left one runs under the desktop', () => {
    const size = (id: string) => { const d = p.devices.find(q => q.id === id)!; return [d.w, d.d, d.h]; }; expect(size('spk1')).toEqual(size('spk2')); expect(size('spk1')[2]).toBeGreaterThan(size('spk1')[0]);
    const at = (id: string) => p.cables.filter(c => [c.from.device, c.to.device].includes(id)).map(c => [c.from.device, c.to.device].find(d => d !== id)).sort();
    expect(at('spk2')).toEqual(['pc', 'spk1', 'strip']); expect(at('spk1')).toEqual(['spk2']);
    const r = layouts()[0].routes.find(q => q.id === 'k11')!; expect(r.direct).toBe(false); expect(r.channelLength).toBeGreaterThan(1500);
  });
  it('cables come out onto the desktop only at the device and do not run sideways over it', () => {
    const t = p.desk.thickness, side = (l: P3[]) => l.reduce((a, q, i) => a + (i && Math.abs(q[2] - t - 5) < 1 && Math.abs(l[i - 1][2] - t - 5) < 1 ? Math.abs(q[0] - l[i - 1][0]) : 0), 0);
    for (const preference of ['tidy', 'shortest'] as const) for (const r of layouts(preference)[0].routes.filter(q => !q.direct)) expect(side(r.startFree) + side(r.endFree), `${preference} ${r.id}`).toBeLessThan(150);
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) expect(s.issues.filter(i => ['on-desk', 'behind-edge'].includes(i.code)), s.id).toEqual([]);
    // only the short cable from the dock to the laptop stays outside the channels: both stand on the desktop side by side
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) expect(s.routes.filter(r => r.direct).map(r => r.id), s.id).toEqual(['k13']);
  });
  it('the microphone cable runs under the desktop past the computer to the front and comes out over the side edge at the microphone', () => {
    const pc = p.devices.find(d => d.id === 'pc')!; expect(p.desk.width - pc.x - pc.w).toBeGreaterThanOrEqual(75);
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) {
      const r = s.routes.find(q => q.id === 'k17')!, t = p.desk.thickness, up = r.endFree.filter(q => q[2] > 0); expect(r.direct).toBe(false);
      expect(r.nodes.some(n => n[0] * 25 > pc.x + pc.w - 25 && n[1] * 25 < pc.y + pc.d / 2), s.id).toBe(true);
      expect(up[0][0], s.id).toBeGreaterThan(p.desk.width); expect(up.filter(q => q[2] < t + 10).reduce((a, q, i, l) => a + (i ? Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0), s.id).toBeLessThan(150);
      expect(s.issues.find(i => i.code === 'side-exit')?.refs).toContain('k17');
    }
  });
  it('has no Polish names', () => { for (const q of [p, ...p.obstacles, ...p.devices, ...p.cables, ...p.devices.flatMap(d => d.ports)]) expect(q.name).not.toMatch(/[ąćęłńóśźż]|Zasil|Monitor (lewy|prawy)|Mikrofon|Komputer|Gniazdo|Listwa/i); });
  it('recognises a remembered old example and leaves other projects alone', () => {
    const o = inEnglish(benchProject()), old = { ...p, name: 'Example desk' }, shallow = { ...old, desk: { ...p.desk, depth: 650 } }, hub = { ...old, devices: [...p.devices, device('hub', 'hub', 'Hub USB', 0, 0)] }, turnedAway = { ...old, devices: p.devices.map(d => (d.id === 'spk1' ? { ...d, rot: 314 } : d)) };
    expect([o, shallow, { ...shallow, devices: [...shallow.devices, device('mouse', 'd16', 'Mysz', 640, 265)] }, hub, turnedAway].map(isOldSample)).toEqual([true, true, true, true, true]);
    expect([p, sampleProject(), { ...p, devices: p.devices.map(d => (d.id === 'psu1' ? { ...d, pinned: true } : d)) }, smallProject(), { ...o, name: 'Moje' }, { ...o, desk: { ...o.desk, width: 1500 } }, { ...o, cables: o.cables.slice(1) }].some(isOldSample)).toBe(false);
  });
  it('the layout is compact: no cable goes around the desk, the front is free, and spare cable lies on spools', () => {
    for (const preference of ['tidy', 'shortest'] as const) for (const s of layouts(preference)) {
      const cells = [...new Set(s.channels.flatMap(c => c.cells.map(String)))].map(q => q.split(',').map(Number)); /* separate channels for the sides of the desk are slightly longer in total than shared ones */ expect(cells.length * 25, s.id).toBeLessThan(6500);
      const leg = p.obstacles.find(o => o.id === 'o2')!; expect(cells.filter(q => q[1] * 25 < p.desk.depth * 0.4 && q[0] * 25 < leg.x + leg.w), s.id).toEqual([]);
      // the wire between the speakers crosses the whole desk anyway, so only its detour is counted: it avoids the strip, the computer and the arm clamp
      for (const r of s.routes) { const a = r.startFree[0], b = r.endFree[r.endFree.length - 1]; expect(r.channelLength, `${s.id} ${r.id}`).toBeLessThan(r.id === 'k11' ? Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + 800 : p.desk.width); }
      // a tied cable of the left monitor takes a longer path; a spool is needed only from 300 mm of spare length
      const k7 = s.routes.find(r => r.id === 'k7')!; if (3000 - k7.needed >= 300) expect(k7.coil!.spools.length, s.id).toBeGreaterThan(0);
    }
    expect(netsOf(layouts('tidy')[0].channels)).toBeLessThanOrEqual(netsOf(layouts('shortest')[0].channels));
  });
  it('both monitors and the dock have one bundle each, with all the cables that go under the desktop', () => {
    expect(p.rules.mode).toBe('smart'); expect(p.bundles.map(b => b.device)).toEqual(['mon1', 'mon2', 'dock']); for (const b of p.bundles) expect(bundleable(p, b.device).map(c => c.id)).toEqual(b.cables);
    const s = layouts()[0], tied = (l: { device: string; cables: string[] }[]) => l.map(b => `${b.device}: ${b.cables}`).sort(); expect(tied(s.bundles)).toEqual(tied(p.bundles)); expect(s.issues.filter(i => i.code === 'bundle-left')).toEqual([]);
  });
  it('says that without a cable length it cannot choose a spool', () => { expect(layouts()[0].issues.find(i => i.code === 'length-unknown')?.refs).toContain('k16'); });
  it('has no hub, the computer stands at the front edge, and the app chooses the place of the power bricks', () => {
    expect(p.devices.some(d => d.template === 'hub')).toBe(false); expect(p.devices.find(d => d.id === 'pc')!.y).toBe(0);
    for (const id of ['psu1', 'psu2']) expect(p.devices.find(d => d.id === id)).toMatchObject({ zone: 'under', pinned: false, anyRot: true, area: null });
  });
  it('cables leave the channels towards the plugs: none at a device under the desktop turns back or bends tighter than it may', () => {
    const s = layouts()[0], under = new Set(p.devices.filter(d => d.zone === 'under' && !d.strip).map(d => d.id)); let seen = 0;
    for (const r of s.routes.filter(q => q.nodes.length > 1)) for (const [e, l, at, next] of [[p.cables.find(c => c.id === r.id)!.from, [...r.startFree].reverse(), r.nodes[0], r.nodes[1]], [p.cables.find(c => c.id === r.id)!.to, r.endFree, r.nodes[r.nodes.length - 1], r.nodes[r.nodes.length - 2]]] as const) {
      if (!under.has(e.device)) continue; const out = [Math.sign(at[0] - next[0]), Math.sign(at[1] - next[1])] as const, [c, tip, port] = l, k = Math.hypot(...tip.map((v, i) => v - port[i])) || 1;
      const arc = bestArc([c[0] + out[0] * 12.5, c[1] + out[1] * 12.5, c[2]], out, { p: tip, u: tip.map((v, i) => (v - port[i]) / k) as P3, r: p.cables.find(q => q.id === r.id)!.minBend });
      seen++; expect(arc.turn * 180 / Math.PI, `${r.id} ${e.device}`).toBeLessThan(120); expect(arc.ease, `${r.id} ${e.device}`).toBeGreaterThan(0.6);
    }
    expect(seen).toBeGreaterThan(5);
  });
  it('all the cables have a route and the layout passes validation', () => {
    for (const s of layouts()) { expect(s.failed.map(f => f.cable)).toEqual([]); expect(s.issues.filter(i => i.level === 'error')).toEqual([]); expect(validate(p, s, getSystem(p.system))).toEqual([]); }
  });
});
