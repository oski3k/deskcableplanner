import * as THREE from 'three';
import { onMonitor } from '../engine/arrange';
import { bundleKey, channelKey, dropParts, holderKey, plateKey, spoolKey } from '../engine/bom';
import { placedNow, usedPorts } from '../engine/devices';
import { baseZ, drawnAt, plugFit } from '../engine/plugs';
import { monitorParts, toDesk } from '../engine/shape';
import { buildGrid, notchRect } from '../engine/grid';
import { wired } from '../engine/outlets';
import { screwFor } from '../engine/screws';
import { bundleShape, cableShapes } from '../engine/paths';
import { spoolCorner } from '../engine/spools';
import type { BomRow, Cable, Cell, DropInst, P3, PlateInst, Project, Solution } from '../engine/types';
import type { SystemPack } from '../systems/types';
import { cord, fdm, perItem, plain, wood } from './materials';
import { plugObject } from './plug';
import { deskGeometry, gear, monitorArm, obstacle, riser } from './gear';
import { box, braidGeometry, chainBaseGeometry, channelGeometry, linkGeometry, sleeveGeometry, edgeGeometry, holderGeometry, loft, nodeGeometry, nodeLite, ringGeometry, ringLite, screwGeometry, share, snapGeometry, kept, snapLite, spoolGeometry, weld, type V2 } from './shapes';

const BOARD = 0x1b1c1e, WHITE = 0xf3f2ef, BRAID = 0x3a3c40;
/** A polyline as a curve for the cable tube. The points are already dense and smoothed. */
class Poly extends THREE.Curve<THREE.Vector3> {
  private l: number[] = [0];
  constructor(private p: P3[]) { super(); for (let i = 1; i < p.length; i++) this.l.push(this.l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); }
  get total() { return this.l[this.l.length - 1]; }
  override getPoint(t: number, v = new THREE.Vector3()) { const L = this.l, s = t * this.total; let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } const k = (s - L[a]) / (L[b] - L[a] || 1), p = this.p[a], q = this.p[b]; return v.set(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k); }
  override getPointAt(t: number, v?: THREE.Vector3) { return this.getPoint(t, v); }
}
const glassy = (m: THREE.MeshStandardMaterial) => { m.transparent = true; m.opacity = 0.38; m.depthWrite = false; return m; };
const steel = () => plain(0xd4d6d9, 0.36, 0.55), dark = () => plain(0x050505, 0.8);

/** Devices and desk legs computed once. A copy gets its own materials, because every part fades separately. */
const bodies = new Map<string, THREE.Object3D>();
function body<T extends THREE.Object3D>(key: unknown[], make: () => T): T {
  const k = JSON.stringify(key); let o = bodies.get(k); if (!o) { if (bodies.size > 200) bodies.clear(); o = make(); o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh) m.geometry = weld(m.geometry); }); bodies.set(k, o); }
  const c = o.clone(true); c.traverse(q => { const m = q as THREE.Mesh, a = m.material as THREE.MeshStandardMaterial; if (m.isMesh) { m.geometry = share(m.geometry); m.material = plain(a.color.getHex(), a.roughness, a.metalness); } }); return c as T;
}
/** A remembered solid running along a line: computed again only when the line changes. */
const along = (id: string, line: Poly, p: P3[], make: () => THREE.BufferGeometry) => { let h = 0; for (const a of p) for (const v of a) h = (Math.imul(h, 16777619) ^ Math.round(v * 1e3)) | 0; return kept(`${id}:${p.length}:${h}:${line.total}`, make); };
const tube = (id: string, line: Poly, p: P3[], n: number, r: number) => along(`tube:${id}:${n}:${r}`, line, p, () => new THREE.TubeGeometry(line, n, r, 12));

/** What to show. Without options: the whole layout. `ids` and `cables` limit the parts (assembly steps), `board` draws just the grid, `gear: false` skips devices. */
export interface SceneOptions { ids?: Set<string>; cables?: Set<string>; board?: Cell[]; gear?: boolean; /** the layout that device positions come from when the channels are not drawn */ at?: Pick<Solution, 'devices'> | null; /** indicative courses of the cables when there is no layout yet */ draft?: Map<string, P3[]>; /** a transparent desktop, so that the cables under it are visible from above */ glass?: boolean }

