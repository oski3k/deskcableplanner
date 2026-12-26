import type { SystemPack } from '../systems/types';
import { portWorld, topLead, type Placement } from './devices';
import { channelZ, floorZ } from './ends';
import { freePath, isHop } from './lengths';
import type { Grid } from './grid';
import { wired } from './outlets';
import { bestArc, gentle, rounded, type Tip } from './bend';
import { bundleOf } from './bundles';
import { plugged, sketchUnder, tieLine } from './plugs';
import type { BundleInst, Cable, CableRoute, Cell, Coil, P3, Project, Rect, Solution, SpoolInst, Wound } from './types';
import { around, spoolPath, spoolRect } from './spools';
import { clamps } from './grid';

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
  if (!mid.length) return { from: [...r.startFree, ...r.endFree.slice(1)], mid: [], to: [] };
  return { from: [...r.startFree.slice(0, -1), mid[0]], mid, to: [mid[mid.length - 1], ...r.endFree.slice(1)] };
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
/** Koniec kabla w punkcie a, do którego doszedł z punktu b. */
const tipOf = (a: P3, b: P3, r: number): Tip => { const l = dist(a, b) || 1; return { p: a, u: a.map((v, k) => (v - b[k]) / l) as P3, r }; };
/** Droga przez szpulę stojącą obok trasy, od a do b: kabel wchodzi do niej i wychodzi na wprost przez otwarte końce, a skręca dopiero dalej, łagodnie. */
function viaSpool(pack: SystemPack, g: Grid, q: { sp: SpoolInst; w: Wound }, c: Cable, a: Tip, b: Tip, z: number, /** bryły, które kabel ma obejść po stronie a i b */ walls: [Rect[], Rect[]]): P3[] {
  /** Od końca kabla do wylotu szpuli. Gdy coś stoi na wprost, kabel idzie za rogiem. */
  const leg = (t: Tip, p: P3, inner: P3, w: Rect[]) => {
    if (dist(t.p, p) < 15) return { k: 0, pts: [] as P3[] }; const e = tipOf(p, inner, c.minBend), l = around(w, [t.p[0], t.p[1]], [p[0], p[1]], 8 + c.diameter); if (!l || l.length < 3) return gentle(t, e);
    const m: P3 = [l[1][0], l[1][1], (t.p[2] + p[2]) / 2], R = Math.min(20, dist(m, p) / 3), n = p.map((v, k) => v + e.u[k] * R) as P3, o = t.p.map((v, k) => v + t.u[k] * Math.min(20, dist(t.p, m) / 3)) as P3; return { k: 1, pts: rounded([t.p, o, m, n, p], 25) };
  };
  let best: { k: number; l: P3[] } | null = null;
  for (const back of [false, true]) {
    const s = spoolPath(pack, g, q.sp, q.w, c, back ? b.p : a.p, back ? a.p : b.p, z), n = s.length, i = leg(a, s[0], s[1], walls[0]), o = leg(b, s[n - 1], s[n - 2], walls[1]);
    const k = i.k + o.k + (dist(a.p, s[0]) + dist(b.p, s[n - 1])) / 100; if (!best || k < best.k - 1e-9) best = { k, l: [...i.pts, ...s, ...o.pts.reverse()] };
  }
  return best!.l;
}
/** Kabel, który luzem mija kanał albo cudzą szpulę, leży na ich pokrywie. floor: jak nisko sięga część na tym polu, own: pola, w których ten kabel jest w środku. Końce `l` zostają na miejscu. */
function lifted(l: P3[], g: Grid, floor: Map<string, number>, own: Set<string>, d: number, /** koniec wtyczki: od niego dalej kabel siedzi w sprzęcie i się nie rusza */ plug?: P3): P3[] {
  const e = Math.max(0, d / 2 - 1), key = (x: number, y: number) => `${Math.floor((x - g.ox) / g.p)},${Math.floor((y - g.oy) / g.p)}`, at = (p: P3) => { let k = Infinity; if (p[2] < 0 && !own.has(key(p[0], p[1]))) for (const [x, y] of [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]]) { const c = key(p[0] + x, p[1] + y), f = own.has(c) ? undefined : floor.get(c); if (f !== undefined) k = Math.min(k, f - d / 2 - 1); } return k; };
  if (!l.some(p => at(p) < p[2])) return l;
  const q = l.flatMap((p, i): P3[] => { if (!i) return [p]; const a = l[i - 1], n = Math.max(1, Math.ceil(dist(a, p) / 6)); return Array.from({ length: n }, (_, k) => a.map((v, m) => v + (p[m] - v) * (k + 1) / n) as P3); }), s = [0]; for (let i = 1; i < q.length; i++) s.push(s[i - 1] + dist(q[i - 1], q[i]));
  const low = q.map(at), fit = plug ? q.findIndex(p => dist(p, plug) < 0.01) : -1, still = q.map((p, i) => !i || (fit >= 0 && i >= fit) || i === q.length - 1 || own.has(key(p[0], p[1]))), out = q.map(p => p[2]);
  low.forEach((z, i) => {
    if (z >= q[i][2] || still[i]) return; out[i] = Math.min(out[i], z);
    for (const w of [-1, 1]) { let end = i; while (!still[end] && Math.abs(s[end] - s[i]) < 45) end += w; const R = Math.min(45, Math.abs(s[end] - s[i])); for (let j = i + w; j !== end; j += w) { const t = Math.max(0, 1 - Math.abs(s[j] - s[i]) / R), k = t * t * (3 - 2 * t); out[j] = Math.min(out[j], q[j][2] + Math.min(0, z - q[j][2]) * k); } }
  });
  return q.map((p, i): P3 => [p[0], p[1], out[i]]);
}
/** Przebieg plecionki: ta sama linia, po której w jej środku biegną kable. */
export const bundleShape = (pr: Project, s: Pick<Solution, 'devices' | 'ports'>, b: BundleInst): P3[] => smooth(hang(tieLine(wired(pr, s), s, b)));
/** Prawdziwy przebieg każdego kabla: na dnie kanału, z lekkim zwisem na wolnych końcach i rozsunięty w przelotkach. Ta sama linia służy modelowi i rysunkowi. */
export function cableShapes(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, P3[]> {
  pr = wired(pr, s); const out = new Map<string, P3[]>(), ln = lanes(pr, s, pack), top = -(pack.plate.thickness + pack.channel.standoff), floor = new Map<string, number>();
  for (const c of s.channels) for (const n of c.cells) floor.set(String(n), top - pack.channel.outerHeight(c.spec.h)); for (const q of s.spools) for (const n of q.cells) floor.set(String(n), top - pack.spool!.height);
  s.routes.forEach((r, ri) => {
    const c = pr.cables.find(q => q.id === r.id); if (!c) return;
    const q = routePoints(r, g, pack, s.width, ln.get(r.id) ?? 0), ties = [c.from, c.to].map(e => bundleOf(s, e.device, c.id)), tied = ties.map(b => !!b), hung = -(pack.plate.thickness + pack.holder.back), turned = (l: P3[]) => [...l].reverse();
    // kabel zaczyna się w środku gniazda, a pod blat idzie dopiero od końca wtyczki
    q.from = plugged(pr, s, q.from, c, c.from, c.plugA, hung, ties[0]); if (q.to.length) q.to = turned(plugged(pr, s, turned(q.to), c, c.to, c.plugB, hung, ties[1])); else q.from = turned(plugged(pr, s, turned(q.from), c, c.to, c.plugB, hung, ties[1]));
    // za krawędzią blatu łuk kończy się dopiero na jej wysokości, więc kabel ma miejsce, żeby łagodnie skręcić w górę
    if (!r.direct || isHop(r)) { const rim = (l: P3[]) => l.map((p, i): P3 => { const up = [l[i - 1], l[i + 1]].find(o => o && o[2] > 20); return p[2] < 0 && up && (p[1] >= pr.desk.depth || p[0] <= 0 || p[0] >= pr.desk.width) ? [p[0], p[1], Math.min(pr.desk.thickness * 0.6, up[2] - 15)] : p; }); q.from = rim(q.from); q.to = rim(q.to); }
    /** Końce wtyczek: linia musi przez nie przejść, nawet gdy sąsiedni punkt leży tuż obok. */
    const tail = q.to.length ? q.to : q.from, tips = [q.from[1], tail[tail.length - 2]];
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
    }
    const beside = reels.find(o => !o.sp.inline), side = r.coil?.end === 'a' ? 'a' : 'b', hop = isHop(r) ? r.endFree[0] : null, bend = c.minBend;
    /** Pola, w których ten kabel leży w środku części: wyloty jego kanału i jego szpule. */
    const inside = new Set<string>(); for (const n of [r.exitA, r.exitB]) if (n) for (let u = 0; u < s.width; u++) for (let v = 0; v < s.width; v++) inside.add(String([n[0] + u, n[1] + v] as Cell)); for (const o of reels) for (const n of o.sp.cells) inside.add(String(n));
    const solid = beside ? [...[...pr.obstacles, ...clamps(pr)].map(o => ({ id: '', r: o as Rect })), ...s.devices.flatMap(d => (pr.devices.find(o => o.id === d.id)!.zone === 'under' ? [{ id: d.id, r: d.rect }] : [])), ...s.spools.filter(o => o.cable !== c.id).map(o => ({ id: '', r: spoolRect(g, o) }))] : [], walls = (id: string) => solid.filter(o => o.id !== id).map(o => o.r);
    /** Łuk, który kończy się za krawędzią blatu, nie ścina jej rogu: pod blatem zostaje pod nim, a w górę idzie dopiero za nim. */
    const past = ([x, y]: P3) => x <= 0 || y <= 0 || x >= pr.desk.width || y >= pr.desk.depth, clear = (l: P3[], ...ends: P3[]) => (ends.some(p => past(p) && p[2] > -8) ? l.map((p): P3 => (past(p) || p[2] < -8 ? p : [p[0], p[1], -8])) : l);
    if (hop || (r.direct && beside)) { // cały kabel jest w q.from: dwa końce i luźny odcinek między nimi
      const l = q.from, i = hop ? l.indexOf(hop) : 2, A = l.slice(0, i), B = l.slice(hop ? i + 1 : i);
      if (i > 1 && B.length > 1) {
        const a = A[A.length - 1], b = B[0], ta = tipOf(a, A[A.length - 2], bend), tb = tipOf(b, B[1], bend), free = !hop || dist(hop, a.map((v, k) => (v + b[k]) / 2) as P3) < 30;
        const mid = beside ? viaSpool(pack, g, beside, c, ta, tb, zc, [walls(c.from.device), walls(c.to.device)]) : r.coil?.at ? [a, ...coilPoints(r.coil, a, b, c.diameter, -(pack.plate.thickness + 3 + c.diameter / 2)), b] : free ? gentle(ta, tb).pts : [a, hop!, b];
        q.from = [...hang(A), ...lifted(clear(mid, a, b), g, floor, inside, c.diameter), ...hang(B)];
      }
    }
    else if (r.coil?.at && !reels.length) { const l = r.coil.end === 'a' ? q.from : q.to, at = r.direct ? 2 : r.coil.end === 'a' ? l.length - 1 : 1; l.splice(at, 0, ...coilPoints(r.coil, l[at - 1], l[at], c.diameter, -(pack.plate.thickness + 3 + c.diameter / 2))); }
    const a = ri * 1.55 + 0.4;
    const spread = (p: P3): P3 => { const h = pr.desk.cutouts.find(o => Math.hypot(p[0] - o.x - o.w / 2, p[1] - o.y - o.d / 2) < Math.min(o.w, o.d) / 3); return h ? [p[0] + h.w * 0.26 * Math.cos(a), p[1] + h.d * 0.26 * Math.sin(a), p[2]] : p; };
    /** Kable rozsunięte w przelotkach. Wtyczka, która wisi tuż nad przelotką, zostaje w swoim gnieździe, więc dwa skrajne punkty przy sprzęcie się nie ruszają. */
    const apart = (l: P3[], first: boolean, last: boolean) => l.map((p, i) => ((first && i < 2) || (last && i > l.length - 3) ? p : spread(p)));
    /** Odcinek od wylotu do sprzętu, liczony od kanału. Przy szpuli lub zwoju na samym końcu kabel idzie jak dotąd. */
    const loose = (l: P3[], end: 'a' | 'b'): P3[] => (hop || (r.direct && beside) ? l : r.direct ? hang(l) : lifted(wire(l, end), g, floor, inside, c.diameter, pr.devices.some(o => o.id === (end === 'a' ? c.from : c.to).device && o.zone === 'under') ? l[1] : undefined));
    const wire = (l: P3[], end: 'a' | 'b'): P3[] => {
      const N = r.nodes, at = end === 'a' ? N[0] : N[N.length - 1], next = end === 'a' ? N[1] : N[N.length - 2], tip = l[1], prev = l[2]; if (!at || !tip || !prev || (r.coil?.at && !reels.length && end === side)) return hang(l);
      const mid: P3 = [g.ox + (at[0] + s.width / 2) * g.p, g.oy + (at[1] + s.width / 2) * g.p, zc], lane = reels.some(o => o.sp.inline && o.sp.cells.some(n => String(n) === String(at))) ? 0 : ln.get(r.id) ?? 0; let out: [number, number];
      if (next) out = [Math.sign(at[0] - next[0]), Math.sign(at[1] - next[1])];
      else { // kanał o jednym polu: każdy koniec kabla wychodzi swoją stroną
        const k = s.channels.find(o => o.cells.some(n => String(n) === String(at)))?.dirs[0] ?? 0, away = end === 'a' ? r.endFree[1] : r.startFree[r.startFree.length - 2], w = (tip[k % 2] - (away?.[k % 2] ?? mid[k % 2])) < 0 ? -1 : 1; out = k % 2 ? [0, w] : [w, 0]; }
      const far = s.width * g.p / 2 + 6, face: P3 = [mid[0] + out[0] * far + Math.abs(out[1]) * lane, mid[1] + out[1] * far + Math.abs(out[0]) * lane, zc];
      if (beside && end === side) return [l[0], ...viaSpool(pack, g, beside, c, { p: face, u: [out[0], out[1], 0], r: bend }, tipOf(tip, prev, bend), zc, [walls(''), walls((end === 'a' ? c.from : c.to).device)]), ...hang(l.slice(1))];
      const e = end === 'a' ? c.from : c.to; if (pr.devices.some(o => o.id === e.device && o.zone === 'under')) { const k = dist(prev, tip) || 1; return [l[0], ...bestArc(face, out, { p: tip, u: tip.map((v, m) => (v - prev[m]) / k) as P3, r: c.minBend }).pts, ...hang(l.slice(1)).slice(1)]; }
      return [l[0], ...clear(lead(face, out, tip, prev), tip), ...hang(l.slice(1)).slice(1)];
    };
    const pts = [...turned(loose(turned(tied[0] ? q.from : apart(q.from, true, !q.to.length)), 'a')), ...axis, ...loose(tied[1] ? q.to : apart(q.to, false, true), 'b')];
    const keep: P3[] = []; for (const p of pts) { const last = keep[keep.length - 1]; if (!last || dist(last, p) > 5) keep.push(p); else if (keep.length > 1 && dist(last, p) > 0.01 && tips.some(o => o && dist(o, p) < 0.01)) keep[keep.length - 1] = p; }
    if (keep.length > 1) out.set(r.id, smooth(keep));
  });
  return out;
}
/**
 * Poglądowy przebieg kabli, zanim powstanie układ: od portu do portu, przez najbliższą przelotkę albo za tylną krawędzią, pod blatem obok siebie.
 * Służy tylko do pokazania połączeń w 3D. Długości i części liczy dopiero `solve()`.
 */
