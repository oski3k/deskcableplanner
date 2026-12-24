import type { SystemPack } from '../systems/types';
import { portWorld, topLead, type Placement } from './devices';
import { channelZ, floorZ } from './ends';
import { freePath } from './lengths';
import type { Grid } from './grid';
import { bundleOf } from './bundles';
import type { BundleInst, Cable, CableRoute, Coil, P3, Project, Solution } from './types';
import { spoolPath } from './spools';

/** Przesunięcie każdego kabla w bok, żeby w kanale leżały obok siebie, a nie w jednej linii. */
export function lanes(pr: Project, s: Solution, pack: SystemPack): Map<string, number> {
  const out = new Map<string, number>(), dia = new Map(pr.cables.map(c => [c.id, c.diameter])), comp = new Map<number, Set<string>>();
  for (const c of s.channels) { const q = comp.get(c.comp) ?? new Set(); c.cables.forEach(i => q.add(i)); comp.set(c.comp, q); }
  for (const q of comp.values()) {
    const ids = [...q].sort(), room = pack.channel.innerWidth(s.width) - 2, sum = ids.reduce((a, i) => a + dia.get(i)!, 0), k = Math.min(1.25, room / Math.max(sum, 1));
    let x = -sum * k / 2; for (const i of ids) { const d = dia.get(i)! * k; out.set(i, x + d / 2); x += d; }
  }
  return out;
}
export function routePoints(r: CableRoute, g: Grid, pack: SystemPack, w: number, lane: number): { from: P3[]; mid: P3[]; to: P3[] } {
  const z = channelZ(pack), mid = r.nodes.map(([i, j]): P3 => [g.ox + (i + w / 2) * g.p + lane, g.oy + (j + w / 2) * g.p + lane, z]);
  if (!mid.length) return { from: r.startFree, mid: [], to: [] };
  return { from: [...r.startFree.slice(0, -1), mid[0]], mid, to: [mid[mid.length - 1], ...r.endFree.slice(1)] };
}
/** Zaokrągla załamania łamanej promieniem r. */
export function rounded(p: P3[], r: number, n = 5): P3[] {
  const q = p.filter((a, i) => !i || Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1], a[2] - p[i - 1][2]) > 0.5); if (q.length < 3) return q;
  const out: P3[] = [q[0]];
  for (let i = 1; i + 1 < q.length; i++) {
    const [a, b, c] = [q[i - 1], q[i], q[i + 1]], d = (u: P3, v: P3) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]), da = d(a, b), dc = d(b, c), t = Math.min(r, da / 2, dc / 2);
    const A = b.map((v, k) => v + (a[k] - v) * t / da), C = b.map((v, k) => v + (c[k] - v) * t / dc);
    for (let k = 0; k <= n; k++) { const u = k / n; out.push(b.map((v, m) => A[m] * (1 - u) ** 2 + 2 * v * u * (1 - u) + C[m] * u * u) as P3); }
  }
  out.push(q[q.length - 1]); return out;
}

