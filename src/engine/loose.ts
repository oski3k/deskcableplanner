import { add, dot, filleted, measure, prune, runs, span, unit, widen, type Knot } from './curve';
import { deep } from './around';
import { bodyPoly } from './devices';
import { clamps, notchRect } from './grid';
import { floorZ, flush } from './heights';
import { edgeOf } from './lanes';
import { bounds, placedSolids, rectPoly, segPoly, type Pt } from './shape';
import type { Coil, Cutout, Device, P3, PlacedDevice, Project } from './types';

/** Koniec wolnego odcinka i kierunek, w którym kabel z niego wychodzi. */
export interface Tie { p: P3; u: P3 }
interface Block { id: string; p: Pt[]; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; /** pod blatem: kabel może przejść pod spodem */ low: boolean }
/** Wszystko, w co wolny kabel mógłby wejść: blat, ściana, podłoga, sprzęt i przeszkody. */
export interface Space { pr: Project; floor: number; /** szkic liczony co klatkę: mniej prób */ quick?: boolean; /** przelotki, przez które przechodzi właśnie układany kabel; inne są dla niego zamknięte */ holes: Cutout[]; blocks: Block[]; /** nazwy wszystkich brył: z nimi liczy się sam blat, ściana i podłoga */ every: ReadonlySet<string>; bad(p: P3, r: number, own: ReadonlySet<string>): boolean; /** najbliższe wolne miejsce, gdy kabel w tym punkcie w coś wchodzi */ out(p: P3, r: number, own: ReadonlySet<string>): P3 | null }

/** O tyle kabel może wejść w sprzęt lub blat, zanim uznamy to za przenikanie; sprzęt nie wyższy niż MAT kabel po prostu przykrywa [mm]. */
const TOUCH = 0.6, MAT = 8;
/** Zacisk ramienia tak, jak go rysujemy: wysokość blaszki na blacie, jej grubość za krawędzią i promień słupka z odległością od krawędzi (wymiary modelu poglądowego, założenia). */
const JAW = { top: 9, back: 9, post: 17, in: 34, deep: 90 };
/** Najwyżej tyle kabel unosi się nad krawędzią i tyle zwisa pod nią, żeby łuk był łagodny. */
const HUMP = 14, UNDER = 45;

