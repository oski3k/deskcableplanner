import type { SystemPack } from '../systems/types';
import { cellMid, OK, type Grid } from './grid';
import type { Cable, Device, HolderPlan, Issue, PlacedDevice, Port, Project, Rect, Side, Solution } from './types';
import { cosSin, outline, polyHit, quarter, rectPoly, rotOf, toDesk, type Pt } from './shape';
import { DX, DY, fits, grow, overlap, rng, SIDES, T } from './util';

/** Obrót o wielokrotność 90°, liczony bez zaokrągleń. */
type Rot = number;
const rotPt = (x: number, y: number, w: number, d: number, r: Rot): [number, number] => r === 0 ? [x, y] : r === 90 ? [d - y, x] : r === 180 ? [w - x, d - y] : [y, w - x];
const rotRect = (q: Rect, w: number, d: number, r: Rot): Rect => {
  const a = rotPt(q.x, q.y, w, d, r), b = rotPt(q.x + q.w, q.y + q.d, w, d, r);
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), d: Math.abs(a[1] - b[1]) };
};
export const rotSide = (s: Side, r: Rot): Side => s === 'bottom' ? s : SIDES[(SIDES.indexOf(s) + quarter(r) / 90) & 3];
/** Rozmiar prostokąta opisanego na urządzeniu po obrocie o dowolny kąt. */
export const footprint = (dv: Pick<Device, 'w' | 'd' | 'rot' | 'zone' | 'mount'>, r = rotOf(dv)) => { if (r % 90) { const [c, s] = cosSin(r).map(Math.abs); return { w: dv.w * c + dv.d * s, d: dv.w * s + dv.d * c }; } return r % 180 ? { w: dv.d, d: dv.w } : { w: dv.w, d: dv.d }; };

function localPort(dv: Device, p: Port): [number, number] {
  const o = p.offset;
  switch (p.side) {
    case 'front': return [o, 0]; case 'back': return [o, dv.d]; case 'left': return [0, o]; case 'right': return [dv.w, o]; case 'bottom': return [o, dv.d / 2];
  }
}
/** Miejsce urządzenia teraz: z projektu albo, gdy wybiera je aplikacja, z ostatniego układu. */
export const placedNow = (d: Device, sol: Solution | null): PlacedDevice | null => {
  if (d.zone === 'under' && !d.pinned) return sol?.devices.find(q => q.id === d.id) ?? null;
  const q = footprint(d), rect = { x: d.x, y: d.y, ...q }; return { id: d.id, rect, rot: rotOf(d), outer: rect, holder: null };
};
/** Obrys urządzenia (z uchwytem, jeśli go ma) po obrocie, z marginesem m. */
export const bodyPoly = (d: Device, p: PlacedDevice, m = 0): Pt[] => (p.rot % 90 ? outline(d, p.rect, p.rot, m) : rectPoly(grow(p.outer, m)));
export interface PortAt { x: number; y: number; /** najbliższa strona blatu; null: w dół */ dir: number | null; /** dokładny kierunek wyjścia wtyczki; null: w dół */ u: Pt | null; z: number }
/** Położenie portu i kierunek, w którym wychodzi wtyczka. */
export function portWorld(dv: Device, port: Port, rect: Rect, rot: Rot): PortAt {
  const [lx, ly] = localPort(dv, port), s = rotSide(port.side, rot), [x, y] = rot % 90 ? toDesk(dv, { ...rect, x: 0, y: 0 }, rot, lx, ly) : rotPt(lx, ly, dv.w, dv.d, rot);
  const z = dv.zone === 'under' ? -(6 + (s === 'bottom' ? dv.h : dv.h / 2)) : dv.h / 2;
  return { x: rect.x + x, y: rect.y + y, dir: s === 'bottom' ? null : SIDES.indexOf(s), u: s === 'bottom' ? null : cosSin(SIDES.indexOf(port.side) * 90 + rot), z };
}
export const usedPorts = (pr: Project, id: string) => {
  const s = new Map<string, Cable[]>();
  for (const c of pr.cables) for (const e of [c.from, c.to]) if (e.device === id) s.set(e.port, [...(s.get(e.port) ?? []), c]);
  return s;
};

