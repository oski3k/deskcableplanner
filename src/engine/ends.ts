import type { SystemPack } from '../systems/types';
import { clearLine, entry, plugRect, portWorld, topBlocked, topLead, type Placement } from './devices';
import type { Grid } from './grid';
import { floorZ } from './heights';
import type { Cand } from './router';
import { beside } from './drops';
import { freePath } from './lengths';
import type { Cable, CableRoute, Cutout, End, Issue, P3, Plug, Project } from './types';
import { mm, polyLen, T } from './util';

export interface Lattice { mx: number; my: number; W: number; mid(n: number): [number, number] }
export const lattice = (g: Grid, W: number): Lattice => {
  const mx = Math.floor(g.nx / W), my = Math.floor(g.ny / W);
  return { mx, my, W, mid: n => [g.ox + ((n % mx) * W + W / 2) * g.p, g.oy + (((n / mx) | 0) * W + W / 2) * g.p] };
};
export const channelZ = (pack: SystemPack) => -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + 5);
export { floorZ };

export const plugFits = (p: Plug, c: Cutout) => c.round ? Math.hypot(p.w, p.h) <= Math.min(c.w, c.d) : (p.w <= c.w && p.h <= c.d) || (p.h <= c.w && p.w <= c.d);
/** Milimetr kabla luzem pod blatem albo widoczny na biurku kosztuje więcej niż w kanale. */
const LOOSE = 10, VISIBLE = 3.2;
/** Kabel mija krawędź blatu tuż przy sprzęcie. Droga w bok poza kanałem, za krawędzią albo po blacie do przelotki, kosztuje więcej niż nowy kanał z osobnym wylotem. Zostaje dozwolona, gdy pod blatem nie ma przejścia. */
export const TOPSIDE = 14;
/** O tyle dalej niż tylna krawędź przelotka nadal jest dobrym miejscem na zejście. */
const NEAR_HOLE = 200;
/** Wyjście boczną krawędzią: stały koszt, bo widać je bardziej niż z tyłu, najdłuższa droga po blacie do tej krawędzi i odstęp kabla od niej. */
const SIDE = 150, SIDE_REACH = 400, SIDE_GAP = 10;
/** Dopłata za milimetr drogi po blacie do tylnej krawędzi, gdy bliżej jest boczna. */
const FAR = 4;
/** Najwyżej tyle milimetrów kabel odchyla się w bok na samym blacie. Dłuższy odcinek biegnie za krawędzią, poniżej wierzchu, więc nie leży na biurku. */
export const SKEW = 60;
/** Od tylu punktów kosztu zejście za tylną krawędzią uznajemy za zasłonięte przez sprzęt pod blatem. */
const SHUT = 700;
const rearOk = (p: Plug, gap: number) => Math.min(p.w, p.h) + 2 <= gap;

/** Czy kabel przechodzi przez boczną krawędź blatu. */
export const sideExit = (pr: Project, r: Pick<CableRoute, 'direct' | 'startFree' | 'endFree'>) => !r.direct && [r.startFree, r.endFree].some(l => l.some((p, i) => i > 0 && (p[0] < 0 || p[0] > pr.desk.width) && p[2] < 0 && l.some(q => q[2] > 0 && q[0] === p[0] && q[1] === p[1])));

/** Ile milimetrów kabel biegnie w bok poza kanałem: po samym blacie i za jego krawędzią, poniżej wierzchu. Krótkie odchylenie przy sprzęcie się nie liczy. */
export function astray(pr: Project, r: Pick<CableRoute, 'startFree' | 'endFree'>): { top: number; edge: number } {
  const t = pr.desk.thickness, D = pr.desk.depth, W = pr.desk.width, beyond = (p: P3) => p[1] > D || p[0] < 0 || p[0] > W; let top = 0, edge = 0;
  for (const l of [r.startFree, r.endFree]) l.forEach((q, i) => { if (!i) return; const p = l[i - 1], run = Math.hypot(p[0] - q[0], p[1] - q[1]); if (p[2] === t + 5 && q[2] === t + 5) top += Math.max(0, run - Math.max(0, D - Math.min(p[1], q[1]))); else if (beyond(p) && beyond(q) && Math.max(p[2], q[2]) < 0 && Math.min(p[2], q[2]) > -120) edge += run; });
  return { top, edge };
}
export function deviceName(pr: Project, id: string) { return pr.devices.find(d => d.id === id)?.name ?? id; }