export function space(pr: Project, at: (d: Device) => PlacedDevice | null | undefined, hung: number, /** zejścia do podłogi */ solid: { id: string; p: Pt[]; z0: number; z1: number }[] = []): Space {
  const { thickness: t, width: W, depth: D, wallGap: gap, cutouts } = pr.desk, floor = floorZ(pr), n = notchRect(pr), blocks: Block[] = [], put = (id: string, p: Pt[], z0: number, z1: number, low = false) => { const b = bounds(p); blocks.push({ id, p, x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.d, z0, z1, low }); };
  for (const d of pr.devices) {
    const a = at(d); if (!a || flush(d)) continue; const base = d.zone === 'top' ? t : d.zone === 'wall' ? floor + d.z : floor;
    if (d.zone === 'under') put(d.id, bodyPoly(d, a), hung - d.h, 0, true); else if (d.zone !== 'top' || d.h > MAT) for (const s of placedSolids(d, a.rect, a.rot)) put(d.id, s.p, base + s.z0, base + s.z1);
  }
  for (const o of pr.obstacles) put(`!${o.id}`, rectPoly(o), -o.h, 0, true);
  for (const o of solid) put(o.id, o.p, o.z0, o.z1);
  const open = (x: number, y: number, e: number) => all.holes.some(c => { const a = c.w / 2 - e, b = c.d / 2 - e, u = x - c.x - c.w / 2, v = y - c.y - c.d / 2; return a > 0 && b > 0 && (c.round ? (u / a) ** 2 + (v / b) ** 2 < 1 : Math.abs(u) < a && Math.abs(v) < b); });
  const all: Space = { pr, floor, blocks, every: new Set(blocks.map(b => b.id)), holes: cutouts, bad: ([x, y, z], r, own) => {
    const m = r - TOUCH; if (z < floor + m || y > D + gap - m) return true;
    if (z > -m && z < t + m) { const e = z > 0 && z < t ? m : 0; if (x > -e && x < W + e && y > -e && y < D + e && !(n && x > n.x + e && x < n.x + n.w - e && y < n.y + n.d - e) && !open(x, y, e)) return true; }
    return blocks.some(b => z > b.z0 - m && z < b.z1 + m && x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m && !own.has(b.id) && deep(b.p, x, y, -m));
  }, out: (q, r, own) => {
    let [x, y, z] = q; const z0 = z; z = Math.max(z, floor + r); y = Math.min(y, D + gap - r); let any = z !== z0 || y !== q[1];
    /** Najkrótsza z dróg na zewnątrz. */
    const go = (l: P3[]) => { let k = 0; const f = (v: P3) => Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]); l.forEach((v, i) => { if (f(v) < f(l[k])) k = i; }); x += l[k][0]; y += l[k][1]; z += l[k][2]; any = true; };
    if (z > -r && z < t + r && x > -r && x < W + r && y > -r && y < D + r) {
      const dz = z > t ? z - t : z < 0 ? -z : 0, e = Math.sqrt(Math.max(0, r * r - dz * dz)); let hole: P3 | null = null, free = x < -e || x > W + e || y < -e || y > D + e;
      const l: P3[] = [[0, 0, t + r - z], [0, 0, -r - z], [-x - e, 0, 0], [W + e - x, 0, 0], [0, D + e - y, 0], ...(n ? [] : [[0, -y - e, 0] as P3])];
      if (n && y < n.d + e) { const a = n.x - 1 <= 0 ? n.x + n.w - e - x : n.x + e - x, inX = n.x - 1 <= 0 ? a >= 0 : a <= 0; if (inX && y < n.d - e) free = true; l.push([a, 0, 0], [0, n.d - e - y, 0]); if (inX) l.push([0, n.d - e - y, 0]); }
      for (const c of all.holes) { const a = c.w / 2 - e, b = c.d / 2 - e, u = x - c.x - c.w / 2, v = y - c.y - c.d / 2; if (Math.abs(u) > c.w / 2 + 6 || Math.abs(v) > c.d / 2 + 6) continue; if (a <= 0 || b <= 0) { hole = [-u, -v, 0]; continue; } const k = c.round ? Math.hypot(u / a, v / b) : 0; if (c.round ? k <= 1 : Math.abs(u) <= a && Math.abs(v) <= b) free = true; else hole = c.round ? [u / k - u, v / k - v, 0] : [Math.max(-a, Math.min(a, u)) - u, Math.max(-b, Math.min(b, v)) - v, 0]; }
      if (!free) go(hole ? [hole, ...l] : l);
    }
    for (const b of blocks) {
      if (z <= b.z0 - r || z >= b.z1 + r || x <= b.x0 - r || x >= b.x1 + r || y <= b.y0 - r || y >= b.y1 + r || own.has(b.id) || !deep(b.p, x, y, -r)) continue;
      const l: P3[] = [[0, 0, b.z0 - r - z]]; if (!b.low) l.push([0, 0, b.z1 + r - z]); const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      b.p.forEach((p, i) => { const o = b.p[(i + 1) % b.p.length], L = Math.hypot(o[0] - p[0], o[1] - p[1]); if (L < 0.01) return; let a = (o[1] - p[1]) / L, c = -(o[0] - p[0]) / L; if ((cx - p[0]) * a + (cy - p[1]) * c > 0) { a = -a; c = -c; } const k = r - ((x - p[0]) * a + (y - p[1]) * c); l.push([a * k, c * k, 0]); }); go(l);
    }
    return any ? [x, y, z] : null;
  } }; return all;
}