const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Gładka krzywa przez punkty (Catmull–Rom, wariant centripetalny), próbkowana co `step` mm. */
export function smooth(p: P3[], step = 5): P3[] {
  if (p.length < 3) return p; const out: P3[] = [p[0]], ext = [p[0].map((v, k) => 2 * v - p[1][k]) as P3, ...p, p[p.length - 1].map((v, k) => 2 * v - p[p.length - 2][k]) as P3];
  for (let i = 1; i + 2 < ext.length; i++) {
    const [a, b, c, d] = [ext[i - 1], ext[i], ext[i + 1], ext[i + 2]], t1 = Math.sqrt(dist(a, b)) || 1, t2 = t1 + (Math.sqrt(dist(b, c)) || 1), t3 = t2 + (Math.sqrt(dist(c, d)) || 1), n = Math.max(1, Math.ceil(dist(b, c) / step));
    for (let k = 1; k <= n; k++) {
      // Liczone na zwykłych liczbach, bo podczas przeciągania to tysiące punktów na klatkę.
      const t = t1 + (t2 - t1) * k / n, o: [number, number, number] = [0, 0, 0];
      for (let m = 0; m < 3; m++) { const A = (a[m] * (t1 - t) + b[m] * t) / t1, B = (b[m] * (t2 - t) + c[m] * (t - t1)) / (t2 - t1), C = (c[m] * (t3 - t) + d[m] * (t - t2)) / (t3 - t2), D = (A * (t2 - t) + B * t) / t2, E = (B * (t3 - t) + C * (t - t1)) / (t3 - t1); o[m] = (D * (t2 - t) + E * (t - t1)) / (t2 - t1); }
      out.push(o);
    }
  }
  return out;
}
/** Zwój nadmiaru: pętle ułożone w pęczek, od strony, z której kabel przychodzi, do strony, w którą odchodzi. */
export function coilPoints(o: Coil, from: P3, to: P3, d: number, z: number): P3[] {
  const [cx, cy] = o.at!, a0 = Math.atan2(from[1] - cy, from[0] - cx), a1 = Math.atan2(to[1] - cy, to[0] - cx), all = o.loops * 2 * Math.PI + ((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), n = Math.ceil(all / (Math.PI / 10)), rows = Math.ceil(Math.sqrt(o.loops)), out: P3[] = [];
  const row = (k: number) => k % rows, col = (k: number) => Math.floor(k / rows) - (Math.ceil(o.loops / rows) - 1) / 2;
  for (let i = 0; i <= n; i++) { const t = i / n * all / (2 * Math.PI), k = Math.min(o.loops - 1, Math.floor(t)), f = Math.min(1, Math.max(0, (t - k - 0.8) / 0.2)), m = Math.min(o.loops - 1, k + 1), a = a0 + i / n * all, R = o.r + (col(k) + (col(m) - col(k)) * f) * d; out.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, z - (row(k) + (row(m) - row(k)) * f) * d]); }
  return out;
}
/** Wolny odcinek: lekki zwis i łagodna fala zamiast prostej kreski. Ten sam odcinek zawsze wygląda tak samo, w obie strony. */
const hang = (l: P3[]) => l.flatMap((p, i): P3[] => {
  const b = l[i + 1]; if (!b) return [p]; const L = dist(p, b); if (L <= 70) return [p];
  const n = Math.min(9, Math.round(L / 45)), sag = Math.min(p[2], b[2]) < 0 ? Math.min(34, L * 0.09) : 0, lx = -(b[1] - p[1]) / L, ly = (b[0] - p[0]) / L;
  return [p, ...Array.from({ length: n - 1 }, (_, k): P3 => { const t = (k + 1) / n, w = Math.min(16, L * 0.05) * Math.sin(Math.PI * 2 * t); return [p[0] + (b[0] - p[0]) * t + lx * w, p[1] + (b[1] - p[1]) * t + ly * w, p[2] + (b[2] - p[2]) * t - sag * Math.sin(Math.PI * t)]; })];
});
/**
 * Kabel między wylotem kanału a wtyczką: wychodzi na wprost przez otwarty koniec, a do wtyczki dochodzi w jej osi, jednym łagodnym łukiem.
 * face: środek otwartego końca, out: kierunek wylotu, tip: koniec wtyczki albo krawędź blatu, prev: poprzedni punkt kabla, z którego wynika kierunek w tip.
 */
