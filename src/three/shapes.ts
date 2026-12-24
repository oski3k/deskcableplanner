import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rect, Side } from '../engine/types';
import { DX, DY } from '../engine/util';
import type { ChannelSpec, HolderSpec, SpoolSpec, SystemPack } from '../systems/types';

/** Kształty poglądowe wyłącznie z wymiarów pakietu. Są nasze, nie pochodzą z plików ani kodu autorów części. */
export type V2 = [number, number];
type G = THREE.BufferGeometry;
/** Skleja wierzchołki o tym samym położeniu i kierunku. Wygląd ten sam, a karta liczy dwa do trzech razy mniej punktów. */
export function weld(g: G): G {
  if (g.index) return g; const P = g.getAttribute('position').array, N = g.getAttribute('normal').array, n = P.length / 3; let size = 16; while (size < n * 2) size *= 2;
  const slot = new Int32Array(size).fill(-1), idx = new Uint32Array(n), p = new Float32Array(P.length), q = new Float32Array(P.length); let m = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 3; let h = Math.imul(Math.round(P[o] * 1e3), 73856093) ^ Math.imul(Math.round(P[o + 1] * 1e3), 19349663) ^ Math.imul(Math.round(P[o + 2] * 1e3), 83492791) ^ Math.imul(Math.round(N[o] * 50), 39916801) ^ Math.imul(Math.round(N[o + 1] * 50), 479001599) ^ Math.imul(Math.round(N[o + 2] * 50), 87178291); h = (h ^ (h >>> 15)) & (size - 1);
    for (;; h = (h + 1) & (size - 1)) { const j = slot[h]; if (j < 0) { slot[h] = m; for (let k = 0; k < 3; k++) { p[m * 3 + k] = P[o + k]; q[m * 3 + k] = N[o + k]; } idx[i] = m++; break; } let same = true; for (let k = 0; k < 3 && same; k++) same = Math.abs(p[j * 3 + k] - P[o + k]) < 1e-3 && Math.abs(q[j * 3 + k] - N[o + k]) < 0.02; if (same) { idx[i] = j; break; } }
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(p.slice(0, m * 3), 3)); b.setAttribute('normal', new THREE.BufferAttribute(q.slice(0, m * 3), 3)); b.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(idx) : idx, 1)); return b;
}
const store = new Map<string, G>();
/** Raz policzony kształt służy przy następnych przebudowach. Każdy model dostaje własną lekką kopię, która dzieli dane z zapamiętanym. */
export function kept(key: string, make: () => G): G {
  let g = store.get(key); if (!g) { if (store.size > 600) store.clear(); store.set(key, g = weld(make())); }
  return share(g);
}
export function share(g: G): G {
  const c = new THREE.BufferGeometry(); c.setIndex(g.index); for (const k of Object.keys(g.attributes)) c.setAttribute(k, g.getAttribute(k)); return c;
}
const tri = (p: number[]): G => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.computeVertexNormals(); return b; };
const bare = (x: G) => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (k !== 'position' && k !== 'normal') y.deleteAttribute(k); return y; };
export const merge = (a: G[]): G => mergeGeometries(a.map(bare));
/** Bryła z kolejnych wielokątów foremnych: [odległość ścianki od osi, z]. */
export function loft(n: number, prof: V2[], rot = Math.PI / n, close = false): G {
  const p: number[] = [], c = 1 / Math.cos(Math.PI / n), at = (k: number, i: number) => { const [a, z] = prof[k], t = rot + i * 2 * Math.PI / n; return [a * c * Math.cos(t), a * c * Math.sin(t), z]; };
  for (let k = 0; k < prof.length - (close ? 0 : 1); k++) for (let i = 0; i < n; i++) { const q = (k + 1) % prof.length, A = at(k, i), B = at(k, i + 1), C = at(q, i + 1), D = at(q, i); p.push(...A, ...B, ...C, ...A, ...C, ...D); }
  return tri(p);
}
export const shape = (pts: V2[], holes: [number, number, number][] = []) => { const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))); for (const [x, y, r] of holes) { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); } return s; };
export const ext = (s: THREE.Shape, z0: number, z1: number, bev = 0, seg = 28): G => { const e = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, z1 - z0 - 2 * bev), bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: seg }); e.translate(0, 0, z0 + bev); return e; };
/** Wielokąt z zaokrąglonymi rogami. */
export function rounded2(p: V2[], r: number): THREE.Shape {
  const s = new THREE.Shape(), n = p.length;
  p.forEach((b, i) => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, la / 2, lc / 2), A: V2 = [b[0] + (a[0] - b[0]) * q / la, b[1] + (a[1] - b[1]) * q / la], C: V2 = [b[0] + (c[0] - b[0]) * q / lc, b[1] + (c[1] - b[1]) * q / lc]; if (i) s.lineTo(...A); else s.moveTo(...A); s.quadraticCurveTo(...b, ...C); });
  s.closePath(); return s;
}
export const rrect = (x: number, y: number, w: number, d: number, r: number) => rounded2([[x, y], [x + w, y], [x + w, y + d], [x, y + d]], r);
export const box = (x: number, y: number, z0: number, w: number, d: number, z1: number, r = 3, bev = 1.2): G => ext(rrect(x, y, w, d, Math.min(r, w / 2 - 0.01, d / 2 - 0.01)), z0, z1, Math.min(bev, (z1 - z0) / 3, w / 4, d / 4), 6);

