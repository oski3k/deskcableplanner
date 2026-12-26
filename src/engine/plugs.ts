import { rounded } from './bend';
import { placedNow, portWorld } from './devices';
import { floorZ } from './heights';
import { cosSin, monitorParts, toDesk } from './shape';
import type { BundleInst, Cable, Device, End, P3, PlacedDevice, Plug, Port, Project, Solution } from './types';

/**
 * Cable ends as they are seen: the port on the case, the plug in it and the cable leaving its end.
 * The device model, the plugs and the cable line all use the same positions. Routes, lengths and costs are computed by the engine, and nothing here changes them.
 */
export interface Socket { /** centre of the port on the panel */ p: P3; /** direction in which the plug sticks out */ u: P3; /** axis of the plug width */ w: P3 }
export interface Fit extends Socket { /** the end of the plug the cable leaves from */ tip: P3; len: number }

/** An ordinary mains socket that takes a 230 V plug. */
export const isOutlet = (d: Pick<Device, 'strip' | 'template'>, p: Pick<Port, 'kind' | 'dir'>) => p.kind === 'power' && p.dir === 'out' && (d.strip || ['strip', 'wall-power', 'ups'].includes(d.template));
/** How far the bar with downward-facing ports sticks out from the monitor case. */
export const LEDGE = 16;
const isScreen = (d: Device) => d.template === 'monitor' && d.zone === 'top';
/** A plug in a downward-facing port: how much of it sticks out below the device. The engine uses the same number (`rawCands`). */
const LOW = 30;
/** The underside of the grid as computed by the engine; the model passes the exact height from the pack. */
const HUNG = -6;