/** Jak kabel mija krawędź lub przelotkę: odstęp od niej, promień, wysokość nad blatem i zejście pod spód. */
interface Pass { x: number; y: number; R: number; up: number; down: number }
/** Łuk o promieniu R mija róg blatu, gdy kabel przechodzi w odległości a od krawędzi i na tej wysokości nad nią. */
const clear = (R: number, a: number, r: number) => (R <= a ? r : R - Math.sqrt(Math.max(0, (R - r) ** 2 - (R - a) ** 2)));
function pass(pr: Project, x: number, y: number, e: number, r: number, want: number, z: number): Pass {
  const { depth: D, width: W, wallGap: gap, thickness: t } = pr.desk, m = r + 0.5; let a = want, X = x, Y = y, top = m;
  if (e === 1) {
    const far = gap - r - 0.5, jaw = clamps(pr).some(c => x > c.x - r && x < c.x + c.w + r); a = far <= m ? gap / 2 : Math.min(far, Math.max(m, want, jaw ? JAW.back + m : 0)); if (jaw) top = JAW.top + m; Y = D + a;
  } else if (e) { a = Math.max(m, Math.min(want, UNDER)); X = e === 2 ? -a : W + a; }
  else { const h = pr.desk.cutouts.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.d); if (h) a = Math.max(m, Math.min(h.w, h.d) / 2 - Math.hypot(x - h.x - h.w / 2, y - h.y - h.d / 2)); }
  let R = want; while (R > m && clear(R, a, m) > HUMP) R *= 0.92; const c = Math.max(m, clear(R, a, m)), up = Math.max(top, c); return { x: X, y: Y, R, up, down: Math.max(z, c, Math.min(UNDER, 2 * R - t - up)) };
}
/** Punkty drogi z silnika od i0 do i1 (bez i1) przełożone na miejsca, w których kabel naprawdę leży: na blacie, na podłodze, za krawędzią z odstępem na łuk. */
export function mids(pr: Project, l: P3[], off: P3[] | null, i0: number, i1: number, r: number, want: number, /** wysokość, na której kabel leży na podłodze; brak, gdy drugi koniec jest w ścianie */ ground: number | null): Knot[] {
  const { thickness: t, depth: D } = pr.desk, out: Knot[] = [], fz = floorZ(pr), flat = (a: P3 | undefined, b: P3) => !!a && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.5, lie = t + r + 0.3;
  /** Po której stronie słupka idzie cały odcinek przy nim: tam, gdzie jego pas, a bez pasa tam, dokąd kabel potem skręca. */
  const hand = (i: number) => { const X = l[i][0]; let a = i, b = i; while (a > 0 && l[a - 1][0] === X) a--; while (b + 1 < l.length && l[b + 1][0] === X) b++; for (let k = a; k <= b; k++) if (off && Math.abs(off[k][0]) > 0.01) return Math.sign(off[k][0]); return Math.sign((l[b + 1]?.[0] ?? X) - X); };
  for (let i = i0; i < i1; i++) {
    const q = l[i], o = off?.[i] ?? [0, 0, 0], A = l[i - 1] as P3 | undefined, B = l[i + 1] as P3 | undefined, e = edgeOf(pr, q), cross = (p: P3 | undefined) => flat(p, q) && (p![2] > t) !== (q[2] > t) && Math.min(p![2], q[2]) < 0, before = cross(A), mate = before || cross(B); let x = q[0] + o[0], y = q[1] + o[1];
    // na słupek ramienia kabel nie wchodzi, tylko schodzi obok niego
    if (y > D - JAW.in - JAW.post && pr.devices.some(d => d.arm && d.arm.x === q[0])) x += (hand(i) || 1) * (JAW.post + r + 0.5);
    const rim = e && q[2] === t / 2 ? [A, B].find(p => p && p[2] === t / 2 && edgeOf(pr, p)) : undefined;
    if (rim) { out.push({ p: [x + Math.sign(rim[0] - q[0]) * Math.min(3 * want, Math.abs(rim[0] - q[0]) / 3), y, q[2] + o[2]] }); continue; }
    if (mate || (e && q[2] < t && q[2] > -100)) {
      const s = pass(pr, x, y, e, r, want, q[2] < 0 && q[2] > -100 ? -q[2] : 0);
      if (q[2] > t) {
        // przed krawędzią kabel lekko się unosi, a dalej od niej leży na blacie
        const nb = before ? B : A, k: Knot[] = [{ p: [s.x, s.y, t + s.up], r: s.R }], g = s.R + 3 * (s.up - r) + 10; if (nb && s.up - r > 2 && nb[2] <= t + 5.01 && nb[2] > t) { const w = Math.hypot(nb[0] - x, nb[1] - y); if (w * 0.35 > g) k.unshift({ p: [x + (nb[0] - x) * g / w, y + (nb[1] - y) * g / w, lie] }); } out.push(...(before ? k.reverse() : k));
      } else if (q[2] > 0) out.push({ p: [s.x, s.y, q[2]] });
      else if (q[2] < -100) { const k: Knot[] = [{ p: [s.x, s.y, -s.down], r: s.R }, { p: [s.x, s.y, ground ?? q[2]] }]; out.push(...(before ? k : k.reverse())); }
      else out.push({ p: [s.x, s.y, -s.down + o[2]], r: s.R });
    } else if (q[2] > 0 && q[2] <= t + 5.01) out.push({ p: [x, y, lie], way: true });
    else if (Math.abs(q[2] - fz - 5) < 1) out.push({ p: [x, y, fz + r + 0.3] });
    else { const p: P3 = [x, y, q[2] + o[2]]; out.push(q[2] > t && pr.devices.some(d => d.arm && Math.hypot(d.arm.x - q[0], D - 30 - q[1]) < 1) ? { p, keep: p } : { p }); }
  }
  return out;
}

