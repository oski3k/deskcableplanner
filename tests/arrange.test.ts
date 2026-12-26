import { describe, expect, it } from 'vitest';
import { Box3 } from 'three';
import { arrangeIssues, besideMonitor, clash, clashParts, duplicate, facing, freeSpot, magnet, seatOf, settle, turned } from '../src/engine/arrange';
import { device, emptyProject, cable } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
import { DEVICES } from '../src/data/presets';
import { footprint, placeDevices, portWorld } from '../src/engine/devices';
import { buildGrid, OBSTACLE } from '../src/engine/grid';
import { depth, outline, placedSolids, rectPoly, segPoly, solids } from '../src/engine/shape';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { signature } from '../src/state/store';
import { buildScene } from '../src/three/model';
import { multiboard } from '../src/systems/multiboard';
import type { Device, Project } from '../src/engine/types';

const mid = (d: Device) => { const f = footprint(d); return [d.x + f.w / 2, d.y + f.d / 2]; };
const desk = (devices: Device[]): Project => { const p = emptyProject(); p.desk.width = 1600; p.desk.depth = 800; p.devices = devices; return p; };
const codes = (p: Project) => arrangeIssues(p).map(i => i.code);

describe('any angle', () => {
  it('quarter turns give the same numbers as before, and 45° the real outline', () => {
    const d = device('monitor', 'm', 'M', 100, 200);
    expect(footprint({ ...d, rot: 90 })).toEqual({ w: 200, d: 610 }); expect(footprint({ ...d, rot: 180 })).toEqual({ w: 610, d: 200 });
    const f = footprint({ ...d, rot: 45 }); expect(f.w).toBeCloseTo((610 + 200) * Math.SQRT1_2, 6); expect(f.d).toBeCloseTo(f.w, 6);
  });
  it('rotation does not move the centre, also after a full turn', () => {
    let d = device('monitor', 'm', 'M', 300, 200); const [x, y] = mid(d); for (let i = 0; i < 24; i++) d = { ...d, ...turned(d, d.rot + 15) };
    expect(d.rot).toBe(0); expect(mid(d)[0]).toBeCloseTo(x, 0); expect(mid(d)[1]).toBeCloseTo(y, 0);
  });
  it('the port and plug direction pass smoothly through all angles', () => {
    const d = device('monitor', 'm', 'M', 0, 0), o = d.ports[0];
    for (let r = 0; r < 360; r++) {
      const at = (q: number) => { const f = footprint(d, q), rect = { x: 500 - f.w / 2, y: 400 - f.d / 2, ...f }; return portWorld(d, o, rect, q); }, a = at(r), b = at((r + 1) % 360);
      expect(Math.hypot(a.x - b.x, a.y - b.y), `${r}`).toBeLessThan(3); expect(Math.hypot(...a.u!)).toBeCloseTo(1, 9); expect(a.u![0] * b.u![0] + a.u![1] * b.u![1]).toBeGreaterThan(0.999);
    }
  });
  it('a save keeps the angle and the new fields, and an old project is read unchanged', () => {
    const p = desk([device('monitor', 'm', 'M', 1, 2, { rot: 37, lift: 40, fixed: true, curve: 1500, arm: { x: 700, w: 55, d: 80 } })]); p.desk.seat = { x: 650, y: -300 };
    expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const old = JSON.parse(JSON.stringify(benchProject())); delete old.desk.seat; for (const d of old.devices) for (const k of ['lift', 'fixed', 'round', 'curve', 'arm']) delete d[k];
    expect(readProject(old)).toEqual(benchProject());
    expect(readProject({ ...old, devices: [{ ...old.devices[0], rot: -45 }, { ...old.devices[1], rot: 'x' }] }).devices.map(d => d.rot)).toEqual([315, 0]);
  });
  it('the seat position and a lock do not invalidate the layout, but an angle does', () => {
    const p = benchProject(), s = signature(p); expect(signature({ ...p, desk: { ...p.desk, seat: { x: 1, y: 2 } } })).toBe(s); expect(signature({ ...p, devices: p.devices.map(d => ({ ...d, fixed: true })) })).toBe(s);
    expect(signature({ ...p, devices: p.devices.map(d => ({ ...d, rot: 45 })) })).not.toBe(s);
  });
});

describe('polygons', () => {
  it('touching is not a collision, and overlap is measured in millimetres', () => {
    const a = rectPoly({ x: 0, y: 0, w: 10, d: 10 }); expect(depth(a, rectPoly({ x: 10, y: 0, w: 5, d: 5 }))).toBe(0); expect(depth(a, rectPoly({ x: 7, y: 0, w: 9, d: 9 }))).toBeCloseTo(3, 9);
    const o = outline({ w: 100, d: 10 }, { x: 0, y: 0, ...footprint(device('custom', 'c', 'C', 0, 0, { w: 100, d: 10 }), 45) }, 45); expect(segPoly(0, 77, 40, 40, o)).toBe(true); expect(segPoly(0, 77, 20, 60, o)).toBe(false);
  });
});

