import type { SystemPack } from '../systems/types';
import { deep, rearDoors, wayAround, type Stop } from './around';
import { clearLine, portWorld, topLead, type Placement } from './devices';
import { SKEW, channelZ, plugFits } from './ends';
import { OK, type Grid } from './grid';
import { floorZ, isHigh } from './heights';
import { outline, toDesk } from './shape';
import type { BundleInst, Cable, Cell, Device, P3, Project, Rect, Solution } from './types';
import { polyLen } from './util';

/** How far behind the device the cables gather into one bunch, and how far under the desktop they spread out to the channels. */
const GATHER = 45, REACH = 110;
/** Gdy za sprzętem jest ciasno, kable schodzą się bliżej niego (założenie). */
const CLOSER = [GATHER, 25, 12];
/** A visible stretch costs more than the same stretch hidden under the desktop. */
const VISIBLE = 3;
/** Each bundle chooses from this many of the best crossings; the number of the crossing is its digit in `seed` written in this base. */
export const WAYS = 3;
/** Side of the place under the desktop where a bunch from the floor reaches the grid, in cells. */
const SPAN = 2;
/** Why a cable was left out of the bundle: the “always apart” rule, no crossing, too short, no way to a channel. */
export type Left = 'apart' | 'pass' | 'short' | 'route';
export const tieKey = (device: string, cable: string) => `${device}|${cable}`;
const area = (c: Cable) => Math.PI * c.diameter ** 2 / 4;
/** Bunch diameter: round cables fill about half of the sleeve (an assumption), and sleeves are sold in 5 mm steps. */
export const braidSize = (l: Cable[]) => Math.max(10, Math.ceil(Math.sqrt(l.reduce((s, c) => s + area(c), 0) / 0.5 * 4 / Math.PI) / 5 - 1e-9) * 5);
const holeArea = (q: { w: number; d: number; round: boolean }) => (q.round ? Math.PI * Math.min(q.w, q.d) ** 2 / 4 : q.w * q.d);

/** Cables of a device on the desktop or the floor that go under the desktop, so they can be tied into one bunch. */
export function bundleable(pr: Project, device: string): Cable[] {
  const zone = (id: string) => pr.devices.find(d => d.id === id)?.zone, z = zone(device); if (z !== 'top' && z !== 'floor') return [];
  return pr.cables.filter(c => {
    if (c.way === 'free' || (c.from.device === device) === (c.to.device === device)) return false;
    const o = zone(c.from.device === device ? c.to.device : c.from.device); return o === 'under' || o === 'top' || (z === 'top' && !!o);
  });
}
/** Ties from the project without cables that no longer exist or have changed their path. */
export const liveBundles = (pr: Project) => pr.bundles.flatMap(b => { const l = bundleable(pr, b.device).filter(c => b.cables.includes(c.id)); return l.length > 1 ? [{ device: b.device, cables: l }] : []; });
/** Whether a cable in this layout really takes the shared path of the bundle. */
export const inBundle = (b: Pick<BundleInst, 'path'>, paths: readonly (readonly P3[])[]) => paths.some(p => b.path.every(a => p.some(q => q[0] === a[0] && q[1] === a[1] && q[2] === a[2])));

interface Member { c: Cable; p0: P3; goal: [number, number]; /** the path from the target under the desktop to the port */ rest: number; lock: Cell | null }
interface Way { way: BundleInst['way']; hole: string | null; path: P3[]; reach: number; rect: Rect | null; cells: Cell[]; score: number }

/**
 * Takes tied cables along one path: from the device, through one grommet, over the back edge or straight up from the floor, to the underside of the desktop.
 * Only there do they spread out to the channels. A cable that cannot go with the rest is dropped and lands in `left` with a reason.
 */
