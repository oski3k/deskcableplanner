import type { SystemPack } from '../systems/types';
import { clamps, type Grid } from './grid';
import { COIL_FROM, coilRefs, leastRadius, type Busy } from './lengths';
import { runsHot } from './spools';
import type { Cable, CableRoute, Cell, HolderInst, Project, Rect } from './types';
import { fits, overlap, segHits } from './util';

/** Kosz na przewód, który się grzeje, zostaje otwarty od dołu. */
export { runsHot };
/** Ile miejsca w dół może zająć pudełko: tyle, co najwyższy sprzęt pod blatem albo dozwolony kanał. */
export const boxLimit = (pr: Project) => Math.max(30, pr.rules.maxHeight, ...pr.devices.filter(d => d.zone === 'under').map(d => d.h));
const REACH = 200, GAP = 0.5, AIR = 3;

interface Crate { i: number; j: number; n: number; m: number; alongX: boolean; rect: Rect; hot: boolean; span: number; items: { r: CableRoute; c: Cable }[]; z: number; widest: number; passes: number }

/**
 * Chowa zapas za długich kabli w pudełkach z dwóch połówek uchwytu, tuż przy wyjściu z kanału.
 * Kilka zwojów leży w jednym pudełku, jeśli te kable wolno prowadzić razem. Co się nie zmieści, trafia do zwykłego zwoju na opasce.
 */