/** A port in device coordinates: front left corner, z = 0 on the mounting surface (under the desktop the body goes down). The height is an assumption, as in `portWorld`. */
export function socketOn(d: Device, port: Port): Socket {
  const { w, d: D, h, template: tp } = d, o = port.offset, s = port.side, top = d.zone === 'top';
  if (isScreen(d) && s === 'back') { const m = monitorParts(d); return { p: [Math.min(w * 0.83, Math.max(w * 0.17, o)), m.housing + LEDGE / 2, h * 0.44], u: [0, 0, -1], w: [1, 0, 0] }; }
  if (s === 'bottom') return { p: [o, D / 2, d.zone === 'under' ? -h : 0], u: [0, 0, -1], w: [1, 0, 0] };
  const low = top && ['mic', 'lamp', 'headphones'].includes(tp), z = d.zone === 'under' ? -h / 2 : !top ? h / 2 : low ? 6 : tp === 'laptop' ? 9 : ['console', 'keyboard', 'mouse'].includes(tp) ? h * 0.3 : tp === 'webcam' ? h * 0.67 : tp === 'tablet' && s !== 'back' && s !== 'front' ? Math.min(h - 15, Math.max(15, 5 + (o - D * 0.2) * 2.7)) : Math.min(h / 2, 60);
  const along = s === 'front' || s === 'back', k = s === 'front' || s === 'left' ? -1 : 1, u: P3 = along ? [0, k, 0] : [k, 0, 0], c = along ? w / 2 : D / 2, half = along ? D / 2 : w / 2; let far = half;
  // a round base: the port lies on its circumference, not on the side of a rectangle
  if (low || d.round) { const R = low ? Math.min(w, D) / 2 - (tp === 'lamp' ? 6 : 0) : half, a = low ? R : c, q = Math.min(0.95, Math.abs(o - c) / a); far = R * Math.sqrt(1 - q * q); }
  else if (tp === 'webcam' && s === 'back') far = D * 0.18;
  const m = half + k * far; return { p: along ? [o, m, z] : [m, o, z], u, w: along ? [1, 0, 0] : [0, 1, 0] };
}
/** Height of the surface a device stands on or hangs from. */
export const baseZ = (pr: Project, d: Device, hung = HUNG) => (d.zone === 'under' ? hung : d.zone === 'top' ? pr.desk.thickness + d.lift : d.zone === 'wall' ? Math.min(-40, floorZ(pr) + d.z) : floorZ(pr));
/** The plug of a cable in its port, in desktop coordinates. */
export function plugFit(pr: Project, d: Device, port: Port, at: PlacedDevice, plug: Plug, hung = HUNG): Fit {
  const s = socketOn(d, port), z = baseZ(pr, d, hung), [c, n] = cosSin(at.rot), turn = (v: P3): P3 => [v[0] * c - v[1] * n, v[0] * n + v[1] * c, v[2]], [x, y] = toDesk(d, at.rect, at.rot, s.p[0], s.p[1]);
  const p: P3 = [x, y, z + s.p[2]], u = turn(s.u), len = d.zone === 'under' && port.side === 'bottom' ? Math.min(plug.l, LOW) + hung - HUNG : plug.l;
  return { p, u, w: turn(s.w), len, tip: p.map((v, k) => v + u[k] * len) as P3 };
}
/** The place of a device as it is seen. A holder only fits grid cells, so a pinned device hangs at most half a cell from the entered place, and the cables go to the device, not to the entered numbers. */
export function drawnAt(d: Device, sol: Pick<Solution, 'devices'> | null, pitch: number): PlacedDevice | null {
  const a = placedNow(d, sol), b = d.zone === 'under' && d.pinned ? sol?.devices.find(q => q.id === d.id) : null, m = pitch / 2 + 0.5;
  return a && b && a.rot === b.rot && Math.abs(a.rect.x - b.rect.x) <= m && Math.abs(a.rect.y - b.rect.y) <= m ? b : a;
}
const find = (pr: Project, e: End) => { const d = pr.devices.find(q => q.id === e.device), port = d?.ports.find(q => q.id === e.port); return d && port ? { d, port } : null; };
const same = (a: P3, b: P3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1;
/** On which side of the desktop a point lies: 0 is above or below the desktop. */
const beyond = (pr: Project, x: number, y: number, m = 0) => (y > pr.desk.depth - m ? 1 : x < m ? 2 : x > pr.desk.width - m ? 3 : 0);
const reach = (c: Cable) => Math.min(26, Math.max(12, c.minBend));
/** The place where a cable turns after leaving the plug. Behind the back edge it does not run into the wall. */
function turnAt(pr: Project, f: Fit, c: Cable): [number, number] {
  const R = reach(c), D = pr.desk.depth; let x = f.tip[0] + f.u[0] * R, y = f.tip[1] + f.u[1] * R;
  if (y > D && f.p[1] <= D) y = Math.max(D + 8, Math.min(y, Math.max(f.tip[1] + 4, D + pr.desk.wallGap - 5))); return [x, y];
}
/** The path of a bundle as it is seen: it starts only behind the plugs, not under the device or in the air behind the screen. */
export function tieLine(pr: Project, s: Pick<Solution, 'devices'>, b: BundleInst): P3[] {
  const d = pr.devices.find(q => q.id === b.device), at = s.devices.find(q => q.id === b.device), P = b.path; if (!d || !at || P.length < 3) return P;
  if (isScreen(d)) { if (!d.arm) return same(P[0], P[1]) ? P.slice(1) : P; const [c, n] = cosSin(at.rot + 90), m = LEDGE / 2; return [[P[1][0] + c * m, P[1][1] + n * m, P[2][2]], ...P.slice(2)]; }
  const V = pr.cables.flatMap(c => { if (!b.cables.includes(c.id)) return []; const a = c.from.device === d.id, q = find(pr, a ? c.from : c.to); return q ? [turnAt(pr, plugFit(pr, d, q.port, at, a ? c.plugA : c.plugB), c)] : []; }); if (!V.length) return P;
  const x = V.reduce((q, v) => q + v[0], 0) / V.length, y = V.reduce((q, v) => q + v[1], 0) / V.length; if (d.zone !== 'top') return [[x, y, P[0][2]], ...P.slice(1)];
  const up = same(P[0], P[1]) ? 2 : 1, out = beyond(pr, x, y, 5); if (!out) return [...P.slice(0, up).map((p): P3 => [x, y, p[2]]), ...P.slice(up)];
  // the device stands at the edge: the bunch gathers behind it
  const e = P[up]; return beyond(pr, e[0], e[1]) === out ? [[e[0], e[1], pr.desk.thickness / 2], ...P.slice(up + 1)] : P;
}
/** Turns the start of a cable line (from the port outwards) into a plug in the port and a gentle way out of it. `tie`: the bundle the cable is about to enter. */
export function plugged(pr: Project, s: Pick<Solution, 'devices'>, l: P3[], c: Cable, e: End, plug: Plug, hung = HUNG, tie?: BundleInst): P3[] {
  const q = find(pr, e), at = s.devices.find(o => o.id === e.device); if (!q || !at || l.length < 2) return l;
  const { d, port } = q, f = plugFit(pr, d, port, at, plug, hung), R = reach(c); if (d.zone === 'under') return [f.p, f.tip, ...l.slice(2)];
  const go = (mid: P3[], rest: P3[]) => { const m = [f.tip, ...mid, ...rest.slice(0, 1)]; return [f.p, ...rounded(m, R, 4), ...rest.slice(1)]; }, [x, y] = turnAt(pr, f, c);
  if (tie) { const rest = [...tieLine(pr, s, tie), ...l.slice(1 + tie.path.length)], z = f.tip[2]; return go(f.u[2] ? [[f.tip[0], f.tip[1], Math.max(rest[0][2] + 4, z - 15)]] : [[x, y, Math.max(z - 2 * R, (z + rest[0][2]) / 2)]], rest); }
  let rest = l.slice(1); const drop = same(l[0], rest[0]);
  if (f.u[2]) { if (!drop) return go([], rest); if (d.arm) return go([], [[f.p[0], f.p[1], Math.min(rest[0][2], f.tip[2] - 5)], ...rest.slice(1)]); return go(d.zone === 'top' ? [[f.p[0], f.p[1], Math.max(rest[0][2] + 20, f.tip[2] - 30)]] : [], rest); }
  if (!drop) return go([[x, y, f.tip[2]]], rest);
  if (d.zone !== 'top') return go([[x, y, f.tip[2]]], [[x, y, rest[0][2]], ...rest.slice(1)]);
  const out = beyond(pr, x, y), edge = rest[1];
  // the plug reaches past the desktop edge: the cable drops right behind it instead of returning to the desktop
  if (out && edge && rest[2] && beyond(pr, edge[0], edge[1]) === out && edge[2] > pr.desk.thickness) { rest = rest.slice(2); return go([[x, y, f.tip[2]], [x, y, Math.max(f.tip[2] - 2 * R, rest[0][2] + 10)]], rest); }
  return go(f.tip[2] - rest[0][2] > 4 ? [[x, y, f.tip[2]]] : [], [[x, y, out ? Math.max(rest[0][2] + 3, f.tip[2] - 2 * R) : rest[0][2]], ...rest.slice(1)]);
}
/** A straight stretch from a port to a channel without a computed layout: from a downward-facing port the cable goes around the device instead of through it. */
export function sketchUnder(pr: Project, d: Device, port: Port, at: PlacedDevice, plug: Plug, z: number): P3[] {
  const f = plugFit(pr, d, port, at, plug), w = portWorld(d, port, at.rect, at.rot); if (w.u) return [f.p, f.tip, [f.tip[0] + w.u[0] * 18, f.tip[1] + w.u[1] * 18, z]];
  const r = at.outer, back = r.y + r.d + 15 < pr.desk.depth, y = back ? r.y + r.d + 15 : r.y - 15; return [f.p, f.tip, [f.tip[0], y, f.tip[2] + 4], [f.tip[0], y, z]];
}
