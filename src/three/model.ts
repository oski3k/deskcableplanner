import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { channelKey, holderKey, plateKey } from '../engine/bom';
import { floorZ } from '../engine/ends';
import { buildGrid, notchRect } from '../engine/grid';
import { lanes, rounded, routePoints } from '../engine/paths';
import type { BomRow, P3, Project, Rect, Side, Solution } from '../engine/types';
import { DX, DY } from '../engine/util';
import type { ChannelSpec, HolderSpec, SystemPack } from '../systems/types';

/**
 * Model poglądowy budowany wyłącznie z wymiarów i z instancji układu. Kształty są nasze i uproszczone.
 * Osie jak w danych: x w prawo, y do tyłu, z w górę, 0 to spód blatu.
 */
export const COLORS = { plate: 0xd9dfd8, plate2: 0xc6cfc7, base: 0xf0ede2, lid: 0xb9c7be, holder: 0x7f968c, snap: 0xf2a33a, screw: 0x59615e, desk: 0xbcab90, leg: 0x4a5250, device: 0x39423f, select: 0xffd23f };
type V = [number, number];

function outline(s: ChannelSpec, dirs: number[], W: number, P: number, arm: number): { poly: V[]; walls: V[][] } {
  if (s.kind === 'I') {
    const L = s.len! * P, w = W * P, x = DX[dirs[0]] !== 0, at = (a: number, b: number): V => (x ? [a, b] : [b, a]);
    const gaps = (s.cuts ?? []).map(c => [(c + 0.5) * P - 6, (c + 0.5) * P + 6]), parts: V[] = []; let q = 0; for (const [a, b] of gaps) { if (a > q) parts.push([q, a]); q = b; } parts.push([q, L]);
    const poly: V[] = x ? [[0, 0], [L, 0], [L, w], [0, w]] : [[0, 0], [w, 0], [w, L], [0, L]];
    return { poly, walls: parts.flatMap(([a, b]) => (x ? [[at(a, 0), at(b, 0)], [at(b, w), at(a, w)]] : [[at(a, w), at(b, w)], [at(b, 0), at(a, 0)]])) };
  }
  const h = W * P / 2, o = (p: V): V => [p[0] + h, p[1] + h]; // początek w rogu bloku środkowego
  if (s.kind === 'C') {
    const R = P * (W / 2 + s.r! - 1), d = dirs[0], e = (d + 1) & 3, tr = ([u, v]: V): V => o([DX[d] * u + DX[e] * v, DY[d] * u + DY[e] * v]);
    const arc = (r: number, back: boolean) => { const a: V[] = []; for (let k = 0; k <= 10; k++) { const t = (back ? 10 - k : k) / 10, q = -Math.PI / 2 - t * Math.PI / 2; a.push([R + r * Math.cos(q), R + r * Math.sin(q)]); } return a; };
    const a = ([[R + P, h], ...arc(R - h, false), [h, R + P]] as V[]).map(tr), b = ([[-h, R + P], ...arc(R + h, true), [R + P, -h]] as V[]).map(tr);
    return { poly: [...a, ...b], walls: [a, b] };
  }
  const len = (d: number) => { const i = dirs.indexOf(d); return i < 0 ? 0 : (s.kind === 'L' ? [s.lx!, s.ly!][i] : arm) * P; };
  const pt = (d: number, l: number, side: number): V => o([DX[d] * (h + l) + DX[side] * h, DY[d] * (h + l) + DY[side] * h]);
  const poly: V[] = [], walls: V[][] = []; let cur: V[] = [];
  for (let d = 0; d < 4; d++) {
    const L = len(d), prev = (d + 3) & 3, c = pt(d, 0, prev); poly.push(c); cur.push(c);
    if (L) { const a = pt(d, L, prev), b = pt(d, L, (d + 1) & 3); poly.push(a, b); cur.push(a); walls.push(cur); cur = [b]; }
  }
  walls[0] = [...cur, ...walls[0]];
  return { poly, walls };
}
/** Pas ścianki między odsunięciami a i b do wnętrza (wnętrze po lewej stronie linii). */
function strip(line: V[], a: number, b: number): THREE.Shape {
  const off = (k: number): V[] => line.map((p, i) => {
    const n = (u: V, v: V): V => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; };
    const p1 = i ? n(line[i - 1], p) : n(p, line[i + 1]), p2 = i + 1 < line.length ? n(p, line[i + 1]) : p1, m: V = [p1[0] + p2[0], p1[1] + p2[1]], q = m[0] * p1[0] + m[1] * p1[1] || 1;
    return [p[0] + m[0] / q * k, p[1] + m[1] / q * k];
  });
  return new THREE.Shape([...off(a), ...off(b).reverse()].map(p => new THREE.Vector2(...p)));
}
const slab = (sh: THREE.Shape, top: number, depth: number) => { const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, top - depth); return g; };
const dedupe = (l: V[]) => l.filter((p, i) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.01);