/* Płytka. Wymiary bazowe dla pola 25 i grubości 6,4 mm; `fit` skaluje je do pakietu. z=0 przy blacie, wnętrze w stronę patrzącego. */
const fit = (g: G, pack: SystemPack) => g.scale(pack.pitch / 25, pack.pitch / 25, pack.plate.thickness / 6.4), T = -6.4, HD = 7.32;
export const ringGeometry = (pack: SystemPack) => fit(loft(8, [[12.5, 0], [12.5, T], [11.75, T], [11.15, T + 0.7], [11.15, T + 1.35], [10.85, T + 1.8], [11.15, T + 2.25], [11.15, T + 3], [10.85, T + 3.45], [11.15, T + 3.9], [11.15, T + 5.7], [11.75, 0]], Math.PI / 8, true), pack);
export const nodeGeometry = (pack: SystemPack) => fit(merge([ext(shape([[HD, 0], [0, HD], [-HD, 0], [0, -HD]], [[0, 0, 3.75]]), T, 0, 0, 10), loft(16, [[3.75, T], [3.3, T + 0.55], [3.3, T + 1.1], [3.02, T + 1.6], [3.3, T + 2.1], [3.3, T + 5.8], [3.75, 0]])]), pack);
/** Brzeg płytki między dwoma polami: trójkąt po stronie d. */
export const edgeGeometry = (d: number, pack: SystemPack) => { const u: V2 = [DX[d], DY[d]], v: V2 = [-u[1], u[0]]; return fit(ext(shape([[v[0] * HD, v[1] * HD], [-v[0] * HD, -v[1] * HD], [u[0] * HD, u[1] * HD]]), T, 0), pack); };
/** Uproszczone wersje części, których są setki. Widać je tylko w ruchu na słabszym sprzęcie, w cieniach i z daleka. */
export const ringLite = (pack: SystemPack) => fit(loft(8, [[12.5, T], [11.6, T], [11.1, T + 1], [11.1, 0]], Math.PI / 8), pack);
export const nodeLite = (pack: SystemPack) => { const s = shape([[HD, 0], [0, HD], [-HD, 0], [0, -HD]], [[0, 0, 3.3]]), cap = new THREE.ShapeGeometry(s, 4).translate(0, 0, T); return fit(merge([cap, loft(8, [[3.1, T], [3.1, 0]])]), pack); };
export const snapLite = (pack: SystemPack, end: number) => { const k = pack.pitch / 25; return loft(8, [[11, 0], [11, -6.4], [8.6, -6.4], [8.6, -9.4], [7.5, -9.4], [7.5, -end], [2.6, -end], [2.6, -end + 3.4], [0.01, -end + 3.4]]).scale(k, k, pack.plate.thickness / 6.4); };
/** Wkręt z łbem krzyżowym. z=0 to powierzchnia płytki, trzpień idzie w górę. */
export function screwGeometry(len: number, thread = false): { head: G; slot: G } {
  const r = 3.7, a = 0.75, b = 2.1, c = new THREE.Shape(); c.absarc(0, 0, r, 0, Math.PI * 2, false); c.holes.push(new THREE.Path(([[a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b]] as V2[]).map(q => new THREE.Vector2(...q))));
  const t: V2[] = [[r, 0.9], [1.9, 2.9]]; if (thread) for (let z = 3.4; z < len - 2; z += 1.15) t.push([1.35, z], [2, z + 0.5], [1.35, z + 0.75]); else t.push([1.9, len - 3]); t.push([0.1, len]);
  return { head: merge([ext(c, -0.1, 0.9, 0, 20), loft(24, t)]), slot: ext(shape([[-b, -b], [b, -b], [b, b], [-b, b]]), 0.85, 0.9) };
}
/** Łącznik: ośmiokąt w polu płytki i gwintowana szyjka do kanału. */
export function snapGeometry(pack: SystemPack, end: number): G {
  const t: V2[] = [[8.6, -6.4], [8.6, -9.4], [7.9, -9.4]]; for (let z = 9.6; z < end - 0.6; z += 1.5) t.push([7.1, -z], [7.9, -z - 0.75]); t.push([7, -end], [2.6, -end], [2.6, -end + 3.4], [0.01, -end + 3.4]);
  const clips = [0, 1, 2, 3].map(i => box(-3.2, 10.6, -5, 6.4, 0.9, -0.6, 0.4, 0.2).rotateZ(i * Math.PI / 2)), k = pack.pitch / 25;
  return merge([loft(8, [[0.01, 0], [10.4, 0], [10.9, -0.8], [10.9, -2.2], [11.25, -3], [10.9, -3.8], [10.9, -5.6], [10.5, -6.4], [0.01, -6.4]]), loft(28, t), ...clips]).scale(k, k, pack.plate.thickness / 6.4);
}

