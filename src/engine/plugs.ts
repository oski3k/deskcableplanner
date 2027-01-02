import { placedNow, portWorld } from './devices';
import { floorZ, flush, isHigh } from './heights';
import { cosSin, isUpright, monitorParts, toDesk, uprightPort } from './shape';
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
const isScreen = (d: Device) => d.template === 'monitor' && (d.zone === 'top' || (d.zone === 'wall' && !flush(d)));
/** A plug in a downward-facing port: how much of it sticks out below the device. The engine uses the same number (`rawCands`). */
const LOW = 30;
/** The underside of the grid as computed by the engine; the model passes the exact height from the pack. */
const HUNG = -6;

/** A port in device coordinates: front left corner, z = 0 on the mounting surface (under the desktop the body goes down). The height is an assumption, as in `portWorld`. */
export function socketOn(d: Device, port: Port): Socket {
  const { w, d: D, h, template: tp } = d, o = port.offset, s = port.side, top = d.zone === 'top' || (d.zone === 'wall' && !flush(d));
  if (isScreen(d) && s === 'back') { const m = monitorParts(d); return { p: [Math.min(w * 0.83, Math.max(w * 0.17, o)), m.housing + LEDGE / 2, h * 0.44], u: [0, 0, -1], w: [1, 0, 0] }; }
  if (isUpright(d)) { const k = s === 'front' || s === 'left' ? -1 : 1, p = uprightPort(d, port); return s === 'bottom' ? { p, u: [0, 0, -1], w: [1, 0, 0] } : s === 'left' || s === 'right' ? { p, u: [k, 0, 0], w: [0, 1, 0] } : { p, u: [0, k, 0], w: [0, 0, 1] }; }
  if (tp === 'lamp' && d.zone === 'wall') return { p: [o, D - 12, 30], u: [0, 0, -1], w: [1, 0, 0] };
  if (s === 'bottom') return { p: [o, D / 2, d.zone === 'under' ? -h : 0], u: [0, 0, -1], w: [1, 0, 0] };
  const low = top && ['mic', 'lamp', 'headphones'].includes(tp), z = d.zone === 'under' ? -h / 2 : !top ? h / 2 : low ? 6 : tp === 'laptop' ? 9 : ['console', 'keyboard', 'mouse'].includes(tp) ? h * 0.3 : tp === 'webcam' ? h * 0.67 : tp === 'tablet' && s !== 'back' && s !== 'front' ? Math.min(h - 15, Math.max(15, 5 + (o - D * 0.2) * 2.7)) : Math.min(h / 2, 60);
  const along = s === 'front' || s === 'back', k = s === 'front' || s === 'left' ? -1 : 1, u: P3 = along ? [0, k, 0] : [k, 0, 0], c = along ? w / 2 : D / 2, half = along ? D / 2 : w / 2; let far = half;
  // a round base: the port lies on its circumference, not on the side of a rectangle
  if (low || d.round) { const R = low ? Math.min(w, D) / 2 - (tp === 'lamp' ? 6 : 0) : half, a = low ? R : c, q = Math.min(0.95, Math.abs(o - c) / a); far = R * Math.sqrt(1 - q * q); }
  else if (tp === 'webcam' && s === 'back') far = D * 0.18;
  const m = half + k * far; return { p: along ? [o, m, z] : [m, o, z], u, w: along ? [1, 0, 0] : [0, 1, 0] };
}
/** Height of the surface a device stands on or hangs from. */
export const baseZ = (pr: Project, d: Device, hung = HUNG) => (d.zone === 'under' ? hung : d.zone === 'top' ? pr.desk.thickness + d.lift : d.zone === 'wall' ? floorZ(pr) + d.z : floorZ(pr));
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
/** Początek kabla: środek gniazda, koniec wtyczki, kierunek wyjścia, pierwsze punkty za nią i liczba punktów drogi silnika, które zastępują. */
export interface Head { p: P3; tip: P3; u: P3; k: P3[]; n: number }
/**
 * Zamienia początek drogi z silnika (od portu na zewnątrz) na to, co widać: wtyczkę w gnieździe i miejsce, w którym kabel opada na blat albo podłogę.
 * r: promień kabla, R: promień łuku, floor: wysokość kabla leżącego na podłodze.
 */
