import * as THREE from 'three';
import type { Device } from '../engine/types';
import { plain } from './materials';
import { box, ext, loft, merge, rounded2, rrect, type V2 } from './shapes';

const ALU = 0xc3c5c8, INK = 0x17181b, WHITE = 0xe6e4df;
/** Sprzęt rysowany z wymiarów użytkownika. Początek w lewym przednim rogu, z=0 to powierzchnia mocowania; pod blatem bryła schodzi w dół. */
export function gear(d: Device, used: Set<string>): THREE.Group {
  const g = new THREE.Group(), { w, d: D, h } = d, put = (geo: THREE.BufferGeometry, color: number, rough = 0.5, metal = 0) => { const m = new THREE.Mesh(geo, plain(color, rough, metal)); g.add(m); return m; };
  if (d.zone === 'wall') { put(box(0, 0, 0, w, D, h, 3, 1), WHITE, 0.45); return g; }
  const under = d.zone === 'under', z0 = under ? -h : 0, z1 = under ? 0 : h, r = Math.min(11, w * 0.12, D * 0.16);
  const ports = (z: number, t: number) => { const l = d.ports.filter(p => p.side === 'back' || p.side === 'front').map(p => box(p.offset - 6, p.side === 'front' ? -0.25 : D - 0.75, z, 12, 1, z + t, 0.4, 0)); if (l.length) put(merge(l), 0x050505, 0.8); };
  if (d.strip || d.template === 'strip') {
    put(box(0, 0, z0, w, D, z1, 9, 2.2), 0x1d1e21, 0.45);
    const out = d.ports.filter(p => p.dir === 'out' && p.side !== 'bottom'), row = out.filter(p => p.side === 'front' || p.side === 'back'), at = row.length ? row.map(p => p.offset).sort((a, b) => a - b) : out.map((_, i) => (i + 0.5) * w / out.length), gap = Math.min(...at.slice(1).map((v, i) => v - at[i]), 50), R = Math.min(21.5, gap / 2 - 1, D / 2 - 4), k = R / 21.5, zf = under ? z0 : h, up = under ? 1 : -1;
    if (R < 6) return g; const face = (geo: THREE.BufferGeometry, x: number, y = D / 2, z = 0) => geo.scale(k, k, up).translate(x, y, zf + z * up), rim: THREE.BufferGeometry[] = [], well: THREE.BufferGeometry[] = [], pins: THREE.BufferGeometry[] = [], earth: THREE.BufferGeometry[] = [], plug: THREE.BufferGeometry[] = [];
    at.forEach(x => {
      const p = row.find(q => q.offset === x);
      rim.push(face(loft(36, [[21.5, 0.15], [21.5, -0.9], [19.6, -0.9], [19.4, 0.1], [0.01, 0.1]]), x)); well.push(face(loft(36, [[19.4, 0.12], [0.01, 0.12]]), x, D / 2, -0.15));
      if (p && used.has(p.id)) plug.push(face(loft(40, [[18.6, 0], [18.6, -9], [17.4, -12], [14.2, -19], [12.8, -21], [0.01, -21]]), x));
      else { for (const e of [-9.5, 9.5]) pins.push(face(loft(16, [[2.5, 0], [0.01, 0]]), x + e * k, D / 2, -0.3)); earth.push(face(loft(16, [[2.4, 0], [2.4, -3.5], [0.01, -4.5]]), x, D / 2 + 10 * k)); }
    });
    put(merge(rim), 0x1d1e21, 0.45); put(merge(well), 0x0c0d0e, 0.6); if (pins.length) { put(merge(pins), 0x050505, 0.8); put(merge(earth), 0xd4d6d9, 0.36, 0.55); } if (plug.length) put(merge(plug), 0x101113, 0.5); return g;
  }
  if (d.template === 'monitor' && !under) {
    const cx = w / 2, sw = Math.min(230, w * 0.5), sd = Math.min(170, D * 0.86), y0 = D * 0.41, zs = h * 0.23;
    put(merge([box(cx - sw / 2, D / 2 - sd / 2, 0, sw, sd, 7, 14, 1.5), box(cx - 27, D / 2 + 4, 7, 54, 30, h * 0.73, 8, 2)]), ALU, 0.42, 0.45); put(box(0, y0 - 14, zs, w, 16, h, 3, 1.5), 0x0b0c0e, 0.25); put(box(w * 0.15, y0, h * 0.33, w * 0.7, Math.min(34, D * 0.2), h * 0.89, 12, 6), INK, 0.6); put(box(4, y0 - 14.6, zs + 13, w - 8, 1, h - 5, 0.4, 0), 0x050505, 0.35); return g;
  }
  if (d.template === 'laptop' && !under) {
    put(box(0, 0, 2, w, D, 16, r, 2), ALU, 0.42, 0.45); const n = 14, u = (w - 34) / n, kh = Math.min(13.2, D * 0.057), ky = D * 0.426, keys: THREE.BufferGeometry[] = [], key = (i: number, j: number, m: number) => keys.push(box(17 + i * u + 0.9, ky + j * (kh + 6) + 0.9, 15.6, u * m - 1.8, kh + 3.6, 17, 2, 0.3));
    for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) if (j || i < 2 || i > 8) key(i, j, 1); else if (i === 2) key(2, 0, 7);
    put(merge(keys), INK, 0.6); put(box(w / 2 - w * 0.19, D * 0.045, 15.8, w * 0.38, D * 0.34, 16.25, 5, 0.1), 0x9a9da1, 0.5, 0.6);
    const lid = new THREE.Group(); lid.add(new THREE.Mesh(box(0, 0, -5, w, D, 0, r, 1.5), plain(ALU, 0.42, 0.45)), new THREE.Mesh(box(5, 6, 0, w - 10, D - 12, 0.4, 7, 0.1), plain(0x0b0c0e, 0.25))); lid.position.set(0, D - 2, 14); lid.rotation.x = Math.PI * 0.42; g.add(lid); return g;
  }
  if (d.template === 'lamp' && !under) {
    const R = Math.min(w, D) / 2 - 6, cx = w / 2, cy = D / 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), k = Math.min(1, w / 160); put(loft(64, [[R, 0], [R, 12], [R - 4, 16], [0.01, 16]]).translate(cx, cy, 0), WHITE, 0.45);
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(cx, cy, 14), V(cx, cy, h * 0.78), V(cx - 30 * k, cy - 20 * k, h * 0.95), V(cx - 140 * k, cy - 62 * k, h * 0.95)]), 50, 6.5, 12), 0xd4d6d9, 0.36, 0.55); put(loft(48, [[14, 40], [22, 30], [62, 0], [60, 0], [20, 28], [0.01, 28]]).scale(k, k, 1).translate(cx - 150 * k, cy - 66 * k, h * 0.885), WHITE, 0.45); return g;
  }
  if (d.template === 'speaker' && !under) { put(box(0, 0, 0, w, D, h, 8, 3), INK, 0.6); const cone = (R: number, z: number) => loft(40, [[R, 0], [R * 0.92, 1.5], [R * 0.4, -R * 0.2], [0.01, -R * 0.1]]).rotateX(Math.PI / 2).translate(w / 2, -0.2, z); put(merge([cone(w * 0.36, h * 0.34), cone(w * 0.17, h * 0.76)]), 0x303236, 0.4); return g; }
  if (d.template === 'router' && !under) { put(box(0, 0, 0, w, D, h, 14, 4), WHITE, 0.5); put(merge([0.12, 0.88].map(k => box(w * k - 5, D - 12, h * 0.4, 10, 8, h + 120, 4, 1.5))), WHITE, 0.5); ports(h * 0.3, h * 0.3); return g; }
  if (d.template === 'dock') { put(box(0, 0, z0, w, D, z1, 12, 3), ALU, 0.42, 0.45); ports((z0 + z1) / 2 - 4, 8); return g; }
  // zasilacz, hub, mini PC, ładowarka i własne urządzenie: gładka obudowa z portami
  const small = d.template === 'psu' || d.template === 'charger'; put(box(0, 0, z0, w, D, z1, r, small ? 5 : 2.5), small ? 0x141518 : d.template === 'custom' ? 0x6b6d70 : INK, small ? 0.58 : 0.5); ports((z0 + z1) / 2 - 4, 8);
  if (d.template === 'pc-under') { const zf = under ? z0 : z1; put(merge(Array.from({ length: 7 }, (_, i) => box(w * 0.25, D * 0.3 + i * D * 0.06, zf - 0.3, w * 0.5, D * 0.025, zf + 0.3, 1, 0))), 0x050505, 0.8); }
  return g;
}
/** Rama i inne przeszkody pod blatem. Długa noga to stopa ramy z wkrętami i mocowaniem kolumny. */
export function obstacle(kind: string, o: { x: number; y: number; w: number; d: number; h: number }): THREE.Group {
  const g = new THREE.Group(), { x, y, w, d } = o, F = 0x24262a, put = (geo: THREE.BufferGeometry, color = F, rough = 0.55, metal = 0.1) => g.add(new THREE.Mesh(geo, plain(color, rough, metal))), long = Math.max(w, d) / Math.min(w, d) > 2.5, side = w > d;
  if (kind === 'leg' && long) {
    put(box(x, y, -5, w, d, 0, 6, 0.8)); put(box(x + (side ? 6 : 9), y + (side ? 9 : 6), -38, w - (side ? 12 : 18), d - (side ? 18 : 12), -5, 5, 2)); const L = side ? w : d, W = side ? d : w, c = L / 2 + 5, m = 48;
    put(side ? box(x + c - m, y + 8, -52, 2 * m, W - 16, -38, 9, 2) : box(x + 8, y + c - m, -52, W - 16, 2 * m, -38, 9, 2)); const e = Math.min(70, L * 0.13), heads: THREE.BufferGeometry[] = [], slots: THREE.BufferGeometry[] = [];
    for (const a of [e, L - e]) for (const b of W > 50 ? [26, W - 26] : [W / 2]) { const [X, Y] = side ? [x + a, y + b] : [x + b, y + a]; heads.push(loft(28, [[7.5, 0], [7.5, -2], [6.4, -3.4], [0.01, -3.4]]).translate(X, Y, -38)); slots.push(loft(6, [[2.7, -3.5], [0.01, -3.5]]).translate(X, Y, -38)); }
    put(merge(heads), 0xd4d6d9, 0.36, 0.55); put(merge(slots), 0x050505, 0.8, 0); return g;
  }
  if (kind === 'leg') { put(box(x - 6, y - 6, -5, w + 12, d + 12, 0, 6, 0.8)); put(box(x, y, -90, w, d, -5, 6, 1.5)); return g; }
  if (kind === 'beam') { const a = side ? 6 : 0, b = side ? 0 : 6; put(box(x - a, y - b, -Math.min(o.h, 110), w + 2 * a, d + 2 * b, -1, 4, 2)); return g; }
  const z = -Math.min(o.h, 110); if (kind === 'drawer') { put(box(x, y, z, w, d, 0, 4, 1.5), 0x8b8d90, 0.5, 0.2); put(box(x + w * 0.35, y - 6, z * 0.6, w * 0.3, 8, z * 0.4, 3, 1), 0xd4d6d9, 0.36, 0.55); } else put(box(x, y, z, w, d, 0, 6, 2), kind === 'mechanism' ? F : 0x5b5d61); return g;
}
/** Blat z zaokrąglonymi rogami, przelotkami i wycięciami. */
export function deskGeometry(pts: V2[], cuts: { x: number; y: number; w: number; d: number; round: boolean }[], th: number) {
  const s = pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...pts].reverse() : pts, out = rounded2(s, 14);
  for (const c of cuts) { const h = new THREE.Path(); if (c.round) h.absellipse(c.x + c.w / 2, c.y + c.d / 2, c.w / 2, c.d / 2, 0, Math.PI * 2, true); else h.setFromPoints(rrect(c.x, c.y, c.w, c.d, 4).getPoints(6).reverse()); out.holes.push(h); }
  return ext(out, 0, th, 0.9, 40);
}