/** Droga po podłodze między a i b, która obchodzi stojący na niej sprzęt i nogi, zamiast przechodzić przez nie. */
export function skirt(w: Space, a: P3, b: P3, r: number): Knot[] {
  const out: P3[] = [], z = a[2]; let from = a;
  for (let n = 0; n < 3; n++) {
    let hit: Block | null = null, near = Infinity; for (const q of w.blocks) { if (q.z0 > z + r || q.z1 < z || !segPoly(from[0], from[1], b[0], b[1], q.p)) continue; const d = Math.hypot((q.x0 + q.x1) / 2 - from[0], (q.y0 + q.y1) / 2 - from[1]); if (d < near) { near = d; hit = q; } } if (!hit) break;
    const cx = (hit.x0 + hit.x1) / 2, cy = (hit.y0 + hit.y1) / 2, m = (r + 12) * 1.42, dx = b[0] - from[0], dy = b[1] - from[1], L = Math.hypot(dx, dy) || 1;
    const c = hit.p.map(([x, y]): Pt => { const k = Math.hypot(x - cx, y - cy) || 1; return [x + (x - cx) / k * m, y + (y - cy) / k * m]; });
    /** Obwiednia rogów po jednej stronie prostej: najkrótsza droga dookoła. */
    const round = (s: number) => { const l = c.map(([x, y]) => ({ x, y, t: ((x - from[0]) * dx + (y - from[1]) * dy) / L, h: s * ((y - from[1]) * dx - (x - from[0]) * dy) / L })).filter(p => p.h > 0 && p.t > 0 && p.t < L).sort((p, q) => p.t - q.t || p.h - q.h), S = [{ x: from[0], y: from[1], t: 0, h: 0 }, ...l, { x: b[0], y: b[1], t: L, h: 0 }], h: typeof S = []; for (const p of S) { while (h.length > 1) { const u = h[h.length - 2], v = h[h.length - 1]; if ((v.t - u.t) * (p.h - u.h) - (v.h - u.h) * (p.t - u.t) >= 0) h.pop(); else break; } h.push(p); } return { l: h.slice(1, -1), len: h.reduce((q, p, i) => (i ? q + Math.hypot(p.x - h[i - 1].x, p.y - h[i - 1].y) : 0), 0) }; };
    const p = round(1), q = round(-1), way = (p.len <= q.len ? p : q).l; if (!way.length) break; for (const v of way) out.push([v.x, v.y, z]); from = out[out.length - 1];
  }
  return out.map(p => ({ p }));
}

/** Przejście przez pełny blat dodaje tyle do liczby kolizji. */
const SLAB = 1000;
/** Kara za kolizje: zwykłe do pewnej granicy, przejście przez blat zawsze droższe od nich. */
const fine = (n: number, each: number) => Math.min(16, each * (n % SLAB)) + 40 * Math.floor(n / SLAB);
/** W ilu miejscach linii, próbkowanej co `step` mm, kabel wchodzi w blat, sprzęt, podłogę albo ścianę. */
export function clash(w: Space, l: P3[], r: number, own: ReadonlySet<string>, step: number, /** powyżej tylu dalej nie liczymy */ most = Infinity): number {
  const h = w.pr.desk.thickness / 2; let n = 0;
  for (let i = 1; i < l.length && n <= most; i++) {
    const a = l[i - 1], b = l[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], m = Math.max(1, Math.ceil(Math.sqrt(x * x + y * y + z * z) / step)); if ((a[2] > h) !== (b[2] > h)) { const f = (h - a[2]) / z; if (w.bad([a[0] + x * f, a[1] + y * f, h], r, w.every)) n += SLAB; }
    for (let k = 1; k <= m && n <= most; k++) { const f = k / m; if (w.bad([a[0] + x * f, a[1] + y * f, a[2] + z * f], r, own)) n++; }
  }
  return n;
}
/** Własny sprzęt kabla, który trzeba pominąć: tylko ten, w którego bryle leży już koniec wtyczki. */
export const inside = (w: Space, tips: P3[], ids: string[], r: number) => { const all = w.blocks.map(b => b.id); return new Set(ids.filter(id => { const rest = new Set(all.filter(q => q !== id)), none = new Set(all); return tips.some(p => w.bad(p, r, rest) && !w.bad(p, r, none)); })); };
/** Od tylu promieni kabel uznajemy za ułożony dość łagodnie i nie szukamy innej drogi. */
const EASY = 0.9;
/**
 * Jeden wolny odcinek: z końca a w jego osi, przez podane punkty, do końca b także w jego osi. Łuki są styczne i mają promień R, a gdy brakuje miejsca, największy możliwy.
 * Punkt, przez który kabel musiałby się cofnąć albo załamać, znika lub się przesuwa, o ile nowa droga nie wchodzi w blat ani w sprzęt.
 */