export function plugged(pr: Project, s: Pick<Solution, 'devices'>, l: P3[], e: End, plug: Plug, r: number, R: number, floor: number, hung = HUNG): Head | null {
  const q = find(pr, e), at = s.devices.find(o => o.id === e.device); if (!q || !at || l.length < 2) return null;
  const { d, port } = q, f = plugFit(pr, d, port, at, plug, hung), { tip, u } = f, h = (k: P3[], n: number): Head => ({ p: f.p, tip, u, k, n }); if (d.zone === 'under') return h([], 2);
  const x = tip[0] + u[0] * R, y = tip[1] + u[1] * R, /** punkt w stronę q, na wysokości z, tym dalej, im wyżej kabel zaczyna */ down = (q: P3, z: number, most: number): P3[] => { const far = Math.hypot(q[0] - x, q[1] - y), k = Math.min(far * most, Math.max(R, (tip[2] - z) * 0.5)); return far < 25 ? [] : [[x + (q[0] - x) * k / far, y + (q[1] - y) * k / far, z]]; };
  // from above the desk the cable comes down behind it, never through the wall
  if (isHigh(pr, d)) return same(l[0], l[1]) ? h([[x, Math.min(y, pr.desk.depth + pr.desk.wallGap - r - 1), l[1][2]]], 2) : h([], 1);
  if (d.zone !== 'top') {
    if (!same(l[0], l[1])) return h(d.zone === 'floor' ? down(l[1], floor, 0.45) : [], 1);
    // od razu w górę, pod blat, albo po podłodze
    return l[1][2] > l[0][2] ? h([[x, y, l[1][2]]], 2) : h(l[2] ? down(l[2], floor, 0.45) : [], 2);
  }
  const lie = pr.desk.thickness + r + 0.3;
  if (d.arm) { let n = 2; const z = Math.min(l[1][2], tip[2] - 5); while (l[n] && Math.abs(l[n][2] - l[1][2]) < 0.5 && Math.hypot(l[n][0] - f.p[0], l[n][1] - f.p[1]) < 14) n++; return h([u[2] ? [f.p[0], f.p[1], z] : [x, y, z]], n); }
  // pod gniazdem stoi inny sprzęt: kabel opada dopiero za nim
  if (!same(l[0], l[1])) return l[2] && same(l[1], l[2]) ? h([[l[1][0], l[1][1], u[2] ? Math.min(l[1][2], tip[2] - 5) : tip[2]], [l[1][0], l[1][1], lie]], 3) : h([], 1);
  if (u[2]) return h([[f.p[0], f.p[1], lie]], 2);
  const next = l[2] as P3 | undefined, out = beyond(pr, x, y); if (!next) return h([], 2);
  // the plug reaches past the desktop edge: the cable drops right behind it instead of returning to the desktop
  if (out && l[3] && beyond(pr, next[0], next[1]) === out && next[2] > pr.desk.thickness) return h([], 3);
  return h(tip[2] - lie < 3 ? [] : down(next, lie, 0.45), 2);
}
/** A straight stretch from a port to a channel without a computed layout: from a downward-facing port the cable goes around the device instead of through it. */
export function sketchUnder(pr: Project, d: Device, port: Port, at: PlacedDevice, plug: Plug, z: number): P3[] {
  const f = plugFit(pr, d, port, at, plug), w = portWorld(d, port, at.rect, at.rot); if (w.u) return [f.p, f.tip, [f.tip[0] + w.u[0] * 18, f.tip[1] + w.u[1] * 18, z]];
  const r = at.outer, back = r.y + r.d + 15 < pr.desk.depth, y = back ? r.y + r.d + 15 : r.y - 15; return [f.p, f.tip, [f.tip[0], y, f.tip[2] + 4], [f.tip[0], y, z]];
}
