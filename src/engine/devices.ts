import type { SystemPack } from '../systems/types';
import { fallAt, wayAround } from './around';
import { cellMid, clamps, OK, type Grid } from './grid';
import { floorZ, wallPort } from './heights';
import { assign, openOutlets, wired } from './outlets';
import type { Area, BundleInst, Cable, Device, DropInst, HolderPlan, Issue, P3, PlacedDevice, Port, Project, Rect, Side, Solution } from './types';
import { cosSin, isUpright, monitorParts, outline, polyHit, quarter, rectPoly, rotOf, segPoly, toDesk, uprightPort, type Pt } from './shape';
import { DX, DY, fits, grow, overlap, polyLen, rng, segHits, SIDES } from './util';
import { both, quo } from '../i18n/both';

/** Rotation by a multiple of 90°, computed without rounding. */
type Rot = number;
const rotPt = (x: number, y: number, w: number, d: number, r: Rot): [number, number] => r === 0 ? [x, y] : r === 90 ? [d - y, x] : r === 180 ? [w - x, d - y] : [y, w - x];
const rotRect = (q: Rect, w: number, d: number, r: Rot): Rect => {
  const a = rotPt(q.x, q.y, w, d, r), b = rotPt(q.x + q.w, q.y + q.d, w, d, r);
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), d: Math.abs(a[1] - b[1]) };
};
export const rotSide = (s: Side, r: Rot): Side => s === 'bottom' ? s : SIDES[(SIDES.indexOf(s) + quarter(r) / 90) & 3];
/** Size of the bounding rectangle of a device rotated by any angle. */
export const footprint = (dv: Pick<Device, 'w' | 'd' | 'rot' | 'zone' | 'mount'>, r = rotOf(dv)) => { if (r % 90) { const [c, s] = cosSin(r).map(Math.abs); return { w: dv.w * c + dv.d * s, d: dv.w * s + dv.d * c }; } return r % 180 ? { w: dv.d, d: dv.w } : { w: dv.w, d: dv.d }; };

function localPort(dv: Device, p: Port): [number, number] {
  const o = p.offset; if (isUpright(dv)) { const [x, y] = uprightPort(dv, p); return [x, y]; }
  switch (p.side) {
    case 'front': return [o, 0]; case 'back': return [o, dv.d]; case 'left': return [0, o]; case 'right': return [dv.w, o]; case 'bottom': return [o, dv.d / 2];
  }
}
/** Where the device is now: from the project or, when the app chooses the place, from the last layout. */
export const placedNow = (d: Device, sol: Pick<Solution, 'devices'> | null): PlacedDevice | null => {
  if (d.zone === 'under' && !d.pinned) return sol?.devices.find(q => q.id === d.id) ?? null;
  const q = footprint(d), rect = { x: d.x, y: d.y, ...q }; return { id: d.id, rect, rot: rotOf(d), outer: rect, holder: null };
};
/** Outline of a device (with its holder, if it has one) after rotation, with margin m. */
export const bodyPoly = (d: Device, p: PlacedDevice, m = 0): Pt[] => (p.rot % 90 ? outline(d, p.rect, p.rot, m) : rectPoly(grow(p.outer, m)));
export interface PortAt { x: number; y: number; /** the nearest side of the desktop; null: down */ dir: number | null; /** the exact direction in which the plug sticks out; null: down */ u: Pt | null; z: number }
/** The position of a port and the direction in which the plug sticks out. */
export function portWorld(dv: Device, port: Port, rect: Rect, rot: Rot): PortAt {
  const [lx, ly] = localPort(dv, port), s = rotSide(port.side, rot), [x, y] = rot % 90 ? toDesk(dv, { ...rect, x: 0, y: 0 }, rot, lx, ly) : rotPt(lx, ly, dv.w, dv.d, rot);
  // The port height above the desktop is an assumption: a monitor has it in its back, small things on the desk just above their base.
  const z = dv.zone === 'under' ? -(6 + (s === 'bottom' ? dv.h : dv.h / 2)) : dv.zone === 'wall' ? wallPort(dv) : dv.zone !== 'top' ? dv.h / 2 : dv.lift + (isUpright(dv) ? uprightPort(dv, port)[2] : dv.template === 'monitor' ? dv.h * 0.44 : Math.min(dv.h / 2, 60));
  return { x: rect.x + x, y: rect.y + y, dir: s === 'bottom' ? null : SIDES.indexOf(s), u: s === 'bottom' ? null : cosSin(SIDES.indexOf(port.side) * 90 + rot), z };
}
export const usedPorts = (pr: Project, id: string) => {
  const s = new Map<string, Cable[]>();
  for (const c of pr.cables) for (const e of [c.from, c.to]) if (e.device === id) s.set(e.port, [...(s.get(e.port) ?? []), c]);
  return s;
};