export function draftShapes(pr: Project, placed: Placement['placed'], g: Grid): Map<string, P3[]> {
  const out = new Map<string, P3[]>(), D = pr.desk, t = D.thickness, zu = -16, all = { devices: [...placed.values()] }, holes = D.cutouts.filter(o => o.kind === 'grommet');
  pr.cables.forEach((c, n) => {
    const free = c.way === 'free' ? freePath(pr, { placed }, c) : null; if (free) { out.set(c.id, rounded(plugged(pr, all, plugged(pr, all, free, c, c.from, c.plugA).reverse(), c, c.to, c.plugB).reverse(), 25)); return; }
    /** Od portu do miejsca pod blatem, z którego kabel idzie dalej. */
    const down = (e: Cable['from']): P3[] | null => {
      const d = pr.devices.find(o => o.id === e.device), port = d?.ports.find(o => o.id === e.port), at = d && placed.get(d.id); if (!d || !port || !at) return null;
      const w = portWorld(d, port, at.rect, at.rot), back = (x: number): P3[] => [[x, D.depth + 8, zu], [x, D.depth - 25, zu]];
      if (d.zone === 'under') return sketchUnder(pr, d, port, at, e === c.from ? c.plugA : c.plugB, zu);
      if (d.zone !== 'top') { const x = Math.min(D.width, Math.max(0, w.x)), z = floorZ(pr) + (d.zone === 'wall' ? d.z : 0) + w.z; return w.y >= D.depth ? [[w.x, w.y, z], [x, D.depth + 8, z], ...back(x)] : [[w.x, w.y, z], [x, Math.max(0, w.y), zu]]; }
      const l = topLead(pr, d, w), [x, y] = l[l.length - 1], rear = Math.max(0, D.depth - y), hole = holes.map(o => ({ x: o.x + o.w / 2, y: o.y + o.d / 2 })).map(o => ({ ...o, far: Math.hypot(o.x - x, o.y - y) })).filter(o => o.far < rear + 200).sort((a, b) => a.far - b.far)[0];
      return hole ? [...l, [hole.x, hole.y, t + 5], [hole.x, hole.y, zu]] : [...l, [x, D.depth + 8, t + 5], ...back(x)];
    };
    const end = (e: Cable['from'], plug: Cable['plugA']) => { const l = down(e); return l && (pr.devices.some(o => o.id === e.device && o.zone === 'under') ? l : plugged(pr, all, l, c, e, plug)); }, a = end(c.from, c.plugA), b = end(c.to, c.plugB); if (!a || !b) return;
    const p = a[a.length - 1], q = b[b.length - 1], y = Math.max(20, D.depth - 60 - (n % 24) * 7);
    const mid: P3[] = c.via.length ? c.via.map(([i, j]): P3 => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p, zu]) : Math.hypot(p[0] - q[0], p[1] - q[1]) < 60 ? [] : [[p[0], y, zu], [q[0], y, zu]];
    out.set(c.id, rounded([...a, ...mid, ...b.reverse()], 25));
  });
  return out;
}