/** Podstawa i pokrywa. Początek układu: róg pola początkowego, z=0 to górna powierzchnia podstawy. */
export function channelGeometry(s: ChannelSpec, dirs: number[], pack: SystemPack): { base: THREE.BufferGeometry; lid: THREE.BufferGeometry } {
  const c = pack.channel, { poly, walls } = outline(s, dirs, s.w, pack.pitch, c.arm), sh = new THREE.Shape(dedupe(poly).map(p => new THREE.Vector2(...p))), H = c.outerHeight(s.h), bh = Math.min(9.6, H - c.ceiling - 1);
  const w = walls.map(dedupe).filter(l => l.length > 1);
  return { base: mergeGeometries([slab(sh, 0, c.floor), ...w.map(l => slab(strip(l, 1.5, 3), -c.floor, bh - c.floor))]), lid: mergeGeometries([slab(sh, -(H - c.ceiling), c.ceiling), ...w.map(l => slab(strip(l, 0.1, 1.4), -c.floor - 1, H - c.ceiling - c.floor - 1))]) };
}
const box = (x: number, y: number, z: number, w: number, d: number, h: number) => { const g = new THREE.BoxGeometry(w, d, h).toNonIndexed(); g.translate(x + w / 2, y + d / 2, z - h / 2); return g; };
export function holderGeometry(r: Rect, closed: Side, s: HolderSpec, pack: SystemPack): THREE.BufferGeometry {
  const H = pack.holder, x = closed === 'left' || closed === 'right', back = H.back, h = s.ih + H.wall, parts = [box(r.x, r.y, 0, r.w, r.d, back)], t = H.wall, b = H.base;
  const side = (a: 0 | 1) => (x ? box(r.x, a ? r.y + r.d - t : r.y, -back, r.w, t, h) : box(a ? r.x + r.w - t : r.x, r.y, -back, t, r.d, h));
  const lip = (a: 0 | 1) => (x ? box(r.x, a ? r.y + r.d - t - 7 : r.y, -back - s.ih, r.w, t + 7, t) : box(a ? r.x + r.w - t - 7 : r.x, r.y, -back - s.ih, t + 7, r.d, t));
  if (!s.openLeft) parts.push(side(0)); if (!s.openRight) parts.push(side(1)); parts.push(lip(0), lip(1));
  if (s.openLeft) parts.push(x ? box(r.x, r.y, -back, 6, t, h) : box(r.x, r.y, -back, t, 6, h)); if (s.openRight) parts.push(x ? box(r.x, r.y + r.d - t, -back, 6, t, h) : box(r.x + r.w - t, r.y, -back, t, 6, h));
  if (!s.openEnd) parts.push(closed === 'left' ? box(r.x, r.y, -back, b, r.d, h) : closed === 'right' ? box(r.x + r.w - b, r.y, -back, b, r.d, h) : closed === 'front' ? box(r.x, r.y, -back, r.w, b, h) : box(r.x, r.y + r.d - b, -back, r.w, b, h));
  return mergeGeometries(parts);
}
/** Jedno pole płytki: kwadrat z ośmiokątnym otworem. */
export function cellGeometry(P: number, th: number): THREE.BufferGeometry {
  const s = new THREE.Shape([[0, 0], [P, 0], [P, P], [0, P]].map(p => new THREE.Vector2(p[0], p[1]))), o = new THREE.Path(), R = P * 0.44 / Math.cos(Math.PI / 8);
  for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4, x = P / 2 + R * Math.cos(a), y = P / 2 + R * Math.sin(a); if (k) o.lineTo(x, y); else o.moveTo(x, y); }
  o.closePath(); s.holes.push(o); return slab(s, 0, th);
}
export const snapGeometry = (pack: SystemPack) => { const a = new THREE.CylinderGeometry(10.5, 10.5, pack.plate.thickness, 8), b = new THREE.CylinderGeometry(8, 8, pack.channel.standoff + 3, 20); a.rotateX(Math.PI / 2); a.rotateZ(Math.PI / 8); a.translate(0, 0, -pack.plate.thickness / 2); b.rotateX(Math.PI / 2); b.translate(0, 0, -pack.plate.thickness - (pack.channel.standoff + 3) / 2 + 0.4); return mergeGeometries([a, b]); };
export const screwGeometry = (len: number) => { const h = new THREE.CylinderGeometry(3.8, 1.8, 2.6, 16), b = new THREE.CylinderGeometry(1.8, 0.6, len - 2, 10); h.rotateX(-Math.PI / 2); b.rotateX(Math.PI / 2); h.translate(0, 0, -1.3); b.translate(0, 0, (len - 2) / 2); return mergeGeometries([h, b]); };