function lead(face: P3, out: readonly [number, number], tip: P3, prev: P3): P3[] {
  const L = dist(face, tip), l = dist(prev, tip) || 1, h = Math.min(70, L * 0.42), down = Math.abs(tip[2] - prev[2]) > l * 0.7, u = tip.map((v, k) => (v - prev[k]) / l), room = (k: number) => Math.min(h, Math.max(14, k * 0.65)), /* łuk nie wybiega dalej, niż jest miejsca między wylotem a wtyczką */ f = room((tip[0] - face[0]) * out[0] + (tip[1] - face[1]) * out[1]), e = down ? Math.min(28, h) : room((face[0] - tip[0]) * u[0] + (face[1] - tip[1]) * u[1]), top = Math.max(face[2], tip[2]), sag = Math.min(24, L * 0.07), n = Math.max(3, Math.ceil(L / 12));
  const a: P3 = [face[0] + out[0] * f, face[1] + out[1] * f, face[2]], b = tip.map((v, k) => v + u[k] * e) as P3;
  return Array.from({ length: n + 1 }, (_, i): P3 => { const t = i / n, s = 1 - t, p = [0, 1, 2].map(k => face[k] * s ** 3 + 3 * a[k] * s * s * t + 3 * b[k] * s * t * t + tip[k] * t ** 3); return [p[0], p[1], Math.min(top, p[2] - sag * Math.sin(Math.PI * t))]; });
}
/** Przebieg plecionki: ta sama linia, po której w jej środku biegną kable. */
export const bundleShape = (b: BundleInst): P3[] => smooth(hang(b.path));
/** Prawdziwy przebieg każdego kabla: na dnie kanału, z lekkim zwisem na wolnych końcach i rozsunięty w przelotkach. Ta sama linia służy modelowi i rysunkowi. */
export function cableShapes(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, P3[]> {
  const out = new Map<string, P3[]>(), ln = lanes(pr, s, pack), H = pr.desk.thickness;
  s.routes.forEach((r, ri) => {
    const c = pr.cables.find(q => q.id === r.id); if (!c) return;
    const q = routePoints(r, g, pack, s.width, ln.get(r.id) ?? 0), back = (e: Cable['from']) => pr.devices.some(o => o.id === e.device && o.template === 'monitor' && o.zone === 'top' && !o.arm);
    // przy monitorze ostatni odcinek w górę rysujemy niżej, prosto w jego plecy
    // spięte kable wchodzą w plecy monitora prosto z plecionki
    const tied = [c.from, c.to].map(e => !!bundleOf(s, e.device, c.id)), plugIn = (e: Cable['from'], p: P3): P3 => { const d = pr.devices.find(o => o.id === e.device)!, at = s.devices.find(o => o.id === e.device), port = d.ports.find(o => o.id === e.port); if (!at || !port) return p; const w = portWorld(d, port, at.rect, at.rot); return w.u ? [w.x - w.u[0] * d.d * 0.46, w.y - w.u[1] * d.d * 0.46, p[2]] : p; };
    if (tied[0] && back(c.from)) q.from = [plugIn(c.from, q.from[0]), ...q.from.slice(1)]; if (tied[1] && back(c.to)) q.to = [...q.to.slice(0, -1), plugIn(c.to, q.to[q.to.length - 1])];
    if (back(c.from) && !tied[0]) q.from = q.from.slice(1); if (back(c.to) && !tied[1]) { if (q.to.length) q.to = q.to.slice(0, -1); else q.from = q.from.slice(0, -1); }
    const zc = -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + c.diameter / 2 + 0.3), reels = (r.coil?.spools ?? []).map(w => ({ w, sp: s.spools.find(o => o.id === w.id)! })), mids = q.mid.map((p): P3 => [p[0], p[1], zc]); let axis = rounded(mids, g.p / 2, 6);
    if (reels.some(o => o.sp.inline)) {
      // szpule na trasie: zamiast prostego odcinka kabel robi pętle i idzie dalej
      axis = []; let at = 0, last: P3 | null = null; const seg = (l: P3[]) => { if (l.length > 1) axis.push(...rounded(l, g.p / 2, 6)); };
      const stops = reels.map(o => { const row = new Set(o.sp.cells.slice(0, o.sp.spec.n).map(String)); return { ...o, i: r.nodes.findIndex(n => row.has(String(n))) }; }).sort((u, v) => u.i - v.i);
      for (const { w, sp, i } of stops) {
        const run = mids.slice(at, i), end = i + sp.spec.n, l = spoolPath(pack, g, sp, w, c, run[run.length - 1] ?? last ?? r.startFree[r.startFree.length - 2] ?? mids[i], mids[end] ?? r.endFree[1] ?? mids[end - 1], zc);
        seg([...(last ? [last] : []), ...run, l[0]]); axis.push(...l); if (!at && !run.length && q.from.length) q.from[q.from.length - 1] = l[0]; at = end; last = l[l.length - 1];
      }
      if (at < mids.length) seg([last!, ...mids.slice(at)]); else if (q.to.length) q.to[0] = last!;
    } else if (reels.length) { const l = r.coil!.end === 'a' ? q.from : q.to, at = r.direct ? 2 : r.coil!.end === 'a' ? l.length - 1 : 1; l.splice(at, 0, ...spoolPath(pack, g, reels[0].sp, reels[0].w, c, l[at - 1], l[at], zc)); }
    else if (r.coil?.at) { const l = r.coil.end === 'a' ? q.from : q.to, at = r.direct ? 2 : r.coil.end === 'a' ? l.length - 1 : 1; l.splice(at, 0, ...coilPoints(r.coil, l[at - 1], l[at], c.diameter, -(pack.plate.thickness + 3 + c.diameter / 2))); }
    const a = ri * 1.55 + 0.4;
    const spread = (p: P3): P3 => { const h = pr.desk.cutouts.find(o => Math.hypot(p[0] - o.x - o.w / 2, p[1] - o.y - o.d / 2) < Math.min(o.w, o.d) / 3); return h ? [p[0] + h.w * 0.26 * Math.cos(a), p[1] + h.d * 0.26 * Math.sin(a), p[2]] : p; };
    /** Odcinek od wylotu do sprzętu, liczony od kanału. Przy szpuli lub zwoju na samym końcu kabel idzie jak dotąd. */
    const loose = (l: P3[], end: 'a' | 'b'): P3[] => {
      const N = r.nodes, at = end === 'a' ? N[0] : N[N.length - 1], next = end === 'a' ? N[1] : N[N.length - 2], tip = l[1], prev = l[2]; if (r.direct || !at || !tip || !prev || r.coil?.at) return hang(l);
      if (reels.some(o => !o.sp.inline || o.sp.cells.some(n => String(n) === String(at)))) return hang(l);
      const mid: P3 = [g.ox + (at[0] + s.width / 2) * g.p, g.oy + (at[1] + s.width / 2) * g.p, zc], lane = ln.get(r.id) ?? 0; let out: [number, number];
      if (next) out = [Math.sign(at[0] - next[0]), Math.sign(at[1] - next[1])];
      else { // kanał o jednym polu: każdy koniec kabla wychodzi swoją stroną
        const k = s.channels.find(o => o.cells.some(n => String(n) === String(at)))?.dirs[0] ?? 0, away = end === 'a' ? r.endFree[1] : r.startFree[r.startFree.length - 2], w = (tip[k % 2] - (away?.[k % 2] ?? mid[k % 2])) < 0 ? -1 : 1; out = k % 2 ? [0, w] : [w, 0]; }
      const far = s.width * g.p / 2 + 6, face: P3 = [mid[0] + out[0] * far + Math.abs(out[1]) * lane, mid[1] + out[1] * far + Math.abs(out[0]) * lane, zc];
      return [l[0], ...lead(face, out, tip, prev), ...hang(l.slice(1)).slice(1)];
    }, turned = (l: P3[]) => [...l].reverse();
    const pts = [...turned(loose(turned(tied[0] ? q.from : q.from.map(spread)), 'a')), ...axis, ...loose(tied[1] ? q.to : q.to.map(spread), 'b')];
    // Kabel monitora wchodzi w jego plecy, a nie kończy się w powietrzu za blatem.
    ([[c.from, 0], [c.to, 1]] as const).forEach(([e, end]) => {
      const d = pr.devices.find(o => o.id === e.device), at = s.devices.find(o => o.id === e.device), port = d?.ports.find(o => o.id === e.port); if (!d || !at || !port || d.template !== 'monitor' || d.zone !== 'top' || d.arm || tied[end]) return;
      const w = portWorld(d, port, at.rect, at.rot); if (!w.u) return; const [ux, uy] = w.u; const p = end ? pts[pts.length - 1] : pts[0], x: P3[] = [[p[0] - ux * 26, p[1] - uy * 26, H + d.lift + d.h * 0.2], [w.x - ux * d.d * 0.46, w.y - uy * d.d * 0.46, H + d.lift + d.h * 0.44]];
      if (end) pts.push(...x); else pts.unshift(...x.reverse());
    });
    const keep: P3[] = []; for (const p of pts) if (!keep.length || dist(keep[keep.length - 1], p) > 5) keep.push(p);
    if (keep.length > 1) out.set(r.id, smooth(keep));
  });
  return out;
}
/**
 * Poglądowy przebieg kabli, zanim powstanie układ: od portu do portu, przez najbliższą przelotkę albo za tylną krawędzią, pod blatem obok siebie.
 * Służy tylko do pokazania połączeń w 3D. Długości i części liczy dopiero `solve()`.
 */