export function leg(w: Space, a: Tie, mid: Knot[], b: Tie, want: number, r: number, own: ReadonlySet<string>): P3[] {
  const make = (m: Knot[], i: number, j: number) => prune([{ p: a.p }, { p: add(a.p, a.u, i) }, ...m, { p: add(b.p, b.u, j) }, { p: b.p }]);
  const hits = (l: P3[], step: number) => clash(w, l, r, own, step);
  interface Try { k: Knot[]; s: number; least: number }
  const rate = (k: Knot[], over: number): Try | null => { const { least, turn } = measure(k, want), s = 2 * least / want - 0.1 * turn; return s <= over ? null : { k, least, s: s - fine(clash(w, k.map(q => q.p), r, own, w.quick ? 40 : 14, (s - over) / 0.2 > 16 ? Infinity : (s - over) / 0.2), 0.2) }; };
  /** Długości prostych odcinków przy końcu t: im bliżej następny punkt, tym krótsze. Punkt leżący w osi końca wyznacza własną. */
  const leads = (t: Tie, next: P3, axis: P3[], all: boolean) => { const far = span(t.p, next), l = (all && !w.quick ? [1.15, 0.7, 0.4, 0.2] : [1.15, 0.4]).map(f => Math.max(2, Math.min(f * want, far * 0.9))); for (const q of axis) { const k = dot([q[0] - t.p[0], q[1] - t.p[1], q[2] - t.p[2]], t.u); if (k > 4 && k < 3 * want) l.push(k); } return [...new Set(l)]; };
  const best = (m: Knot[], over: Try | null, gone: P3[] = []): Try | null => {
    let top = over; const A = leads(a, m[0]?.p ?? b.p, m[0] ? [m[0].p, ...gone] : gone, !over), B = leads(b, m[m.length - 1]?.p ?? a.p, m.length ? [m[m.length - 1].p, ...gone] : gone, !over);
    for (const i of A) for (const j of B) { if (w.quick && top && top.least > EASY * want) return top; const q = rate(make(m, i, j), (top?.s ?? -Infinity) + (over ? 0.02 : 0)); if (q && q.s > (top?.s ?? -Infinity) + (top === over && over ? 0.02 : 0)) top = q; } return top;
  };
  let m = mid, cur = best(m, null)!;
  for (let n = 0; n < (w.quick ? 1 : 4) && cur.least < (w.quick ? 0.35 : EASY) * want; n++) {
    let next = cur, by = m; const go = (l: Knot[], gone: P3[] = []) => { const q = best(l, next, gone)!; if (q !== next) { next = q; by = l; } };
    m.forEach((q, i) => { if (q.keep) return; go(m.filter((_, j) => j !== i), [q.p]); const o = m[i + 1]; if (o && !o.keep) go([...m.slice(0, i), { ...q, p: [0, 1, 2].map(k => (q.p[k] + o.p[k]) / 2) as P3 }, ...m.slice(i + 2)], [q.p, o.p]); });
    // nawrót bez miejsca na łuk: kabel zatacza go bokiem albo dołem
    if (cur.least < EASY / 2 * want) for (const [t, first] of [[a, true], [b, false]] as const) { const h = Math.hypot(t.u[0], t.u[1]), s: P3 = h > 0.5 ? [-t.u[1] / h, t.u[0] / h, 0] : [1, 0, 0]; for (const v of [s, [-s[0], -s[1], 0], [0, 0, -1]] as P3[]) { const q: Knot = { p: add(add(t.p, t.u, want), v, 2 * want) }; go(first ? [q, ...m] : [...m, q]); } }
    if (next === cur) break; cur = next; m = by;
  }
  const first = filleted(cur.k, want);
  if (!w.quick && (cur.least < 0.97 * want || clash(w, first, r, own, 5))) return filleted(tune(w, a, mid, m, b, want, r, own), want);
  let out: P3[] = [], least = Infinity;
  for (const f of [1, 0.65, 0.4]) for (const wide of cur.k.some(q => q.way) ? [true, false] : [false]) { if (!least) break; const l = filleted(wide ? widen(cur.k, want * f) : cur.k, want * f), n = hits(l, w.quick ? 25 : 10); if (n < least) { least = n; out = l; } }
  return out;
}