class Poly extends THREE.Curve<THREE.Vector3> {
  private l: number[] = [0];
  constructor(private p: P3[]) { super(); for (let i = 1; i < p.length; i++) this.l.push(this.l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); }
  override getPoint(t: number, v = new THREE.Vector3()) { const L = this.l, s = t * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < s) i++; const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), a = this.p[i - 1], b = this.p[i]; return v.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); }
}
const mat = (color: number | string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });

/** Każdy wydruk ma w userData `id` i `key` z listy części. Test porównuje je z listą sztuka po sztuce. */
export function buildScene(pr: Project, s: Solution, pack: SystemPack): THREE.Group {
  const root = new THREE.Group(), g = buildGrid(pr, pack), P = g.p, th = pack.plate.thickness, D = pr.desk, M4 = new THREE.Matrix4();
  const add = (o: THREE.Object3D, data: Record<string, unknown>) => { o.userData = data; root.add(o); return o; };
  const n = notchRect(pr), dsh = new THREE.Shape();
  const pts: V[] = !n ? [[0, 0], [D.width, 0], [D.width, D.depth], [0, D.depth]] : D.notch.side === 'left' ? [[n.w, 0], [D.width, 0], [D.width, D.depth], [0, D.depth], [0, n.d], [n.w, n.d]] : [[0, 0], [n.x, 0], [n.x, n.d], [D.width, n.d], [D.width, D.depth], [0, D.depth]];
  dsh.setFromPoints(pts.map(p => new THREE.Vector2(...p)));
  for (const c of D.cutouts) { const h = new THREE.Path(); if (c.round) h.absellipse(c.x + c.w / 2, c.y + c.d / 2, c.w / 2, c.d / 2, 0, Math.PI * 2, true); else h.setFromPoints([[c.x, c.y], [c.x, c.y + c.d], [c.x + c.w, c.y + c.d], [c.x + c.w, c.y]].map(p => new THREE.Vector2(p[0], p[1]))); dsh.holes.push(h); }
  const desk = new THREE.ExtrudeGeometry(dsh, { depth: D.thickness, bevelEnabled: false }); add(new THREE.Mesh(desk, mat(COLORS.desk)), { kind: 'desk' });

  const total = s.plates.reduce((a, p) => a + p.spec.nx * p.spec.ny, 0), cells = new THREE.InstancedMesh(cellGeometry(P, th), mat(0xffffff), total), ids: string[] = []; let k = 0;
  s.plates.forEach((p, q) => { const col = new THREE.Color((p.i + p.j + q) % 2 ? COLORS.plate : COLORS.plate2); for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) { cells.setMatrixAt(k, M4.makeTranslation(g.ox + (p.i + a) * P, g.oy + (p.j + b) * P, 0)); cells.setColorAt(k, col); ids.push(p.id); k++; } });
  add(cells, { kind: 'plates', ids, plates: s.plates.map(p => ({ id: p.id, key: plateKey(p) })) });
  const edge: number[] = []; for (const p of s.plates) { const x = g.ox + p.i * P, y = g.oy + p.j * P, w = p.spec.nx * P, d = p.spec.ny * P, z = -th - 0.3; edge.push(x, y, z, x + w, y, z, x + w, y, z, x + w, y + d, z, x + w, y + d, z, x, y + d, z, x, y + d, z, x, y, z); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3)); add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x6f7d76 })), { kind: 'edges' });

  const screws = s.plates.flatMap(p => p.screws), sm = new THREE.InstancedMesh(screwGeometry(pack.screw.length), mat(COLORS.screw, { metalness: 0.5, roughness: 0.4 }), screws.length); screws.forEach(([i, j], q) => sm.setMatrixAt(q, M4.makeTranslation(g.ox + i * P, g.oy + j * P, -th))); add(sm, { kind: 'screws' });
  const snaps = [...s.channels, ...s.holders].flatMap(c => c.snaps), nm = new THREE.InstancedMesh(snapGeometry(pack), mat(COLORS.snap), snaps.length); snaps.forEach(([i, j], q) => nm.setMatrixAt(q, M4.makeTranslation(g.ox + (i + 0.5) * P, g.oy + (j + 0.5) * P, 0))); add(nm, { kind: 'snaps' });

  for (const c of s.channels) {
    const q = channelGeometry(c.spec, c.dirs, pack), pos = new THREE.Vector3(g.ox + c.at[0] * P, g.oy + c.at[1] * P, -th - pack.channel.standoff), key = channelKey(c.spec);
    for (const [part, geo] of [['base', q.base], ['lid', q.lid]] as const) { const m = new THREE.Mesh(geo, mat(part === 'base' ? COLORS.base : COLORS.lid)); m.position.copy(pos); add(m, { kind: part, id: c.id, key }); }
  }
  for (const h of s.holders) { const m = new THREE.Mesh(holderGeometry(h.rect, h.closed, h.spec, pack), mat(COLORS.holder)); m.position.z = -th; add(m, { kind: 'holder', id: h.id, key: holderKey(h) }); }

  const F = floorZ(pr);
  for (const o of pr.obstacles) add(new THREE.Mesh(box(o.x, o.y, 0, o.w, o.d, Math.min(o.h, 110)), mat(COLORS.leg)), { kind: 'obstacle' });
  for (const d of s.devices) {
    const q = pr.devices.find(x => x.id === d.id)!, r = d.rect, z = q.zone === 'under' ? -th - pack.holder.back : q.zone === 'top' ? D.thickness + q.h : F + (q.zone === 'wall' ? q.z : 0) + q.h;
    let geo = box(r.x, r.y, z, r.w, r.d, q.h);
    if (q.template === 'monitor') { const side = d.rot % 180 !== 0, cx = r.x + r.w / 2, cy = r.y + r.d / 2; geo = mergeGeometries([side ? box(cx - 12, r.y, z, 24, r.d, q.h * 0.76) : box(r.x, cy - 12, z, r.w, 24, q.h * 0.76), box(cx - 25, cy - 20, z - q.h * 0.4, 50, 40, q.h * 0.6), box(cx - 90, cy - 80, z - q.h + 8, 180, 160, 8)]); }
    add(new THREE.Mesh(geo, mat(COLORS.device, { roughness: 0.55 })), { kind: 'device', device: d.id });
  }
  const ln = lanes(pr, s, pack);
  for (const r of s.routes) {
    const c = pr.cables.find(q => q.id === r.id)!, q = routePoints(r, g, pack, s.width, ln.get(r.id) ?? 0), pts3 = rounded([...q.from, ...q.mid.slice(1), ...q.to.slice(1)], Math.max(14, c.minBend * 0.7));
    if (pts3.length < 2) continue;
    add(new THREE.Mesh(new THREE.TubeGeometry(new Poly(pts3), Math.min(600, Math.max(40, pts3.length * 6)), c.diameter / 2, 8), mat(c.color, { roughness: 0.5 })), { kind: 'cable', cable: c.id });
  }
  return root;
}
/** Miniatura jednej pozycji listy, z tej samej geometrii co model. */
export function thumbObject(r: BomRow, pack: SystemPack): THREE.Object3D {
  const g = new THREE.Group(), t = r.thumb;
  if (t.channel) { const s = t.channel, dirs = s.kind === 'I' ? [0] : s.kind === 'X' ? [0, 1, 2, 3] : s.kind === 'T' ? [1, 3, 0] : [0, 1], q = channelGeometry(s, dirs, pack), b = new THREE.Mesh(q.base, mat(COLORS.base)), l = new THREE.Mesh(q.lid, mat(COLORS.lid)); l.position.z = -pack.channel.outerHeight(s.h) * 1.1; g.add(b, l); }
  else if (t.plate) { const p = t.plate, m = new THREE.InstancedMesh(cellGeometry(pack.pitch, pack.plate.thickness), mat(COLORS.plate), p.nx * p.ny), M = new THREE.Matrix4(); for (let i = 0; i < p.nx * p.ny; i++) m.setMatrixAt(i, M.makeTranslation((i % p.nx) * pack.pitch, ((i / p.nx) | 0) * pack.pitch, 0)); g.add(m); }
  else if (t.holder) { const s = t.holder; g.add(new THREE.Mesh(holderGeometry({ x: 0, y: 0, w: s.id + 3, d: s.iw + 4 }, 'left', s, pack), mat(COLORS.holder))); }
  else if (t.snap) g.add(new THREE.Mesh(snapGeometry(pack), mat(COLORS.snap)));
  else if (t.screw) { const m = new THREE.Mesh(screwGeometry(pack.screw.length), mat(COLORS.screw, { metalness: 0.4, roughness: 0.4 })); m.rotation.x = Math.PI / 2; g.add(m); }
  return g;
}
export const disposeTree = (o: THREE.Object3D) => o.traverse(q => { const m = q as THREE.Mesh; m.geometry?.dispose(); const a = m.material; (Array.isArray(a) ? a : a ? [a] : []).forEach(x => x.dispose()); });
