import type { SystemPack } from '../systems/types';
import { bestArc } from './bend';
import { bundleOf } from './bundles';
import { add, filleted, prune, unit, type Knot } from './curve';
import { placedNow, portWorld, topLead, type Placement } from './devices';
import { ductPaths } from './ducts';
import { floorZ } from './ends';
import type { Grid } from './grid';
import { lanes, type Strand, type Well } from './lanes';
import { freePath } from './lengths';
import { cross, duck, guard, leg, mids, sag, skirt, space, wrap, type Free, type Space, type Tie } from './loose';
import { wired } from './outlets';
import { plugFit, plugged, sketchUnder, tieLine, type Head } from './plugs';
import { spoolPath } from './spools';
import type { BundleInst, Cable, Coil, DropInst, P3, Project, Solution } from './types';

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
/** Zwój nadmiaru: pętle ułożone w pęczek. Kabel wchodzi na nie i schodzi z nich stycznie, od strony, z której przychodzi, i w stronę, w którą odchodzi. */
export function coilPoints(o: Coil, from: P3, to: P3, d: number, z: number): P3[] {
  const [cx, cy] = o.at!, lean = (p: P3) => Math.acos(Math.min(1, o.r / (Math.hypot(p[0] - cx, p[1] - cy) || 1))), a0 = Math.atan2(from[1] - cy, from[0] - cx) + lean(from), a1 = Math.atan2(to[1] - cy, to[0] - cx) - lean(to), all = o.loops * 2 * Math.PI + ((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), n = Math.ceil(all / (Math.PI / 12)), rows = Math.ceil(Math.sqrt(o.loops)), out: P3[] = [];
  const row = (k: number) => k % rows, col = (k: number) => Math.floor(k / rows) - (Math.ceil(o.loops / rows) - 1) / 2;
  for (let i = 0; i <= n; i++) { const t = i / n * all / (2 * Math.PI), k = Math.min(o.loops - 1, Math.floor(t)), f = Math.min(1, Math.max(0, (t - k - 0.8) / 0.2)), m = Math.min(o.loops - 1, k + 1), a = a0 + i / n * all, R = o.r + (col(k) + (col(m) - col(k)) * f) * d; out.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, z - (row(k) + (row(m) - row(k)) * f) * d]); }
  return out;
}
/** Łuk nieco większy od najmniejszego dozwolonego, żeby po podziale na punkty dalej był w normie. */
const wide = (c: Pick<Cable, 'minBend'>) => c.minBend * 1.1;
/** Wysokość kabla leżącego na podłodze. */
const lying = (pr: Project, r: number) => floorZ(pr) + r + 0.3;

/** Przebieg plecionki: ta sama linia, po której w jej środku biegną kable. */
export function bundleShape(pr: Project, s: Pick<Solution, 'devices' | 'ports'>, b: BundleInst): P3[] {
  pr = wired(pr, s); const l = tieLine(pr, s, b), r = b.d / 2, R = Math.max(b.d * 1.5, ...pr.cables.filter(c => b.cables.includes(c.id)).map(wide)), z = lying(pr, r), k = mids(pr, l, null, 0, l.length, r, R, null);
  // pęk od komputera opada na podłogę i leży na niej aż do miejsca, w którym idzie w górę
  if (b.way === 'floor' && k.length > 2) { const [p, q] = [k[0].p, k[1].p], far = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = Math.min(far * 0.5, Math.max(R, (p[2] - z) * 0.5)); k.splice(1, 1, { p: [p[0] + (q[0] - p[0]) * m / far, p[1] + (q[1] - p[1]) * m / far, z] }, { p: [q[0], q[1], z] }); }
  return filleted(prune(k), R);
}