export function draftShapes(pr: Project, placed: Placement['placed'], g: Grid): Map<string, P3[]> {
  const out = new Map<string, P3[]>(), D = pr.desk, t = D.thickness, zu = -16, holes = D.cutouts.filter(o => o.kind === 'grommet');
  pr.cables.forEach((c, n) => {
    const free = c.way === 'free' ? freePath(pr, { placed }, c) : null; if (free) { out.set(c.id, rounded(free, 25)); return; }
    /** Od portu do miejsca pod blatem, z którego kabel idzie dalej. */
    const down = (e: Cable['from']): P3[] | null => {
      const d = pr.devices.find(o => o.id === e.device), port = d?.ports.find(o => o.id === e.port), at = d && placed.get(d.id); if (!d || !port || !at) return null;
      const w = portWorld(d, port, at.rect, at.rot), back = (x: number): P3[] => [[x, D.depth + 8, zu], [x, D.depth - 25, zu]];
      if (d.zone === 'under') { const u = w.u ?? [0, 0]; return [[w.x, w.y, w.z], [w.x + u[0] * 30, w.y + u[1] * 30, w.z], [w.x + u[0] * 45, w.y + u[1] * 45, zu]]; }
      if (d.zone !== 'top') { const x = Math.min(D.width, Math.max(0, w.x)), z = floorZ(pr) + (d.zone === 'wall' ? d.z : 0) + w.z; return w.y >= D.depth ? [[w.x, w.y, z], [x, D.depth + 8, z], ...back(x)] : [[w.x, w.y, z], [x, Math.max(0, w.y), zu]]; }
      const l = topLead(pr, d, w), [x, y] = l[l.length - 1], rear = Math.max(0, D.depth - y), hole = holes.map(o => ({ x: o.x + o.w / 2, y: o.y + o.d / 2 })).map(o => ({ ...o, far: Math.hypot(o.x - x, o.y - y) })).filter(o => o.far < rear + 200).sort((a, b) => a.far - b.far)[0];
      return hole ? [...l, [hole.x, hole.y, t + 5], [hole.x, hole.y, zu]] : [...l, [x, D.depth + 8, t + 5], ...back(x)];
    };
    const a = down(c.from), b = down(c.to); if (!a || !b) return;
    const p = a[a.length - 1], q = b[b.length - 1], y = Math.max(20, D.depth - 60 - (n % 24) * 7);
    const mid: P3[] = c.via.length ? c.via.map(([i, j]): P3 => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p, zu]) : Math.hypot(p[0] - q[0], p[1] - q[1]) < 60 ? [] : [[p[0], y, zu], [q[0], y, zu]];
    out.set(c.id, rounded([...a, ...mid, ...b.reverse()], 25));
  });
  return out;
}