/** Dobiera uchwyt w układzie urządzenia (bez obrotu). Zwraca obrys zewnętrzny i części. */
export function planHolder(dv: Device, pr: Project, pack: SystemPack): { plan: HolderPlan; outer: { w: number; d: number }; inset: [number, number] } | null {
  const h = pack.holder, P = pack.pitch, used = usedPorts(pr, dv.id);
  const sides = new Set(dv.ports.filter(p => used.has(p.id)).map(p => p.side));
  const holes = (len: number) => { const n = Math.floor((len - h.holeInset) / P) + 1; return Array.from({ length: Math.max(0, n) }, (_, i) => len / 2 + (i - (n - 1) / 2) * P); };
  const ih = dv.h + 0.5;
  const build = (axisY: boolean, closed: 0 | 1, ids: number, pair: boolean) => {
    const cross = axisY ? dv.w : dv.d, len = axisY ? dv.d : dv.w, iw = cross + 1, W = iw + 2 * h.wall, L = ids + h.base;
    const walls: Side[] = axisY ? ['left', 'right'] : ['front', 'back'], ends: Side[] = axisY ? ['front', 'back'] : ['left', 'right'];
    const spec = { iw, id: ids, ih, openLeft: sides.has(walls[0]), openRight: sides.has(walls[1]), openEnd: pair ? ends.some(e => sides.has(e)) : sides.has(ends[closed]) };
    if (!fits(h.size(spec), pr.printer)) return null;
    const across = holes(W), along = holes(L);
    if (!across.length || !along.length) return null;
    const total = pair ? len + h.slack + 2 * h.base : L;
    const mk = (at: number, c: 0 | 1) => ({
      rect: axisY ? { x: 0, y: at, w: W, d: L } : { x: at, y: 0, w: L, d: W }, closed: ends[c],
      holes: across.flatMap(a => along.map(b => (axisY ? [a, at + b] : [at + b, a]) as [number, number])),
    });
    const parts = pair ? [mk(0, 0), mk(total - L, 1)] : [mk(0, closed)];
    const side = h.wall + 0.5, end = pair ? h.base + h.slack / 2 : closed === 0 ? h.base : 0;
    return { plan: { pair, spec, parts }, outer: axisY ? { w: W, d: total } : { w: total, d: W }, inset: (axisY ? [side, end] : [end, side]) as [number, number] };
  };
  const single: { axisY: boolean; c: 0 | 1; bad: number }[] = [];
  for (const axisY of [true, false]) for (const c of [0, 1] as const) {
    const ends: Side[] = axisY ? ['front', 'back'] : ['left', 'right'];
    if ((axisY ? dv.d : dv.w) <= h.maxSingleDepth) single.push({ axisY, c, bad: (sides.has(ends[c]) ? 10 : 0) + (axisY ? 0 : 1) });
  }
  for (const s of single.sort((a, b) => a.bad - b.bad)) { const r = build(s.axisY, s.c, s.axisY ? dv.d : dv.w, false); if (r) return r; }
  for (const axisY of dv.d >= dv.w ? [true, false] : [false, true]) {
    const len = axisY ? dv.d : dv.w;
    // rozstaw otworów obu połówek musi być wielokrotnością siatki
    const rem = (((len + h.slack + h.base) % P) + P) % P;
    for (let id = rem; id * 2 <= len; id += P) if (id >= h.minGrip) { const r = build(axisY, 0, id, true); if (r) return r; break; }
  }
  return null;
}

export interface Placement { placed: Map<string, PlacedDevice>; issues: Issue[]; used: Uint8Array; plug: Uint8Array }