/** Łuki zależą tylko od wtyczki i wylotu, a te same pary wracają w każdym szkicu, więc liczymy je raz na projekt. */
const ARCS = new WeakMap<Project, Map<string, Float64Array>>();
const arcsFor = (pr: Project, tip: NonNullable<Cand['tip']>, c: P3, half: number) => {
  let m = ARCS.get(pr); if (!m) ARCS.set(pr, m = new Map()); const k = `${tip.p} ${tip.u} ${tip.r} ${c} ${half}`; let a = m.get(k); if (!a) m.set(k, a = new Float64Array(8).fill(-1)); return a;
};
/** Miejsca, w których kabel może wejść do kanału po stronie jednego urządzenia. */
export function endCands(pr: Project, g: Grid, pack: SystemPack, pl: Placement, lat: Lattice, avail: Uint8Array, c: Cable, e: End): { cands: Omit<Cand, 'over'>[]; issue?: Issue } {
  const r = rawCands(pr, g, pack, pl, lat, avail, c, e);
  return { issue: r.issue, cands: r.cands.map(q => { const a = q.path[q.path.length - 2], b = q.path[q.path.length - 1], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy); return { ...q, dir: l < 1 ? [0, 0] : [dx / l, dy / l], ...(q.tip ? { face: { c: b, half: lat.W * g.p / 2 }, arcs: arcsFor(pr, q.tip, b, lat.W * g.p / 2) } : {}) }; }) };
}
type Raw = Omit<Cand, 'dir' | 'over'>;
function rawCands(pr: Project, g: Grid, pack: SystemPack, pl: Placement, lat: Lattice, avail: Uint8Array, c: Cable, e: End): { cands: Raw[]; issue?: Issue } {
  const dv = pr.devices.find(d => d.id === e.device), port = dv?.ports.find(p => p.id === e.port), at = dv && pl.placed.get(dv.id);
  const refs = [c.id, e.device];
  if (!dv || !port) return { cands: [], issue: { level: 'error', code: 'no-port', refs, text: T(`Kabel „${c.name}” nie ma wybranego urządzenia lub portu.`, `Cable “${c.name}” has no device or port selected.`), fix: T('Wskaż oba końce kabla.', 'Choose both cable ends.') } };
  if (!at) return { cands: [], issue: { level: 'error', code: 'no-device', refs, text: T(`„${dv.name}” nie ma miejsca pod biurkiem, więc „${c.name}” nie ma dokąd iść.`, `“${dv.name}” has no place under the desk, so “${c.name}” has nowhere to go.`) } };
  const w = portWorld(dv, port, at.rect, at.rot), plug = c.from === e || (c.from.device === e.device && c.from.port === e.port) ? c.plugA : c.plugB;
  const zc = channelZ(pack), out: Raw[] = [], N = lat.mx * lat.my, half = lat.W * g.p / 2;
  const free = clearLine(pr, [...pl.placed.values()].flatMap(q => { const d = pr.devices.find(o => o.id === q.id)!; return d.zone === 'under' && d.id !== dv.id ? [{ d, at: q }] : []; }));

  // spięte kable idą jedną drogą, a rozchodzą się dopiero pod blatem
  const tie = pl.bundles?.find(b => b.device === e.device && b.cables.includes(c.id));
  if (tie) {
    const m = tie.path[tie.path.length - 1], p0: P3 = dv.zone === 'top' ? topLead(pr, dv, w)[0] : [w.x, w.y, floorZ(pr) + w.z], run = polyLen([p0, ...tie.path]);
    for (let n = 0; n < N; n++) { if (!avail[n]) continue; const [x, y] = lat.mid(n), f = Math.hypot(x - m[0], y - m[1]); if (f <= tie.reach && free(m[0], m[1], x, y)) out.push({ n, cost: run + f * LOOSE, path: [p0, ...tie.path, [x, y, zc]] }); }
    if (out.length) return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
  }
  if (dv.zone === 'under') {
    for (let n = 0; n < N; n++) {
      if (!avail[n]) continue;
      const [x, y] = lat.mid(n), tip = entry(w, plug.l, x, y, half, g.p, dv, at, free); if (!tip) continue; const low = Math.min(plug.l, 30);
      out.push(w.u ? { n, cost: plug.l + Math.hypot(x - tip[0], y - tip[1]) * LOOSE, u: w.u, tip: { p: [tip[0], tip[1], w.z], u: [w.u[0], w.u[1], 0], r: c.minBend }, path: [[w.x, w.y, w.z], [tip[0], tip[1], w.z], [x, y, zc]] }
        : { n, cost: Math.hypot(x - w.x, y - w.y) * LOOSE + plug.l, tip: { p: [w.x, w.y, w.z - low], u: [0, 0, -1], r: c.minBend }, path: [[w.x, w.y, w.z], [w.x, w.y, w.z - low], [x, y, zc]] });
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-start', refs, text: T(`Przy porcie „${port.name}” urządzenia „${dv.name}” nie ma wolnego pola siatki na początek kanału (wtyczka potrzebuje ${mm(plug.l)}).`, `Near port “${port.name}” of “${dv.name}” there is no free cell to start a channel (the plug needs ${mm(plug.l)}).`), fix: T('Odsuń urządzenie od przeszkód, obróć je albo przywróć siatkę obok portu.', 'Move the device away from obstacles, rotate it, or restore the grid next to the port.') } };
  } else if (dv.zone === 'top') {
    const head = topLead(pr, dv, w), [sx, sy] = head[head.length - 1], along = dv.arm ? polyLen(head) : 0;
    const t = pr.desk.thickness, either = (f: (p: Plug) => boolean) => f(c.plugA) || f(c.plugB);
    let tooSmall = false, any = false;
    for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
      any = true;
      if (!either(p => plugFits(p, q))) { tooSmall = true; continue; }
      const m: [number, number] = [q.x + q.w / 2, q.y + q.d / 2], run = Math.hypot(m[0] - sx, m[1] - sy), top = Math.max(0, run - Math.max(0, pr.desk.depth - sy) - NEAR_HOLE);
      for (let n = 0; n < N; n++) {
        if (!avail[n]) continue;
        const [x, y] = lat.mid(n), f = Math.hypot(x - m[0], y - m[1]);
        if (f > Math.max(q.w, q.d) / 2 + 110 || !free(m[0], m[1], x, y)) continue;
        out.push({ n, cost: along + run * VISIBLE + top * TOPSIDE + t + f * LOOSE, top, path: [...head, [m[0], m[1], t + 5], [m[0], m[1], zc], [x, y, zc]] });
      }
    }
    // sprzęt stojący z przodu przy boku: kabel wychodzi spod blatu boczną krawędzią tuż przy nim, zamiast wracać po wierzchu od tyłu
    const D = pr.desk.depth, back = Math.max(0, D - sy), bare = topBlocked(pr, pl.placed, [dv.id]), rear = either(p => rearOk(p, pr.desk.wallGap)); let beside = false;
    /** Pole przy tylnej krawędzi, do którego da się wejść wprost spoza blatu. */
    const back4 = (i: number) => { const l: number[] = []; for (let j = lat.my - 1, k = 0; j >= 0 && k < 4; j--, k++) { const n = j * lat.mx + i; if (!avail[n]) continue; const [x, y] = lat.mid(n); if (!free(x, D, x, y)) break; l.push(n); } return l; }, cols = rear ? Array.from({ length: lat.mx }, (_, i) => back4(i)) : [];
    // sprzęt pod blatem zasłania tylną krawędź tam, gdzie kabel by zszedł: wtedy boczna jest lepsza, nawet gdy leży trochę dalej
    const shut = cols.flat().every(n => { const [x, y] = lat.mid(n); return (D - y) * LOOSE + Math.abs(x - sx) * TOPSIDE > SHUT; });
    if (!dv.arm) for (const right of [false, true]) {
      const edge = right ? pr.desk.width : 0, run = Math.abs(edge - sx), xb = edge + (right ? SIDE_GAP : -SIDE_GAP); if ((run >= back && !shut) || run > SIDE_REACH) continue;
      for (let j = 0; j < lat.my; j++) for (let k = 0; k < 4 && k < lat.mx; k++) {
        const n = j * lat.mx + (right ? lat.mx - 1 - k : k); if (!avail[n]) continue;
        const [x, y] = lat.mid(n), off = Math.abs(y - sy); if (off > NEAR_HOLE || !free(edge, y, x, y)) break; const ye = off > SKEW ? sy : y; if (bare(sx, sy, edge, ye)) break;
        beside = true; out.push({ n, cost: along + run * 1.2 + off * TOPSIDE + t + SIDE + Math.abs(edge - x) * LOOSE, top: off, path: [...head, [xb, ye, t + 5], [xb, ye, zc], ...(ye === y ? [] : [[xb, y, zc] as P3]), [x, y, zc]] });
      }
    }
    const far = beside ? Math.max(0, back - NEAR_HOLE) * FAR : 0;
    const yb = D + Math.min(pr.desk.wallGap / 2, 10), sb = Math.min(pr.desk.width, Math.max(0, sx));
    for (const n of cols.flat()) {
      const [x, y] = lat.mid(n), off = Math.abs(x - sx), xe = off > SKEW ? sb : x;
      out.push({ n, cost: along + back * 1.2 + far + off * TOPSIDE + t + (D - y) * LOOSE, top: off, path: [...head, [xe, yb, t + 5], [xe, yb, zc], ...(xe === x ? [] : [[x, yb, zc] as P3]), [x, y, zc]] });
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-pass', refs, text: tooSmall ? T(`Wtyczka kabla „${c.name}” nie przejdzie przez żadną przelotkę, a za blatem jest za mało miejsca (${mm(pr.desk.wallGap)}).`, `The plug of “${c.name}” does not fit any grommet, and the gap behind the desk is too small (${mm(pr.desk.wallGap)}).`) : any ? T(`Przy przelotce nie ma wolnej siatki dla kabla „${c.name}”.`, `There is no free grid near the grommet for “${c.name}”.`) : T(`Kabel „${c.name}” nie ma jak zejść z blatu: brakuje przelotki, a szczelina za biurkiem ma ${mm(pr.desk.wallGap)}.`, `“${c.name}” cannot get below the desktop: there is no grommet and the gap behind the desk is ${mm(pr.desk.wallGap)}.`), fix: T(`Dodaj przelotkę albo odsuń biurko od ściany o co najmniej ${mm(Math.min(c.plugA.w, c.plugA.h, c.plugB.w, c.plugB.h) + 2)}.`, `Add a grommet or move the desk at least ${mm(Math.min(c.plugA.w, c.plugA.h, c.plugB.w, c.plugB.h) + 2)} away from the wall.`) } };
  } else {
    const fz = floorZ(pr) + (dv.zone === 'wall' ? dv.z : 0) + w.z, drop = Math.abs(fz - zc);
    const dr = pl.drops?.find(q => q.cables.includes(c.id));
    if (dr) {
      const bx = dr.rect.x + dr.rect.w / 2, by = dr.rect.y + dr.rect.d / 2, s = lat.W * g.p;
      for (let n = 0; n < N; n++) { const [x, y] = lat.mid(n); if (avail[n] && beside(dr.rect, { x: x - s / 2, y: y - s / 2, w: s, d: s }, g.p)) out.push({ n, cost: Math.hypot(x - bx, y - by) * LOOSE, path: [[w.x, w.y, fz], [w.x, w.y, dr.foot], [bx, by, dr.foot], [bx, by, zc], [x, y, zc]] }); }
      if (out.length) return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
    }
    let rows = new Set<number>();
    if (dv.zone === 'wall') { for (let j = lat.my - 1; j >= 0 && rows.size < 4; j--) for (let i = 0; i < lat.mx; i++) if (avail[j * lat.mx + i]) { rows.add(j); break; } } else rows = new Set(Array.from({ length: lat.my }, (_, j) => j));
    for (let n = 0; n < N; n++) {
      if (!avail[n] || !rows.has((n / lat.mx) | 0)) continue;
      const [x, y] = lat.mid(n), h = Math.hypot(x - w.x, y - w.y);
      if (dv.zone === 'wall') {
        if (!free(x, y, w.x, w.y)) continue;
        out.push({ n, cost: Math.abs(x - w.x) * LOOSE + Math.abs(y - w.y) * 2 + drop * 0.3, path: [[w.x, w.y, fz], [w.x, w.y, zc], [x, y, zc]] });
      } else out.push({ n, cost: h * 2.2 + drop * 0.3, path: [[w.x, w.y, fz], [x, y, fz], [x, y, zc]] });
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-start', refs, text: T(`Pod blatem nie ma wolnego pola, z którego „${c.name}” mógłby zejść do „${dv.name}”.`, `There is no free cell under the desk from which “${c.name}” could drop to “${dv.name}”.`), fix: T('Przywróć siatkę przy tylnej krawędzi.', 'Restore the grid near the back edge.') } };
  }
  return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
}

export interface Direct { path: P3[]; why: NonNullable<CableRoute['why']> }
/** Połączenia, które nie potrzebują kanału: sąsiednie urządzenia pod blatem, oba końce poza biurkiem albo życzenie użytkownika. */
export function directPath(pr: Project, pl: Placement, c: Cable): Direct | null {
  const a = pr.devices.find(d => d.id === c.from.device), b = pr.devices.find(d => d.id === c.to.device);
  const pa = a?.ports.find(p => p.id === c.from.port), pb = b?.ports.find(p => p.id === c.to.port), A = a && pl.placed.get(a.id), B = b && pl.placed.get(b.id);
  if (!a || !b || !pa || !pb || !A || !B || c.via.length) return null;
  const u = portWorld(a, pa, A.rect, A.rot), v = portWorld(b, pb, B.rect, B.rot), both = a.zone !== 'top' && b.zone !== 'top';
  if (c.way === 'free' || both) { const path = freePath(pr, pl, c); if (path) return { path, why: both ? 'off' : 'chosen' }; }
  if (a.zone !== 'under' || b.zone !== 'under') return null;
  const tip = (w: typeof u, l: number): [number, number] => w.u ? [w.x + w.u[0] * l, w.y + w.u[1] * l] : [w.x, w.y];
  const s = tip(u, c.plugA.l), e = tip(v, c.plugB.l);
  if (Math.hypot(s[0] - e[0], s[1] - e[1]) > 90) return null;
  if (!clearLine(pr, [{ d: a, at: A }, { d: b, at: B }])(s[0], s[1], e[0], e[1])) return null;
  return { path: [[u.x, u.y, u.z], [s[0], s[1], u.z], [e[0], e[1], v.z], [v.x, v.y, v.z]], why: 'near' };
}
export { plugRect };