export function planBundles(pr: Project, g: Grid, pack: SystemPack, pl: Placement, W: number, skip: Set<string>, seed: number, compat: (a: string, b: string) => boolean): { bundles: BundleInst[]; used: Uint8Array; left: Map<string, Left> } {
  const out: BundleInst[] = [], left = new Map<string, Left>(), live = liveBundles(pr); if (!live.length) return { bundles: out, used: pl.used, left };
  const used = new Uint8Array(pl.used), D = pr.desk, t = D.thickness, zc = channelZ(pack), size = W * g.p, mx = Math.floor(g.nx / W), my = Math.floor(g.ny / W);
  const free = clearLine(pr, [...pl.placed.values()].flatMap(q => { const d = pr.devices.find(o => o.id === q.id)!; return d.zone === 'under' ? [{ d, at: q }] : []; }));
  const cell = (i: number, j: number) => i >= 0 && j >= 0 && i < g.nx && j < g.ny && g.s[j * g.nx + i] === OK && !used[j * g.nx + i] && !pl.plug[j * g.nx + i];
  const block = (a: number, b: number) => { for (let k = 0; k < W * W; k++) if (!cell(a * W + k % W, b * W + ((k / W) | 0))) return false; return true; };
  const taken = new Map<string, number>(), rear: { x: number; d: number }[] = [];
  // the best place at a clamp or an edge goes to the bunch whose cable has the least spare length for a detour
  const roam = (b: (typeof live)[number]) => Math.min(...b.cables.map(c => { const p = [c.from, c.to].map(e => pl.placed.get(e.device)?.rect); return c.owned === null || !p[0] || !p[1] ? Infinity : c.owned - Math.abs(p[0].x + p[0].w / 2 - p[1].x - p[1].w / 2) - Math.abs(p[0].y + p[0].d / 2 - p[1].y - p[1].d / 2); }));
  const rank = new Map(live.map(b => [b.device, roam(b)])); live.sort((a, b) => { const p = rank.get(a.device)!, q = rank.get(b.device)!; return p === q ? 0 : p - q; });
  for (const [turn, { device, cables }] of live.entries()) {
    const dv = pr.devices.find(d => d.id === device)!, at = pl.placed.get(device); if (!at) continue;
    const top = dv.zone === 'top', port = (d: Device, c: Cable) => { const e = c.from.device === d.id ? c.from : c.to, o = d.ports.find(p => p.id === e.port), q = pl.placed.get(d.id); return o && q ? { o, w: portWorld(d, o, q.rect, q.rot) } : null; };
    let l: Member[] = [];
    for (const c of cables) {
      if (skip.has(tieKey(device, c.id))) { left.set(tieKey(device, c.id), 'route'); continue; }
      if (l.some(m => pr.rules.pairs.some(q => q.rule === 'apart' && ((q.a === c.id && q.b === m.c.id) || (q.b === c.id && q.a === m.c.id))))) { left.set(tieKey(device, c.id), 'apart'); continue; }
      const od = pr.devices.find(d => d.id === (c.from.device === device ? c.to.device : c.from.device))!, a = port(dv, c), b = port(od, c); if (!a || !b) { left.set(tieKey(device, c.id), 'route'); continue; }
      const lock = pr.locks.find(q => q.kind === 'cable' && q.w === W && q.cables.includes(c.id)), far = od.zone === 'top' || isHigh(pr, od);
      l.push({ c, p0: top ? topLead(pr, dv, a.w)[0] : [a.w.x, a.w.y, floorZ(pr) + a.w.z], goal: [b.w.x, far ? D.depth : b.w.y], rest: far ? Math.max(0, D.depth - b.w.y) + (od.zone === 'wall' ? floorZ(pr) + od.z : t) + b.w.z + 30 : od.zone === 'under' ? 0 : Math.abs(floorZ(pr) + (od.zone === 'wall' ? od.z : 0) + b.w.z - zc), lock: lock ? (c.from.device === device ? lock.cells[0] : lock.cells[lock.cells.length - 1]) : null });
    }
    /** The point behind the device where the cables gather: on the side most of them leave from. */
    const lead = (q: Member[]): P3[] => {
      const ports = q.map(m => port(dv, m.c)!.o), n = (s: string) => ports.filter(p => (p.side === 'bottom' ? 'back' : p.side) === s).length, side = (['back', 'left', 'right', 'front'] as const).reduce((a, b) => (n(b) > n(a) ? b : a)), same = ports.filter(p => (p.side === 'bottom' ? 'back' : p.side) === side), o = same.reduce((s, p) => s + p.offset, 0) / same.length;
      const spot = (G: number) => toDesk(dv, at.rect, at.rot, side === 'left' ? -G : side === 'right' ? dv.w + G : o, side === 'back' ? dv.d + G : side === 'front' ? -G : o), from = q.map(m => port(dv, m.c)!).filter(p => same.includes(p.o)).map((p): Stop => ({ p: [p.w.x, p.w.y], u: p.w.u, own: device }));
      const [x, y] = spot(top && !dv.arm ? CLOSER.find(G => from.every(p => wayAround(pr, p, { p: spot(G) })?.pts.length === 0)) ?? GATHER : GATHER), z = q.reduce((s, m) => s + m.p0[2], 0) / q.length;
      if (!top) return [[x, y, z]];
      const X = Math.min(D.width - 5, Math.max(5, x)), Y = Math.min(D.depth - 5, Math.max(5, y)), arm = dv.arm ? topLead(pr, dv, port(dv, q[0].c)!.w).slice(1).map((p, i): P3 => (i ? p : [p[0], p[1], z])) : null;
      return arm ? [[X, Y, z], ...arm] : z > t + 60 ? [[X, Y, z], [X, Y, t + 5]] : [[X, Y, t + 5]];
    };
    const ways = (q: Member[]): Way[] => {
      const head = lead(q), s = head[head.length - 1], d = braidSize(q.map(m => m.c)), groups: Member[][] = [], list: Way[] = [];
      for (const m of q) { const k = groups.find(o => o.every(x => compat(x.c.id, m.c.id))); if (k) k.push(m); else groups.push([m]); }
      // po blacie pęk omija sprzęt; gdy ten stoi przy samej krawędzi, miejsce zbiórki wypada w jego obrysie, więc drogę do przelotki liczymy od gniazda
      const start: Stop = { p: [s[0], s[1]] }, first = port(dv, q[0].c)!.w, hole: Stop = !dv.arm && deep(outline(dv, at.rect, at.rot), s[0], s[1], 1) ? { p: [first.x, first.y], u: first.u, own: device } : start, lying = (l: readonly (readonly [number, number])[]) => l.map(([x, y]): P3 => [x, y, t + 5]);
      const add = (w: Omit<Way, 'score' | 'path'>, tail: P3[]) => {
        const m = tail[tail.length - 1], path = [...head, ...tail];
        list.push({ ...w, path, score: polyLen(path) * q.length * VISIBLE + q.reduce((a, o) => a + Math.abs(m[0] - o.goal[0]) + Math.abs(m[1] - o.goal[1]), 0) });
      };
      /** Whether the end of the shared path has enough channel entries: one for each group of cables that may run together, and one spare. */
      const roomy = (w: Way) => {
        const m = w.path[w.path.length - 1], from = (o: number, v: number) => Math.max(0, Math.floor((v - w.reach - o) / size)), to = (o: number, v: number, n: number) => Math.min(n, Math.ceil((v + w.reach - o) / size)); let open = 0;
        const near = (a: number, b: number) => { const x = g.ox + (a + 0.5) * size, y = g.oy + (b + 0.5) * size; return Math.hypot(x - m[0], y - m[1]) <= w.reach && free(m[0], m[1], x, y); };
        if (!q.every(o => !o.lock || near(Math.floor(o.lock[0] / W), Math.floor(o.lock[1] / W)))) return false;
        for (let b = from(g.oy, m[1]); b < to(g.oy, m[1], my); b++) for (let a = from(g.ox, m[0]); a < to(g.ox, m[0], mx); a++) if (!w.cells.some(([i, j]) => Math.floor(i / W) === a && Math.floor(j / W) === b) && block(a, b) && near(a, b)) open++;
        return open > groups.length;
      };
      if (top) {
        for (const h of D.cutouts) if (h.kind === 'grommet' && d <= Math.min(h.w, h.d) && (taken.get(h.id) ?? 0) + Math.PI * d ** 2 / 4 <= holeArea(h) && q.every(m => plugFits(m.c.plugA, h) || plugFits(m.c.plugB, h))) {
          const x = h.x + h.w / 2, y = h.y + h.d / 2, way = wayAround(pr, hole, { p: [x, y] }); if (way) add({ way: 'grommet', hole: h.id, reach: Math.max(h.w, h.d) / 2 + REACH, rect: null, cells: [] }, [...lying(way.pts), [x, y, t + 5], [x, y, zc]]);
        }
        const yb = D.depth + Math.min(D.wallGap / 2, 10), doors = rearDoors(pr, start, yb);
        if (doors.length && d <= D.wallGap && q.every(m => [m.c.plugA, m.c.plugB].some(p => Math.min(p.w, p.h) + 2 <= D.wallGap))) for (let i = 0; i < mx; i++) {
          const x = g.ox + (i + 0.5) * size; if (rear.some(o => Math.abs(o.x - x) < (o.d + d) / 2 + g.p)) continue;
          // further sideways the bunch runs behind the edge, below the top surface, just like a single cable
          const far = (o: (typeof doors)[number]) => o.len + Math.abs(x - o.x), o = doors.reduce((a, b) => (far(b) < far(a) ? b : a)), xe = Math.abs(x - o.x) <= SKEW && o.open(x) ? x : o.x; add({ way: 'rear', hole: null, reach: REACH + yb - D.depth + g.rest.back, rect: null, cells: [] }, [...lying(o.pts), [xe, yb, t + 5], [xe, yb, zc], ...(xe === x ? [] : [[x, yb, zc] as P3])]);
        }
      } else for (let j = 0; j + SPAN <= g.ny; j++) for (let i = 0; i + SPAN <= g.nx; i++) {
        const cells: Cell[] = []; for (let k = 0; k < SPAN * SPAN; k++) cells.push([i + k % SPAN, j + ((k / SPAN) | 0)]); if (!cells.every(([a, b]) => cell(a, b))) continue;
        const x = g.ox + (i + SPAN / 2) * g.p, y = g.oy + (j + SPAN / 2) * g.p; add({ way: 'floor', hole: null, reach: REACH, rect: { x: g.ox + i * g.p, y: g.oy + j * g.p, w: SPAN * g.p, d: SPAN * g.p }, cells }, [[x, y, s[2]], [x, y, zc]]);
      }
      // further attempts take a different, almost equally good crossing, so the three best ones that are apart from each other are enough
      const apart: Way[] = []; for (const w of list.sort((a, b) => a.score - b.score)) {
        if (apart.length >= WAYS || (apart.length && w.score > apart[0].score * 1.25 + 100)) break; const e = w.path[w.path.length - 1];
        if (apart.every(o => { const f = o.path[o.path.length - 1]; return Math.hypot(e[0] - f[0], e[1] - f[1]) > 3 * g.p; }) && roomy(w)) apart.push(w);
      }
      return apart;
    };
    /** How much cable is missing for the shared path. It is enough if the cable reaches with half of the slack at the plugs. */
    const lack = (m: Member, w: Way) => { if (m.c.owned === null) return 0; const e = w.path[w.path.length - 1]; return polyLen([m.p0, ...w.path]) + Math.abs(e[0] - m.goal[0]) + Math.abs(e[1] - m.goal[1]) + m.rest + pr.rules.slack - m.c.owned; };
    const drop = (m: Member, why: Left) => { left.set(tieKey(device, m.c.id), why); l = l.filter(o => o !== m); };
    let best: Way | null = null;
    while (l.length > 1) {
      const all = ways(l); if (!all.length) { // the thickest cable or the largest plug usually blocks the crossing
        drop([...l].sort((a, b) => Math.max(b.c.diameter, Math.min(b.c.plugA.w, b.c.plugB.w)) - Math.max(a.c.diameter, Math.min(a.c.plugA.w, a.c.plugB.w)))[0], 'pass'); continue; }
      const w = all[Math.floor(seed / WAYS ** turn) % WAYS % all.length], worst = l.map(m => ({ m, k: lack(m, w) })).sort((a, b) => b.k - a.k)[0];
      if (worst.k > 0) { drop(worst.m, 'short'); continue; }
      best = w; break;
    }
    if (!best) { for (const m of l) if (!left.has(tieKey(device, m.c.id))) left.set(tieKey(device, m.c.id), 'route'); continue; }
    const d = braidSize(l.map(m => m.c)); for (const [i, j] of best.cells) used[j * g.nx + i] = 1; if (best.hole) taken.set(best.hole, (taken.get(best.hole) ?? 0) + Math.PI * d ** 2 / 4); if (best.way === 'rear') rear.push({ x: best.path[best.path.length - 1][0], d });
    out.push({ id: `W${out.length + 1}`, device, cables: l.map(m => m.c.id), way: best.way, hole: best.hole, path: best.path, reach: best.reach, rect: best.rect, cells: best.cells, d, length: Math.ceil(polyLen(best.path) / 100) * 100 });
  }
  return { bundles: out, used, left };
}
/** The bundle through which a cable leaves this device. */
export const bundleOf = (s: Pick<Solution, 'bundles'>, device: string, cable: string) => s.bundles.find(b => b.device === device && b.cables.includes(cable));
export { holeArea };
