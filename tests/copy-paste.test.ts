import { describe, expect, it } from 'vitest';
import { addDevice, withOutlets } from '../src/data/connect';
import { grab, paste } from '../src/data/copy';
import { addWired, freshProject, routable } from '../src/data/guide';
import { emptyProject, creatorProject } from '../src/data/sample';
import type { Device, Rect } from '../src/engine/types';

const outs = (d: Device) => d.ports.filter(o => o.dir === 'out'), apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.d <= b.y || b.y + b.d <= a.y;
describe('the width follows the number of sockets', () => {
  const make = (t: string) => { const r = addDevice(emptyProject(), t); return { p: r.project, d: r.project.devices.find(d => d.id === r.id)! }; };
  it.each([['wall-power', 4, 2], ['strip', 8, 5]])('%s: more and back again', (t, up, back) => {
    const { p, d } = make(t), big = withOutlets(p, d, up), small = withOutlets(p, big, back); expect(big.w).toBeGreaterThan(d.w); expect(small.w).toBe(d.w); expect(outs(small)).toHaveLength(back); for (const o of outs(small)) expect(o.offset).toBeLessThan(small.w);
  });
  it('a custom width returns to the entered one', () => { const { p, d } = make('strip'), own = { ...d, w: 412 }; expect(withOutlets(p, withOutlets(p, own, 9), 5).w).toBe(412); });
});
it('a new desk with just a strip has nothing to lay out', () => { expect(routable(freshProject())).toBe(false); expect(routable(addWired(freshProject(), 'monitor').project)).toBe(true); });
describe('copy and paste', () => {
  it('every device of the example is pasted under a new number and name, and the cables stay', () => { const p = creatorProject(); for (const d of p.devices) { const r = paste(p, grab(p, { t: 'device', id: d.id })!), q = r.project.devices.at(-1)!; expect(q.id).toBe(r.id); expect(p.devices.some(o => o.id === q.id || o.name === q.name)).toBe(false); expect(r.project.cables).toBe(p.cables); } });
  it('a strip in a fixed place, an outlet and a leg land beside the original, several times in a row', () => {
    let p = freshProject(); p = { ...p, devices: p.devices.map(d => (d.strip ? { ...d, pinned: true, x: 100, y: 300 } : d)), obstacles: [{ id: 'o1', kind: 'leg', name: 'Leg', x: 40, y: 40, w: 60, d: 60, h: 700, margin: 10 }] };
    for (const [t, id] of [['device', p.devices.find(d => d.strip)!.id], ['device', p.devices.find(d => !d.strip)!.id], ['obstacle', 'o1']] as const) { let c = grab(p, { t, id })!; for (let n = 0; n < 3; n++) { const r = paste(p, c), next = grab(r.project, { t, id: r.id })!; expect(apart(c.o, next.o)).toBe(true); p = r.project; c = next; } }
    expect(p.devices.filter(d => d.strip).every(d => d.pinned)).toBe(true); expect(p.obstacles).toHaveLength(4);
  });
  it('does not copy a cable or an empty selection', () => { const p = creatorProject(); expect(grab(p, null)).toBeNull(); expect(grab(p, { t: 'cable', id: p.cables[0].id })).toBeNull(); });
});