/** Kroki, o które odsuwamy punkty drogi [promienie], i cena każdego promienia długości ponad policzoną trasę; skrót kosztuje trzy razy więcej, bo zwykle omija to, co trasa obchodzi. */
const MOVES = [0.9, 0.45, 0.2, 0.08], LONG = 0.12, /** najdalej tyle od ramienia odchodzi przypięty do niego kabel [mm] */ SLIP = 30, AXES: P3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Szuka łagodniejszej drogi, odsuwając po kolei punkty i zmieniając proste odcinki przy końcach. Punkt leżący na blacie albo podłodze zostaje na swojej wysokości. */
function tune(w: Space, a: Tie, way: Knot[], mid: Knot[], b: Tie, want: number, r: number, own: ReadonlySet<string>): Knot[] {
  interface Way { m: Knot[]; i: number; j: number; s: number }
  const plan = [a.p, add(a.p, a.u, want / 2), ...way.map(q => q.p), add(b.p, b.u, want / 2), b.p].reduce((q, p, i, l) => (i ? q + span(l[i - 1], p) : 0), 0);
  const t = w.pr.desk.thickness, lies = (p: P3) => Math.abs(p[2] - t - r) < 1 || Math.abs(p[2] - w.floor - r) < 1, make = (m: Knot[], i: number, j: number) => prune([{ p: a.p }, { p: add(a.p, a.u, i) }, ...m, { p: add(b.p, b.u, j) }, { p: b.p }]);
  const rate = (m: Knot[], i: number, j: number, over: number): Way | null => { const k = make(m, i, j), { least, turn } = measure(k, want); let len = 0; for (let q = 1; q < k.length; q++) len += span(k[q - 1].p, k[q].p); let s = 2 * least / want - 0.1 * turn - LONG * (Math.max(0, len - plan) + 3 * Math.max(0, plan * 0.9 - len)) / want; if (s > over) s -= fine(clash(w, filleted(k, want), r, own, 6, (s - over) / 0.4 > 16 ? Infinity : (s - over) / 0.4), 0.4); return s > over ? { m, i, j, s } : null; };
  const down = (q: Way): Way => {
    for (const f of MOVES) for (let n = 0, any = true; any && n < 6; n++) {
      any = false; const go = (m: Knot[], i: number, j: number) => { const v = i > 1 && j > 1 ? rate(m, i, j, q.s + 1e-3) : null; if (v) { q = v; any = true; } }, d = f * want;
      for (const x of [d, -d]) { go(q.m, q.i + x, q.j); go(q.m, q.i, q.j + x); }
      for (let k = 0; k < q.m.length; k++) for (const u of AXES) if ((!u[2] || !lies(q.m[k].p)) && (!q.m[k].keep || span(add(q.m[k].p, u, d), q.m[k].keep!) < SLIP)) go(q.m.map((o, h) => (h === k ? { ...o, p: add(o.p, u, d) } : o)), q.i, q.j);
    }
    return q;
  };
  const A = add(a.p, a.u, want), B = add(b.p, b.u, want), fast = mid.filter(q => q.keep), some: Knot[][] = [mid, ...(way === mid ? [] : [way]), fast, ...(fast.length ? [] : [[{ p: [0, 1, 2].map(k => (A[k] + B[k]) / 2) as P3 }]])]; let top: Way | null = null;
  for (const m of some) { if (top && top.s > 1.5 && m !== mid) break; const lead = Math.max(3, Math.min(want, span(a.p, m[0]?.p ?? b.p) / 2)), q: Way = down(rate(m, lead, Math.max(3, Math.min(want, span(b.p, m[m.length - 1]?.p ?? a.p) / 2)), -Infinity)!); if (!top || q.s > top.s) top = q; }
  return make(top!.m, top!.i, top!.j);
}