describe('arranging', () => {
  it('a monitor on the left facing the person has a positive angle, on the right a mirrored one', () => {
    const l = device('monitor', 'l', 'L', 0, 400), r = device('monitor', 'r', 'R', 990, 400), p = desk([l, r]); const a = facing(p, l), b = facing(p, r); expect(a).toBeGreaterThan(20); expect(a).toBeLessThan(70); expect(a + b).toBe(360);
    expect(facing({ ...p, desk: { ...p.desk, seat: { x: 305, y: -250 } } }, l)).toBe(0); expect(seatOf(p)).toEqual({ x: 800, y: -250 });
  });
  it('a second and third monitor stand beside the first, touch at the corners and overlap nothing', () => {
    let p = desk([]); for (const id of ['a', 'b', 'c']) p = { ...p, devices: [...p.devices, settle(p, device('monitor', id, id, 0, 0, { w: 540 }))] };
    expect(p.devices[0].rot).toBe(0); expect(new Set(p.devices.slice(1).map(d => (d.rot > 180 ? 'right' : 'left'))).size).toBe(2); expect(codes(p)).toEqual([]);
    expect(besideMonitor(desk([]), p.devices[0])).toBeNull();
  });
  it('collisions take height into account', () => {
    const m = device('monitor', 'm', 'M', 500, 500), key = device('keyboard', 'k', 'K', 520, 375), box = device('custom', 'b', 'B', 730, 560, { h: 60 });
    expect(clash(m, key)).toBe(false); expect(clash(m, box)).toBe(true); expect(clash(m, { ...box, x: 520 })).toBe(false);
    expect(codes(desk([device('speaker', 'a', 'A', 300, 400), device('speaker', 'b', 'B', 300, 400)]))).toEqual(['clash']);
    expect(codes(desk([device('mat', 'p', 'P', 400, 20), device('keyboard', 'k', 'K', 520, 60), device('mouse', 'y', 'Y', 1000, 80)]))).toEqual([]);
    expect(codes(benchProject())).toEqual([]);
  });
  it('warns about an edge, a wall, a grommet and a clamp', () => {
    expect(codes(desk([device('speaker', 'a', 'A', -60, 300)]))).toEqual(['edge']); expect(codes(desk([device('speaker', 'a', 'A', -400, 300)]))).toEqual(['off-desk']);
    expect(codes(desk([device('speaker', 'a', 'A', 300, 640, { lift: 100, h: 60, d: 260 })]))).toEqual(['wall']);
    const p = desk([device('speaker', 'a', 'A', 300, 500)]); p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 330, y: 560, w: 60, d: 60 }]; expect(codes(p)).toEqual(['covered']);
    expect(codes(desk([device('monitor', 'a', 'A', 300, 500, { arm: { x: 10, w: 60, d: 90 } })]))).toEqual(['clamp']);
  });
  it('every template added in turn to an empty large desk finds a place without a collision', () => {
    let p = desk([]); p.desk.width = 2400; p.desk.depth = 1000; for (const t of DEVICES) p = { ...p, devices: [...p.devices, settle(p, { ...t.make(), id: t.id, name: t.id, x: 0, y: 0 })] };
    expect(arrangeIssues(p).map(i => i.code + i.refs)).toEqual([]);
  });
  it('a copy stands beside the original, and snapping pulls to an edge, an axis and a corner', () => {
    const a = device('speaker', 'a', 'A', 300, 400), p = desk([a]), b = duplicate(p, a, 'b', 'B'); expect(clash(a, b)).toBe(false); expect(b.id).toBe('b');
    expect(magnet(p, b, 453, 404, 10)).toMatchObject({ x: 450, y: 400 }); expect(magnet(p, b, 722, 300, 10).x).toBe(725); expect(magnet(p, b, 4, 300, 10).x).toBe(0); expect(magnet(p, b, 600, 200, 10)).toMatchObject({ x: 600, y: 200, guides: [] });
    expect(freeSpot(p, { ...b, x: 300, y: 400 })).not.toMatchObject({ x: 300, y: 400 });
  });
});

