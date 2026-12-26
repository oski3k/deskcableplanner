import { describe, expect, it } from 'vitest';
import { addDevice, withOutlets } from '../src/data/connect';
import { grab, paste } from '../src/data/copy';
import { addWired, freshProject, routable } from '../src/data/guide';
import { emptyProject, sampleProject } from '../src/data/sample';
import type { Device, Rect } from '../src/engine/types';

const outs = (d: Device) => d.ports.filter(o => o.dir === 'out'), apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.d <= b.y || b.y + b.d <= a.y;
describe('szerokość idzie za liczbą gniazd', () => {
  const make = (t: string) => { const r = addDevice(emptyProject(), t); return { p: r.project, d: r.project.devices.find(d => d.id === r.id)! }; };
  it.each([['wall-power', 4, 2], ['strip', 8, 5]])('%s: więcej i z powrotem', (t, up, back) => {
    const { p, d } = make(t), big = withOutlets(p, d, up), small = withOutlets(p, big, back); expect(big.w).toBeGreaterThan(d.w); expect(small.w).toBe(d.w); expect(outs(small)).toHaveLength(back); for (const o of outs(small)) expect(o.offset).toBeLessThan(small.w);
  });
  it('własna szerokość wraca do wpisanej', () => { const { p, d } = make('strip'), own = { ...d, w: 412 }; expect(withOutlets(p, withOutlets(p, own, 9), 5).w).toBe(412); });
});
it('nowe biurko z samą listwą nie ma czego układać', () => { expect(routable(freshProject())).toBe(false); expect(routable(addWired(freshProject(), 'monitor').project)).toBe(true); });
describe('kopiuj i wklej', () => {
  it('każdy sprzęt przykładu wkleja się pod nowym numerem i nazwą, a kable zostają', () => { const p = sampleProject(); for (const d of p.devices) { const r = paste(p, grab(p, { t: 'device', id: d.id })!), q = r.project.devices.at(-1)!; expect(q.id).toBe(r.id); expect(p.devices.some(o => o.id === q.id || o.name === q.name)).toBe(false); expect(r.project.cables).toBe(p.cables); } });
  it('listwa w stałym miejscu, gniazdko i noga stają obok, kilka razy z rzędu', () => {
    let p = freshProject(); p = { ...p, devices: p.devices.map(d => (d.strip ? { ...d, pinned: true, x: 100, y: 300 } : d)), obstacles: [{ id: 'o1', kind: 'leg', name: 'Leg', x: 40, y: 40, w: 60, d: 60, h: 700, margin: 10 }] };
    for (const [t, id] of [['device', p.devices.find(d => d.strip)!.id], ['device', p.devices.find(d => !d.strip)!.id], ['obstacle', 'o1']] as const) { let c = grab(p, { t, id })!; for (let n = 0; n < 3; n++) { const r = paste(p, c), next = grab(r.project, { t, id: r.id })!; expect(apart(c.o, next.o)).toBe(true); p = r.project; c = next; } }
    expect(p.devices.filter(d => d.strip).every(d => d.pinned)).toBe(true); expect(p.obstacles).toHaveLength(4);
  });
  it('kabla i pustego zaznaczenia nie kopiuje', () => { const p = sampleProject(); expect(grab(p, null)).toBeNull(); expect(grab(p, { t: 'cable', id: p.cables[0].id })).toBeNull(); });
});
