import { describe, expect, it } from 'vitest';
import { addDevice } from '../src/data/connect';
import { myDesk } from '../src/data/myDesk';
import { cable, device, emptyProject } from '../src/data/sample';
import { clash } from '../src/engine/arrange';
import { footprint, inArea, portWorld } from '../src/engine/devices';
import { solve } from '../src/engine/solve';
import type { Device, P3, Project } from '../src/engine/types';
import { polyLen } from '../src/engine/util';
import { validate } from '../src/engine/validate';
import { decodeProject, encodeProject, readProject } from '../src/state/io';
import { multiboard } from '../src/systems/multiboard';

/** Angles, heights and arms together with cable lengths and chosen places. */
const desk = (monitor: Partial<Device> = {}, strip: Partial<Device> = {}): Project => {
  const p = emptyProject(); p.desk.width = 1600; p.desk.depth = 800;
  p.devices = [device('strip', 's', 'Power strip', 0, 0, strip), device('wall-power', 'w', 'Wall outlet', 1200, 800 + p.desk.wallGap), device('monitor', 'm', 'Monitor', 300, 450, monitor), device('speaker', 'g', 'Speaker', 1200, 500, { rot: 330 })];
  p.cables = [cable('strip-lead', 'k1', 'Power strip', 'w.o1', 's.in'), cable('c13', 'k2', 'Monitor', 's.out1', 'm.ac'), cable('flat', 'k3', 'Speaker', 's.out2', 'g.ac')]; return p;
};
const run = (p: Project) => { const r = solve(p, undefined, 2); for (const s of r.solutions) { expect(validate(p, s, multiboard)).toEqual([]); expect(s.failed).toEqual([]); } return r.solutions[0]; };
const path = (p: Project, id: string): P3[] => { const r = run(p).routes.find(q => q.id === id)!; return r.direct ? r.startFree : r.endFree; };

describe('angle and height versus cable length', () => {
  it('a cable ends in the port of a monitor: on a foot, higher, at an angle and on an arm', () => {
    for (const q of [{}, { lift: 120 }, { rot: 35 }, { rot: 215, lift: 60 }] as Partial<Device>[]) {
      const p = desk(q), d = p.devices[2], l = path(p, 'k2'), end = l[l.length - 1]; expect(end[2]).toBeCloseTo(p.desk.thickness + d.lift + d.h * 0.44, 6);
      const s = run(p).devices.find(o => o.id === 'm')!, w = portWorld(d, d.ports.find(o => o.id === 'ac')!, s.rect, s.rot); expect(end[0]).toBeCloseTo(w.x, 6); expect(end[1]).toBeCloseTo(w.y, 6);
    }
    const p = desk({ rot: 20, arm: { x: 900, w: 60, d: 90 } }), l = path(p, 'k2'); expect(l[l.length - 1][2]).toBeCloseTo(p.desk.thickness + p.devices[2].h * 0.44, 6); expect(l.some(q => Math.abs(q[0] - 900) < 1e-6 && Math.abs(q[2] - p.desk.thickness - 5) < 1e-6)).toBe(true);
  });
  it('a monitor 100 mm higher needs a cable 100 mm longer', () => { const need = (lift: number) => run(desk({ lift })).routes.find(r => r.id === 'k2')!.length; expect(need(100) - need(0)).toBeCloseTo(100, 3); });
  it('a cable over the desktop goes from port to port, also from an arm', () => {
    for (const arm of [null, { x: 900, w: 60, d: 90 }]) {
      const p = desk({ rot: 30, lift: 50, arm }); p.devices.push(device('laptop', 'l', 'Laptop', 1000, 100, { rot: 340 })); p.cables.push({ ...cable('hdmi', 'k9', 'Video', 'l.hdmi', 'm.dp'), way: 'free' });
      const r = run(p).routes.find(q => q.id === 'k9')!; expect(r.why).toBe('chosen'); expect(r.length).toBeCloseTo(polyLen(r.startFree) + polyLen(r.endFree), 3); expect(r.startFree[r.startFree.length - 1][2]).toBeCloseTo(p.desk.thickness + 50 + p.devices[2].h * 0.44, 6);
    }
  });
});

describe('angle versus a place chosen by the app', () => {
  it('a strip mounted its own way keeps its angle, and the app finds the place', () => { const p = desk({}, { mount: 'own', rot: 30, anyRot: false, area: 'left-back' }), at = run(p).devices.find(d => d.id === 's')!; expect(at.rot).toBe(30); expect(inArea(p, at.outer, 'left-back')).toBe(true); });
  it('in a printed holder the angle falls back to a quarter turn', () => { expect(run(desk({}, { rot: 100, anyRot: false })).devices.find(d => d.id === 's')!.rot).toBe(90); });
});

describe('saving and adding', () => {
  it('a file and a link keep all the fields at once', async () => {
    const p = desk({ rot: 37, lift: 40, fixed: true, curve: 1500, arm: { x: 700, w: 55, d: 80 } }, { area: 'right-back', anyRot: false, rot: 90 }); p.cables[1] = { ...p.cables[1], owned: 1500, way: 'free' }; p.desk.seat = { x: 650, y: -300 };
    expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); expect(await decodeProject(await encodeProject(p))).toEqual(p);
  });
  it('a device added in the cable form has the same name and place as one added from the list', () => { let p = emptyProject(); for (const t of ['monitor', 'monitor', 'speaker', 'speaker']) p = addDevice(p, t).project; expect(new Set(p.devices.map(d => d.name)).size).toBe(4); expect(p.devices[1].rot).not.toBe(0); });
  it('a second monitor fits on the desktop, and a first one placed by hand stays put', () => {
    for (const W of [1200, 1400, 1600, 2000]) { let p = emptyProject(); p.desk.width = W; for (const t of ['monitor', 'monitor']) p = addDevice(p, t).project; const [a, b] = p.devices; expect(clash(a, b)).toBe(false); if (W > 1200) for (const d of [a, b]) { expect(d.x).toBeGreaterThanOrEqual(0); expect(d.x + footprint(d).w).toBeLessThanOrEqual(W); } }
    let p = addDevice(emptyProject(), 'monitor').project; p.devices[0].x += 35; const x = p.devices[0].x; p = addDevice(p, 'monitor').project; expect(p.devices[0].x).toBe(x);
  });
  it('the description of your own desk combines rotation with an area', () => {
    const r = myDesk({ desktop: { width: 1400, depth: 700, thickness: 25 }, devices: [{ id: 's', template: 'strip', area: 'back right', rotation: 90 }, { id: 'w', template: 'wall-power', x: 200, y: 740 }], cables: [{ name: 'L', template: 'strip-lead', from: 'w.o1', to: 's.in', owned_mm: 3000 }], printer: 'bambu-256' });
    expect(r.missing).toEqual([]); expect(r.project!.devices[0]).toMatchObject({ area: 'right-back', rot: 90, anyRot: false, pinned: false }); expect(r.project!.cables[0].owned).toBe(3000);
  });
});
