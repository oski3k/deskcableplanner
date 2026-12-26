import type { SystemPack } from '../systems/types';
import { portWorld, topLead, type Placement } from './devices';
import { channelZ, floorZ } from './ends';
import { freePath } from './lengths';
import type { Grid } from './grid';
import { wired } from './outlets';
import { bestArc, rounded } from './bend';
import { bundleOf } from './bundles';
import { plugged, sketchUnder, tieLine } from './plugs';
import type { BundleInst, Cable, CableRoute, Coil, P3, Project, Solution } from './types';
import { spoolPath } from './spools';

/** Shifts each cable sideways so that in a channel they lie next to each other rather than on one line. */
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
const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** A smooth curve through the points (Catmull–Rom, centripetal variant), sampled every `step` mm. */
export function smooth(p: P3[], step = 5): P3[] {
  if (p.length < 3) return p; const out: P3[] = [p[0]], ext = [p[0].map((v, k) => 2 * v - p[1][k]) as P3, ...p, p[p.length - 1].map((v, k) => 2 * v - p[p.length - 2][k]) as P3];
  for (let i = 1; i + 2 < ext.length; i++) {
    const [a, b, c, d] = [ext[i - 1], ext[i], ext[i + 1], ext[i + 2]], t1 = Math.sqrt(dist(a, b)) || 1, t2 = t1 + (Math.sqrt(dist(b, c)) || 1), t3 = t2 + (Math.sqrt(dist(c, d)) || 1), n = Math.max(1, Math.ceil(dist(b, c) / step));
    for (let k = 1; k <= n; k++) {
      // Computed on plain numbers, because dragging means thousands of points per frame.
      const t = t1 + (t2 - t1) * k / n, o: [number, number, number] = [0, 0, 0];
      for (let m = 0; m < 3; m++) { const A = (a[m] * (t1 - t) + b[m] * t) / t1, B = (b[m] * (t2 - t) + c[m] * (t - t1)) / (t2 - t1), C = (c[m] * (t3 - t) + d[m] * (t - t2)) / (t3 - t2), D = (A * (t2 - t) + B * t) / t2, E = (B * (t3 - t) + C * (t - t1)) / (t3 - t1); o[m] = (D * (t2 - t) + E * (t - t1)) / (t2 - t1); }
      out.push(o);
    }
  }
  return out;
}
/** A coil of spare length: loops gathered into a bunch, from the side the cable comes from to the side it leaves on. */
export function coilPoints(o: Coil, from: P3, to: P3, d: number, z: number): P3[] {
  const [cx, cy] = o.at!, a0 = Math.atan2(from[1] - cy, from[0] - cx), a1 = Math.atan2(to[1] - cy, to[0] - cx), all = o.loops * 2 * Math.PI + ((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), n = Math.ceil(all / (Math.PI / 10)), rows = Math.ceil(Math.sqrt(o.loops)), out: P3[] = [];
  const row = (k: number) => k % rows, col = (k: number) => Math.floor(k / rows) - (Math.ceil(o.loops / rows) - 1) / 2;
  for (let i = 0; i <= n; i++) { const t = i / n * all / (2 * Math.PI), k = Math.min(o.loops - 1, Math.floor(t)), f = Math.min(1, Math.max(0, (t - k - 0.8) / 0.2)), m = Math.min(o.loops - 1, k + 1), a = a0 + i / n * all, R = o.r + (col(k) + (col(m) - col(k)) * f) * d; out.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, z - (row(k) + (row(m) - row(k)) * f) * d]); }
  return out;
}
/** A free stretch: a slight sag and a gentle wave instead of a straight line. The same stretch always looks the same, in both directions. */
const hang = (l: P3[]) => l.flatMap((p, i): P3[] => {
  const b = l[i + 1]; if (!b) return [p]; const L = dist(p, b); if (L <= 70) return [p];
  const n = Math.min(9, Math.round(L / 45)), sag = Math.min(p[2], b[2]) < 0 ? Math.min(34, L * 0.09) : 0, lx = -(b[1] - p[1]) / L, ly = (b[0] - p[0]) / L;
  return [p, ...Array.from({ length: n - 1 }, (_, k): P3 => { const t = (k + 1) / n, w = Math.min(16, L * 0.05) * Math.sin(Math.PI * 2 * t); return [p[0] + (b[0] - p[0]) * t + lx * w, p[1] + (b[1] - p[1]) * t + ly * w, p[2] + (b[2] - p[2]) * t - sag * Math.sin(Math.PI * t)]; })];
});
/**
 * The cable between the channel mouth and the plug: it goes straight out through the open end and reaches the plug along its axis, in one gentle arc.
 * face: centre of the open end, out: direction of the mouth, tip: end of the plug or the desktop edge, prev: the previous point of the cable, which gives the direction at tip.
 */