export const deskOutline = (pr: Project): V2[] => { const D = pr.desk, n = notchRect(pr); return !n ? [[0, 0], [D.width, 0], [D.width, D.depth], [0, D.depth]] : D.notch.side === 'left' ? [[n.w, 0], [D.width, 0], [D.width, D.depth], [0, D.depth], [0, n.d], [n.w, n.d]] : [[0, 0], [n.x, 0], [n.x, n.d], [D.width, n.d], [D.width, D.depth], [0, D.depth]]; };

/**
 * An indicative model built only from dimensions and from the instances of the layout.
 * Axes as in the data: x to the right, y to the back, z up, 0 is the underside of the desktop.
 * Every print has `id` and `key` from the parts list in userData. A test compares them with the list piece by piece.
 */
export function buildScene(pr: Project, s: Solution | null, pack: SystemPack, o: SceneOptions = {}): THREE.Group {
  if (s) pr = wired(pr, s); const root = new THREE.Group(), g = buildGrid(pr, pack), P = g.p, th = pack.plate.thickness, D = pr.desk, on = (id: string) => !o.ids || o.ids.has(id);
  const add = <T extends THREE.Object3D>(q: T, data: Record<string, unknown>) => { q.userData = data; root.add(q); return q; };
  // The shapes depend only on the pack and the given dimensions, so the same data in the key is the same shape.
  const get = (k: unknown[], make: () => THREE.BufferGeometry) => kept(JSON.stringify([pack.id, ...k]), make), pair = <A extends string, B extends string>(k: unknown[], names: readonly [A, B], make: () => Record<A | B, THREE.BufferGeometry>) => { let v: Record<A | B, THREE.BufferGeometry> | null = null; return Object.fromEntries(names.map(n => [n, get([...k, n], () => (v ??= make())[n])])) as Record<A | B, THREE.BufferGeometry>; };
  const many = (geo: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, l: THREE.Matrix4[], data: Record<string, unknown>, lite?: THREE.BufferGeometry) => { if (!l.length && data.kind !== 'plates') return; const aV = new THREE.InstancedBufferAttribute(new Float32Array(l.length), 1); geo.setAttribute('aV', aV); lite?.setAttribute('aV', aV); const q = new THREE.InstancedMesh(geo, perItem(m), l.length); l.forEach((x, i) => q.setMatrixAt(i, x)); q.frustumCulled = false; add(q, lite ? { ...data, lite } : data); };

  // The desktop is drawn last: wood is the most expensive, and parts cover most of it anyway.
  add(new THREE.Mesh(deskGeometry(deskOutline(pr), D.cutouts, D.thickness), o.glass ? glassy(wood()) : wood()), { kind: 'desk', glass: !!o.glass }).renderOrder = 1;
  for (const c of D.cutouts) {
    const cx = c.x + c.w / 2, cy = c.y + c.d / 2, R = c.w / 2;
    if (c.round && c.kind === 'grommet') add(new THREE.Mesh(loft(64, [[R - 3.4, -1.4], [R + 4, -1.4], [R + 4.6, 0], [R - 0.2, 0], [R - 0.2, D.thickness], [R + 4.6, D.thickness], [R + 4, D.thickness + 1.6], [R - 3.4, D.thickness + 1.6]], 0, true).scale(1, c.d / c.w, 1).translate(cx, cy, 0), plain(0x24262a, 0.55)), { kind: 'desk' });
    // The dark inside of a hole seen from each side separately.
    for (const side of ['below', 'above']) add(new THREE.Mesh(c.round ? loft(48, [[R, 0], [0.01, 0]]).scale(1, c.d / c.w, 1).translate(cx, cy, side === 'below' ? D.thickness + 1 : -1) : box(c.x, c.y, side === 'below' ? D.thickness : -1.4, c.w, c.d, side === 'below' ? D.thickness + 0.4 : -1, 3, 0), plain(0x17181b, 0.7)), { kind: 'cap', side });
  }
  for (const b of pr.obstacles) add(body(['obstacle', b.kind, b.x, b.y, b.w, b.d, b.h], () => obstacle(b.kind, b)), { kind: 'obstacle', obstacle: b.id });

  const plates: Pick<PlateInst, 'id' | 'i' | 'j' | 'spec' | 'screws'>[] = s ? s.plates.filter(p => on(p.id)) : [], own = new Map<string, string>();
  for (const p of plates) for (let a = 0; a < p.spec.nx; a++) for (let b = 0; b < p.spec.ny; b++) own.set(`${p.i + a},${p.j + b}`, p.id);
  if (o.board) for (const c of o.board) own.set(String(c), '');
  if (own.size) {
    const M = (x: number, y: number, id: string) => { const p = id ? by.get(id) : undefined; if (!p) return new THREE.Matrix4().makeTranslation(g.ox + x * P, g.oy + y * P, 0); const cx = p.i + p.spec.nx / 2, cy = p.j + p.spec.ny / 2; return new THREE.Matrix4().makeTranslation(g.ox + (cx + (x - cx) * (1 - 0.014 / p.spec.nx)) * P, g.oy + (cy + (y - cy) * (1 - 0.014 / p.spec.ny)) * P, 0); };
    const by = new Map(plates.map(p => [p.id, p])), ring: THREE.Matrix4[] = [], ids: string[] = [], node: THREE.Matrix4[] = [], nid: string[] = [], rim: THREE.Matrix4[][] = [[], [], [], []], rid: string[][] = [[], [], [], []], seen = new Set<string>();
    for (const [k, id] of own) {
      const [i, j] = k.split(',').map(Number); ring.push(M(i + 0.5, j + 0.5, id)); ids.push(id);
      for (const [x, y] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) {
        const v = `${x},${y}`; if (seen.has(v)) continue; seen.add(v);
        const c = [`${x},${y}`, `${x - 1},${y}`, `${x - 1},${y - 1}`, `${x},${y - 1}`].map(q => own.get(q)), n = c.filter(q => q !== undefined).length, first = c.find(q => q !== undefined)!;
        if (n >= 3) { node.push(M(x, y, first)); nid.push(first); } else if (n === 2) { const has = (a: number, b: number) => c[a] !== undefined && c[b] !== undefined, d = has(0, 1) ? 1 : has(1, 2) ? 2 : has(2, 3) ? 3 : has(0, 3) ? 0 : -1; if (d >= 0) { rim[d].push(M(x, y, first)); rid[d].push(first); } }
      }
    }
    many(get(['ring'], () => ringGeometry(pack)), fdm(BOARD, 0.5), ring, { kind: 'plates', ids, plates: s ? s.plates.filter(p => on(p.id)).map(p => ({ id: p.id, key: plateKey(p) })) : [] }, get(['ring-'], () => ringLite(pack))); many(get(['node'], () => nodeGeometry(pack)), fdm(BOARD, 0.5), node, { kind: 'nodes', ids: nid }, get(['node-'], () => nodeLite(pack))); rim.forEach((l, d) => many(get(['edge', d], () => edgeGeometry(d, pack)), fdm(BOARD, 0.5), l, { kind: 'nodes', ids: rid[d] }));
  }
  if (s) {
    const long = screwFor(pack.screw, pr.desk.thickness).length, sc = plates.flatMap(p => p.screws.map(c => ({ c, id: p.id }))), at = sc.map(({ c }) => new THREE.Matrix4().makeTranslation(g.ox + c[0] * P, g.oy + c[1] * P, -th)), q = pair(['screw', long], ['head', 'slot'], () => screwGeometry(long)), end = th + pack.channel.standoff + 1.4;
    many(q.head, steel(), at, { kind: 'screws', ids: sc.map(x => x.id) }); many(q.slot, dark(), at, { kind: 'slots', ids: sc.map(x => x.id) });
    const sn = o.glass ? [] : /* without plates the connectors would hang in the air */ [...s.channels, ...s.holders, ...s.spools].filter(c => on(c.id)).flatMap(c => c.snaps.map(n => ({ n, id: c.id })));
    many(get(['snap'], () => snapGeometry(pack, end)), fdm(WHITE), sn.map(({ n }) => new THREE.Matrix4().makeTranslation(g.ox + (n[0] + 0.5) * P, g.oy + (n[1] + 0.5) * P, 0)), { kind: 'snaps', ids: sn.map(x => x.id) }, get(['snap-'], () => snapLite(pack, end)));
    for (const c of s.channels) {
      if (!on(c.id)) continue; const own = c.cells.map(n => [n[0] - c.at[0], n[1] - c.at[1]] as V2), q = pair(['channel', c.spec, c.dirs, own], ['base', 'lid'], () => channelGeometry(c.spec, c.dirs, pack, own)), key = channelKey(c.spec);
      for (const part of ['base', 'lid'] as const) { const m = new THREE.Mesh(q[part], fdm(WHITE, 0.55)); m.position.set(g.ox + c.at[0] * P, g.oy + c.at[1] * P, -th - pack.channel.standoff); add(m, { kind: part, id: c.id, key }); }
    }
    for (const c of s.spools) {
      if (!on(c.id)) continue; const q = pair(['spool', c.spec], ['base', 'lid'], () => spoolGeometry(c.spec, pack)), key = spoolKey(c), [x, y] = spoolCorner(g, c.at, c.dir);
      for (const part of ['base', 'lid'] as const) { const m = new THREE.Mesh(q[part], fdm(WHITE, 0.55)); m.rotation.z = c.dir * Math.PI / 2; m.position.set(x, y, -th - pack.channel.standoff); add(m, { kind: part, id: c.id, key }); }
    }
    for (const h of s.holders) if (on(h.id)) { const m = new THREE.Mesh(get(['holder', h.rect, h.closed, h.spec, h.pair], () => holderGeometry(h.rect, h.closed, h.spec, h.pair, pack)), fdm(WHITE, 0.55)); m.position.z = -th; add(m, { kind: 'holder', id: h.id, key: holderKey(h) }); }
    for (const q of s.drops) if (on(q.id)) add(dropObject(q, pack), { kind: 'drop', id: q.id, keys: dropParts(q, pack) });
    for (const b of s.bundles) if (on(b.id)) { const p = bundleShape(pr, s, b), line = new Poly(p), braid = (lite: boolean) => along(`braid:${b.id}:${b.d}:${lite}`, line, p, () => braidGeometry(line, line.total, b.d / 2, lite)); add(new THREE.Mesh(braid(false), cord(BRAID, 0.88)), { kind: 'bundle', id: b.id, key: bundleKey(b), cables: b.cables, lite: braid(true) }); }
  }
  const hung = -th - pack.holder.back, spot = (d: Project['devices'][number]) => (s ? drawnAt(d, s, P) : placedNow(d, o.at ?? null));
  if (o.gear !== false) for (const d of pr.devices) {
    // Devices on the floor are visible only in 3D from above (`World`), because in the view from below they would cover the desktop.
    const a = spot(d), under = d.zone === 'under'; if (!a || (under && !on(d.id))) continue;
    const used = new Set(usedPorts(pr, d.id).keys()), b = body(['gear', { ...d, id: '', name: '', x: 0, y: 0, rot: 0, pinned: false, fixed: false, lift: 0, ports: d.ports.map(p => ({ ...p, name: '' })) }, [...used]], () => gear(d, used)), q = new THREE.Group(), r = a.rect; b.position.set(-d.w / 2, -d.d / 2, 0); q.add(b); q.rotation.z = a.rot * Math.PI / 180;
    q.position.set(r.x + r.w / 2, r.y + r.d / 2, baseZ(pr, d, hung)); add(q, { kind: 'device', device: d.id, zone: d.zone, rot: q.rotation.z });
    if (d.zone !== 'top') continue;
    if (d.arm) { const m = d.template === 'monitor' ? monitorParts(d).housing : d.d, arm = d.arm, make = (x: number, y: number, rot: number) => { const [X, Y] = toDesk(d, { x: x - r.w / 2, y: y - r.d / 2, w: r.w, d: r.d }, rot, d.w / 2, m + 18); return monitorArm(arm, D.depth, D.thickness, { x: X, y: Y, z: D.thickness + d.lift + h * 0.61, rot, low: d.lift + (d.template === 'monitor' ? monitorParts(d).zs : 0) }); }, h = d.h; add(make(r.x + r.w / 2, r.y + r.d / 2, a.rot), { kind: 'arm', arm: d.id, make, cx: r.x + r.w / 2, cy: r.y + r.d / 2, turn: a.rot }); }
    else if (d.lift > 12 && d.template !== 'webcam' && !onMonitor(pr, d)) { const s = riser(d, d.lift), k = new THREE.Group(); s.position.set(-d.w / 2, -d.d / 2, 0); k.add(s); k.rotation.z = q.rotation.z; k.position.set(r.x + r.w / 2, r.y + r.d / 2, D.thickness); add(k, { kind: 'device', device: d.id, zone: 'top', rot: k.rotation.z }); }
  }
  /** The plugs of both ends of a cable. The group has the centre and rotation of the device, so while dragging it moves with it. */
  const plugs = (c: Cable) => { if (o.gear === false) return; for (const [e, plug] of [[c.from, c.plugA], [c.to, c.plugB]] as const) {
    const d = pr.devices.find(q => q.id === e.device), port = d?.ports.find(q => q.id === e.port), a = d && spot(d); if (!d || !port || !a || (d.zone === 'under' && !on(d.id))) continue;
    const f = plugFit(pr, d, port, { ...a, rot: 0, rect: { x: -d.w / 2, y: -d.d / 2, w: d.w, d: d.d } }, plug, hung), z = baseZ(pr, d, hung), q = new THREE.Group(), m = plugObject(c, plug, f, d, port), r = a.rect; m.position.set(f.p[0], f.p[1], f.p[2] - z); q.add(m);
    q.rotation.z = a.rot * Math.PI / 180; q.position.set(r.x + r.w / 2, r.y + r.d / 2, z); add(q, { kind: 'plug', cable: c.id, at: d.id, zone: d.zone, rot: q.rotation.z });
  } };
  if (s) for (const [id, p] of cableShapes(pr, s, g, pack)) {
    if (o.cables && !o.cables.has(id)) continue; const c = pr.cables.find(q => q.id === id)!, line = new Poly(p); plugs(c);
    add(new THREE.Mesh(tube(id, line, p, Math.min(1200, Math.max(24, Math.round(line.total / 4))), Math.max(c.diameter / 2, 2.2)), cord(c.color)), { kind: 'cable', cable: id });
    // a hook-and-loop strap on a coil of spare cable, on the side of the chair
    const k = s.routes.find(q => q.id === id)?.coil; if (!k?.at || k.spools.length) continue; const rows = Math.ceil(Math.sqrt(k.loops)), cols = Math.ceil(k.loops / rows), d = Math.max(c.diameter, 4.4);
    const band = new THREE.Mesh(box(k.at[0] - 7, k.at[1] - k.r - (cols * d + 5) / 2, -(th + 5 + rows * d), 14, cols * d + 5, -(th + 1)), fdm(BOARD, 0.9)); add(band, { kind: 'strap', cable: id });
  }
  if (!s && o.draft) for (const [id, p] of o.draft) {
    const c = pr.cables.find(q => q.id === id), line = new Poly(p); if (!c || !line.total) continue; plugs(c);
    add(new THREE.Mesh(tube(id, line, p, Math.min(1200, Math.max(24, Math.round(line.total / 4))), Math.max(c.diameter / 2, 2.8)), cord(c.color)), { kind: 'cable', cable: id });
  }
  // Through the glass a cable under the desktop looks muted, because the desktop is drawn after it. Only stretches above the desktop have full colour, so it is clear at once what lies on top.
  root.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && !m.geometry.index) { const g = m.geometry; m.geometry = weld(g); g.dispose(); } });
  return root;
}
/** A chain or sleeve from the underside of the plate to the lower end. */
function dropObject(q: DropInst, pack: SystemPack): THREE.Group {
  const g = new THREE.Group(), C = pack.drop.chain, th = pack.plate.thickness, put = (geo: THREE.BufferGeometry, m: THREE.Material, z: number) => { const o = new THREE.Mesh(geo, m); o.position.z = z; g.add(o); }; g.position.set(q.rect.x + q.rect.w / 2, q.rect.y + q.rect.d / 2, 0);
  if (q.kind === 'sleeve') put(sleeveGeometry(q.d, -th - q.foot - 8), plain(0x2a2b2e, 0.95), -th - 8);
  else { put(chainBaseGeometry(C, C.top.size), fdm(WHITE, 0.55), -th); const n = Math.floor((-th - C.top.size.z - q.foot - C.foot.size.z) / C.pitch); for (let i = 0; i < n; i++) put(linkGeometry(C), fdm(WHITE, 0.55), -th - C.top.size.z - i * C.pitch); put(chainBaseGeometry(C, C.foot.size), fdm(WHITE, 0.55), q.foot + C.foot.size.z); }
  return g;
}
/** A thumbnail of one list item, from the same geometry as the model. */
export function thumbObject(r: BomRow, pack: SystemPack): THREE.Object3D {
  const g = new THREE.Group(), t = r.thumb, put = (geo: THREE.BufferGeometry, m: THREE.Material, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.z = z; g.add(q); };
  if (t.channel) { const s = t.channel, dirs = s.kind === 'I' ? [0] : s.kind === 'X' ? [0, 1, 2, 3] : s.kind === 'T' ? [1, 3, 0] : [0, 1], q = channelGeometry(s, dirs, pack); put(q.base, fdm(WHITE, 0.55)); put(q.lid, fdm(WHITE, 0.55), -pack.channel.outerHeight(s.h) * 1.35); }
  else if (t.spool) { const q = spoolGeometry(t.spool, pack); put(q.base, fdm(WHITE, 0.55)); put(q.lid, fdm(WHITE, 0.55), -pack.spool!.height * 1.5); }
  else if (t.plate) {
    const p = t.plate, P = pack.pitch, M = (x: number, y: number) => new THREE.Matrix4().makeTranslation(x * P, y * P, 0), inst = (geo: THREE.BufferGeometry, l: THREE.Matrix4[]) => { if (!l.length) return; const m = new THREE.InstancedMesh(geo, fdm(BOARD, 0.5), l.length); l.forEach((x, i) => m.setMatrixAt(i, x)); g.add(m); };
    const ring: THREE.Matrix4[] = [], node: THREE.Matrix4[] = []; for (let i = 0; i < p.nx; i++) for (let j = 0; j < p.ny; j++) { ring.push(M(i + 0.5, j + 0.5)); if (i && j) node.push(M(i, j)); }
    const xs = Array.from({ length: p.nx - 1 }, (_, i) => i + 1), ys = Array.from({ length: p.ny - 1 }, (_, i) => i + 1); inst(ringGeometry(pack), ring); inst(nodeGeometry(pack), node); inst(edgeGeometry(1, pack), xs.map(x => M(x, 0))); inst(edgeGeometry(3, pack), xs.map(x => M(x, p.ny))); inst(edgeGeometry(0, pack), ys.map(y => M(0, y))); inst(edgeGeometry(2, pack), ys.map(y => M(p.nx, y)));
  } else if (t.holder) { const s = t.holder, pair = r.key.startsWith('U:p'); put(holderGeometry({ x: 0, y: 0, w: s.id + 3, d: s.iw + 4 }, 'left', s, pair, pack), fdm(WHITE, 0.55)); }
  else if (t.drop) { const C = pack.drop.chain; if (t.drop === 'braid') { const line = new Poly([[-60, 0, 0], [0, 14, 0], [60, 0, 0]].flatMap((p, i, l) => (i ? Array.from({ length: 8 }, (_, k): P3 => { const u = (i - 1 + (k + 1) / 8) / 2 * 2 - 1; return [u * 60, 14 * (1 - u * u), 0]; }) : [p as P3]))); put(braidGeometry(line, line.total, 13), plain(BRAID, 0.88)); } else if (t.drop === 'sleeve') put(sleeveGeometry(30, 120).rotateY(Math.PI / 2), plain(0x2a2b2e, 0.95)); else put(t.drop === 'link' ? linkGeometry(C) : chainBaseGeometry(C, C[t.drop].size), fdm(WHITE, 0.55)); }
  else if (t.snap) put(snapGeometry(pack, 16.4), fdm(WHITE, 0.55));
  else if (t.screw) { const q = screwGeometry(t.screw, true); put(q.head, steel()); put(q.slot, dark()); }
  return g;
}
export const disposeTree = (o: THREE.Object3D) => o.traverse(q => { const m = q as THREE.Mesh; m.geometry?.dispose(); for (const k of ['lite', 'full']) (q.userData[k] as THREE.BufferGeometry | undefined)?.dispose(); const a = m.material; (Array.isArray(a) ? a : a ? [a] : []).forEach(x => x.dispose()); });