const soft = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** Dodaje do wysokości punktów potrzebne przesunięcie z łagodnym dojściem i powrotem. Końce linii się nie ruszają. */
export function shift(l: P3[], s: number[], need: Float64Array, ramp: number) {
  const n = l.length, v = new Float64Array(n), all = s[n - 1], put = (k: number, i: number) => { const d = Math.abs(s[i] - s[k]); if (d >= ramp + 6) return false; const x = need[k] * soft(1 - Math.max(0, d - 6) / ramp); if (Math.abs(x) > Math.abs(v[i])) v[i] = x; return true; };
  for (let k = 0; k < n; k++) if (need[k]) { for (let i = k; i < n && put(k, i); i++); for (let i = k - 1; i >= 0 && put(k, i); i--); }
  for (let k = 0; k < n; k++) if (v[k]) l[k] = [l[k][0], l[k][1], l[k][2] + v[k] * soft(Math.min(s[k], all - s[k]) / 28)];
}
/** Zwis niepodpartych odcinków: tylko w dół, zerowy na końcach, tym większy, im dłuższy odcinek. Na blacie i podłodze kabel leży. */
export function sag(w: Space, l: P3[], r: number, own: ReadonlySet<string>) {
  const t = w.pr.desk.thickness, s = runs(l), air = l.map((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = span(a, b) || 1; return ((p[2] < 0 && p[2] > w.floor + 80) || p[2] > t + 40) && Math.abs(a[2] - b[2]) < 0.6 * d; });
  for (let i = 0; i < l.length; i++) { if (!air[i]) continue; let j = i; while (j + 1 < l.length && air[j + 1]) j++; const L = s[j] - s[i]; if (L > 70) {
    // kabel nie zwisa w sprzęt pod nim: wtedy leży wyżej
    const low = (k: number, h: number): P3 => { const u = (s[k] - s[i]) / L; return [l[k][0], l[k][1], l[k][2] - h * 16 * u * u * (1 - u) ** 2]; }; let h = Math.min(60, L * 0.065); for (let n = 0; n < 4; n++) { let bad = false; for (let k = i; k <= j && !bad; k++) bad = w.bad(low(k, h), r, own) && !w.bad(l[k], r, own); if (!bad) break; h /= 2.5; }
    for (let k = i; k <= j; k++) l[k] = low(k, h);
  } i = j; }
}
/** Kabel pod cudzym kanałem, uchwytem i belką, a nie przez nie. `under` podaje, jak nisko sięga to, co wisi w tym miejscu; `mouth`: czy linia kończy się wylotem kanału. */
export function duck(w: Space, l: P3[], r: number, own: ReadonlySet<string>, under: (x: number, y: number) => { id: number; low: number } | null, mouth: number) {
  const s = runs(l), need = new Float64Array(l.length), all = s[s.length - 1]; let any = false;
  l.forEach((p, k) => {
    if (p[2] >= 0 || p[2] < -130) return; let low = 0;
    for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const c = under(p[0] + a, p[1] + b); if (c && !(c.id === mouth && all - s[k] < 15)) low = Math.max(low, c.low); }
    for (const b of w.blocks) if (b.low && b.z0 > -110 && !own.has(b.id) && p[0] > b.x0 - r && p[0] < b.x1 + r && p[1] > b.y0 - r && p[1] < b.y1 + r && deep(b.p, p[0], p[1], -r)) low = Math.max(low, -b.z0);
    const v = low ? low + r + 1 + p[2] : 0; if (v > 0) { need[k] = -v; any = true; }
  });
  if (any) shift(l, s, need, 45);
}
/** Ostatnie zabezpieczenie: punkt, który po wszystkich poprawkach leży w blacie, w ścianie albo pod podłogą, wraca na powierzchnię. */
export function guard(w: Space, l: P3[], r: number) {
  const none = w.every;
  for (let n = 0; n < 2; n++) for (let k = 1; k + 1 < l.length; k++) { const q = w.out(l[k], r, none); if (q) l[k] = q; }
}

/** Linia kabla poza kanałem. skip: kawałek, którego nie wolno ruszyć (plecionka, szpula, zwój). */
export interface Free { id: string; r: number; l: P3[]; skip: [number, number] }
/** Kable, które mimo pasów się przecinają, przechodzą jeden nad drugim na blacie i podłodze, a jeden pod drugim pod blatem. */
export function cross(w: Space, all: Free[]) {
  const t = w.pr.desk.thickness, C = 2 * Math.max(1, ...all.map(q => q.r)) + 12, cells = new Map<number, number[]>(), at = (p: P3, a = 0, b = 0, c = 0) => ((Math.floor(p[0] / C) + a + 256) * 1024 + Math.floor(p[1] / C) + b + 256) * 1024 + Math.floor(p[2] / C) + c + 512;
  const fixed = (q: Free) => Number(q.skip[1] > q.skip[0]), order = all.map((_, i) => i).sort((a, b) => fixed(all[b]) - fixed(all[a]) || all[b].r - all[a].r || a - b);
  for (const i of order) {
    const q = all[i], s = runs(q.l), need = new Float64Array(q.l.length); let any = false;
    q.l.forEach((p, k) => {
      if (!k || k === q.l.length - 1 || (k >= q.skip[0] && k < q.skip[1])) return; const g = unit(q.l[k - 1], q.l[k + 1]); if (Math.abs(g[2]) > 0.7) return; const up = p[2] > t || p[2] < w.floor + 60;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const e = cells.get(at(p, a, b, c)); if (e) for (let m = 0; m < e.length; m += 2) {
        const o = all[e[m]]; if (o.id === q.id) continue; const x = o.l[e[m + 1]], y = o.l[e[m + 1] + 1], dx = y[0] - x[0], dy = y[1] - x[1], f = Math.min(1, Math.max(0, ((p[0] - x[0]) * dx + (p[1] - x[1]) * dy) / (dx * dx + dy * dy || 1))), h = Math.hypot(x[0] + dx * f - p[0], x[1] + dy * f - p[1]), R = q.r + o.r, z = x[2] + (y[2] - x[2]) * f; if (h >= R || Math.abs(z - p[2]) >= R || Math.abs(y[2] - x[2]) > 0.7 * span(x, y)) continue;
        const v = z - p[2] + (up ? 1 : -1) * Math.sqrt(R * R - h * h); if (Math.abs(v) > Math.abs(need[k])) { need[k] = v; any = true; }
      } }
    });
    if (any) shift(q.l, s, need, 40);
    for (let k = 0; k + 1 < q.l.length; k++) { const c = at(q.l[k]), e = cells.get(c); if (e) e.push(i, k); else cells.set(c, [i, k]); }
  }
}