function lead(face: P3, out: readonly [number, number], tip: P3, prev: P3): P3[] {
  const L = dist(face, tip), l = dist(prev, tip) || 1, h = Math.min(70, L * 0.42), down = Math.abs(tip[2] - prev[2]) > l * 0.7, u = tip.map((v, k) => (v - prev[k]) / l), room = (k: number) => Math.min(h, Math.max(14, k * 0.65)), /* the arc does not reach further than the room between the mouth and the plug */ f = room((tip[0] - face[0]) * out[0] + (tip[1] - face[1]) * out[1]), e = down ? Math.min(28, h) : room((face[0] - tip[0]) * u[0] + (face[1] - tip[1]) * u[1]), top = Math.max(face[2], tip[2]), sag = Math.min(24, L * 0.07), n = Math.max(3, Math.ceil(L / 12));
  const a: P3 = [face[0] + out[0] * f, face[1] + out[1] * f, face[2]], b = tip.map((v, k) => v + u[k] * e) as P3;
  return Array.from({ length: n + 1 }, (_, i): P3 => { const t = i / n, s = 1 - t, p = [0, 1, 2].map(k => face[k] * s ** 3 + 3 * a[k] * s * s * t + 3 * b[k] * s * t * t + tip[k] * t ** 3); return [p[0], p[1], Math.min(top, p[2] - sag * Math.sin(Math.PI * t))]; });
}
/** The course of a bundle: the same line that the cables inside it follow. */
export const bundleShape = (pr: Project, s: Pick<Solution, 'devices' | 'ports'>, b: BundleInst): P3[] => smooth(hang(tieLine(wired(pr, s), s, b)));
/** The real course of every cable: on the channel floor, with a slight sag at the free ends and spread out in grommets. The model and the drawing use the same line. */
export function cableShapes(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, P3[]> {
  pr = wired(pr, s); const out = new Map<string, P3[]>(), ln = lanes(pr, s, pack);
  s.routes.forEach((r, ri) => {
    const c = pr.cables.find(q => q.id === r.id); if (!c) return;
    const q = routePoints(r, g, pack, s.width, ln.get(r.id) ?? 0), ties = [c.from, c.to].map(e => bundleOf(s, e.device, c.id)), tied = ties.map(b => !!b), hung = -(pack.plate.thickness + pack.holder.back), turned = (l: P3[]) => [...l].reverse();
    // the cable starts in the middle of the port and goes under the desktop only from the end of the plug
    q.from = plugged(pr, s, q.from, c, c.from, c.plugA, hung, ties[0]); if (q.to.length) q.to = turned(plugged(pr, s, turned(q.to), c, c.to, c.plugB, hung, ties[1])); else q.from = turned(plugged(pr, s, turned(q.from), c, c.to, c.plugB, hung, ties[1]));
    const zc = -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + c.diameter / 2 + 0.3), reels = (r.coil?.spools ?? []).map(w => ({ w, sp: s.spools.find(o => o.id === w.id)! })), mids = q.mid.map((p): P3 => [p[0], p[1], zc]); let axis = rounded(mids, g.p / 2, 6);
    if (reels.some(o => o.sp.inline)) {
      // spools on the route: instead of a straight stretch the cable makes loops and goes on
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
    /** Cables spread out in grommets. A plug that hangs right above a grommet stays in its port, so the two outermost points at the device do not move. */
    const apart = (l: P3[], first: boolean, last: boolean) => l.map((p, i) => ((first && i < 2) || (last && i > l.length - 3) ? p : spread(p)));
    /** The stretch from the mouth to the device, counted from the channel. With a spool or coil at the very end the cable runs as before. */
    const loose = (l: P3[], end: 'a' | 'b'): P3[] => {
      const N = r.nodes, at = end === 'a' ? N[0] : N[N.length - 1], next = end === 'a' ? N[1] : N[N.length - 2], tip = l[1], prev = l[2]; if (r.direct || !at || !tip || !prev || r.coil?.at) return hang(l);
      if (reels.some(o => !o.sp.inline || o.sp.cells.some(n => String(n) === String(at)))) return hang(l);
      const mid: P3 = [g.ox + (at[0] + s.width / 2) * g.p, g.oy + (at[1] + s.width / 2) * g.p, zc], lane = ln.get(r.id) ?? 0; let out: [number, number];
      if (next) out = [Math.sign(at[0] - next[0]), Math.sign(at[1] - next[1])];
      else { // a one-cell channel: each end of the cable leaves on its own side
        const k = s.channels.find(o => o.cells.some(n => String(n) === String(at)))?.dirs[0] ?? 0, away = end === 'a' ? r.endFree[1] : r.startFree[r.startFree.length - 2], w = (tip[k % 2] - (away?.[k % 2] ?? mid[k % 2])) < 0 ? -1 : 1; out = k % 2 ? [0, w] : [w, 0]; }
      const far = s.width * g.p / 2 + 6, face: P3 = [mid[0] + out[0] * far + Math.abs(out[1]) * lane, mid[1] + out[1] * far + Math.abs(out[0]) * lane, zc];
      const e = end === 'a' ? c.from : c.to; if (pr.devices.some(o => o.id === e.device && o.zone === 'under')) { const k = dist(prev, tip) || 1; return [l[0], ...bestArc(face, out, { p: tip, u: tip.map((v, m) => (v - prev[m]) / k) as P3, r: c.minBend }).pts, ...hang(l.slice(1)).slice(1)]; }
      return [l[0], ...lead(face, out, tip, prev), ...hang(l.slice(1)).slice(1)];
    };
    const pts = [...turned(loose(turned(tied[0] ? q.from : apart(q.from, true, !q.to.length)), 'a')), ...axis, ...loose(tied[1] ? q.to : apart(q.to, false, true), 'b')];
    const keep: P3[] = []; for (const p of pts) if (!keep.length || dist(keep[keep.length - 1], p) > 5) keep.push(p);
    if (keep.length > 1) out.set(r.id, smooth(keep));
  });
  return out;
}
/**
 * An indicative course of the cables before there is a layout: from port to port, through the nearest grommet or over the back edge, side by side under the desktop.
 * Used only to show the connections in 3D. Lengths and parts are computed only by `solve()`.
 */
export function draftShapes(pr: Project, placed: Placement['placed'], g: Grid): Map<string, P3[]> {
  const out = new Map<string, P3[]>(), D = pr.desk, t = D.thickness, zu = -16, all = { devices: [...placed.values()] }, holes = D.cutouts.filter(o => o.kind === 'grommet');
  pr.cables.forEach((c, n) => {
    const free = c.way === 'free' ? freePath(pr, { placed }, c) : null; if (free) { out.set(c.id, rounded(plugged(pr, all, plugged(pr, all, free, c, c.from, c.plugA).reverse(), c, c.to, c.plugB).reverse(), 25)); return; }
    /** From a port to the place under the desktop from which the cable goes on. */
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