/** Ścianki kanału jako łamane z wnętrzem po lewej stronie. Złożone po kolei dają pełny obrys. */
function outline(s: ChannelSpec, dirs: number[], W: number, P: number, arm: number): V2[][] {
  if (s.kind === 'I') {
    const L = s.len! * P, w = W * P, x = DX[dirs[0]] !== 0, at = (a: number, b: number): V2 => (x ? [a, b] : [b, a]);
    const parts: V2[] = []; let q = 0; for (const c of s.cuts ?? []) { const a = (c + 0.5) * P - 6; if (a > q) parts.push([q, a]); q = a + 12; } parts.push([q, L]);
    const near = parts.map(([a, b]): V2[] => [at(a, 0), at(b, 0)]), far = [...parts].reverse().map(([a, b]): V2[] => [at(b, w), at(a, w)]); return x ? [...near, ...far] : [...parts.map(([a, b]): V2[] => [at(a, w), at(b, w)]), ...[...parts].reverse().map(([a, b]): V2[] => [at(b, 0), at(a, 0)])];
  }
  const h = W * P / 2, o = (p: V2): V2 => [p[0] + h, p[1] + h]; // początek w rogu bloku środkowego
  if (s.kind === 'C') {
    const R = P * (W / 2 + s.r! - 1), d = dirs[0], e = (d + 1) & 3, tr = ([u, v]: V2): V2 => o([DX[d] * u + DX[e] * v, DY[d] * u + DY[e] * v]);
    const arc = (r: number, back: boolean) => { const a: V2[] = []; for (let k = 0; k <= 18; k++) { const t = (back ? 18 - k : k) / 18, q = -Math.PI / 2 - t * Math.PI / 2; a.push([R + r * Math.cos(q), R + r * Math.sin(q)]); } return a; };
    return [([[R + P, h], ...arc(R - h, false), [h, R + P]] as V2[]).map(tr), ([[-h, R + P], ...arc(R + h, true), [R + P, -h]] as V2[]).map(tr)];
  }
  const len = (d: number) => { const i = dirs.indexOf(d); return i < 0 ? 0 : (s.kind === 'L' ? [s.lx!, s.ly!][i] : arm) * P; };
  const pt = (d: number, l: number, side: number): V2 => o([DX[d] * (h + l) + DX[side] * h, DY[d] * (h + l) + DY[side] * h]);
  const walls: V2[][] = []; let cur: V2[] = [];
  for (let d = 0; d < 4; d++) { const L = len(d), prev = (d + 3) & 3; cur.push(pt(d, 0, prev)); if (L) { cur.push(pt(d, L, prev)); walls.push(cur); cur = [pt(d, L, (d + 1) & 3)]; } }
  walls[0] = [...cur, ...walls[0]]; return walls;
}
const dedupe = (l: V2[]) => l.filter((p, i) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.01);
/** Normalna z poprawką na róg, żeby ścianka miała stałą grubość. */
const mitre = (l: V2[]) => l.map((p, i): V2 => { const n = (u: V2, v: V2): V2 => { const q = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / q, (v[0] - u[0]) / q]; }, a = i ? n(l[i - 1], p) : n(p, l[1]), b = i + 1 < l.length ? n(p, l[i + 1]) : a, x = a[0] + b[0], y = a[1] + b[1], q = 2 / (x * x + y * y || 1); return [x * q, y * q]; });
const off = (l: V2[], k: number) => { const m = mitre(l); return l.map((p, i): V2 => [p[0] + m[i][0] * k, p[1] + m[i][1] * k]); };
/** Zamknięty przekrój [odsunięcie do wnętrza, z] przeciągnięty po ściance, z zaślepionymi końcami. */
function sweep(line: V2[], prof: V2[]): G {
  const p: number[] = [], m = mitre(line), n = line.length, at = (i: number, k: number) => [line[i][0] + m[i][0] * prof[k][0], line[i][1] + m[i][1] * prof[k][0], prof[k][1]];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < prof.length; k++) { const q = (k + 1) % prof.length, A = at(i, k), B = at(i + 1, k), C = at(i + 1, q), D = at(i, q); p.push(...A, ...B, ...C, ...A, ...C, ...D); }
  const f = THREE.ShapeUtils.triangulateShape(prof.map(q => new THREE.Vector2(...q)), []); for (const i of [0, n - 1]) for (const t of f) for (const k of t) p.push(...at(i, k));
  return tri(p);
}
/** Środki pól kanału w jego układzie, do miniatur. */
const ownCells = (s: ChannelSpec, dirs: number[], arm: number): V2[] => {
  const c: V2[] = [], W = s.w; if (s.kind === 'I') { for (let a = 0; a < s.len!; a++) for (let b = 0; b < W; b++) c.push(DX[dirs[0]] ? [a, b] : [b, a]); return c; } if (s.kind === 'C') return c;
  for (let a = 0; a < W; a++) for (let b = 0; b < W; b++) c.push([a, b]);
  dirs.forEach((d, i) => { const L = s.kind === 'L' ? [s.lx!, s.ly!][i] : arm; for (let k = 1; k <= L; k++) for (let b = 0; b < W; b++) c.push(DX[d] ? [DX[d] > 0 ? W - 1 + k : -k, b] : [b, DY[d] > 0 ? W - 1 + k : -k]); }); return c;
};
/** Podstawa z otworami pod łączniki i pokrywa. Początek układu: róg pola początkowego, z=0 to górna powierzchnia podstawy. */
export function channelGeometry(s: ChannelSpec, dirs: number[], pack: SystemPack, cells = ownCells(s, dirs, pack.channel.arm)): { base: G; lid: G } {
  return shell(outline(s, dirs, s.w, pack.pitch, pack.channel.arm).map(dedupe).filter(l => l.length > 1), cells, pack.channel.outerHeight(s.h), pack);
}
/** Podstawa i pokrywa z łamanych ścianek o wysokości H. */
function shell(w: V2[][], cells: V2[], H: number, pack: SystemPack): { base: G; lid: G } {
  const c = pack.channel, P = pack.pitch, F = c.floor, top = Math.min(9.63, H - c.ceiling - 1);
  const floor = w.flatMap(l => off(l, 2)), gap = ([x, y]: V2) => Math.min(...floor.map((a, i) => { const b = floor[(i + 1) % floor.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); }));
  const holes = cells.map(([i, j]): V2 => [(i + 0.5) * P, (j + 0.5) * P]).filter(q => gap(q) > 6.2), dish = loft(20, [[5.6, -F], [3.1, -F + 1.9], [2.6, -F + 1.9], [2.6, 0]]);
  const wall: V2[] = [[3, 0], [1.9, 0], [0, -2.2], [0, -6.2], [0.8, -6.9], [0.8, -top], [2, -top], [2, -F - 2.1], [3, -F + 0.1]], y0 = Math.max(-6.5, -top + 2), lid: V2[] = [[0, y0], [0, -H + 3.9], [3.9, -H], [4.6, -H], [4.6, -H + c.ceiling], [2, -H + c.ceiling + 2.5], [2, y0 - 3.4], [0.6, y0 - 3.4], [0.6, y0]];
  return {
    base: merge([ext(shape(floor, holes.map(([x, y]) => [x, y, 5.6])), -F, 0, 0, 10), ...w.map(l => sweep(l, wall)), ...holes.map(([x, y]) => dish.clone().translate(x, y, 0))]),
    lid: merge([ext(shape(w.flatMap(l => off(l, 4.5))), -H, -H + c.ceiling), ...w.map(l => sweep(l, lid))]),
  };
}
/** Ogniwo łańcucha: rama ze światłem na kable. Oś w pionie, z=0 u góry. */
export function linkGeometry(c: SystemPack['drop']['chain'], h = c.pitch - 3): G {
  const { inner: i, outer: o } = c, tx = (o.w - i.w) / 2, ty = (o.h - i.h) / 2;
  return merge([box(-o.w / 2, -o.h / 2, -h, tx, o.h, 0, 2, 0.8), box(o.w / 2 - tx, -o.h / 2, -h, tx, o.h, 0, 2, 0.8), box(-i.w / 2 - 1, -o.h / 2, -h * 0.8, i.w + 2, ty, -h * 0.2, 1, 0.5), box(-i.w / 2 - 1, o.h / 2 - ty, -h * 0.8, i.w + 2, ty, -h * 0.2, 1, 0.5)]);
}
/** Podstawa łańcucha: rama przykręcana do blatu albo klejona do nogi. */
export function chainBaseGeometry(c: SystemPack['drop']['chain'], s: { x: number; y: number; z: number }): G {
  const { inner: i } = c, a = (s.x - i.w) / 2, b = (s.y - i.h) / 2, z = -4;
  return merge([box(-s.x / 2, -s.y / 2, z, a, s.y, 0, 2, 0.6), box(s.x / 2 - a, -s.y / 2, z, a, s.y, 0, 2, 0.6), box(-i.w / 2 - 1, -s.y / 2, z, i.w + 2, b, 0, 1, 0.6), box(-i.w / 2 - 1, s.y / 2 - b, z, i.w + 2, b, 0, 1, 0.6), linkGeometry(c, s.z)]);
}
/** Osłona na rzep: miękka rura z zakładką. */
export const sleeveGeometry = (d: number, len: number): G => merge([loft(32, [[d / 2 + 1.6, 0], [d / 2 + 1.6, -len], [d / 2 - 0.4, -len], [d / 2 - 0.4, 0]], Math.PI / 32, true), box(-7, d / 2 + 0.6, -len, 14, 1.8, 0, 0.8, 0.3)]);
/** Plecionka: rdzeń i pasma biegnące w obie strony, na przemian nad sobą i pod sobą. */
export function braidGeometry(line: THREE.Curve<THREE.Vector3>, len: number, r: number, lite = false): G {
  const n = Math.min(lite ? 160 : 420, Math.max(12, Math.round(len / (lite ? 7 : 3)))), f = line.computeFrenetFrames(n, false), at = Array.from({ length: n + 1 }, (_, i) => line.getPointAt(i / n)), many = 8, lay = r * 7;
  class Strand extends THREE.Curve<THREE.Vector3> {
    constructor(private k: number, private way: 1 | -1) { super(); }
    override getPoint(t: number, v = new THREE.Vector3()) {
      const x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), u = x - i, turn = x / n * len / lay * 2 * Math.PI, a = this.way * turn + this.k * 2 * Math.PI / many, R = r * (0.95 + 0.05 * this.way * Math.cos(turn * many + this.k * Math.PI));
      return v.copy(at[i]).lerp(at[i + 1], u).addScaledVector(f.normals[i], Math.cos(a) * R * (1 - u)).addScaledVector(f.normals[i + 1], Math.cos(a) * R * u).addScaledVector(f.binormals[i], Math.sin(a) * R * (1 - u)).addScaledVector(f.binormals[i + 1], Math.sin(a) * R * u);
    }
    override getPointAt(t: number, v?: THREE.Vector3) { return this.getPoint(t, v); }
  }
  const strands = ([1, -1] as const).flatMap(way => Array.from({ length: many }, (_, k) => new THREE.TubeGeometry(new Strand(k, way), n, r * 0.17, lite ? 3 : 5)));
  return merge([new THREE.TubeGeometry(line, n, r * 0.93, lite ? 8 : 20), ...strands]);
}
/** Szpula: prosty kanał otwarty z obu stron i bęben z rdzeniem obok. Układ własny: x wzdłuż kanału, y w stronę bębna, początek w rogu pola początkowego. */
export function spoolGeometry(s: SpoolSpec, pack: SystemPack): { base: G; lid: G } {
  const S = pack.spool!, P = pack.pitch, L = s.n * P, m = S.depth * P / 2, r = m, a0 = Math.asin((P - m) / r), arc = (cx: number, a: number, b: number): V2[] => Array.from({ length: 25 }, (_, i): V2 => { const t = a + (b - a) * i / 24; return [cx + r * Math.cos(t), m + r * Math.sin(t)]; });
  const q = shell([[[0, 0], [L, 0]], dedupe([[L, P], ...arc(L - m, a0, Math.PI / 2), ...arc(m, Math.PI / 2, Math.PI - a0), [0, P]])], S.holes(s), S.height, pack), F = pack.channel.floor, z = -(S.height - pack.channel.ceiling - 0.6), half = (s.n - S.depth) * P / 2;
  const core = half ? box(m, m - 1.6, z, 2 * half, 3.2, -F + 0.2, 1.5, 0.4) : loft(28, [[S.core, -F + 0.2], [S.core, z + 0.6], [S.core - 0.6, z], [0.01, z]]).translate(L / 2, m, 0);
  return { base: merge([q.base, core]), lid: q.lid };
}
/** Uchwyt: plecy, ścianki i zagięte narożniki, które trzymają urządzenie. */
export function holderGeometry(r: Rect, closed: Side, s: HolderSpec, pair: boolean, pack: SystemPack, part: 'body' | 'cover' = 'body'): G {
  const H = pack.holder, x = closed === 'left' || closed === 'right', t = Math.max(2.4, H.wall), h = s.ih + H.back + H.wall, L = x ? r.w : r.d, W = x ? r.d : r.w, k = pair ? Math.min(L, 40) : Math.min(30, L * 0.8), lip = 8.5, c = Math.min(15, W / 3), ge: G[] = [];
  const b = (u0: number, v0: number, u1: number, v1: number, z0: number, z1: number) => { const X = x ? (closed === 'left' ? [r.x + u0, r.x + u1] : [r.x + r.w - u1, r.x + r.w - u0]) : [r.x + v0, r.x + v1], Y = x ? [r.y + v0, r.y + v1] : (closed === 'front' ? [r.y + u0, r.y + u1] : [r.y + r.d - u1, r.y + r.d - u0]); ge.push(box(X[0], Y[0], -z1, X[1] - X[0], Y[1] - Y[0], -z0, 0.8, 0.35)); };
  if (s.cord) { // połówka pudełka: wycięcie na kabel w dnie, przód pełny albo z szerokim brzegiem
    const a = (W - s.cord) / 2, z = W - a, mid = H.back + s.ih / 2, notch = t + 9, rim = 18;
    if (part === 'cover') { b(notch, 0, L, W, h - H.wall, h); b(0, 0, notch + 0.5, a, h - H.wall, h); b(0, z, notch + 0.5, W, h - H.wall, h); return merge(ge); }
    b(0, 0, L, W, 0, H.back); b(0, 0, L, t, 0, h); b(0, W - t, L, W, 0, h); b(0, 0, t, a, 0, h); b(0, z, t, W, 0, h); b(0, a - 0.5, t, z + 0.5, 0, mid);
    if (!s.shut) { b(0, 0, L, rim, h - H.wall, h); b(0, W - rim, L, W, h - H.wall, h); b(0, 0, rim, a, h - H.wall, h); b(0, z, rim, W, h - H.wall, h); }
    return merge(ge);
  }
  b(0, 0, L, W, 0, H.back);
  [s.openLeft, s.openRight].forEach((open, i) => { const v0 = i ? W - t : 0; if (open) { b(0, v0, c, v0 + t, 0, h); if (!pair) b(L - c, v0, L, v0 + t, 0, h); } else b(0, v0, L, v0 + t, 0, h); });
  for (const e of pair ? [0] : [0, 1]) { const u = (a: number, q: number): V2 => (e ? [L - q, L - a] : [a, q]), [a0, a1] = u(0, t), [k0, k1] = u(0, k), [l0, l1] = u(0, lip + t);
    if (!e && !s.openEnd) b(a0, 0, a1, W, 0, h); else { b(a0, 0, a1, c, 0, h); b(a0, W - c, a1, W, 0, h); }
    b(k0, 0, k1, lip, h - 2.5, h); b(k0, W - lip, k1, W, h - 2.5, h); b(l0, 0, l1, c, h - 2.5, h); b(l0, W - c, l1, W, h - 2.5, h); }
  return merge(ge);
}