const markCells = (g: Grid, r: Rect, f: (k: number) => void, tol = 0.5) => {
  for (let j = Math.max(0, Math.floor((r.y - g.oy + tol) / g.p)); j < Math.min(g.ny, Math.ceil((r.y + r.d - g.oy - tol) / g.p)); j++)
    for (let i = Math.max(0, Math.floor((r.x - g.ox + tol) / g.p)); i < Math.min(g.nx, Math.ceil((r.x + r.w - g.ox - tol) / g.p)); i++) f(j * g.nx + i);
};
/** Pola, na które wchodzi obrócony wielokąt. */
const markPoly = (g: Grid, p: readonly Pt[], f: (k: number) => void, tol = 0.5) => {
  const X = p.map(q => q[0]), Y = p.map(q => q[1]), x = Math.min(...X), y = Math.min(...Y);
  markCells(g, { x, y, w: Math.max(...X) - x, d: Math.max(...Y) - y }, k => { if (polyHit(rectPoly({ x: g.ox + (k % g.nx) * g.p, y: g.oy + ((k / g.nx) | 0) * g.p, w: g.p, d: g.p }), p, tol)) f(k); }, tol);
};
/** Miejsce na wtyczkę wychodzącą pod dowolnym kątem. */
const plugPoly = (w: PortAt, l: number, wide: number): Pt[] => { const [a, b] = w.u!, L = l + 5, h = wide / 2; return [[w.x + b * h, w.y - a * h], [w.x + a * L + b * h, w.y + b * L - a * h], [w.x + a * L - b * h, w.y + b * L + a * h], [w.x - b * h, w.y + a * h]]; };
export function plugRect(pw: { x: number; y: number; dir: number | null }, l: number, w: number): Rect | null {
  if (pw.dir === null) return null;
  const L = l + 5;
  return { x: DX[pw.dir] ? (DX[pw.dir] > 0 ? pw.x : pw.x - L) : pw.x - w / 2, y: DY[pw.dir] ? (DY[pw.dir] > 0 ? pw.y : pw.y - L) : pw.y - w / 2, w: DX[pw.dir] ? L : w, d: DY[pw.dir] ? L : w };
}
const plugOf = (c: Cable, id: string) => c.from.device === id ? c.plugA : c.plugB;

