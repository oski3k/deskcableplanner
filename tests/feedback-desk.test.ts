import { describe, expect, it } from 'vitest';
import { autowire } from '../src/data/autowire';
import { onWall } from '../src/data/connect';
import { gaps } from '../src/data/gaps';
import { addWired, freshProject, setFeeds, stood } from '../src/data/guide';
import { clash } from '../src/engine/arrange';
import { portWorld } from '../src/engine/devices';
import { solve } from '../src/engine/solve';
import { readProject } from '../src/state/io';
import type { Project } from '../src/engine/types';

const add = (...t: string[]) => { const f = freshProject(); return t.reduce((p, k) => addWired(p, k).project, onWall({ ...f, desk: { ...f.desk, width: 1800, depth: 800 } })); };
const tpl = (p: Project, id: string) => p.devices.find(d => d.id === id)!.template, dev = (p: Project, t: string) => p.devices.find(d => d.template === t)!;
const pairs = (p: Project) => p.cables.map(c => `${tpl(p, c.from.device)}>${tpl(p, c.to.device)}`).sort(), screens = (p: Project) => pairs(p).filter(q => q.endsWith('>monitor') && !q.startsWith('strip'));
const sound = (p: Project) => { const e = p.cables.flatMap(c => [c.from, c.to].map(q => `${q.device}.${q.port}`)); expect(new Set(e).size).toBe(e.length); };

describe('a laptop in a vertical stand, a 49-inch monitor on two cables and a dock under the desk', () => {
  const base = add('laptop-stand', 'dock', 'monitor-49'), p = setFeeds(base, dev(base, 'monitor').id, 2).project;
  it('the cables are the usual ones and the dock feeds both inputs', () => {
    expect(pairs(p)).toEqual(['dock>laptop', 'dock>monitor', 'dock>monitor', 'strip>dock', 'strip>monitor', 'wall-power>strip']); sound(p); expect(gaps(p)).toEqual([]); expect(autowire(p).added).toEqual([]);
    expect(p.devices.some((a, i) => p.devices.slice(i + 1).some(b => clash(a, b)))).toBe(false);
  });
  it('the order of adding does not change the cables', () => {
    for (const l of [['monitor-49', 'laptop-stand', 'dock'], ['dock', 'monitor-49', 'laptop-stand'], ['laptop-stand', 'monitor-49', 'dock']]) { const q = add(...l), r = setFeeds(q, dev(q, 'monitor').id, 2).project; expect(pairs(r), l.join()).toEqual(pairs(p)); }
    // two cables chosen before the dock is added
    const q = add('laptop-stand', 'monitor-49'), two = setFeeds(q, dev(q, 'monitor').id, 2); expect(screens(two.project)).toEqual(['laptop>monitor']); expect(two.notes.join()).toContain('only one of its two'); expect(gaps(two.project)).toHaveLength(1); expect(pairs(addWired(two.project, 'dock').project)).toEqual(pairs(p));
  });
  it('the layout works and the dock hangs under the desk', () => {
    const s = solve(p).solutions[0]; expect(s.failed).toEqual([]); expect(s.ok).toBe(true); expect(s.routes).toHaveLength(p.cables.length); expect(s.devices.find(d => d.id === dev(p, 'dock').id)?.holder).toBeTruthy();
  }, 60000);
  it('one cable again removes only the second one', () => {
    const r = setFeeds(p, dev(p, 'monitor').id, 1); expect(screens(r.project)).toEqual(['dock>monitor']); expect(r.project.cables).toHaveLength(p.cables.length - 1); expect(dev(r.project, 'monitor')).not.toHaveProperty('feeds');
  });
  it('another monitor gets its first cable before the wide one gets its second', () => {
    const q = add('pc-floor', 'monitor-49', 'monitor'), none = { ...q, cables: q.cables.filter(c => c.kind !== 'video'), devices: q.devices.map(d => (d.w === 1200 ? { ...d, feeds: 2 as const } : d)) }, r = autowire(none).project;
    expect(new Set(r.cables.filter(c => c.kind === 'video').map(c => c.to.device)).size).toBe(2);
  });
  it('when the laptop is gone, both cables move to the computer with their lengths', () => {
    const lap = dev(p, 'laptop').id, q = { ...p, devices: p.devices.filter(d => d.id !== lap), cables: p.cables.filter(c => c.from.device !== lap && c.to.device !== lap).map(c => (c.kind === 'video' ? { ...c, owned: 2000 } : c)) }, r = addWired(q, 'pc-floor').project;
    expect(screens(r)).toEqual(['pc-floor>monitor', 'pc-floor>monitor']); expect(r.cables.filter(c => c.kind === 'video').map(c => c.owned)).toEqual([2000, 2000]);
  });
  it('closing and opening a laptop keeps its size, centre and cables', () => {
    const q = add('laptop', 'monitor'), a = dev(q, 'laptop'), b = stood(a, true), c = stood(b, false);
    expect([b.d, b.h, b.upright]).toEqual([330, 240, true]); expect(c).toEqual(a); expect(b.ports.map(o => o.id)).toEqual(a.ports.map(o => o.id));
    const z = b.ports.map(o => portWorld(b, o, { x: b.x, y: b.y, w: b.w, d: b.d }, 0).z); expect(new Set(z).size).toBe(z.length); expect(Math.min(...z)).toBeGreaterThan(20); expect(Math.max(...z)).toBeLessThan(b.h);
  });
  it('a file and a link keep the new settings', () => { expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); });
});