export function planBoxes(pr: Project, g: Grid, pack: SystemPack, routes: CableRoute[], busy: Busy, W: number, compat: (a: string, b: string) => boolean, from: number, only: (r: CableRoute) => boolean = () => true): HolderInst[] {
  if (!pr.rules.hide) return [];
  const h = pack.holder, P = g.p, limit = boxLimit(pr), crates: Crate[] = [];
  const todo = routes.flatMap(r => { const c = pr.cables.find(q => q.id === r.id)!; if (c.owned === null || c.owned - r.needed < COIL_FROM || r.coil || !only(r)) return []; const refs = coilRefs(pr, g, r, W); return refs.length ? [{ r, c, spare: c.owned - r.needed, least: leastRadius(c), hot: runsHot(pr, c), refs }] : []; })
    .sort((a, b) => b.least - a.least || b.spare - a.spare || (a.c.id < b.c.id ? -1 : 1));
  const gapTo = (q: Rect, p: readonly number[]) => Math.hypot(Math.max(q.x - p[0], 0, p[0] - q.x - q.w), Math.max(q.y - p[1], 0, p[1] - q.y - q.d));
  const nearest = (q: Rect, t: (typeof todo)[number]) => { let d = Infinity, end: 'a' | 'b' = 'a'; for (const o of t.refs) { const e = gapTo(q, o.p); if (e < d) { d = e; end = o.end; } } return { d, end }; };
  /** Luźny kabel nie może iść do pudełka w poprzek ramy ani innej przeszkody. */
  const walls: Rect[] = [...pr.obstacles, ...clamps(pr)];
  const blocked = (q: Rect, t: (typeof todo)[number]) => { let p = t.refs[0].p, d = Infinity; for (const o of t.refs) { const e = gapTo(q, o.p); if (e < d) { d = e; p = o.p; } } return walls.some(o => segHits(p[0], p[1], q.x + q.w / 2, q.y + q.d / 2, o)); };
  /** Zwój w świetle span: promień, pętle i ułożenie w pęczku. */
  const wind = (t: (typeof todo)[number], span: number, room: number, d: number) => {
    let R = Math.max(t.least, Math.min(t.least * 1.6, span / 2 - 1.5 * t.c.diameter));
    for (let k = 0; k < 4; k++) {
      if (R < t.least) return null;
      const loops = Math.max(1, Math.round((t.spare - 2 * d) / (2 * Math.PI * R))), rows = Math.min(Math.ceil(Math.sqrt(loops)), Math.floor(room / t.c.diameter)); if (rows < 1) return null;
      const cols = Math.ceil(loops / rows); if (2 * R + cols * t.c.diameter + 2 <= span) return { R, loops, rows, high: rows * t.c.diameter };
      R = (span - cols * t.c.diameter - 2) / 2;
    }
    return null;
  };
  const lay = (b: Crate, t: (typeof todo)[number]) => {
    const { d, end } = nearest(b.rect, t), w = wind(t, b.span, limit - AIR - b.z, d); if (!w) return false;
    const x = b.rect.x + b.rect.w / 2, y = b.rect.y + b.rect.d / 2, gates: [number, number][] = b.alongX ? [[b.rect.x, y], [b.rect.x + b.rect.w, y]] : [[x, b.rect.y], [x, b.rect.y + b.rect.d]];
    t.r.coil = { end, at: [x, y], r: w.R, loops: w.loops, spare: t.spare, box: b.rect, rows: w.rows, z: b.z, gates, inside: [], spool: null, left: 0, why: null };
    b.items.push(t); b.z += w.high; b.widest = Math.max(b.widest, t.c.diameter); b.passes += 2 * t.c.diameter ** 2; return true;
  };
  for (const t of todo) {
    // najpierw pudełko, które już wisi w zasięgu
    const near = crates.filter(b => b.hot === t.hot && !t.hot && b.items.every(o => compat(o.c.id, t.c.id))).map(b => ({ b, d: nearest(b.rect, t).d })).filter(q => q.d <= REACH && !blocked(q.b.rect, t)).sort((a, b) => a.d - b.d);
    if (near.some(q => lay(q.b, t))) continue;
    const guess = Math.max(1, Math.round(t.spare / (2 * Math.PI * t.least))), need = 2 * t.least + (Math.ceil(guess / Math.max(1, Math.min(Math.ceil(Math.sqrt(guess)), Math.floor((limit - AIR) / t.c.diameter)))) + 1) * t.c.diameter + 2;
    const n = Math.ceil((need + 2 * h.wall + GAP) / P), m = 2 * Math.ceil((need + 2 * h.base + h.slack + GAP) / P / 2), span = Math.min(n * P - GAP - 2 * h.wall, m * P - GAP - 2 * h.base - h.slack);
    if (!fits(h.size({ iw: n * P - GAP - 2 * h.wall, id: (m * P - GAP - h.slack) / 2 - h.base, ih: limit, openLeft: false, openRight: false, openEnd: false }), pr.printer)) continue;
    const mates = t.hot ? [] : todo.filter(o => o !== t && !o.hot && !o.r.coil && compat(o.c.id, t.c.id)), avoid = pr.avoid.filter(z => !z.cables.length || z.cables.includes(t.c.id));
    let best = null as Crate | null, bs = Infinity;
    for (const alongX of [true, false]) {
      const nx = alongX ? m : n, ny = alongX ? n : m;
      for (let j = 0; j + ny <= g.ny; j++) for (let i = 0; i + nx <= g.nx; i++) {
        const rect = { x: g.ox + i * P, y: g.oy + j * P, w: nx * P, d: ny * P }, d = nearest(rect, t).d; if (d > REACH) continue;
        let s = d + Math.max(0, pr.desk.depth * 0.45 - rect.y - rect.d / 2) * 0.4; if (s - mates.length * 60 >= bs) continue;
        let ok = true; for (let v = 0; v < ny && ok; v++) for (let u = 0; u < nx; u++) if (busy.a[(j + v) * g.nx + i + u] || !busy.grid(i + u, j + v)) { ok = false; break; }
        if (!ok || avoid.some(z => overlap(z, rect, 1))) continue;
        for (const o of mates) if (nearest(rect, o).d <= REACH) s -= 60; if (s >= bs || blocked(rect, t)) continue;
        bs = s; best = { i, j, n, m, alongX, rect, hot: t.hot, span, items: [], z: 0, widest: 0, passes: 0 };
      }
    }
    if (!best || !lay(best, t)) continue;
    crates.push(best); for (let v = 0; v < best.rect.d / P - 0.5; v++) for (let u = 0; u < best.rect.w / P - 0.5; u++) busy.a[(best.j + v) * g.nx + best.i + u] = 1;
  }
  const out: HolderInst[] = [];
  for (const b of crates) {
    const L = (b.m * P - GAP - h.slack) / 2, ih = Math.ceil(b.z + AIR), cord = Math.ceil(Math.max(10, b.widest + 2, b.passes / (ih / 2) * 1.3)), k = b.m / 2;
    const spec = { iw: b.n * P - GAP - 2 * h.wall, id: L - h.base, ih, openLeft: false, openRight: false, openEnd: false, cord, shut: !b.hot }, ids: string[] = [];
    for (const e of [0, 1]) {
      const at = GAP / 2 + (e ? b.m * P - GAP - L : 0), rect = b.alongX ? { x: b.rect.x + at, y: b.rect.y + GAP / 2, w: L, d: b.n * P - GAP } : { x: b.rect.x + GAP / 2, y: b.rect.y + at, w: b.n * P - GAP, d: L };
      const us = [...new Set([0, k - 1])].map(u => u + (e ? k : 0)), vs = [...new Set([0, b.n - 1])], snaps = us.flatMap(u => vs.map((v): Cell => (b.alongX ? [b.i + u, b.j + v] : [b.i + v, b.j + u]))), id = `U${from + out.length + 1}`;
      ids.push(id); out.push({ id, device: '', spec, pair: true, rect, closed: b.alongX ? (e ? 'right' : 'left') : e ? 'back' : 'front', snaps, mass: h.mass(spec), cables: b.items.map(o => o.c.id) });
    }
    for (const o of b.items) o.r.coil!.inside = ids;
  }
  return out;
}