/** Picks a holder in device coordinates (without rotation). Returns the outer outline and the parts. */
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
    // the hole spacing of the two halves must be a multiple of the grid
    const rem = (((len + h.slack + h.base) % P) + P) % P;
    for (let id = rem; id * 2 <= len; id += P) if (id >= h.minGrip) { const r = build(axisY, 0, id, true); if (r) return r; break; }
  }
  return null;
}

/** How far the outline is from the chosen area: from the edge, the corner or the middle of the desktop. */
export function areaGap(pr: Project, r: Rect, a: Area): number {
  const [h, v] = a.split('-'), W = pr.desk.width, D = pr.desk.depth, one = (k: string, lo: number, len: number, all: number) => (k === 'left' || k === 'front' ? Math.max(0, lo) : k === 'right' || k === 'back' ? Math.max(0, all - lo - len) : Math.abs(lo + len / 2 - all / 2));
  return one(h, r.x, r.w, W) + one(v, r.y, r.d, D);
}
/** Whether the centre of the outline lies in that one of the nine parts of the desktop. */
export function inArea(pr: Project, r: Rect, a: Area): boolean {
  const [h, v] = a.split('-'), third = (k: string, c: number, all: number) => (k === 'left' || k === 'front' ? c <= all / 3 : k === 'right' || k === 'back' ? c >= all * 2 / 3 : c > all / 3 && c < all * 2 / 3);
  return third(h, r.x + r.w / 2, pr.desk.width) && third(v, r.y + r.d / 2, pr.desk.depth);
}
export interface Placement { placed: Map<string, PlacedDevice>; issues: Issue[]; used: Uint8Array; plug: Uint8Array; /** shared drops to the floor and the wall */ drops?: DropInst[]; /** bundles and the reasons why some cable was left out of them */ bundles?: BundleInst[]; left?: Map<string, string>; /** strip sockets different from the project, see `wired` */ ports?: Record<string, string>; /** the cables stay in the sockets from the project */ stick: boolean }