describe('the engine at an angle', () => {
  it('an arm blocks the grid under its clamp', () => {
    const p = desk([device('monitor', 'm', 'M', 500, 500, { arm: { x: 800, w: 60, d: 90 } })]), g = buildGrid(p, multiboard), i = Math.floor((800 - g.ox) / g.p); expect(g.s[(g.ny - 1) * g.nx + i]).toBe(OBSTACLE); expect(g.s[(g.ny - 6) * g.nx + i]).not.toBe(OBSTACLE);
  });
  it('a printed holder knows only quarter turns, a custom mount any angle', () => {
    const p = desk([device('hub', 'a', 'A', 300, 300, { pinned: true, rot: 40 }), device('hub', 'b', 'B', 800, 300, { pinned: true, rot: 40, mount: 'own' })]), r = placeDevices(p, buildGrid(p, multiboard), multiboard, 0);
    expect(r.issues).toEqual([]); expect(r.placed.get('a')!.rot).toBe(0); expect(r.placed.get('b')!.rot).toBe(40);
  });
  it('a layout with monitors, a power brick and a strip at an angle passes validation', () => {
    for (const rot of [15, 45, 133, 250, 315]) {
      const p = desk([device('strip', 's', 'Power strip', 700, 300, { pinned: true, rot, mount: 'own' }), device('wall-power', 'w', 'Wall outlet', 1200, 850), device('monitor', 'm', 'Monitor', 100, 250, { rot: 45 }), device('monitor', 'n', 'On an arm', 800, 500, { rot, arm: { x: 1100, w: 60, d: 90 } }), device('hub', 'h', 'Hub', 300, 500, { pinned: true, rot, mount: 'own' }), device('psu', 'z', 'Power brick', 0, 0)]);
      p.cables = [cable('strip-lead', 'k1', 'Power strip', 'w.o1', 's.in'), cable('c13', 'k2', 'M', 's.out1', 'm.ac'), cable('c13', 'k3', 'N', 's.out2', 'n.ac'), cable('usbc', 'k4', 'H', 'h.p1', 'm.usb'), cable('flat', 'k5', 'Z', 's.out4', 'z.ac')];
      const r = solve(p, undefined, 2); expect(r.solutions.length).toBeGreaterThan(0); for (const s of r.solutions) { expect(validate(p, s, multiboard), `${rot}`).toEqual([]); expect(s.failed.map(f => f.issue.text), `${rot}`).toEqual([]); }
    }
  }, 60000);
  it('the solids of every template are convex and wound in one direction', () => {
    for (const t of DEVICES) for (const s of solids({ ...t.make(), id: 'x', name: 'x', x: 0, y: 0 })) { expect(s.z1).toBeGreaterThan(s.z0); s.p.forEach((a, i) => { const b = s.p[(i + 1) % s.p.length], c = s.p[(i + 2) % s.p.length]; expect((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), t.id).toBeGreaterThanOrEqual(-1e-6); }); }
  });
});

describe('new behaviour', () => {
  it('marks only the parts that overlap', () => {
    const m = device('monitor', 'm', 'M', 500, 500), p = desk([m, device('custom', 'b', 'B', 730, 560, { h: 60 }), device('speaker', 's', 'S', 100, 100)]), c = clashParts(p);
    expect([...c.keys()].sort()).toEqual(['b', 'm']); expect(c.get('m')!.length).toBeLessThan(solids(m).length); expect(clashParts(benchProject()).size).toBe(0);
  });
  it('a tall device does not place itself in front of a screen or on a mat', () => {
    let p = desk([]); p.desk.width = 1800; for (const [i, id] of ['monitor', 'mat', 'pc-desk', 'headphones', 'nas', 'mic'].entries()) { const t = DEVICES.find(x => x.id === id)!; p = { ...p, devices: [...p.devices, settle(p, { ...t.make(), id: `${i}`, name: id, x: 0, y: 0 })] }; }
    const [m, mat, ...rest] = p.devices, box = (d: Device) => { const f = footprint(d); return rectPoly({ x: d.x, y: d.y, ...f }); };
    for (const d of rest) { expect(depth(box(d), box(mat)), d.name).toBeLessThan(2); const [x, y] = mid(d); expect(y < mid(m)[1] && x > m.x && x < m.x + footprint(m).w, d.name).toBe(false); }
  });
  it('a device on the desktop in the 3D model fits its outline, and an arm reaches the screen', () => {
    // The lamp and router stick out on purpose: the arm and antennas exist only in the model.
    for (const t of DEVICES.filter(x => x.make().zone === 'top' && !['lamp', 'router'].includes(x.id))) for (const rot of [0, 45, 200]) {
      const d: Device = { ...t.make(), id: 'q', name: 'q', x: 500, y: 250, rot, lift: t.id === 'nas' ? 80 : 0 }, p = desk([d.arm ? { ...d, arm: { ...d.arm, x: 700 } } : d]), root = buildScene(p, null, multiboard, { gear: true }), f = footprint(d), own = root.children.filter(o => o.userData.device === 'q');
      expect(own.length, t.id).toBeGreaterThan(0); const b = new Box3(); own.forEach(o => b.expandByObject(o, true)); const P = placedSolids(d, { x: d.x, y: d.y, ...f }, rot), X = P.flatMap(q => q.p.map(v => v[0])), Y = P.flatMap(q => q.p.map(v => v[1])), x0 = Math.min(500, ...X), x1 = Math.max(500 + f.w, ...X), y0 = Math.min(250, ...Y), y1 = Math.max(250 + f.d, ...Y), top = Math.max(d.lift + d.h, ...P.map(q => q.z1)); const slack = d.lift ? 16 : t.id === 'printer' ? 62 : 6;
      expect(b.min.x, `${t.id} ${rot}`).toBeGreaterThan(x0 - slack); expect(b.max.x, `${t.id} ${rot}`).toBeLessThan(x1 + slack); expect(b.min.y, `${t.id} ${rot}`).toBeGreaterThan(y0 - slack); expect(b.max.y, `${t.id} ${rot}`).toBeLessThan(y1 + slack);
      expect(b.max.z, t.id).toBeLessThan(p.desk.thickness + top + 6); expect(root.children.some(o => o.userData.arm === 'q')).toBe(!!d.arm);
    }
  });
});
