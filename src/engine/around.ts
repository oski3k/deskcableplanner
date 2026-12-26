import { footprint } from './devices';
import { notchRect } from './grid';
import { placedSolids, rectPoly, rotOf, segPoly, type Pt } from './shape';
import type { Cable, Device, P3, Plug, Project } from './types';

/**
 * Droga kabla nad blatem między bryłami sprzętu: najkrótsza łamana wokół ich narożników.
 * Wysokości liczone od wierzchu blatu. Kabel leżący na blacie przechodzi pod uniesionym ekranem, ale nie przez podstawę ani obudowę.
 */
/** Wysokość osi kabla leżącego na blacie i pół jego grubości z zapasem. */
export const LIES = 5; const HALF = 4;
/** Odstęp od mijanego sprzętu: wygodny, a gdy jest ciasno, najmniejszy (założenia). */
const GAPS = [8, 2];
/** Nie wyższy sprzęt (podkładka) nie przeszkadza: kabel leży na nim. */
export const MAT = 8;
/** Kabel odchodzi od gniazda na zewnątrz: najmniejszy cosinus kąta między pierwszym odcinkiem a kierunkiem wtyczki. */
const FACE = 0.25;
/** Tyle różnych ustawień sprzętu pamiętamy naraz i tak daleko w bok kabel szuka miejsca, żeby opaść. */
const KEEP = 4, FALL = 400;

/** Koniec drogi. u: kierunek wtyczki, own: sprzęt, z którego kabel wychodzi, out: jak daleko sięga wtyczka z wygięciem kabla, skip: sprzęt, który nie przeszkadza. */
export interface Stop { p: Pt; u?: Pt | null; own?: string; out?: number; skip?: string }
/** pts: punkty pośrednie, bez obu końców. */
export interface Way { pts: Pt[]; len: number }
/** Zejście za tylną krawędzią w x; open: czy z ostatniego punktu drogi widać też krawędź w innym miejscu. */
export interface Door extends Way { x: number; open(x: number): boolean }
interface Block { id: string; p: Pt[]; z0: number; z1: number }
interface Wall { id: string; raw: Pt[]; p: Pt[]; x0: number; x1: number; y0: number; y1: number }
interface Web { s: Stop; m: number; l: Wall[]; pts: Pt[]; d: number[]; prev: number[]; grown: boolean }
interface Field { shot: (string | number)[]; W: number; D: number; gap: number; all: Block[]; walls: Map<string, Wall[]>; webs: Map<string, Web>; ways: Map<string, Way | null>; doors: Map<string, Door[]> }