/** Osłona zejścia: miękka, więc dolny koniec odchyla się w stronę, w którą rozchodzą się kable. Dwa punkty i promień wygięcia, od top do foot. */
interface Hose { top: number; foot: number; m: [P3, P3]; r: number; end: [number, number] }
/** Początek osłony pod wylotem kanału, w którym kable dopiero skręcają w dół [mm]. */
const COLLAR = 34;
function hose(pr: Project, s: Pick<Solution, 'devices'>, q: DropInst, pack: SystemPack): Hose {
  const bx = q.rect.x + q.rect.w / 2, by = q.rect.y + q.rect.d / 2, top = -pack.plate.thickness - 8 - COLLAR; let x = 0, y = 0, n = 0, foot = q.foot;
  for (const c of pr.cables) if (q.cables.includes(c.id)) for (const [e, plug] of [[c.from, c.plugA], [c.to, c.plugB]] as const) {
    const d = pr.devices.find(o => o.id === e.device), port = d?.ports.find(o => o.id === e.port), at = s.devices.find(o => o.id === e.device); if (!d || !port || !at || d.zone === 'top' || d.zone === 'under') continue;
    const f = plugFit(pr, d, port, at, plug); x += f.tip[0] + f.u[0] * wide(c) - bx; y += f.tip[1] + f.u[1] * wide(c) - by; n++; foot = Math.max(foot, level(pr, q, c) + wide(c) + 6);
  }
  foot = Math.min(foot, top - 80); const H = top - foot, far = Math.hypot(x, y) / (n || 1), k = Math.min(60, 0.1 * H, Math.max(18, far)) / (Math.hypot(x, y) || 1), dx = n && far > 1 ? x * k : 18, dy = n && far > 1 ? y * k : 0;
  return { top, foot, m: [[bx, by, top - 0.3 * H], [bx + dx, by + dy, top - 0.75 * H]], r: 0.12 * H / Math.tan(Math.atan(Math.hypot(dx, dy) / (0.45 * H)) / 2), end: [bx + dx, by + dy] };
}
/** Wysokość, na której kabel dochodzi do osłony: na podłodze, a gdy gniazdo jest w ścianie, przy dolnym końcu zejścia. */
const level = (pr: Project, q: DropInst, c: Cable) => (q.foot <= floorZ(pr) + 60 ? lying(pr, c.diameter / 2) : q.foot);
/** Oś osłony od góry do dołu. Kable w środku biegną tą samą linią. */
export function sleeveShape(pr: Project, s: Pick<Solution, 'devices' | 'ports'>, q: DropInst, pack: SystemPack): P3[] {
  const h = hose(wired(pr, s), s, q, pack), [a, b] = h.m; return filleted([{ p: [a[0], a[1], h.top] }, { p: a }, { p: b }, { p: [b[0], b[1], h.foot] }], h.r);
}

/** Cały kabel bez kanału: od wtyczki do wtyczki, przez punkty z silnika. */
function whole(w: Space, l: P3[], off: P3[] | null, c: Cable, a: Head, b: Head, own: ReadonlySet<string>): P3[] {
  const pr = w.pr, r = c.diameter / 2, R = wide(c), low = [c.from, c.to].some(e => pr.devices.find(d => d.id === e.device)?.zone === 'floor'), z = lying(pr, r), k: Knot[] = [...a.k.map(p => ({ p })), ...mids(pr, l, off, a.n, l.length - b.n, r, R, low ? z : null), ...[...b.k].reverse().map(p => ({ p }))];
  return leg(w, { p: a.tip, u: a.u }, around(w, k, z, r), { p: b.tip, u: b.u }, R, r, own);
}
/** Odcinki po podłodze obchodzą to, co na niej stoi. */
const around = (w: Space, k: Knot[], z: number, r: number): Knot[] => k.flatMap((q, i) => { const o = k[i + 1]; return o && Math.abs(q.p[2] - z) < 1 && Math.abs(o.p[2] - z) < 1 ? [q, ...skirt(w, q.p, o.p, r)] : [q]; });