export function placeDevices(pr: Project, g: Grid, pack: SystemPack, seed: number): Placement {
  const issues: Issue[] = [], placed = new Map<string, PlacedDevice>();
  const used = new Uint8Array(g.nx * g.ny), plug = new Uint8Array(g.nx * g.ny), rand = rng(seed * 7919 + 17);
  const byId = new Map(pr.devices.map(d => [d.id, d]));
  const under = pr.devices.filter(d => d.zone === 'under');
  for (const d of pr.devices) if (d.zone !== 'under') { const f = footprint(d); const r = { x: d.x, y: d.y, w: f.w, d: f.d }; placed.set(d.id, { id: d.id, rect: r, rot: rotOf(d), outer: r, holder: null }); }

  const commit = (d: Device, p: PlacedDevice) => {
    placed.set(d.id, p);
    const tilt = p.rot % 90 !== 0;
    if (tilt) markPoly(g, bodyPoly(d, p), k => { used[k] = 1; }); else markCells(g, p.outer, k => { used[k] = 1; });
    if (d.airGap > 0) { if (tilt) markPoly(g, bodyPoly(d, p, d.airGap), k => { plug[k] = 1; }); else markCells(g, grow(p.outer, d.airGap), k => { plug[k] = 1; }); }
    for (const [pid, cs] of usedPorts(pr, d.id)) {
      const port = d.ports.find(q => q.id === pid); if (!port) continue;
      const w = portWorld(d, port, p.rect, p.rot);
      for (const c of cs) { const q = plugOf(c, d.id); if (tilt) { if (w.u) markPoly(g, plugPoly(w, q.l, q.w), k => { plug[k] = 1; }, 2); continue; } const r = plugRect(w, q.l, q.w); if (r) markCells(g, r, k => { plug[k] = 1; }, 2); }
    }
  };
  const plans = new Map<string, ReturnType<typeof planHolder>>();
  const planOf = (d: Device) => { if (!plans.has(d.id)) plans.set(d.id, d.mount === 'holder' ? planHolder(d, pr, pack) : null); return plans.get(d.id)!; };

  /** Ustawienie z obrysem w (x, y) dociągnięte tak, by otwory uchwytu trafiły w środki pól. */
  const at = (d: Device, rot: Rot, x: number, y: number): PlacedDevice => {
    const pl = planOf(d), f = footprint(d, rot);
    if (!pl) { const r = { x, y, w: f.w, d: f.d }; return { id: d.id, rect: r, rot, outer: r, holder: null }; }
    const O = pl.outer, o = rot % 180 ? { w: O.d, d: O.w } : O;
    const parts = pl.plan.parts.map(q => ({ rect: rotRect(q.rect, O.w, O.d, rot), closed: rotSide(q.closed, rot), holes: q.holes.map(h => rotPt(h[0], h[1], O.w, O.d, rot)) }));
    const dev = rotRect({ x: pl.inset[0], y: pl.inset[1], w: d.w, d: d.d }, O.w, O.d, rot);
    const h0 = parts[0].holes[0];
    const snap = (v: number, h: number, o0: number) => Math.round((v + h - o0) / g.p - 0.5) * g.p + g.p / 2 + o0 - h;
    const X = snap(x - dev.x, h0[0], g.ox), Y = snap(y - dev.y, h0[1], g.oy);
    const mv = (r: Rect): Rect => ({ x: r.x + X, y: r.y + Y, w: r.w, d: r.d });
    return { id: d.id, rect: mv(dev), rot, outer: { x: X, y: Y, w: o.w, d: o.d }, holder: { pair: pl.plan.pair, spec: pl.plan.spec, parts: parts.map(q => ({ rect: mv(q.rect), closed: q.closed, holes: q.holes.map(h => [h[0] + X, h[1] + Y] as [number, number]) })) } };
  };
  const problem = (d: Device, p: PlacedDevice): 'grid' | 'device' | null => {
    if (p.outer.x < g.ox - 0.5 || p.outer.y < g.oy - 0.5 || p.outer.x + p.outer.w > g.ox + g.nx * g.p + 0.5 || p.outer.y + p.outer.d > g.oy + g.ny * g.p + 0.5) return 'grid';
    let bad: 'grid' | 'device' | null = null;
    const see = (k: number) => { if (g.s[k] !== OK) bad ??= 'grid'; else if (used[k] || plug[k]) bad ??= 'device'; };
    if (p.rot % 90) markPoly(g, bodyPoly(d, p), see); else markCells(g, p.outer, see);
    if (bad) return bad;
    for (const q of placed.values()) { const o = byId.get(q.id)!; if (o.zone !== 'under') continue; const gap = Math.max(d.airGap, o.airGap); if (p.rot % 90 || q.rot % 90 ? polyHit(bodyPoly(d, p, gap), bodyPoly(o, q)) : overlap(grow(p.outer, gap), q.outer, 0.01)) return 'device'; }
    return null;
  };
  const anchor = (c: Cable, self: string): [number, number] | null => {
    const e = c.from.device === self ? c.to : c.from, o = byId.get(e.device); if (!o) return null;
    const p = placed.get(o.id); if (!p) return null;
    const port = o.ports.find(q => q.id === e.port); if (!port) return null;
    const w = portWorld(o, port, p.rect, p.rot);
    if (o.zone === 'top') {
      let best: [number, number] = [w.x, pr.desk.depth], bd = Math.hypot(0, pr.desk.depth - w.y);
      for (const q of pr.desk.cutouts) { const m: [number, number] = [q.x + q.w / 2, q.y + q.d / 2], dd = Math.hypot(m[0] - w.x, m[1] - w.y); if (q.kind === 'grommet' && dd < bd + 200) { best = m; bd = dd; } }
      return best;
    }
    return [Math.min(pr.desk.width, Math.max(0, w.x)), Math.min(pr.desk.depth, Math.max(0, w.y))];
  };

  for (const d of under.filter(q => q.pinned)) {
    const p = at(d, rotOf(d), d.x, d.y), bad = problem(d, p);
    if (d.mount === 'holder' && !planOf(d)) issues.push(noHolder(d));
    if (bad) issues.push({ level: 'error', code: 'device-pinned', refs: [d.id], text: bad === 'grid' ? T(`„${d.name}” stoi na brakującej siatce albo poza nią.`, `“${d.name}” sits on missing grid cells or outside the grid.`) : T(`„${d.name}” nachodzi na inne urządzenie lub miejsce na jego wtyczkę.`, `“${d.name}” overlaps another device or its plug space.`), fix: T('Przesuń urządzenie albo odepnij je, a aplikacja znajdzie miejsce.', 'Move the device, or unpin it and let the app find a place.') });
    commit(d, p);
  }
  const auto = under.filter(q => !q.pinned).sort((a, b) => b.w * b.d - a.w * a.d || (a.id < b.id ? -1 : 1));
  for (const d of auto) {
    if (d.mount === 'holder' && !planOf(d)) issues.push(noHolder(d));
    const cs = pr.cables.filter(c => c.from.device === d.id || c.to.device === d.id);
    let best: PlacedDevice | null = null, bs = Infinity;
    for (const rot of [0, 90, 180, 270]) {
      const anchors = cs.map(c => ({ c, a: anchor(c, d.id), port: d.ports.find(p => p.id === (c.from.device === d.id ? c.from : c.to).port) }));
      const step = g.nx * g.ny > 3000 ? 2 : 1;
      for (let j = 0; j < g.ny; j += step) for (let i = 0; i < g.nx; i += step) {
        const [cx, cy] = cellMid(g, i, j), p = at(d, rot, cx, cy);
        if (problem(d, p)) continue;
        let s = seed ? rand() * (seed % 2 ? 90 : 220) : 0;
        for (const { c, a, port } of anchors) {
          if (!port) continue;
          const w = portWorld(d, port, p.rect, rot);
          if (a) s += Math.abs(a[0] - w.x) + Math.abs(a[1] - w.y);
          const q = plugOf(c, d.id), r = plugRect(w, q.l + g.p * 2, q.w);
          if (r) {
            if (r.x < g.ox || r.y < g.oy || r.x + r.w > g.ox + g.nx * g.p || r.y + r.d > g.oy + g.ny * g.p) s += 900;
            else markCells(g, r, k => { if (g.s[k] !== OK || used[k]) s += 150; }, 2);
          }
        }
        // korytarz na kanały wokół urządzenia
        markCells(g, grow(p.outer, g.p * 2), k => { if (used[k] || plug[k]) s += 9; else if (g.s[k] !== OK) s += 2; });
        // z dala od kolan
        s += Math.max(0, pr.desk.depth * 0.45 - (p.rect.y + p.rect.d / 2)) * 0.8;
        if (s < bs) { bs = s; best = p; }
      }
    }
    if (best) commit(d, best);
    else issues.push({ level: 'error', code: 'device-place', refs: [d.id], text: T(`Pod blatem nie ma wolnego miejsca na „${d.name}” (${d.w}×${d.d} mm z uchwytem i miejscem na wtyczki).`, `There is no free space under the desk for “${d.name}” (${d.w}×${d.d} mm plus holder and plug space).`), fix: T('Przywróć część siatki, zmniejsz margines przeszkód albo postaw urządzenie na podłodze.', 'Restore some grid, reduce obstacle margins, or put the device on the floor.') });
  }
  return { placed, issues, used, plug };
}
const noHolder = (d: Device): Issue => ({ level: 'error', code: 'holder-size', refs: [d.id], text: T(`Uchwyt na „${d.name}” nie zmieści się na wybranej drukarce.`, `The holder for “${d.name}” does not fit the selected printer.`), fix: T('Wybierz „mocuję po swojemu” w ustawieniach urządzenia albo większą drukarkę.', 'Choose “my own mounting” in the device settings or a larger printer.') });
