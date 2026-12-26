import type { Cell, Project, Rect, Solution } from '../engine/types';
import type { Grid } from '../engine/grid';
import type { Proj } from './projection';

/** A rectangle in drawing coordinates [mm]. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Tag { id: string; /** the parts the number belongs to */ body: Box[]; /** the place where the number stands if nothing gets in the way */ at: [number, number]; w: number; h: number }
export interface Placed { id: string; /** centre of the label */ x: number; y: number; /** from the label to the part; null when the number lies on it */ line: [number, number, number, number] | null }

const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Box, b: Box) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Whether a segment passes through a rectangle. */
function crosses([x0, y0, x1, y1]: [number, number, number, number], b: Box): boolean {
  let lo = 0, hi = 1; for (const [p, d, a, z] of [[x0, x1 - x0, b.x, b.x + b.w], [y0, y1 - y0, b.y, b.y + b.h]]) { if (Math.abs(d) < 1e-9) { if (p <= a || p >= z) return false; continue; } const u = (a - p) / d, v = (z - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } return lo < hi;
}
const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
const cut = (a: [number, number, number, number], b: [number, number, number, number]) => side(a[0], a[1], a[2], a[3], b[0], b[1]) !== side(a[0], a[1], a[2], a[3], b[2], b[3]) && side(b[0], b[1], b[2], b[3], a[0], a[1]) !== side(b[0], b[1], b[2], b[3], a[2], a[3]);

/**
 * Spreads out the part numbers. A number stays on its part when it fits there and does not cover a hole. Otherwise it stands beside it, in the nearest free place, with a line to its part.
 * holes: screw and connector holes, never covered; busy: other devices and cables, avoided if possible; area: the frame; far: the longest line. With far given, a number with no room nearby disappears instead of covering the drawing; it comes back after zooming in. With all none disappears: for such a number we look for a place in the whole frame, with a line of any length.
 */
export function placeTags(tags: Tag[], o: { holes: Box[]; busy: Box[]; area: Box; gap: number; far?: number; all?: boolean }): Placed[] {
  const done: { t: Tag; p: Placed; b: Box }[] = [], put = (t: Tag, x: number, y: number, line: Placed['line']) => done.push({ t, p: { id: t.id, x, y, line }, b: { x: x - t.w / 2, y: y - t.h / 2, w: t.w, h: t.h } }), at = (t: Tag, x: number, y: number): Box => ({ x: x - t.w / 2, y: y - t.h / 2, w: t.w, h: t.h });
  const out = tags.filter(t => { const b = at(t, ...t.at); if (!t.body.some(q => inside(b, q)) || o.holes.some(h => hit(b, h)) || !inside(b, o.area) || done.some(d => hit(b, grow(d.b, o.gap)))) return true; put(t, ...t.at, null); return false; });
  // first the parts at the edges of a cluster: their labels have the shortest way out
  const mid = [0, 1].map(i => out.reduce((a, t) => a + t.at[i], 0) / (out.length || 1)); out.sort((a, b) => Math.hypot(b.at[0] - mid[0], b.at[1] - mid[1]) - Math.hypot(a.at[0] - mid[0], a.at[1] - mid[1]));
  for (const t of out) {
    let best: { x: number; y: number; line: Placed['line'] } | null = null, bc = Infinity; const dx = t.w / 3, dy = t.h / 2, X = t.body.map(b => b.x), Y = t.body.map(b => b.y), R = t.body.map(b => b.x + b.w), B = t.body.map(b => b.y + b.h);
    // first near the part; the second pass (all) covers the whole frame and does not limit the line
    for (const [reach, most] of (o.all ? [[7 * t.h, o.far], [Infinity, undefined]] : [[7 * t.h, o.far]]) as [number, number | undefined][]) {
    if (best) break; const lo = [Math.max(o.area.x + t.w / 2, Math.min(...X) - reach), Math.max(o.area.y + t.h / 2, Math.min(...Y) - reach)], hi = [Math.min(o.area.x + o.area.w - t.w / 2, Math.max(...R) + reach), Math.min(o.area.y + o.area.h - t.h / 2, Math.max(...B) + reach)];
    for (let y = lo[1]; y <= hi[1] + 1e-6; y += dy) for (let x = lo[0]; x <= hi[0] + 1e-6; x += dx) {
      const b = at(t, x, y), roomy = grow(b, o.gap); if (o.holes.some(h => hit(b, h)) || done.some(d => hit(roomy, d.b))) continue;
      // the end of the line: the nearest place on the part, a little inside, so that it is clear which one it refers to
      let line: [number, number, number, number] = [x, y, x, y], far = Infinity; for (const q of t.body) { const ix = q.w * 0.3, iy = q.h * 0.3, px = clamp(x, q.x + ix, q.x + q.w - ix), py = clamp(y, q.y + iy, q.y + q.h - iy), d = Math.hypot(px - x, py - y); if (d < far) { far = d; line = [x, y, px, py]; } }
      let c = far; if (c >= bc || (most && far > most)) continue;
      for (const s of tags) { if (s === t) { if (s.body.some(q => hit(b, q))) c += 3 * t.h; continue; } if (s.body.some(q => hit(b, q))) c += (o.far ? 2 : 12) * t.h; else if (s.body.some(q => crosses(line, q))) c += 3 * t.h; }
      for (const q of o.busy) if (hit(b, q)) { c += 2 * t.h; break; }
      for (const d of done) { if (crosses(line, grow(d.b, o.gap / 2))) c += 30 * t.h; if (d.p.line && (cut(line, d.p.line) || crosses(d.p.line, roomy))) c += 20 * t.h; }
      if (c < bc) { bc = c; best = { x, y, line }; }
    }
    }
    if (best) put(t, best.x, best.y, best.line); else if (!o.far) put(t, clamp(t.at[0], o.area.x + t.w / 2, o.area.x + o.area.w - t.w / 2), clamp(t.at[1], o.area.y + t.h / 2, o.area.y + o.area.h - t.h / 2), null);
  }
  return done.map(d => d.p);
}

const box = (q: Proj, r: Rect): Box => { const o = q.r(r); return { x: o.x, y: o.y, w: o.width, h: o.height }; };
export const cellBox = (g: Grid, q: Proj, [i, j]: Cell): Box => box(q, { x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p, d: g.p });
/** Where in the drawing every numbered part of the given set lies. */
export function bodies(sol: Solution, g: Grid, q: Proj, ids: Set<string>): { id: string; body: Box[] }[] {
  const has = <T extends { id: string }>(l: T[]) => l.filter(o => ids.has(o.id));
  return [...has(sol.plates).map(p => ({ id: p.id, body: [box(q, { x: g.ox + p.i * g.p, y: g.oy + p.j * g.p, w: p.spec.nx * g.p, d: p.spec.ny * g.p })] })), ...[...has(sol.channels), ...has(sol.spools)].map(c => ({ id: c.id, body: c.cells.map(v => cellBox(g, q, v)) })), ...[...has(sol.holders), ...has(sol.drops)].map(h => ({ id: h.id, body: [box(q, h.rect)] }))];
}
export const around = (l: Box[]): Box | null => { if (!l.length) return null; const x = Math.min(...l.map(b => b.x)), y = Math.min(...l.map(b => b.y)); return { x, y, w: Math.max(...l.map(b => b.x + b.w)) - x, h: Math.max(...l.map(b => b.y + b.h)) - y }; };
/**
 * The frame of a step in print: the working area with room for numbers, always in proportions that fit the width of the page.
 * Keeps to the desktop as long as possible, so that the desk edge is visible when the work is close to it.
 */
export function stepFrame(pr: Project, focus: Box, back: number): Box {
  const m = 30, W = pr.desk.width + 2 * m, top = -Math.max(m, back), H = pr.desk.depth + m - top, pad = 70, need = { w: focus.w + 2 * pad, h: focus.h + 1.4 * pad }, wide = 2.9, tall = 1.6;
  const w = Math.max(need.w, Math.min(W, 480), need.h * tall), h = clamp(need.h, w / wide, w / tall), keep = (v: number, size: number, a: number, all: number) => (size >= all ? a + (all - size) / 2 : clamp(v, a, a + all - size));
  return { x: keep(focus.x + focus.w / 2 - w / 2, w, -m, W), y: keep(focus.y + focus.h / 2 - h / 2, h, top, H), w, h };
}
