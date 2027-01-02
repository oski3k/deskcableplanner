import type { Device, Port, Rect } from './types';

/** The real outlines of devices: polygons at any rotation and solids at different heights. */
export type Pt = [number, number];
/** A convex polygon (counter-clockwise) and a height range above the surface the device stands on. */
export interface Solid { p: Pt[]; z0: number; z1: number }

export const norm = (r: number) => ((r % 360) + 360) % 360;
export const quarter = (r: number) => norm(Math.round(r / 90) * 90);
/** Cosine and sine, exact for multiples of 90°. */
export const cosSin = (r: number): Pt => { const n = norm(r); return n % 90 ? [Math.cos(n * Math.PI / 180), Math.sin(n * Math.PI / 180)] : ([[1, 0], [0, 1], [-1, 0], [0, -1]] as Pt[])[n / 90]; };
/** The rotation in which a device really stands. A printed holder has to fit the grid, so it only knows quarter turns. */
export const rotOf = (d: Pick<Device, 'rot' | 'zone' | 'mount'>) => (d.zone === 'under' && d.mount === 'holder' ? quarter(d.rot) : norm(d.rot));

export const rectPoly = (r: Rect): Pt[] => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]];
export const ellipse = (cx: number, cy: number, a: number, b: number, n = 24): Pt[] => Array.from({ length: n }, (_, i) => [cx + a * Math.cos(i * 2 * Math.PI / n), cy + b * Math.sin(i * 2 * Math.PI / n)]);
export const bounds = (p: readonly Pt[]): Rect => { const X = p.map(q => q[0]), Y = p.map(q => q[1]), x = Math.min(...X), y = Math.min(...Y); return { x, y, w: Math.max(...X) - x, d: Math.max(...Y) - y }; };

/** A point from device coordinates (origin in the front left corner) to the desktop. `rect` is the outline after rotation. */
export function toDesk(d: Pick<Device, 'w' | 'd'>, rect: Rect, rot: number, x: number, y: number): Pt {
  const [c, s] = cosSin(rot), a = x - d.w / 2, b = y - d.d / 2; return [rect.x + rect.w / 2 + a * c - b * s, rect.y + rect.d / 2 + a * s + b * c];
}
/** Outline of the whole box after rotation, with margin m. */
export const outline = (d: Pick<Device, 'w' | 'd'>, rect: Rect, rot: number, m = 0): Pt[] => ([[-m, -m], [d.w + m, -m], [d.w + m, d.d + m], [-m, d.d + m]] as Pt[]).map(q => toDesk(d, rect, rot, ...q));

