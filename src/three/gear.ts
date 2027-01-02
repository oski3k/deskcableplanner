import * as THREE from 'three';
import { flush } from '../engine/heights';
import { LEDGE, socketOn } from '../engine/plugs';
import { cosSin, isUpright, monitorParts, uprightParts } from '../engine/shape';
import type { Device } from '../engine/types';
import { plain } from './materials';
import { sockets } from './plug';
import { kept, box, ext, loft, merge, rounded2, rrect, shape, type V2 } from './shapes';

const ALU = 0xc3c5c8, INK = 0x17181b, WHITE = 0xe6e4df;
/** Devices drawn from the user's dimensions. Origin in the front left corner, z=0 is the mounting surface; under the desktop the body goes down. */
export function gear(d: Device, used: Set<string>): THREE.Group {
  const g = shell(d), put = (geo: THREE.BufferGeometry | null, color: number, rough: number, metal = 0) => { if (geo) g.add(new THREE.Mesh(geo, plain(color, rough, metal))); }, screen = d.template === 'monitor' && (d.zone === 'top' || (d.zone === 'wall' && !flush(d)));
  // the ports lie exactly where the cable plugs end
  const s = sockets(d, used, (p, geo) => { const q = socketOn(d, p), x = new THREE.Vector3(...q.w), z = new THREE.Vector3(...q.u); return geo.applyMatrix4(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z).setPosition(...q.p)); });
  put(s.rim, 0x2c2e33, 0.45); put(s.dark, 0x070708, 0.7); put(s.metal, 0xd4d6d9, 0.36, 0.55);
  const back = d.ports.filter(p => p.side === 'back').map(p => socketOn(d, p).p), xs = back.map(p => p[0]);
  // a monitor has its ports facing down, in a bar on its back
  if (screen && back.length) { const [, y, z] = back[0], a = Math.min(...xs) - 18, b = Math.max(...xs) + 18; put(box(a, y - LEDGE / 2 - 1, z, b - a, LEDGE + 1, z + 26, 3, 1.5), INK, 0.6); }
  return g;
}
/** The back of a computer: a panel with ports, a fan and a grille. `z` is the height of the ports, `z0` the bottom of the case. */
function rear(d: Device, z0: number): [THREE.BufferGeometry, THREE.BufferGeometry[]] {
  const { w, d: D, h } = d, l = d.ports.filter(p => p.side === 'back'), z = l.length ? socketOn(d, l[0]).p[2] : z0 + h / 2, xs = l.map(p => p.offset), a = l.length ? Math.max(4, Math.min(...xs) - 17) : w * 0.2, b = l.length ? Math.min(w - 4, Math.max(...xs) + 12) : w * 0.8, dark: THREE.BufferGeometry[] = [];
  const R = Math.min(56, w * 0.27), fz = z + 28 + R, slot = (y: number) => dark.push(box(w * 0.2, D - 0.6, y, w * 0.6, 1.1, y + 4, 0.4, 0)); if (fz + R < z0 + h - 12) for (const q of [1, 0.78, 0.56, 0.34]) dark.push(loft(40, [[R * q, 0.5], [R * q - 3, 0.5]]).rotateX(-Math.PI / 2).translate(w / 2, D, fz));
  for (let y = z - 38; y > z0 + 24 && y > z - 140; y -= 10) slot(y); return [box(a, D - 0.6, z - 17, b - a, 1.1, z + 17, 2, 0.2), dark];
}
/** The case alone, without ports. */
function shell(d: Device): THREE.Group {
  const g = new THREE.Group(), { w, d: D, h } = d, put = (geo: THREE.BufferGeometry, color: number, rough = 0.5, metal = 0) => { const m = new THREE.Mesh(geo, plain(color, rough, metal)); g.add(m); return m; };
  if (flush(d)) { put(box(0, 0, 0, w, D, h, 3, 1), WHITE, 0.45); return g; }
  const under = d.zone === 'under', z0 = under ? -h : 0, z1 = under ? 0 : h, r = Math.min(11, w * 0.12, D * 0.16);
  if (d.strip || d.template === 'strip') { put(box(0, 0, z0, w, D, z1, 9, 2.2), 0x1d1e21, 0.45); return g; }
  if (d.template === 'monitor' && !under) {
    const m = monitorParts(d), cx = w / 2, { zs, foot } = m, arc = (x0: number, x1: number, a: number, b: number): V2[] => { const n = 28, l = Array.from({ length: n + 1 }, (_, i) => x0 + (x1 - x0) * i / n); return [...l.map((x): V2 => [x, a - m.sag(x)]), ...l.reverse().map((x): V2 => [x, b - m.sag(x)])]; };
    if (!d.arm && d.zone !== 'wall') put(merge([box(cx - foot.w / 2, D / 2 - foot.d / 2, 0, foot.w, foot.d, 7, 14, 1.5), box(cx - 27, D / 2 + 4, 7, 54, 30, h * 0.73, 8, 2)]), ALU, 0.42, 0.45);
    if (d.curve) { put(ext(shape(arc(0, w, m.front, m.back)), zs, h, 1.2), 0x0b0c0e, 0.25); put(ext(shape(arc(4, w - 4, m.front - 0.6, m.front + 0.4)), zs + 13, h - 5), 0x050505, 0.35); } else { put(box(0, m.front, zs, w, 16, h, 3, 1.5), 0x0b0c0e, 0.25); put(box(4, m.front - 0.6, zs + 13, w - 8, 1, h - 5, 0.4, 0), 0x050505, 0.35); }
    put(box(w * 0.15, m.back - 2, h * 0.33, w * 0.7, m.housing - m.back + 2, h * 0.89, 12, 6), INK, 0.6); return g;
  }
  if (isUpright(d)) {
    const u = uprightParts(d), side = (w - u.cheeks) / 2, t = (u.cheeks - u.body) / 2;
    put(box(0, 0, 0, h - u.z0, D, u.body, r, 2).rotateY(-Math.PI / 2).translate((w + u.body) / 2, 0, u.z0), ALU, 0.42, 0.45);
    put(merge([box(0, u.y, 0, w, u.base, u.z0, 10, 1.5), ...(t > 2 ? [side, w - side - t].map(x => box(x, u.y, u.z0 - 1, t, u.base, u.grip, 3, 1.2)) : [])]), INK, 0.55); return g;
  }
  if (d.template === 'laptop' && !under) {
    put(box(0, 0, 2, w, D, 16, r, 2), ALU, 0.42, 0.45); const n = 14, u = (w - 34) / n, kh = Math.min(13.2, D * 0.057), ky = D * 0.426, keys: THREE.BufferGeometry[] = [], key = (i: number, j: number, m: number) => keys.push(box(17 + i * u + 0.9, ky + j * (kh + 6) + 0.9, 15.6, u * m - 1.8, kh + 3.6, 17, 2, 0.3));
    for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) if (j || i < 2 || i > 8) key(i, j, 1); else if (i === 2) key(2, 0, 7);
    put(merge(keys), INK, 0.6); put(box(w / 2 - w * 0.19, D * 0.045, 15.8, w * 0.38, D * 0.34, 16.25, 5, 0.1), 0x9a9da1, 0.5, 0.6);
    const lid = new THREE.Group(); lid.add(new THREE.Mesh(box(0, 0, -5, w, D, 0, r, 1.5), plain(ALU, 0.42, 0.45)), new THREE.Mesh(box(5, 6, 0, w - 10, D - 12, 0.4, 7, 0.1), plain(0x0b0c0e, 0.25))); lid.position.set(0, D - 2, 14); lid.rotation.x = Math.PI * 0.42; g.add(lid); return g;
  }
  if (d.template === 'lamp' && d.zone === 'wall') {
    const cx = w / 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), k = Math.min(1, w / 160), y = D * 0.1;
    put(box(cx - 32, D - 24, 30, 64, 24, 130, 10, 3), WHITE, 0.45); put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(cx, D - 20, 90), V(cx, D * 0.62, 100), V(cx, D * 0.5, h * 0.6), V(cx, D * 0.4, h * 0.92), V(cx, y, h * 0.95)]), 50, 6.5, 12), 0xd4d6d9, 0.36, 0.55);
    put(loft(48, [[14, 40], [22, 30], [62, 0], [60, 0], [20, 28], [0.01, 28]]).scale(k, k, 1).translate(cx, y, h * 0.885), WHITE, 0.45); return g;
  }
  if (d.template === 'lamp' && !under) {
    const R = Math.min(w, D) / 2 - 6, cx = w / 2, cy = D / 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), k = Math.min(1, w / 160); put(loft(64, [[R, 0], [R, 12], [R - 4, 16], [0.01, 16]]).translate(cx, cy, 0), WHITE, 0.45);
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(cx, cy, 14), V(cx, cy, h * 0.78), V(cx - 30 * k, cy - 20 * k, h * 0.95), V(cx - 140 * k, cy - 62 * k, h * 0.95)]), 50, 6.5, 12), 0xd4d6d9, 0.36, 0.55); put(loft(48, [[14, 40], [22, 30], [62, 0], [60, 0], [20, 28], [0.01, 28]]).scale(k, k, 1).translate(cx - 150 * k, cy - 66 * k, h * 0.885), WHITE, 0.45); return g;
  }
  if (d.template === 'speaker' && !under) { put(box(0, 0, 0, w, D, h, 8, 3), INK, 0.6); const cone = (R: number, z: number) => loft(40, [[R, 0], [R * 0.92, 1.5], [R * 0.4, -R * 0.2], [0.01, -R * 0.1]]).rotateX(Math.PI / 2).translate(w / 2, -0.2, z); put(merge([cone(w * 0.36, h * 0.34), cone(w * 0.17, h * 0.76)]), 0x303236, 0.4); return g; }
  if (d.template === 'keyboard' && !under) {
    const n = 15, rows = 5, m = 9, u = (w - 2 * m) / n, v = (D - 2 * m) / rows, wide: Record<number, [number, number][]> = { 0: [[0, 1.25], [1.25, 1.25], [2.5, 1.25], [3.75, 6.25], [10, 1.25], [11.25, 1.25], [12.5, 1.25], [13.75, 1.25]], 1: [[0, 2.25], [12.25, 2.75]], 2: [[0, 1.75], [12.75, 2.25]], 3: [[0, 1.5], [13.5, 1.5]], 4: [[13, 2]] };
    const free: Record<number, [number, number]> = { 1: [2.25, 12.25], 2: [1.75, 12.75], 3: [1.5, 13.5], 4: [0, 13] }, keys: THREE.BufferGeometry[] = [], key = (x: number, j: number, k: number) => keys.push(box(m + x * u + 0.8, m + j * v + 0.8, h * 0.55, k * u - 1.6, v - 1.6, h * (0.9 + j * 0.02), 2.5, 1.2));
    put(box(0, 0, 0, w, D, h * 0.62, 8, 2.5), INK, 0.55); for (let j = 0; j < rows; j++) { for (const [x, k] of wide[j]) key(x, j, k); const f = free[j]; if (f) for (let x = f[0]; x < f[1] - 0.5; x++) key(x, j, 1); } put(merge(keys), 0x2c2e33, 0.62); return g;
  }
  if (d.template === 'mouse' && !under) {
    const n = 22, prof: [number, number][] = [[0.01, 0], [0.47, 0], ...Array.from({ length: n + 1 }, (_, i): [number, number] => { const v = i / n * Math.PI / 2; return [Math.max(0.01, 0.5 * Math.cos(v) ** 0.62), h * (0.06 + 0.94 * Math.sin(v))]; })];
    put(loft(64, prof).scale(w, D, 1).translate(w / 2, D / 2, 0), INK, 0.5); put(box(w / 2 - 0.5, D * 0.55, h * 0.5, 1, D * 0.38, h * 0.93, 0.4, 0), 0x050505, 0.8); put(new THREE.CylinderGeometry(9, 9, 7, 24).rotateZ(Math.PI / 2).translate(w / 2, D * 0.74, h * 0.76), 0x3a3c40, 0.7); return g;
  }
  if (d.template === 'mat' && !under) { put(box(0, 0, 0, w, D, h, 12, 0.8), 0x3a3c41, 0.95); put(ext(rounded2([[3, 3], [w - 3, 3], [w - 3, D - 3], [3, D - 3]], 10), h, h + 0.25), 0x44464c, 0.98); return g; }
  if (d.template === 'pc-desk' || d.template === 'pc-floor') {
    put(box(0, 0, 8, w, D, h, 8, 2.5), INK, 0.55); put(merge([[16, 18], [w - 46, 18], [16, D - 48], [w - 46, D - 48]].map(([x, y]) => box(x, y, 0, 30, 30, 9, 6, 1))), 0x050505, 0.8);
    put(box(0.8 - 1.4, 22, 34, 1.6, D - 60, h - 26, 0.4, 0), 0x24262b, 0.12); put(merge(Array.from({ length: Math.floor((h - 90) / 9) }, (_, i) => box(16, -0.4, 40 + i * 9, w - 32, 1, 44 + i * 9, 0.4, 0))), 0x050505, 0.85);
    const fan = (y: number) => [box(w * 0.18, y, h - 0.2, w * 0.64, 1.6, h + 0.4, 0.6, 0)]; put(merge(Array.from({ length: Math.floor(D * 0.62 / 9) }, (_, i) => fan(D * 0.2 + i * 9)).flat()), 0x050505, 0.85); put(new THREE.CylinderGeometry(8, 8, 2, 28).rotateX(Math.PI / 2).translate(w - 24, 14, h + 0.4).rotateX(0), 0xc3c5c8, 0.4, 0.5); const m = new THREE.Vector3(0, 0, z0); if (under) g.children.forEach(q => q.position.copy(m)); const [io, dark] = rear(d, z0); put(io, 0x8d9095, 0.42, 0.5); if (dark.length) put(merge(dark), 0x050505, 0.85); return g;
  }
  if (d.template === 'console' && !under) { const m = h * 0.46; put(merge([box(0, 0, 4, w, D, m, 16, 3), box(0, 0, m + 5, w, D, h, 16, 3)]), WHITE, 0.42); put(box(5, 5, 0, w - 10, D - 10, h - 6, 12, 0.5), INK, 0.4); put(box(w * 0.2, -0.3, m + 1.2, w * 0.34, 1.2, m + 3.6, 0.4, 0), 0x9a9da1, 0.4, 0.4); return g; }
  if (d.template === 'soundbar' && !under) { put(box(0, 0, 3, w, D, h, Math.min(18, D * 0.3), 4), INK, 0.6); put(merge(Array.from({ length: Math.floor((w - 40) / 5) }, (_, i) => box(20 + i * 5, -0.4, 11, 2.2, 1.2, h - 9, 0.5, 0))), 0x34363b, 0.9); put(merge([[24, 12], [w - 74, 12]].map(([x, y]) => box(x, y, 0, 50, D - 24, 4, 6, 0.6))), 0x050505, 0.9); return g; }
  if (d.template === 'subwoofer') { put(box(0, 0, 12, w, D, h, 8, 3), INK, 0.6); put(loft(48, [[w * 0.38, 0], [w * 0.35, 2], [w * 0.16, -w * 0.08], [0.01, -w * 0.05]]).rotateX(Math.PI / 2).translate(w / 2, -0.2, h * 0.52), 0x303236, 0.4); return g; }
  if (d.template === 'mic' && !under) {
    const R = Math.min(w, D) / 2, cx = w / 2, cy = D / 2, b = Math.min(30, R * 0.55), z = h * 0.42; put(loft(56, [[R, 0], [R, 9], [R - 3, 12], [0.01, 12]]).translate(cx, cy, 0), INK, 0.5); put(new THREE.CylinderGeometry(5, 5, z, 18).rotateX(Math.PI / 2).translate(cx, cy, z / 2 + 6), ALU, 0.36, 0.55);
    put(loft(48, [[b * 0.7, z], [b, z + 6], [b, h * 0.7], [0.01, h * 0.7]]).translate(cx, cy, 0), INK, 0.45); put(loft(48, [[b, h * 0.7], [b, h - b * 0.7], [b * 0.8, h - b * 0.25], [b * 0.4, h], [0.01, h]]).translate(cx, cy, 0), 0x8d9095, 0.55, 0.5); put(loft(48, [[b + 0.7, h * 0.69], [b + 0.7, h * 0.715]], Math.PI / 48).translate(cx, cy, 0), 0xd4d6d9, 0.36, 0.55); return g;
  }
  if (d.template === 'headphones' && !under) {
    const cx = w / 2, cy = D / 2, r = Math.min(w * 0.4, 72), z = h - r - 10; put(loft(56, [[Math.min(w, D) / 2, 0], [Math.min(w, D) / 2, 8], [Math.min(w, D) / 2 - 3, 11], [0.01, 11]]).translate(cx, cy, 0), ALU, 0.4, 0.5); put(new THREE.CylinderGeometry(6, 6, h - 34, 20).rotateX(Math.PI / 2).translate(cx, cy, (h - 34) / 2 + 8), ALU, 0.36, 0.55); put(box(cx - 24, cy - 16, h - 28, 48, 32, h - 16, 8, 3), ALU, 0.4, 0.5);
    const at = (t: number, k: number) => new THREE.Vector3(cx + Math.cos(t) * r * k, cy, z + Math.sin(t) * r), arc = new THREE.CatmullRomCurve3([new THREE.Vector3(cx - r, cy, z - 34), ...Array.from({ length: 13 }, (_, i) => at(Math.PI - i * Math.PI / 12, 1)), new THREE.Vector3(cx + r, cy, z - 34)]); put(new THREE.TubeGeometry(arc, 60, 6.5, 12).scale(1, 1, 1), INK, 0.6);
    put(merge([-1, 1].map(k => new THREE.CylinderGeometry(34, 37, 20, 36).rotateZ(Math.PI / 2 * k).translate(cx + k * (r + 1), cy, z - 40))), INK, 0.55); put(merge([-1, 1].map(k => new THREE.TorusGeometry(27, 9, 12, 32).rotateY(Math.PI / 2).translate(cx + k * (r - 12), cy, z - 40))), 0x2c2e33, 0.9); return g;
  }
  if (d.template === 'webcam' && !under) { put(box(0, D * 0.18, h * 0.34, w, D * 0.5, h, Math.min(16, D * 0.2), 5), INK, 0.45); put(box(w * 0.3, D * 0.3, 0, w * 0.4, D * 0.6, h * 0.36, 3, 1.5), 0x24262a, 0.6); const y = D * 0.18; put(new THREE.CylinderGeometry(h * 0.22, h * 0.22, 3, 32).translate(w / 2, y - 0.6, h * 0.67), 0x3a3c40, 0.4, 0.4); put(new THREE.CylinderGeometry(h * 0.15, h * 0.15, 3.4, 32).translate(w / 2, y - 0.8, h * 0.67), 0x050608, 0.08); return g; }
  if (d.template === 'tablet' && !under) { const L = h / Math.sin(1.22), s = new THREE.Group(); s.add(new THREE.Mesh(box(0, 0, 0, w, L - 6, 7, 10, 2.5), plain(ALU, 0.42, 0.45)), new THREE.Mesh(box(7, 7, 6.9, w - 14, L - 20, 7.4, 5, 0.1), plain(0x050608, 0.2))); s.position.set(0, D * 0.2, 5); s.rotation.x = 1.22; g.add(s); put(merge([box(w * 0.25, D * 0.06, 0, w * 0.5, D * 0.9, 5, 10, 1.5), box(w * 0.25, D * 0.06, 0, w * 0.5, 7, 16, 3, 1.5), box(w / 2 - 22, D * 0.62, 4, 44, 9, h * 0.62, 3, 1.5)]), INK, 0.5); return g; }
  if (d.template === 'printer' && !under) { put(box(0, 0, 0, w, D, h * 0.8, 14, 4), WHITE, 0.5); put(box(w * 0.05, D * 0.1, h * 0.79, w * 0.9, D * 0.82, h, 12, 4), 0x2a2c30, 0.5); put(box(w * 0.14, -0.4, h * 0.2, w * 0.72, 1.4, h * 0.5, 0.6, 0), 0x0c0d0e, 0.8); put(box(w * 0.18, -Math.min(60, D * 0.18), h * 0.19, w * 0.64, Math.min(70, D * 0.2), h * 0.22, 4, 0.8), 0x2a2c30, 0.6); put(box(w * 0.72, D * 0.02, h * 0.8, w * 0.2, D * 0.07, h * 0.83, 3, 0.5), 0x0b0c0e, 0.25); return g; }
  if (d.template === 'nas') { put(box(0, 0, z0, w, D, z1, 6, 2), INK, 0.6); const n = Math.max(1, Math.round(w / 52)), a = z0 + h * 0.12, b = z0 + h * 0.86, u = (w - 12) / n; put(merge(Array.from({ length: n }, (_, i) => box(6 + i * u + 1.5, -1.2, a, u - 3, 3, b, 2, 0.8))), 0x2c2e33, 0.5); put(merge(Array.from({ length: n }, (_, i) => box(6 + i * u + 6, -1.6, a + 8, u - 12, 1, a + 13, 0.4, 0))), 0x8d9095, 0.4, 0.4); return g; }
  if (d.template === 'switch') { put(box(0, 0, z0, w, D, z1, 5, 2), 0x2c3036, 0.5, 0.2); return g; }
  if (d.round) { const e = loft(64, [[0.5, z0 + 1.5], [0.5, z1 - 2], [0.48, z1], [0.01, z1]]); put(merge([e, loft(64, [[0.01, z0], [0.48, z0], [0.5, z0 + 1.5]])]).scale(w, D, 1).translate(w / 2, D / 2, 0), 0x6b6d70, 0.5); return g; }
  if (d.template === 'router' && !under) { put(box(0, 0, 0, w, D, h, 14, 4), WHITE, 0.5); put(merge([0.12, 0.88].map(k => box(w * k - 5, D - 12, h * 0.4, 10, 8, h + 120, 4, 1.5))), WHITE, 0.5); return g; }
  if (d.template === 'dock') { put(box(0, 0, z0, w, D, z1, 12, 3), ALU, 0.42, 0.45); return g; }
  // power brick, hub, mini PC, charger and custom device: a smooth case with ports
  const small = d.template === 'psu' || d.template === 'charger'; put(box(0, 0, z0, w, D, z1, r, small ? 5 : 2.5), small ? 0x141518 : d.template === 'custom' ? 0x6b6d70 : INK, small ? 0.58 : 0.5);
  if (d.template === 'pc-under') { const zf = under ? z0 : z1; put(merge(Array.from({ length: 7 }, (_, i) => box(w * 0.25, D * 0.3 + i * D * 0.06, zf - 0.3, w * 0.5, D * 0.025, zf + 0.3, 1, 0))), 0x050505, 0.8); }
  return g;
}
/** A stand for a device placed higher: a shelf on two sides. z=0 is the desktop, `up` the height of the shelf. */
export function riser(d: Device, up: number): THREE.Group {
  const g = new THREE.Group(), t = Math.min(12, up * 0.3), m = 10, w = d.w + 2 * m, D = d.d + 2 * m, put = (geo: THREE.BufferGeometry) => g.add(new THREE.Mesh(geo, plain(0xe6e4df, 0.55)));
  put(box(-m, -m, up - t, w, D, up, 8, 1.5)); if (up - t > 4) put(merge([box(-m + 6, -m + 6, 0, t, D - 12, up - t + 0.2, 3, 1), box(w - m - 6 - t, -m + 6, 0, t, D - 12, up - t + 0.2, 3, 1)])); return g;
}
/** What holds a device on the wall. Origin in the middle of the device, z=0 is its bottom, `back` the distance to the wall. A screen gets a two-link arm, a camera a rod, other gear a shelf on two brackets; the cables go down between the shelf and the wall. */
export function wallMount(d: Device, back: number, rot: number): THREE.Group | null {
  if (flush(d) || d.strip || d.template === 'strip' || d.template === 'lamp') return null;
  const g = new THREE.Group(), { w, d: D, h } = d, put = (geo: THREE.BufferGeometry, c = 0x2a2c30, r = 0.45, m = 0.35) => g.add(new THREE.Mesh(geo, plain(c, r, m)));
  const bar = (a: V2, b: V2, z: number, wide: number) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n > 1) put(box(-wide / 2, -wide / 2, z - 15, n + wide, wide, z + 15, wide * 0.48, 4).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate(a[0], a[1], 0), 0xc3c5c8, 0.42, 0.45); };
  if (d.template === 'monitor') {
    const [c, s] = cosSin(rot), y = monitorParts(d).housing - D / 2, z = h * 0.61, head: V2 = [-s * (y + 26), c * (y + 26)], foot: V2 = [head[0], back - 24], far = foot[1] - head[1];
    put(box(-50, y, z - 50, 100, 6, z + 50, 6, 1.5).rotateZ(rot * Math.PI / 180)); put(box(-13, y + 4, z - 16, 26, 22, z + 16, 5, 2).rotateZ(rot * Math.PI / 180));
    put(box(foot[0] - 45, back - 10, z - 110, 90, 10, z + 110, 8, 2)); put(box(foot[0] - 16, back - 26, z - 34, 32, 18, z + 34, 5, 2));
    // the elbow sits to the side, so the arm folds when the screen is close to the wall
    if (far > 24) { const elbow: V2 = [head[0] + Math.min(w * 0.3, 130), (head[1] + foot[1]) / 2]; bar(foot, elbow, z - 16, 26); bar(elbow, head, z + 16, 26); for (const p of [foot, elbow, head]) put(new THREE.CylinderGeometry(14, 14, 68, 28).rotateX(Math.PI / 2).translate(p[0], p[1], z)); }
    return g;
  }
  if (d.template === 'webcam') { put(box(-7, 0, 4, 14, back - 4, 14, 4, 2)); put(box(-22, back - 6, -14, 44, 6, 32, 6, 1.5)); return g; }
  const x = Math.max(0, w / 2 - Math.min(40, w * 0.2)), m = 12, deep = D / 2, white = 0xe6e4df;
  put(box(-w / 2 - m, -deep - m, -16, w + 2 * m, D + m, 0, 5, 1.5), white, 0.55, 0);
  for (const k of [-x, x]) { put(box(k - 10, -deep + D * 0.1, -24, 20, back + deep - D * 0.1, -16, 2, 1)); put(box(k - 10, back - 6, -Math.min(190, (D + back) * 0.6), 20, 6, -16, 2, 1)); const H = Math.min(150, D * 0.45, back + deep); put(ext(shape([[back - 4, -20], [back - 4 - H, -20], [back - 4, -20 - H]] as V2[]), -2, 2, 0.4).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))).translate(k, 0, 0)); }
  return g;
}
/** A monitor arm: a jaw on the back edge, a low post, a link below the screen and another one that rises behind the screen. `low` is the height of the lower edge of the screen above the desktop. Desktop coordinates, z=0 is the underside of the desktop. */
export function monitorArm(a: { x: number; w: number; d: number }, back: number, th: number, to: { x: number; y: number; z: number; rot: number; low: number }): THREE.Group {
  const g = new THREE.Group(), put = (geo: THREE.BufferGeometry, c = 0x2a2c30, r = 0.45, m = 0.35) => g.add(new THREE.Mesh(geo, plain(c, r, m))), px = a.x, py = back - 34, R = 17, z = Math.max(th + 60, to.z), zl = th + Math.min(110, Math.max(34, to.low - 34)), W = Math.min(a.w, 90);
  // The clamp and post do not move with the device, so while dragging they are made only once.
  const still = (i: number, make: () => THREE.BufferGeometry) => kept(JSON.stringify(['arm', i, a, back, th, zl]), make);
  put(still(0, () => box(px - W / 2, back - Math.min(a.d, 90), th, W, Math.min(a.d, 90) + 8, th + 9, 8, 2))); put(still(1, () => box(px - W / 2, back + 1, -46, W, 8, th + 9, 3, 1.5))); put(still(2, () => box(px - W / 2, back - a.d * 0.8, -46, W, a.d * 0.8 + 9, -38, 6, 2))); put(still(3, () => loft(24, [[5, -4], [5, -60], [11, -60], [11, -68], [0.01, -68]]).translate(px, back - a.d * 0.45, 0)), 0xd4d6d9, 0.36, 0.55); put(still(4, () => loft(32, [[20, 0], [20, -4], [0.01, -4]]).translate(px, back - a.d * 0.45, 0)));
  put(still(5, () => new THREE.CylinderGeometry(R, R, zl + 16 - th, 32).rotateX(Math.PI / 2).translate(px, py, (zl + 16 + th) / 2)), 0xc3c5c8, 0.42, 0.45);
  // The elbow stands behind the back of the screen, towards the post, so no link passes through the screen.
  const [c, s] = cosSin(to.rot), u = ((px - to.x) * c + (py - to.y) * s) * 0.6, ex = to.x + u * c - s * 24, ey = to.y + u * s + c * 24;
  const bar = (a: [number, number, number], b: [number, number, number]) => { const dx = b[0] - a[0], dy = b[1] - a[1], f = Math.hypot(dx, dy), n = Math.hypot(f, b[2] - a[2]); if (n > 1) put(box(-15, -15, -13, n + 30, 30, 13, 14, 5).rotateY(-Math.atan2(b[2] - a[2], f)).rotateZ(Math.atan2(dy, dx)).translate(...a), 0xc3c5c8, 0.42, 0.45); };
  bar([px, py, zl], [ex, ey, zl]); bar([ex, ey, zl + 28], [to.x, to.y, z]); put(new THREE.CylinderGeometry(16, 16, 58, 28).rotateX(Math.PI / 2).translate(ex, ey, zl + 14));
  const t = to.rot * Math.PI / 180, hub = merge([box(-50, -20, -50, 100, 6, 50, 6, 1.5), box(-13, -16, -16, 26, 18, 16, 5, 2)]).rotateZ(t).translate(to.x, to.y, z); put(hub); return g;
}
/** The frame and other obstacles under the desktop. A long leg is a frame foot with screws and a column mount. */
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
/** A desktop with rounded corners, grommets and cut-outs. */
export function deskGeometry(pts: V2[], cuts: { x: number; y: number; w: number; d: number; round: boolean }[], th: number) {
  const s = pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...pts].reverse() : pts, out = rounded2(s, 14);
  for (const c of cuts) { const h = new THREE.Path(); if (c.round) h.absellipse(c.x + c.w / 2, c.y + c.d / 2, c.w / 2, c.d / 2, 0, Math.PI * 2, true); else h.setFromPoints(rrect(c.x, c.y, c.w, c.d, 4).getPoints(6).reverse()); out.holes.push(h); }
  return ext(out, 0, th, 0.9, 40);
}