const markCells = (g: Grid, r: Rect, f: (k: number) => void, tol = 0.5) => {
  for (let j = Math.max(0, Math.floor((r.y - g.oy + tol) / g.p)); j < Math.min(g.ny, Math.ceil((r.y + r.d - g.oy - tol) / g.p)); j++)
    for (let i = Math.max(0, Math.floor((r.x - g.ox + tol) / g.p)); i < Math.min(g.nx, Math.ceil((r.x + r.w - g.ox - tol) / g.p)); i++) f(j * g.nx + i);
};
/** Cells covered by a rotated polygon. */
const markPoly = (g: Grid, p: readonly Pt[], f: (k: number) => void, tol = 0.5) => {
  const X = p.map(q => q[0]), Y = p.map(q => q[1]), x = Math.min(...X), y = Math.min(...Y);
  markCells(g, { x, y, w: Math.max(...X) - x, d: Math.max(...Y) - y }, k => { if (polyHit(rectPoly({ x: g.ox + (k % g.nx) * g.p, y: g.oy + ((k / g.nx) | 0) * g.p, w: g.p, d: g.p }), p, tol)) f(k); }, tol);
};
/** Room for a plug sticking out at any angle. */
const plugPoly = (w: PortAt, l: number, wide: number): Pt[] => { const [a, b] = w.u!, L = l + 5, h = wide / 2; return [[w.x + b * h, w.y - a * h], [w.x + a * L + b * h, w.y + b * L - a * h], [w.x + a * L - b * h, w.y + b * L + a * h], [w.x - b * h, w.y + a * h]]; };
export function plugRect(pw: { x: number; y: number; dir: number | null }, l: number, w: number): Rect | null {
  if (pw.dir === null) return null;
  const L = l + 5;
  return { x: DX[pw.dir] ? (DX[pw.dir] > 0 ? pw.x : pw.x - L) : pw.x - w / 2, y: DY[pw.dir] ? (DY[pw.dir] > 0 ? pw.y : pw.y - L) : pw.y - w / 2, w: DX[pw.dir] ? L : w, d: DY[pw.dir] ? L : w };
}
/** Droga kabla od portu sprzętu na blacie do samego blatu. Gdy pod gniazdem stoi inny sprzęt, kabel opada dopiero za nim. Przy monitorze na ramieniu opada za ekranem i dopiero pod nim idzie do zacisku, omijając to, co stoi po drodze. */
export function topLead(pr: Project, d: Device, w: PortAt): P3[] {
  const t = pr.desk.thickness, z = t + w.z; if (!d.arm) { const [x, y] = fallAt(pr, d.id, [w.x, w.y], w.u, w.z) ?? [w.x, w.y]; return [[w.x, w.y, z], ...(x === w.x && y === w.y ? [] : [[x, y, z] as P3]), [x, y, t + 5]]; }
  const y = pr.desk.depth - 30, k = w.u && d.template === 'monitor' ? d.d - monitorParts(d).housing : 0;
  const X = w.x - (w.u?.[0] ?? 0) * k, Y = w.y - (w.u?.[1] ?? 0) * k, low = Math.min(z, t + Math.max(20, d.lift + (d.template === 'monitor' ? monitorParts(d).zs : 0) - 5));
  // tuż za obudową, pod gniazdem: dopiero stąd kabel odchodzi w bok, także w plecionce, która pomija punkt wyżej
  const below: P3[] = w.u && k ? [[X + w.u[0] * 8, Y + w.u[1] * 8, low]] : [], from = below[0] ?? [X, Y], side = wayAround(pr, { p: [from[0], from[1]], skip: d.id }, { p: [d.arm.x, y] }, low - t)?.pts ?? [];
  return [[X, Y, z], [X, Y, low], ...below, ...side.map((p): P3 => [...p, low]), [d.arm.x, y, low], [d.arm.x, y, t + 5]];
}
/** Checks whether a stretch under the desktop avoids obstacles, clamps and the given devices, also the angled ones. */
export function clearLine(pr: Project, near: { d: Device; at: PlacedDevice }[]) {
  const walls: Rect[] = [...pr.obstacles, ...clamps(pr), ...near.filter(q => !(q.at.rot % 90)).map(q => q.at.rect)], skew = near.filter(q => q.at.rot % 90).map(q => outline(q.d, q.at.rect, q.at.rot));
  return (x1: number, y1: number, x2: number, y2: number) => !walls.some(r => segHits(x1, y1, x2, y2, r)) && !skew.some(p => segPoly(x1, y1, x2, y2, p));
}
/** Checks whether a cable lying on the desktop would run under a device standing on it. Skips the given devices. */
export function topBlocked(pr: Project, placed: Map<string, PlacedDevice>, skip: string[]) {
  const l = pr.devices.flatMap(d => { const at = placed.get(d.id); return at && d.zone === 'top' && !d.arm && d.lift < 12 && !skip.includes(d.id) ? [outline(d, at.rect, at.rot, 5)] : []; });
  return (x1: number, y1: number, x2: number, y2: number) => l.some(p => segPoly(x1, y1, x2, y2, p));
}
/** Whether a stretch crosses the outline of the device itself. */
export const crosses = (d: Device, at: PlacedDevice, x1: number, y1: number, x2: number, y2: number) => (at.rot % 90 ? segPoly(x1, y1, x2, y2, outline(d, at.rect, at.rot)) : segHits(x1, y1, x2, y2, at.rect));
/** Whether a channel centred at (x, y) can be entered from a port under the desktop. Returns the end of the plug or null. half: half the channel width. */
export function entry(w: PortAt, l: number, x: number, y: number, half: number, pitch: number, d: Device, at: PlacedDevice, free: (x1: number, y1: number, x2: number, y2: number) => boolean): [number, number] | null {
  const dx = x - w.x, dy = y - w.y;
  if (w.u) {
    const along = dx * w.u[0] + dy * w.u[1], side = Math.abs(dx * w.u[1] - dy * w.u[0]);
    if (along < l + half - pitch * 0.5 || along > l + half + 130 || side > 130) return null;
    const px = w.x + w.u[0] * l, py = w.y + w.u[1] * l; return free(px, py, x, y) && !crosses(d, at, px, py, x, y) ? [px, py] : null;
  }
  const r = at.outer, o = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.d));
  return o > 140 || o < half - 1 || !free(w.x, w.y, x, y) ? null : [w.x, w.y];
}
/** Closer to the back edge than this many millimetres, a device blocks cables coming down from the desktop; each blocked one costs this many points. */
const DOOR = 75, SHUTS = 150;
const plugOf = (c: Cable, id: string) => c.from.device === id ? c.plugA : c.plugB;