/** The smallest penetration of one polygon into another; 0 when they do not touch. */
export function depth(a: readonly Pt[], b: readonly Pt[]): number {
  let least = Infinity;
  for (const p of [a, b]) for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length], l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); if (l < 1e-9) continue;
    const nx = (q[1] - p[i][1]) / l, ny = (p[i][0] - q[0]) / l, on = (o: readonly Pt[]) => o.map(v => v[0] * nx + v[1] * ny), A = on(a), B = on(b), m = Math.min(Math.max(...A) - Math.min(...B), Math.max(...B) - Math.min(...A));
    if (m <= 0) return 0; if (m < least) least = m;
  }
  return least;
}
export const polyHit = (a: readonly Pt[], b: readonly Pt[], tol = 0.01) => depth(a, b) > tol;
/** Whether a point lies in a convex polygon. */
export const inside = (p: readonly Pt[], x: number, y: number) => p.every((a, i) => { const b = p[(i + 1) % p.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
/** Whether a segment crosses the inside of a convex polygon. */
export function segPoly(x1: number, y1: number, x2: number, y2: number, p: readonly Pt[], e = 0.01): boolean {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-9) continue;
    const nx = (b[1] - a[1]) / l, ny = (a[0] - b[0]) / l, out = (x1 - a[0]) * nx + (y1 - a[1]) * ny + e, v = dx * nx + dy * ny;
    if (Math.abs(v) < 1e-12) { if (out > 0) return false; continue; }
    const t = -out / v; if (v > 0) t1 = Math.min(t1, t); else t0 = Math.max(t0, t); if (t0 >= t1) return false;
  }
  return t1 > t0;
}

/** The parts of a monitor in its own coordinates. The 3D model uses the same numbers, so that collisions match the picture. */
export function monitorParts(d: Pick<Device, 'w' | 'd' | 'h' | 'curve'>) {
  const { w, d: D, h } = d, zs = h * 0.23, y0 = D * 0.41, R = d.curve > w / 2 ? d.curve : 0, sag = (x: number) => (R ? R - Math.sqrt(R * R - (x - w / 2) ** 2) : 0);
  return { zs, front: y0 - 14, back: y0 + 2, housing: y0 + Math.min(34, D * 0.2), /** how far the rim of the screen comes forward */ sag, foot: { w: Math.min(230, w * 0.5), d: Math.min(170, D * 0.86) } };
}
/** A closed laptop standing in a vertical stand. */
export const isUpright = (d: Pick<Device, 'template' | 'zone' | 'upright'>) => d.template === 'laptop' && d.zone === 'top' && d.upright === true;
/** The parts of such a laptop: the body, how high it starts, and the stand under it. The 3D model uses the same numbers. The stand is typical, not measured. */
export function uprightParts(d: Pick<Device, 'w' | 'd' | 'h'>) { const base = Math.min(d.d, 130); return { body: Math.min(16, d.w), z0: 8, cheeks: Math.min(34, d.w), grip: Math.min(70, d.h * 0.4), base, y: (d.d - base) / 2 }; }
/** A port of such a laptop in device coordinates: the ports of a narrow edge lie one above another, in the order of their offsets. */
export function uprightPort(d: Pick<Device, 'w' | 'd' | 'h'>, p: Pick<Port, 'side' | 'offset'>): [number, number, number] {
  const b = uprightParts(d).body, k = Math.min(1, Math.max(0, p.offset / (p.side === 'left' || p.side === 'right' ? d.d : d.w)));
  if (p.side === 'left' || p.side === 'right') return [d.w / 2 + (p.side === 'left' ? -b / 2 : b / 2), k * d.d, d.h / 2];
  return [d.w / 2 + (k - 0.5) * b * 0.7, p.side === 'front' ? 0 : p.side === 'back' ? d.d : d.d / 2, p.side === 'bottom' ? 0 : d.h * (0.2 + 0.6 * k)];
}
/** The solids of a device in its own coordinates. Heights are measured from the surface it stands on, including the riser. */
export function solids(d: Device): Solid[] {
  const { w, d: D, h } = d, up = d.zone === 'top' ? d.lift : 0, box = (x: number, y: number, a: number, b: number, z0: number, z1: number): Solid => ({ p: rectPoly({ x, y, w: a, d: b }), z0: up + z0, z1: up + z1 });
  if (d.zone === 'top' || (d.zone === 'wall' && d.template === 'monitor')) {
    if (d.template === 'monitor') {
      const m = monitorParts(d), n = d.curve ? 6 : 1, panel = Array.from({ length: n }, (_, i): Solid => { const a = w * i / n, b = w * (i + 1) / n, A = m.sag(a), B = m.sag(b); return { p: [[a, m.front - A], [b, m.front - B], [b, m.back - B], [a, m.back - A]], z0: up + m.zs, z1: up + h }; });
      return [...panel, box(w * 0.15, m.back, w * 0.7, m.housing - m.back, h * 0.33, h * 0.89), ...(d.arm || d.zone === 'wall' ? [] : [box((w - m.foot.w) / 2, (D - m.foot.d) / 2, m.foot.w, m.foot.d, 0, 8), box(w / 2 - 27, D / 2 + 4, 54, 30, 7, h * 0.73)])];
    }
    if (isUpright(d)) { const u = uprightParts(d); return [box(0, u.y, w, u.base, 0, u.z0), box((w - u.cheeks) / 2, u.y, u.cheeks, u.base, u.z0, u.grip), box((w - u.body) / 2, 0, u.body, D, u.z0, h)]; }
    if (d.template === 'laptop') return [box(0, 0, w, D, 0, 18), box(0, D - 2, w, D * 0.26, 14, D * 1.04)];
    if (d.template === 'lamp') return [{ p: ellipse(w / 2, D / 2, Math.min(w, D) / 2 - 6, Math.min(w, D) / 2 - 6), z0: up, z1: up + 16 }];
  }
  return d.round ? [{ p: ellipse(w / 2, D / 2, w / 2, D / 2), z0: up, z1: up + h }] : [box(0, 0, w, D, 0, h)];
}
/** The solids placed on the desktop. */
export const placedSolids = (d: Device, rect: Rect, rot: number): Solid[] => solids(d).map(s => ({ ...s, p: s.p.map(q => toDesk(d, rect, rot, ...q)) }));
/** The left and right front corners of the screen or, for another device, of its front. */
export const frontEnds = (d: Device): [Pt, Pt] => { if (d.template !== 'monitor' || d.zone !== 'top') return [[0, 0], [d.w, 0]]; const m = monitorParts(d), y = m.front - m.sag(0); return [[0, y], [d.w, y]]; };