/** Prawdziwy przebieg każdego kabla: w kanale obok innych, a poza nim łagodnymi łukami, obok siebie i z lekkim zwisem tam, gdzie nic go nie podpiera. Ta sama linia służy modelowi i rysunkowi. */
export function cableShapes(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, P3[]> {
  const from = [pr.desk, pr.devices, pr.cables, pr.obstacles, pack], old = DONE.get(s); if (old && old.from.every((v, i) => v === from[i])) return old.out;
  const out = shapes(pr, s, g, pack); DONE.set(s, { from, out }); return out;
}
/** Model, rysunek i wydruk pytają o te same linie, więc liczymy je raz na układ. */
const DONE = new WeakMap<Solution, { from: unknown[]; out: Map<string, P3[]> }>();
function shapes(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, P3[]> {
  pr = wired(pr, s); const out = new Map<string, P3[]>(), ducts = ductPaths(pr, s, g, pack), hung = -(pack.plate.thickness + pack.holder.back), w = space(pr, d => s.devices.find(q => q.id === d.id) ?? null, hung), byId = new Map(pr.cables.map(c => [c.id, c]));
  const base = pack.plate.thickness + pack.channel.standoff, cell = new Map<number, { id: number; low: number }>(), id = (i: number, j: number) => j * g.nx + i;
  for (const o of s.channels) for (const [i, j] of o.cells) cell.set(id(i, j), { id: id(i, j), low: base + pack.channel.outerHeight(o.spec.h) }); for (const o of s.spools) for (const [i, j] of o.cells) cell.set(id(i, j), { id: id(i, j), low: base + pack.spool!.height });
  const under = (x: number, y: number) => { const i = Math.floor((x - g.ox) / g.p), j = Math.floor((y - g.oy) / g.p); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? null : cell.get(id(i, j)) ?? null; };

  // wspólne odcinki poza kanałem: każdy kabel dostaje swój pas
  const strands: Strand[] = [], own = new Map<string, number>(), braid = new Map<string, P3[]>();
  for (const b of s.bundles) { strands.push({ id: b.id, d: b.d, l: b.path.map(p => [...p]), pin: true, lo: 0, hi: b.path.length - 1 }); braid.set(b.id, bundleShape(pr, s, b)); }
  for (const r of [...s.routes].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const c = byId.get(r.id); if (!c) continue; const put = (end: string, l: P3[]) => { own.set(r.id + end, strands.length); strands.push({ id: r.id, d: c.diameter, l: l.map(p => [...p]), lo: 1, hi: l.length - 2 }); };
    if (r.direct) put('', r.startFree); else { if (!bundleOf(s, c.from.device, c.id)) put('a', r.startFree); if (!bundleOf(s, c.to.device, c.id)) put('b', [...r.endFree].reverse()); }
  }
  const wells: Well[] = [...pr.desk.cutouts.map(o => ({ x: o.x + o.w / 2, y: o.y + o.d / 2, room: Math.min(o.w, o.d) * 0.7 })), ...s.drops.map(q => ({ x: q.rect.x + q.rect.w / 2, y: q.rect.y + q.rect.d / 2, room: q.kind === 'sleeve' ? q.d : Math.min(pack.drop.chain.inner.w, pack.drop.chain.inner.h) }))], off = lanes(pr, strands, wells);

  const all: Free[] = [], join: { id: string; a: number; axis: P3[]; b: number | null }[] = [];
  for (const r of s.routes) {
    const c = byId.get(r.id); if (!c) continue; const duct = r.direct ? undefined : ducts.get(r.id), rad = c.diameter / 2, R = wide(c), gear = new Set([c.from.device, c.to.device]), floor = lying(pr, rad), reels = (r.coil?.spools ?? []).map(o => ({ w: o, sp: s.spools.find(q => q.id === o.id)! })), zc = -(base + pack.channel.floor + rad + 0.3), side = r.coil && !reels.some(o => o.sp.inline) ? r.coil : null;
    /** Zwinięty kabel obok trasy: szpula albo luźny zwój. */
    const chunk = (from: P3, to: P3): P3[] | null => (!side?.at ? null : reels.length ? smooth(spoolPath(pack, g, reels[0].sp, reels[0].w, c, from, to, zc)) : coilPoints(side, from, to, c.diameter, -(pack.plate.thickness + 3 + rad)));
    const save = (l: P3[], skip: [number, number], first: P3, last: P3 | null = null, pack = '') => all.push({ id: c.id, r: rad, l: [first, ...l, ...(last ? [last] : [])], skip: [skip[0] + 1, skip[1] + 1], pack }) - 1;
    /** Zwis, przejście pod cudzymi kanałami i powrót na powierzchnię blatu. */
    const settle = (l: P3[], mouth: number) => { sag(w, l); duck(w, l, rad, gear, under, mouth); guard(w, l, rad); return l; };
    const lost = side && !side.at && !side.spools.length ? side : null, fit = (l: P3[], e: Cable['from']) => plugged(pr, s, l, e, e === c.from ? c.plugA : c.plugB, rad, R, floor, hung);

    if (!duct) {
      const k = own.get(r.id); if (k === undefined || r.startFree.length < 2) continue; const l = strands[k].l, a = fit(l, c.from), b = fit([...l].reverse(), c.to); if (!a || !b) { out.set(r.id, r.startFree); continue; }
      const A: Tie = { p: a.tip, u: a.u }, B: Tie = { p: b.tip, u: b.u }, mid = r.why === 'near' ? chunk(a.tip, b.tip) : null; let line: P3[], skip: [number, number] = [0, 0];
      if (mid) { const p = settle(leg(w, A, [], { p: mid[0], u: unit(mid[1], mid[0]) }, R, rad, gear), -1), n = mid.length - 1, q = settle(leg(w, { p: mid[n], u: unit(mid[n - 1], mid[n]) }, [], B, R, rad, gear), -1); line = [...p.slice(0, -1), ...mid, ...q.slice(1)]; skip = [p.length - 1, p.length + n]; }
      else { line = settle(r.why === 'near' && !a.u[2] ? bestArc(a.tip, [a.u[0], a.u[1]], { p: b.tip, u: b.u, r: c.minBend }).pts : whole(w, l, off[k], c, a, b, gear), -1); if (lost) skip = wrap(w, line, lost, rad, gear); }
      join.push({ id: r.id, a: save(line, skip, a.p, b.p), axis: [], b: null }); continue;
    }

    const D = duct.pts, N = r.nodes, first = lost?.end ?? 'a', /** koniec, przy którym leży zwój bez miejsca pod blatem; kabla w plecionce nie ma jak zwinąć */ spare = bundleOf(s, (first === 'a' ? c.from : c.to).device, c.id) ? (first === 'a' ? 'b' : 'a') : first;
    /** Wolny koniec: od gniazda do wylotu kanału. */
    const end = (e: Cable['from'], which: 'a' | 'b'): number => {
      const raw = which === 'a' ? r.startFree : [...r.endFree].reverse(), m = which === 'a' ? D[0] : D[D.length - 1], v = which === 'a' ? duct.outA : duct.outB, M: Tie = { p: m, u: [v[0], v[1], 0] }, at = which === 'a' ? N[0] : N[N.length - 1], gate = id(at[0], at[1]), tie = bundleOf(s, e.device, c.id), k = own.get(r.id + which), l = k === undefined ? raw : strands[k].l, o = k === undefined ? null : off[k];
      const h = fit(l, e); if (!h) return save([m], [0, 0], l[0]); const A: Tie = { p: h.tip, u: h.u }, mid = side?.end === which ? chunk(l[l.length - 2], m) : null, zone = pr.devices.find(d => d.id === e.device)!.zone, dr = s.drops.find(q => q.cables.includes(c.id)); let line: P3[], skip: [number, number] = [0, 0];
      const close = (from: Tie, k: Knot[]): P3[] => { if (!mid) return settle(leg(w, from, k, M, R, rad, gear), gate); const n = mid.length - 1, p = settle(leg(w, from, k, { p: mid[0], u: unit(mid[1], mid[0]) }, R, rad, gear), -1), q = settle(leg(w, { p: mid[n], u: unit(mid[n - 1], mid[n]) }, [], M, R, rad, gear), gate); skip = [p.length - 1, p.length + n]; return [...p.slice(0, -1), ...mid, ...q.slice(1)]; };
      if (tie) {
        // w plecionce kabel idzie dokładnie jej środkiem
        const B = braid.get(tie.id)!, n = B.length - 1, p = settle(leg(w, A, [], { p: B[0], u: unit(B[1], B[0]) }, R, rad, gear), -1), q = close({ p: B[n], u: unit(B[n - 1], B[n]) }, []); line = [...p.slice(0, -1), ...B, ...q.slice(1)]; skip = [p.length - 1, p.length + n + (mid ? skip[1] : 0)];
      } else if (zone === 'under' && !mid) line = settle([...bestArc(m, v, { p: h.tip, u: h.u, r: c.minBend }).pts].reverse(), gate);
      else if (dr && l.length === 5 && Math.abs(l[3][0] - dr.rect.x - dr.rect.w / 2) + Math.abs(l[3][1] - dr.rect.y - dr.rect.d / 2) < 1) {
        const [x, y] = o![3], lv = level(pr, dr, c), S = add(h.tip, h.u, R), H = dr.kind === 'sleeve' ? hose(pr, s, dr, pack) : null, foot: P3 = H ? [H.end[0] + x, H.end[1] + y, lv] : [l[3][0] + x, l[3][1] + y, Math.max(floor, lv === floor ? lv : lv - R)], far = Math.hypot(foot[0] - S[0], foot[1] - S[1]), kn: Knot[] = [];
        if (far > 2.5 * R) { const f = Math.min(0.5, Math.max(R, (S[2] - foot[2]) * 0.5) / far); kn.push({ p: [S[0] + (foot[0] - S[0]) * f, S[1] + (foot[1] - S[1]) * f, foot[2]] }); }
        kn.push({ p: foot }); if (H) for (const q of [H.m[1], H.m[0]]) kn.push({ p: [q[0] + x, q[1] + y, q[2]], r: H.r }); kn.push({ p: [l[3][0] + x, l[3][1] + y, m[2]] }); line = close(A, around(w, kn, floor, rad));
      } else if (zone === 'floor' && l.length === 3) {
        // bez wspólnego zejścia: po podłodze, a potem w górę tuż przed wylotem
        const up = add(m, M.u, R + 4); line = close(A, around(w, [...h.k.map(p => ({ p })), { p: [up[0], up[1], floor] }], floor, rad));
      } else line = close(A, around(w, [...h.k.map(p => ({ p })), ...mids(pr, l, o, h.n, l.length - 1, rad, R, null)], floor, rad));
      if (lost && which === spare) { const n = line.length, q = wrap(w, line, lost, rad, gear); skip = tie ? [skip[0], skip[1] + line.length - n] : q; }
      return save(line, skip, h.p, null, tie?.id);
    };
    let axis = D;
    if (reels.some(o => o.sp.inline)) {
      // szpule na trasie: zamiast prostego odcinka kabel robi pętle i idzie dalej, a na obu końcach szpuli trafia w swój pas
      axis = []; let from = 0;
      const stops = reels.map(o => { const row = new Set(o.sp.cells.slice(0, o.sp.spec.n).map(String)); return { ...o, i: N.findIndex(n => row.has(String(n))) }; }).filter(o => o.i >= 0).sort((u, v) => u.i - v.i);
      const near = (t: number) => duct.at.reduce((a, v, k) => (Math.abs(v - t) < Math.abs(duct.at[a] - t) || Number.isNaN(duct.at[a]) ? k : a), 0);
      for (const { w: o, sp, i } of stops) {
        const a = near(i - 0.5), b = near(i + sp.spec.n - 0.5), l = spoolPath(pack, g, sp, o, c, D[a], D[b], zc), n = l.length - 1, aim = (k: number, m: number, p: P3) => { const x = p[0] - l[k][0], y = p[1] - l[k][1]; l[m] = [l[m][0] + x, l[m][1] + y, l[m][2]]; l[k] = p; };
        aim(0, 1, D[a]); aim(n, n - 1, D[b]); axis.push(...D.slice(from, a), ...smooth(l)); from = b + 1;
      }
      axis.push(...D.slice(from));
    }
    join.push({ id: r.id, a: end(c.from, 'a'), axis, b: end(c.to, 'b') });
  }
  cross(w, all);
  for (const q of join) out.set(q.id, q.b === null ? all[q.a].l : [...all[q.a].l.slice(0, -1), ...q.axis, ...[...all[q.b].l].reverse().slice(1)]);
  return out;
}
/**
 * Poglądowy przebieg kabli, zanim powstanie układ: od portu do portu, przez najbliższą przelotkę albo za tylną krawędzią, pod blatem obok siebie.
 * Służy tylko do pokazania połączeń w 3D. Długości i części liczy dopiero `solve()`.
 */
export function draftShapes(pr: Project, placed: Placement['placed'], g: Grid): Map<string, P3[]> {
  const out = new Map<string, P3[]>(), D = pr.desk, t = D.thickness, zu = -16, all = { devices: [...placed.values()] }, holes = D.cutouts.filter(o => o.kind === 'grommet'), w: Space = { ...space(pr, d => placed.get(d.id) ?? placedNow(d, null), -6), blocks: [], quick: true };
  pr.cables.forEach((c, n) => {
    const r = c.diameter / 2, own = new Set([c.from.device, c.to.device]), draw = (l: P3[]) => { const a = plugged(pr, all, l, c.from, c.plugA, r, wide(c), lying(pr, r)), b = plugged(pr, all, [...l].reverse(), c.to, c.plugB, r, wide(c), lying(pr, r)); if (a && b) { const q = whole(w, l, null, c, a, b, own); guard(w, q, r); out.set(c.id, [a.p, ...q, b.p]); } };
    const free = c.way === 'free' ? freePath(pr, { placed }, c) : null; if (free) { draw(free); return; }
    /** Od portu do miejsca pod blatem, z którego kabel idzie dalej. */
    const down = (e: Cable['from']): P3[] | null => {
      const d = pr.devices.find(o => o.id === e.device), port = d?.ports.find(o => o.id === e.port), at = d && placed.get(d.id); if (!d || !port || !at) return null;
      const w = portWorld(d, port, at.rect, at.rot), back = (x: number): P3[] => [[x, D.depth + 8, zu], [x, D.depth - 25, zu]];
      if (d.zone === 'under') return sketchUnder(pr, d, port, at, e === c.from ? c.plugA : c.plugB, zu);
      if (d.zone !== 'top') { const x = Math.min(D.width, Math.max(0, w.x)), z = floorZ(pr) + (d.zone === 'wall' ? d.z : 0) + w.z; return w.y >= D.depth ? [[w.x, w.y, z], [x, D.depth + 8, z], ...back(x)] : [[w.x, w.y, z], [x, Math.max(0, w.y), zu]]; }
      const l = topLead(pr, d, w), [x, y] = l[l.length - 1], rear = Math.max(0, D.depth - y), hole = holes.map(o => ({ x: o.x + o.w / 2, y: o.y + o.d / 2 })).map(o => ({ ...o, far: Math.hypot(o.x - x, o.y - y) })).filter(o => o.far < rear + 200).sort((a, b) => a.far - b.far)[0];
      return hole ? [...l, [hole.x, hole.y, t + 5], [hole.x, hole.y, zu]] : [...l, [x, D.depth + 8, t + 5], ...back(x)];
    };
    const a = down(c.from), b = down(c.to); if (!a || !b) return;
    const p = a[a.length - 1], q = b[b.length - 1], y = Math.max(20, D.depth - 60 - (n % 24) * 7);
    const mid: P3[] = c.via.length ? c.via.map(([i, j]): P3 => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p, zu]) : Math.hypot(p[0] - q[0], p[1] - q[1]) < 60 ? [] : [[p[0], y, zu], [q[0], y, zu]];
    draw([...a, ...mid, ...b.reverse()]);
  });
  return out;
}
