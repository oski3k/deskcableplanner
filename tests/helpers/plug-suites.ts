import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { placeDevices } from '../../src/engine/devices';
import { buildGrid } from '../../src/engine/grid';
import { wired } from '../../src/engine/outlets';
import { cableShapes, draftShapes } from '../../src/engine/paths';
import { drawnAt, plugFit } from '../../src/engine/plugs';
import { solve } from '../../src/engine/solve';
import type { P3, Project } from '../../src/engine/types';
import { multiboard as pack } from '../../src/systems/multiboard';
import { buildScene } from '../../src/three/model';

const hung = -(pack.plate.thickness + pack.holder.back), far = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The smallest distance of a point from a polyline. */
const off = (p: P3, l: P3[]) => Math.min(...l.slice(1).map((b, i) => { const a = l[i], d = b.map((v, k) => v - a[k]), n = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, t = Math.min(1, Math.max(0, d.reduce((s, v, k) => s + v * (p[k] - a[k]), 0) / n)); return far(p, a.map((v, k) => v + d[k] * t) as P3); }));
/** Cable ends on one desk. Layouts take long to compute, so the desks are split into two files. */
export const plugTests = (name: string, p: Project) => describe(`cable ends: ${name}`, () => {
  const g = buildGrid(p, pack), s = solve(p, undefined, 1).solutions[0], shapes = cableShapes(p, s, g, pack), D = p.desk;
  // the layout chooses the strip socket, so ask it and not the project
  const ends = wired(p, s).cables.flatMap(c => ([[c.from, c.plugA, 0], [c.to, c.plugB, 1]] as const).flatMap(([e, plug, k]) => { const d = p.devices.find(q => q.id === e.device)!, at = s.devices.find(q => q.id === e.device), l = shapes.get(c.id); return at && l ? [{ c, d, at, l: k ? [...l].reverse() : l, port: d.ports.find(q => q.id === e.port)!, plug }] : []; }));
  it('a cable starts in the middle of the port and leaves from the end of the plug', () => {
    expect(ends.length).toBeGreaterThan(0);
    for (const { c, d, at, l, port, plug } of ends) { const f = plugFit(p, d, port, at, plug, hung), id = `${c.id} at ${d.id}`; expect(far(l[0], f.p), id).toBeLessThan(0.01); expect(off(f.tip, l), id).toBeLessThan(1.5); for (const v of l) for (const x of v) expect(Number.isFinite(x), id).toBe(true); }
  });
  it('a cable crosses the desktop only in a grommet or outside its outline', () => {
    const hole = (x: number, y: number) => D.cutouts.some(o => x >= o.x - 1 && x <= o.x + o.w + 1 && y >= o.y - 1 && y <= o.y + o.d + 1);
    for (const [id, l] of shapes) for (let i = 1; i < l.length; i++) for (const z of [0, D.thickness]) { const [a, b] = [l[i - 1], l[i]]; if ((a[2] > z) === (b[2] > z)) continue; const k = (a[2] - z) / (a[2] - b[2]), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k; expect(x < 0 || x > D.width || y < 0 || y > D.depth || hole(x, y) || inNotch(p, x, y), `${id} ${x} ${y} ${z}`).toBe(true); }
  });
  it('in the model every cable has two plugs, in the ports of the drawn devices', () => {
    const root = buildScene(p, s, pack), n = new Map<string, number>(); root.updateMatrixWorld(true);
    for (const o of root.children) if (o.userData.kind === 'plug') { const id = o.userData.cable as string; n.set(id, (n.get(id) ?? 0) + 1); const at = new THREE.Vector3().setFromMatrixPosition(o.children[0].matrixWorld).toArray() as P3, l = shapes.get(id)!; expect(Math.min(far(at, l[0]), far(at, l[l.length - 1])), `${id} at ${o.userData.at}`).toBeLessThan(0.01); }
    for (const id of shapes.keys()) expect(n.get(id), id).toBe(2);
    for (const d of p.devices) { const a = drawnAt(d, s, pack.pitch), b = s.devices.find(q => q.id === d.id); if (a && b) expect([a.rect.x, a.rect.y, a.rot]).toEqual([b.rect.x, b.rect.y, b.rot]); }
  });
  it('without a computed layout cables come out of the ports too', () => {
    const { placed } = placeDevices(p, g, pack, 0); for (const [id, l] of draftShapes(p, placed, g)) { const c = p.cables.find(q => q.id === id)!, d = p.devices.find(q => q.id === c.from.device)!; const f = plugFit(p, d, d.ports.find(q => q.id === c.from.port)!, placed.get(d.id)!, c.plugA); expect(far(l[0], f.p), id).toBeLessThan(0.01); }
  });
});
const inNotch = (p: Project, x: number, y: number) => { const { shape, notch: n, width: W } = p.desk; return shape === 'L' && y <= n.d + 1 && (n.side === 'left' ? x <= n.w + 1 : x >= W - n.w - 1); };