/** Kawałek linii przed zwojem i za nim oraz sam zwój, który nie zmieścił się pod blatem: przy tym końcu kabla, na podłodze, za krawędzią, na blacie, a gdy nie ma ich na drodze, zawieszony pod nim. `l` biegnie od wtyczki. Zwraca zakres pętli. */
export function wrap(w: Space, l: P3[], o: Coil, r: number, own: ReadonlySet<string>, /** długość całego kabla, na którą mają wystarczyć pętle */ want = 0): [number, number] {
  const { thickness: t, depth: D, wallGap: gap } = w.pr.desk, s = runs(l), all = s[s.length - 1], d = 2 * r, g = l.map((_, i) => unit(l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)])), ok = (i: number) => s[i] > 20 && all - s[i] > 20;
  const find = (f: (p: P3, u: P3) => boolean) => l.findIndex((p, i) => ok(i) && f(p, g[i])), flat = (u: P3) => Math.abs(u[2]) < 0.2;
  const lies = find((p, u) => p[2] < w.floor + r + 3 && flat(u)), rear = find((p, u) => p[1] > D + r && p[2] < t && u[2] ** 2 > 0.5), desk = find((p, u) => p[2] > t && p[2] < t + r + 3 && flat(u)), i = lies >= 0 ? lies : rear >= 0 ? rear : desk >= 0 ? desk : l.length >> 1, P = l[i], T = g[i];
  if (l.length < 3) return [0, 0]; const turn = 2 * Math.PI, R = Math.min(o.r * 1.5, Math.max(o.r * 0.8, want ? (want - all) / o.loops / turn : o.r)), h = Math.hypot(T[0], T[1]) || 1, side: P3 = [-T[1] / h, T[0] / h, 0], down = i === rear || (lies < 0 && desk < 0);
  const bad = (n: P3) => { let q = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * turn; if (w.bad([0, 1, 2].map(m => P[m] + R * (n[m] * (1 - Math.cos(a)) + T[m] * Math.sin(a))) as P3, r, own)) q++; } return q; };
  // pętle leżą na podłodze albo na blacie, a za krawędzią i pod blatem wiszą pionowo
  const mark = T, some: P3[] = !down ? [side, [-side[0], -side[1], 0]] : rear >= 0 ? [[1, 0, 0], [-1, 0, 0]] : [[0, 0, -1]], n = some.map(v => unit([0, 0, 0], add(v, T, -dot(v, T)))).reduce((a, b) => (bad(b) < bad(a) ? b : a)), axis: P3 = !down ? [0, 0, 1] : rear >= 0 ? [0, 1, 0] : side;
  const rows = down && rear >= 0 ? Math.max(1, Math.min(3, Math.floor((D + gap - r - P[1]) / d) + 1)) : Math.ceil(Math.sqrt(o.loops)), cell = (k: number): [number, number] => [Math.floor(k / rows), k % rows], N = o.loops * 24, loop: P3[] = [];
  for (let j = 1; j <= N; j++) { const a = j / N * o.loops, k = Math.min(o.loops - 1, Math.floor(a)), [c0, r0] = cell(k), [c1, r1] = cell(Math.min(o.loops - 1, k + 1)), f = Math.min(1, Math.max(0, (a - k - 0.8) / 0.2)), q = R + (c0 + (c1 - c0) * f) * d, y = (r0 + (r1 - r0) * f) * d; loop.push([0, 1, 2].map(m => P[m] + n[m] * (R - q * Math.cos(a * turn)) + mark[m] * q * Math.sin(a * turn) + axis[m] * y) as P3); }
  // za ostatnią pętlą kabel łagodnie wraca na swoją drogę
  const last = loop[loop.length - 1], v = [0, 1, 2].map(m => last[m] - P[m]), tail = Math.min(100, all - s[i]); for (let k = i + 1; k < l.length; k++) { const f = 1 - soft((s[k] - s[i]) / tail); if (f <= 0) break; l[k] = l[k].map((x, m) => x + v[m] * f) as P3; }
  l.splice(i + 1, 0, ...loop); return [i, i + 1 + loop.length];
}