/** A place where a device fits, and its score; lower is better. */
export interface Place { p: PlacedDevice; s: number }
export function placeDevices(pr: Project, g: Grid, pack: SystemPack, seed: number, /** a device that should stand exactly here instead of looking for a place */ keep?: ReadonlyMap<string, PlacedDevice>, /** collects all the places checked for devices outside keep */ seen?: Place[], /** do not change the strip sockets */ stick = false): Placement {
  const issues: Issue[] = [], placed = new Map<string, PlacedDevice>();
  const used = new Uint8Array(g.nx * g.ny), plug = new Uint8Array(g.nx * g.ny), rand = rng(seed * 7919 + 17);
  const byId = new Map(pr.devices.map(d => [d.id, d]));
  const under = pr.devices.filter(d => d.zone === 'under');
  for (const d of pr.devices) if (d.zone !== 'under') { const f = footprint(d); const r = { x: d.x, y: d.y, w: f.w, d: f.d }; placed.set(d.id, { id: d.id, rect: r, rot: rotOf(d), outer: r, holder: null }); }

  /** Cells taken by the outline, the air gap and the plug, straight or angled. */
  const markBody = (d: Device, p: PlacedDevice, m: number, f: (k: number) => void) => (p.rot % 90 ? markPoly(g, bodyPoly(d, p, m), f) : markCells(g, grow(p.outer, m), f));
  const markPlug = (w: PortAt, p: PlacedDevice, q: { l: number; w: number }, f: (k: number) => void) => { if (p.rot % 90) { if (w.u) markPoly(g, plugPoly(w, q.l, q.w), f, 2); return; } const r = plugRect(w, q.l, q.w); if (r) markCells(g, r, f, 2); };
  const commit = (d: Device, p: PlacedDevice) => {
    placed.set(d.id, p);
    markBody(d, p, 0, k => { used[k] = 1; }); if (d.airGap > 0) markBody(d, p, d.airGap, k => { plug[k] = 1; });
    for (const [pid, cs] of usedPorts(pr, d.id)) {
      const port = d.ports.find(q => q.id === pid); if (!port) continue;
      const w = portWorld(d, port, p.rect, p.rot);
      for (const c of cs) markPlug(w, p, plugOf(c, d.id), k => { plug[k] = 1; });
    }
  };
  const plans = new Map<string, ReturnType<typeof planHolder>>();
  const planOf = (d: Device) => { if (!plans.has(d.id)) plans.set(d.id, d.mount === 'holder' ? planHolder(d, pr, pack) : null); return plans.get(d.id)!; };

  /** A placement with its outline at (x, y), shifted so that the holder holes hit cell centres. */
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
  /** The point a cable is pulled towards, and the length the cable uses up outside the underside of the desktop. */
  const anchor = (c: Cable, self: string): [number, number, number] | null => {
    const e = c.from.device === self ? c.to : c.from, o = byId.get(e.device); if (!o) return null;
    const p = placed.get(o.id); if (!p) return null;
    const port = o.ports.find(q => q.id === e.port); if (!port) return null;
    const w = portWorld(o, port, p.rect, p.rot);
    if (o.zone === 'top') {
      const lead = topLead(pr, o, w), [sx, sy] = lead[lead.length - 1]; let best: [number, number] = [sx, pr.desk.depth], bd = Math.max(0, pr.desk.depth - sy);
      for (const q of pr.desk.cutouts) { const m: [number, number] = [q.x + q.w / 2, q.y + q.d / 2], dd = Math.hypot(m[0] - sx, m[1] - sy); if (q.kind === 'grommet' && dd < bd + 200) { best = m; bd = dd; } }
      return [...best, bd + pr.desk.thickness + polyLen(lead) + 25];
    }
    const x = Math.min(pr.desk.width, Math.max(0, w.x)), y = Math.min(pr.desk.depth, Math.max(0, w.y));
    return [x, y, o.zone === 'under' ? 0 : Math.abs(floorZ(pr) + (o.zone === 'wall' ? o.z : 0) + w.z) + Math.hypot(w.x - x, w.y - y)];
  };

  /** How many connected ports would lose their last free cell for the start of a channel if d stood at p. */
  const choked = (d: Device, p: PlacedDevice): number => {
    const all = [...[...placed.values()].filter(q => byId.get(q.id)!.zone === 'under').map(q => ({ o: byId.get(q.id)!, q })), { o: d, q: p }], mine = new Set<number>(); let n = 0;
    markBody(d, p, 0, k => mine.add(k)); if (d.airGap > 0) markBody(d, p, d.airGap, k => mine.add(k));
    const ends = ({ o, q }: (typeof all)[number]) => [...usedPorts(pr, o.id)].flatMap(([pid, cs]) => { const port = o.ports.find(x => x.id === pid); return port ? cs.map(c => ({ w: portWorld(o, port, q.rect, q.rot), plug: plugOf(c, o.id) })) : []; });
    for (const e of ends({ o: d, q: p })) markPlug(e.w, p, e.plug, k => mine.add(k));
    for (const a of all) {
      const free = clearLine(pr, all.filter(b => b !== a).map(b => ({ d: b.o, at: b.q })));
      for (const { w, plug: u } of ends(a)) {
        const R = 270, i0 = Math.max(0, Math.floor((w.x - R - g.ox) / g.p)), i1 = Math.min(g.nx, Math.ceil((w.x + R - g.ox) / g.p)), j0 = Math.max(0, Math.floor((w.y - R - g.oy) / g.p)), j1 = Math.min(g.ny, Math.ceil((w.y + R - g.oy) / g.p)); let ok = false;
        for (let j = j0; j < j1 && !ok; j++) for (let i = i0; i < i1; i++) { const k = j * g.nx + i; if (g.s[k] !== OK || used[k] || plug[k] || mine.has(k)) continue; const [x, y] = cellMid(g, i, j); if (entry(w, u.l, x, y, g.p / 2, g.p, a.o, a.q, free)) { ok = true; break; } }
        if (!ok) n++;
      }
    }
    return n;
  };

  /**
   * Strip sockets by cable direction: each cable leaves on the side it is heading for and does not go around the strip.
   * This is worked out only for a finished placement, because only then is the other end known.
   */
  const outlets = (): Record<string, string> | undefined => {
    const now: Record<string, string> = {};
    for (const d of pr.devices) {
      const p = placed.get(d.id); if (!p || d.zone !== 'under') continue;
      const [c, s] = cosSin(p.rot), local = (x: number, y: number): Pt => { const a = x - p.rect.x - p.rect.w / 2, b = y - p.rect.y - p.rect.d / 2; return [a * c + b * s + d.w / 2, b * c - a * s + d.d / 2]; };
      const near = [...placed.values()].filter(q => q.id !== d.id && byId.get(q.id)!.zone === 'under').map(q => ({ d: byId.get(q.id)!, at: q })), free = clearLine(pr, near);
      for (const { cables, ports } of openOutlets(pr, d)) {
        const goal = cables.map(q => anchor(q, d.id)), locked = cables.map(q => pr.locks.find(l => l.kind === 'cable' && l.cables.includes(q.id)));
        const cost = cables.map((q, i) => ports.map(o => {
          const w = portWorld(d, o, p.rect, p.rot), [x, y] = local(w.x + (w.u?.[0] ?? 0) * q.plugA.l, w.y + (w.u?.[1] ?? 0) * q.plugA.l), stay = q.from.port === o.id ? 0 : g.p / 2, L = locked[i];
          // a locked route has its own start: the cable stays in the socket from which that start can be reached and does not give way to others
          if (L) { const [a, b] = L.cells[0], X = g.ox + (a + L.w / 2) * g.p, Y = g.oy + (b + L.w / 2) * g.p; return (stay && 1e4) + (entry(w, q.plugA.l, X, Y, L.w * g.p / 2, g.p, d, p, free) ? 0 : 1e5 + 50 * Math.hypot(...local(X, Y).map((v, k) => v - [x, y][k]) as Pt)); }
          const t = goal[i]; if (!t) return stay;
          // the strip lies behind the socket: the cable has to go around it on the left or on the right
          const [tx, ty] = local(t[0], t[1]), up = o.side === 'front' ? -1 : 1, behind = (o.side === 'front' || o.side === 'back') && (ty - (up < 0 ? 0 : d.d)) * up < 0;
          const l = Math.abs(ty - y) + (behind ? Math.min(Math.abs(x) + Math.abs(tx), Math.abs(d.w - x) + Math.abs(d.w - tx)) : Math.abs(tx - x)), body = plugRect(w, q.plugA.l, q.plugA.w); let shut = 0;
          if (body && !(p.rot % 90)) markCells(g, body, k => { if (used[k] || g.s[k] !== OK) shut++; }, 2);
          // a small extra charge for the square of the sideways distance puts the cables in the order of their targets, so they do not cross
          return stay + l + (tx - x) ** 2 * 1e-5 + shut * 150 + (q.owned === null ? 0 : Math.max(0, l + t[2] + q.plugA.l + q.plugB.l + 2 * pr.rules.slack - q.owned) * 8);
        }));
        assign(cost).forEach((k, i) => { if (k >= 0 && ports[k].id !== cables[i].from.port) now[cables[i].id] = ports[k].id; });
      }
    }
    if (!Object.keys(now).length) return undefined;
    // the room for plugs moves to the new sockets
    const to = wired(pr, { ports: now }); plug.fill(0);
    for (const d of under) { const p = placed.get(d.id); if (!p) continue; if (d.airGap > 0) markBody(d, p, d.airGap, k => { plug[k] = 1; }); for (const [pid, cs] of usedPorts(to, d.id)) { const port = d.ports.find(q => q.id === pid); if (port) for (const c of cs) markPlug(portWorld(d, port, p.rect, p.rot), p, plugOf(c, d.id), k => { plug[k] = 1; }); } }
    return now;
  };

  /** The chosen area did not work out: this must always be reported. */
  const areaNote = (d: Device, p: PlacedDevice) => { if (d.area && !inArea(pr, p.outer, d.area)) issues.push({ level: 'warn', code: 'area-far', refs: [d.id], text: both(`${quo(d.name)} does not fit in the chosen area, so it sits in the nearest free place.`, `${quo(d.name)} nie mieści się w wybranym obszarze, więc trafia w najbliższe wolne miejsce.`), fix: both('Clear that area, reduce an obstacle margin, or place the device by hand.', 'Zwolnij miejsce w tym obszarze, zmniejsz margines przeszkody albo ustaw urządzenie ręcznie.') }); };
  for (const d of under.filter(q => q.pinned)) {
    const p = at(d, rotOf(d), d.x, d.y), bad = problem(d, p);
    if (d.mount === 'holder' && !planOf(d)) issues.push(noHolder(d));
    if (bad) issues.push({ level: 'error', code: 'device-pinned', refs: [d.id], text: bad === 'grid' ? both(`${quo(d.name)} sits on missing grid cells or outside the grid.`, `${quo(d.name)} stoi poza siatką albo tam, gdzie brakuje jej pól.`) : both(`${quo(d.name)} overlaps another device or its plug space.`, `${quo(d.name)} nachodzi na inne urządzenie albo na miejsce na jego wtyczki.`), fix: both('Move the device, or unpin it and let the app find a place.', 'Przesuń urządzenie albo pozwól aplikacji samej znaleźć dla niego miejsce.') });
    commit(d, p);
  }
  // whatever has a place of its own is put down before the search, so that nothing lands on it
  for (const d of under) { const p = d.pinned ? undefined : keep?.get(d.id); if (!p) continue; if (problem(d, p)) issues.push({ level: 'error', code: 'device-place', refs: [d.id], text: both(`${quo(d.name)} does not fit here.`, `${quo(d.name)} nie mieści się w tym miejscu.`) }); commit(d, p); areaNote(d, p); }
  const auto = under.filter(q => !q.pinned && !keep?.has(q.id)).sort((a, b) => Number(!!b.area) - Number(!!a.area) || b.w * b.d - a.w * a.d || (a.id < b.id ? -1 : 1));
  /** How many drops over the back edge a device in this place would block for cables that do not belong to it. */
  const doors = pr.desk.wallGap > 0 ? pr.cables.flatMap(c => [c.from, c.to].flatMap(e => { const o = byId.get(e.device), port = o?.ports.find(q => q.id === e.port), p = placed.get(e.device); if (o?.zone !== 'top' || !port || !p) return []; const l = topLead(pr, o, portWorld(o, port, p.rect, p.rot)), [x, y] = l[l.length - 1]; return y > pr.desk.depth * 0.5 ? [x] : []; })) : [];
  const shuts = (r: Rect) => (pr.desk.depth - r.y - r.d < DOOR ? doors.filter(x => x > r.x - g.p && x < r.x + r.w + g.p).length : 0);
  for (const d of auto) {
    if (d.mount === 'holder' && !planOf(d)) issues.push(noHolder(d));
    const cs = pr.cables.filter(c => c.from.device === d.id || c.to.device === d.id);
    let best: PlacedDevice | null = null, bs = Infinity;
    for (const rot of d.anyRot ? [0, 90, 180, 270] : [rotOf(d)]) {
      const anchors = cs.map(c => ({ c, a: anchor(c, d.id), port: d.ports.find(p => p.id === (c.from.device === d.id ? c.from : c.to).port) }));
      const step = g.nx * g.ny > 3000 ? 2 : 1;
      for (let j = 0; j < g.ny; j += step) for (let i = 0; i < g.nx; i += step) {
        const [cx, cy] = cellMid(g, i, j), p = at(d, rot, cx, cy);
        if (problem(d, p)) continue;
        let s = seed ? rand() * (seed % 2 ? 90 : 220) : 0;
        // an area chosen by the user matters more than short cables
        if (d.area) s += areaGap(pr, p.outer, d.area) * (12 + 2 * cs.length);
        for (const { c, a, port } of anchors) {
          if (!port) continue;
          const w = portWorld(d, port, p.rect, rot);
          if (a) { const l = Math.abs(a[0] - w.x) + Math.abs(a[1] - w.y); s += l; if (c.owned !== null) s += Math.max(0, l + a[2] + c.plugA.l + c.plugB.l + 2 * pr.rules.slack - c.owned) * 8; }
          const q = plugOf(c, d.id), r = plugRect(w, q.l + g.p * 2, q.w);
          if (r) {
            if (r.x < g.ox || r.y < g.oy || r.x + r.w > g.ox + g.nx * g.p || r.y + r.d > g.oy + g.ny * g.p) s += 900;
            else markCells(g, r, k => { if (g.s[k] !== OK || used[k]) s += 150; }, 2);
          }
        }
        // a corridor for channels around the device
        markCells(g, grow(p.outer, g.p * 2), k => { if (used[k] || plug[k]) s += 9; else if (g.s[k] !== OK) s += 2; });
        s += shuts(p.outer) * SHUTS;
        // away from the knees
        s += Math.max(0, pr.desk.depth * 0.45 - (p.rect.y + p.rect.d / 2)) * 0.8;
        // a blocked port is a cable without a route: worse than any distance
        if (seen) seen.push({ p, s });
        if (s < bs) s += choked(d, p) * 1e5;
        if (s < bs) { bs = s; best = p; }
      }
    }
    if (best) { commit(d, best); areaNote(d, best); }
    else issues.push({ level: 'error', code: 'device-place', refs: [d.id], text: both(`There is no free space under the desk for ${quo(d.name)} (${d.w}×${d.d} mm plus holder and plug space).`, `Pod biurkiem brakuje miejsca na ${quo(d.name)} (${d.w}×${d.d} mm oraz miejsce na uchwyt i wtyczki).`), fix: both('Restore some grid, reduce obstacle margins, or put the device on the floor.', 'Przywróć część siatki, zmniejsz marginesy przeszkód albo postaw urządzenie na podłodze.') });
  }
  return { placed, issues, used, plug, stick, ports: stick ? undefined : outlets() };
}
const noHolder = (d: Device): Issue => ({ level: 'error', code: 'holder-size', refs: [d.id], text: both(`The holder for ${quo(d.name)} does not fit the selected printer.`, `Uchwyt na ${quo(d.name)} nie zmieści się na wybranej drukarce.`), fix: both('Choose “my own mounting” in the device settings or a larger printer.', 'W ustawieniach urządzenia wybierz „Własne mocowanie” albo wybierz większą drukarkę.') });