const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Czy punkt leży w wielokącie głębiej niż e; ujemne e: także tuż obok. */
export const deep = (p: readonly Pt[], x: number, y: number, e: number) => p.every((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 1e-9 || ((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l < -e; });
/** Wielokąt odsunięty na zewnątrz o m. Koło upraszczamy do ośmiokąta opisanego. */
function wider(raw: Pt[], m: number): Pt[] {
  let p = raw; if (p.length > 8) { const k = Math.ceil(p.length / 8), cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length; m += 0.08 * Math.max(...p.map(q => Math.hypot(q[0] - cx, q[1] - cy))); p = p.filter((_, i) => i % k === 0); }
  const n = p.map((a, i): Pt => { const b = p[(i + 1) % p.length], l = far(a, b) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
  return p.map((a, i): Pt => { const u = n[(i + p.length - 1) % p.length], v = n[i], k = m / Math.max(0.2, 1 + u[0] * v[0] + u[1] * v[1]); return [a[0] + (u[0] + v[0]) * k, a[1] + (u[1] + v[1]) * k]; });
}

/** Te same pary punktów wracają w każdym szkicu, więc drogi pamiętamy, dopóki sprzęt na blacie się nie ruszy. */
let recent: Field[] = [];
function field(pr: Project): Field {
  const { width: W, depth: D, wallGap: gap } = pr.desk, n = notchRect(pr), shot: Field['shot'] = [W, D, gap, ...(n ? [n.x, n.y, n.w, n.d] : [])], top = pr.devices.filter(d => d.zone === 'top');
  for (const d of top) shot.push(d.id, d.template, d.x, d.y, d.rot, d.w, d.d, d.h, d.lift, d.curve, Number(d.round), Number(!!d.arm));
  const old = recent.find(f => f.shot.length === shot.length && f.shot.every((v, i) => v === shot[i])); if (old) return old;
  const all = top.filter(d => d.h > MAT).flatMap(d => placedSolids(d, { x: d.x, y: d.y, ...footprint(d) }, rotOf(d)).map((s): Block => ({ id: d.id, ...s }))); if (n) all.push({ id: '!notch', p: rectPoly(n), z0: -Infinity, z1: Infinity });
  const f: Field = { shot, W, D, gap, all, walls: new Map(), webs: new Map(), ways: new Map(), doors: new Map() }; recent = [f, ...recent].slice(0, KEEP); return f;
}
const onTop = (f: Field, [x, y]: Pt) => x >= 0 && y >= 0 && x <= f.W && y <= f.D;
/** Bryły na wysokości h odsunięte o m. */
function walls(f: Field, h: number, m: number): Wall[] {
  const k = `${h} ${m}`; let l = f.walls.get(k);
  if (!l) f.walls.set(k, l = f.all.filter(q => q.z0 < h + HALF && q.z1 > h - HALF).map(q => { const p = wider(q.p, m), X = p.map(v => v[0]), Y = p.map(v => v[1]); return { id: q.id, raw: q.p, p, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; })); return l;
}
const name = (s: Stop) => `${s.p} ${s.u ?? ''} ${s.own ?? ''} ${s.out ?? ''} ${s.skip ?? ''}`;
function web(f: Field, s: Stop, h: number, m: number): Web {
  const k = `${name(s)}|${h} ${m}`; let w = f.webs.get(k);
  // sprzęt, w którym kabel zaczyna (gniazdo od spodu albo bryły wchodzące na siebie), nie może go zatrzymać
  if (!w) f.webs.set(k, w = { s, m, l: walls(f, h, m).filter(q => q.id !== s.skip && !deep(q.raw, ...s.p, 1)), pts: [s.p], d: [0], prev: [-1], grown: false }); return w;
}
/** Czy odcinek z i-tego punktu do b coś przecina. end: b jest gniazdem, do którego kabel też wchodzi od właściwej strony. */
function shut(w: Web, i: number, b: Pt, end?: Stop): boolean {
  const a = w.pts[i], l = far(a, b), u = i ? null : w.s.u, v = end?.u; if (l < 1e-6) return false;
  if ((u && (b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1] < FACE * l) || (v && (a[0] - b[0]) * v[0] + (a[1] - b[1]) * v[1] < FACE * l)) return true;
  return w.l.some(q => {
    if (Math.max(a[0], b[0]) < q.x0 || Math.min(a[0], b[0]) > q.x1 || Math.max(a[1], b[1]) < q.y0 || Math.min(a[1], b[1]) > q.y1) return false;
    const mine = !!end && q.id === end.own; if (mine && deep(q.raw, ...b, 1)) return false;
    return segPoly(...a, ...b, mine || (!i && q.id === w.s.own) ? q.raw : q.p, 0.5);
  });
}
/** Punkty przed gniazdem, w których kabel może skręcić. */
const steps = (f: Field, s: Stop, m: number): Pt[] => { const u = s.u; return u ? [Math.max(s.out ?? 0, m + 2), m + 2].map((o): Pt => [s.p[0] + u[0] * o, s.p[1] + u[1] * o]).filter((p, i) => i === 1 || onTop(f, p)) : []; };
/** Najkrótsze drogi z początku do wszystkich narożników (Dijkstra po widocznych parach). */
function grown(f: Field, w: Web): Web {
  if (w.grown) return w; w.grown = true;
  w.pts.push(...steps(f, w.s, w.m), ...w.l.flatMap(q => q.p).filter(p => onTop(f, p) && !w.l.some(q => deep(q.p, ...p, 0.5))));
  const N = w.pts.length, done = new Uint8Array(N); w.d = new Array<number>(N).fill(Infinity); w.d[0] = 0; w.prev = new Array<number>(N).fill(-1);
  for (;;) {
    let i = -1; for (let k = 0; k < N; k++) if (!done[k] && w.d[k] < Infinity && (i < 0 || w.d[k] < w.d[i])) i = k; if (i < 0) return w; done[i] = 1;
    for (let k = 1; k < N; k++) { const l = w.d[i] + far(w.pts[i], w.pts[k]); if (!done[k] && l < w.d[k] - 1e-9 && !shut(w, i, w.pts[k])) { w.d[k] = l; w.prev[k] = i; } }
  }
}
const chain = (w: Web, i: number): Pt[] => { const l: Pt[] = []; for (let k = i; k > 0; k = w.prev[k]) l.unshift(w.pts[k]); return l; };

/** Najkrótsza droga nad blatem na wysokości h. null: nie da się przejść. */
export function wayAround(pr: Project, s: Stop, g: Stop, h = LIES): Way | null {
  const f = field(pr), key = `${name(s)}|${name(g)}|${h}`, old = f.ways.get(key); if (old !== undefined) return old;
  let out: Way | null = shut(web(f, s, h, GAPS[1]), 0, g.p, g) ? null : { pts: [], len: far(s.p, g.p) };
  for (const m of GAPS) {
    if (out) break; const w = grown(f, web(f, s, h, m)); let best = Infinity, at = -1, via: Pt | null = null;
    const ends: (Pt | null)[] = [null, ...steps(f, g, m).filter(e => !w.l.some(q => q.id !== g.own && segPoly(...e, ...g.p, q.raw, 0.5)))];
    for (const e of ends) for (let i = 0; i < w.pts.length; i++) { const l = w.d[i] + (e ? far(w.pts[i], e) + far(e, g.p) : far(w.pts[i], g.p)); if (l < best - 1e-9 && !(e ? shut(w, i, e) : shut(w, i, g.p, g))) { best = l; at = i; via = e; } }
    if (at >= 0) out = { pts: [...chain(w, at), ...(via ? [via] : [])], len: best };
  }
  f.ways.set(key, out); return out;
}
/** Zejścia za tylną krawędź, w linii y = Y: na wprost, a gdy coś tam stoi, najkrótsze obejście z jednej i z drugiej strony. Pusta lista: sprzęt otacza gniazdo. */
export function rearDoors(pr: Project, s: Stop, Y: number): Door[] {
  const f = field(pr), key = `${name(s)}|${Y}`, old = f.doors.get(key); if (old) return old;
  const on = (x: number) => Math.min(f.W, Math.max(0, x)), x0 = on(s.p[0]), door = (w: Web, i: number, x: number): Door => ({ x, pts: chain(w, i), len: w.d[i] + far(w.pts[i], [x, Y]), open: q => !shut(w, i, [q, Y]) });
  const plain = web(f, s, LIES, GAPS[1]); let out: Door[] = [];
  if (s.p[1] >= Y || !shut(plain, 0, [x0, Y])) out = [door(plain, 0, x0)];
  for (const m of GAPS) {
    if (out.length) break; const w = grown(f, web(f, s, LIES, m)), l: Door[] = [];
    for (let i = 0; i < w.pts.length; i++) if (w.d[i] < Infinity) for (const x of new Set([on(w.pts[i][0]), x0])) if (!shut(w, i, [x, Y])) l.push(door(w, i, x));
    l.sort((a, b) => a.len - b.len || a.x - b.x); const a = l[0], b = a && l.find(q => (q.x - s.p[0]) * (a.x - s.p[0]) < 0); out = a ? (b ? [a, b] : [a]) : [];
  }
  f.doors.set(key, out); return out;
}
/** Miejsce, w którym kabel z gniazda na wysokości z opada na blat. Zwykle tuż przy gnieździe, a gdy pod nim stoi inny sprzęt, dopiero za tym sprzętem. null: nigdzie w pobliżu. */
export function fallAt(pr: Project, id: string, p: Pt, u: Pt | null, z: number): Pt | null {
  const f = field(pr), below = f.all.filter(q => q.id !== id && q.z0 < z - 1 && q.z1 > LIES + 1 && q.z0 > -Infinity); if (!below.some(q => deep(q.p, ...p, 1))) return p;
  const beside = f.all.filter(q => q.z0 < z + HALF && q.z1 > z - HALF), dirs: Pt[] = u ? [u, [-u[1], u[0]], [u[1], -u[0]], [0, 1]] : [[0, 1], [1, 0], [-1, 0]]; let best: Pt | null = null, bs = Infinity;
  dirs.forEach(([a, b], n) => { for (let s = 5; s <= FALL; s += 5) {
    const q: Pt = [p[0] + a * s, p[1] + b * s], k = s * (n ? 1.5 : 1); if (k >= bs || q[0] < 0 || q[0] > f.W || q[1] < 0 || q[1] > f.D + Math.max(0, f.gap - 10)) return;
    if (below.some(o => deep(o.p, ...q, -GAPS[0]))) continue; if (!beside.some(o => segPoly(...p, ...q, o.p, 1))) { best = q; bs = k; } return;
  } }); return best;
}
/** Początek drogi po blacie: gniazdo z wtyczką albo, gdy kabel opada dopiero dalej, miejsce, w którym dotyka blatu. Wtyczka monitora jest skierowana w dół, więc nie zajmuje miejsca za nim. */
export const stopAt = (d: Device, w: { x: number; y: number; u: Pt | null }, head: readonly P3[], c: Cable, plug: Plug): Stop => { const e = head[head.length - 1]; return head.length > 2 ? { p: [e[0], e[1]] } : { p: [w.x, w.y], u: w.u, own: d.id, out: d.template === 'monitor' ? 0 : plug.l + Math.min(26, Math.max(12, c.minBend)) }; };
