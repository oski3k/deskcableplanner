/** Where the card of the tour stands and how its cable runs. Pure geometry in screen pixels. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Spot { x: number; y: number; /** the side of the target the card is on; in: over the target, without a cable */ side: 'left' | 'right' | 'top' | 'bottom' | 'in' }
const GAP = 72, EDGE = 16;
const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Beside the target where there is room, otherwise over its lower right corner. On a phone at the edge of the screen farther from the target. */
export function spotFor(t: Box | null, c: { w: number; h: number }, W: number, H: number, narrow: boolean): Spot {
  const maxX = W - c.w - EDGE, maxY = H - c.h - EDGE; if (!t) return { x: (W - c.w) / 2, y: (H - c.h) / 2, side: 'in' };
  if (narrow) { const low = H - t.y - t.h >= t.y, y = low ? maxY : EDGE; return { x: (W - c.w) / 2, y, side: low ? (y > t.y + t.h + 12 ? 'bottom' : 'in') : y + c.h + 12 < t.y ? 'top' : 'in' }; }
  const midX = within(t.x + t.w / 2 - c.w / 2, EDGE, maxX), midY = within(t.y + Math.min(t.h / 2, 260) - c.h / 2, EDGE, maxY);
  const right = t.x + t.w + GAP <= maxX && { x: t.x + t.w + GAP, y: midY, side: 'right' as const }, left = t.x - GAP - c.w >= EDGE && { x: t.x - GAP - c.w, y: midY, side: 'left' as const };
  const below = t.y + t.h + GAP <= maxY && { x: midX, y: t.y + t.h + GAP, side: 'bottom' as const }, above = t.y - GAP - c.h >= EDGE && { x: midX, y: t.y - GAP - c.h, side: 'top' as const };
  // beside a row of tabs or buttons the card would cover the rest of that row
  const at = t.w > t.h * 3 ? below || above || right || left : right || below || above || left; if (at) return at;
  return { x: within(t.x + t.w - c.w - 28, EDGE, maxX), y: within(t.y + t.h - c.h - 28, EDGE, maxY), side: 'in' };
}
/** The cable from the card to the frame around the target, and where its plug ends. null: the card stands over the target. */
export function cord(t: Box, c: Box, side: Spot['side']): { d: string; x: number; y: number; turn: number } | null {
  if (side === 'in') return null; const flat = side === 'left' || side === 'right', s = side === 'right' || side === 'bottom' ? 1 : -1;
  const a = flat ? [s > 0 ? c.x : c.x + c.w, c.y + Math.min(40, c.h / 2)] : [c.x + c.w / 2, s > 0 ? c.y : c.y + c.h];
  const b = flat ? [s > 0 ? t.x + t.w + 16 : t.x - 16, within(a[1] - 26, t.y + Math.min(20, t.h / 2), t.y + t.h - Math.min(20, t.h / 2))] : [within(a[0] + 26, t.x + Math.min(20, t.w / 2), t.x + t.w - Math.min(20, t.w / 2)), s > 0 ? t.y + t.h + 16 : t.y - 16];
  if ((flat ? a[0] - b[0] : a[1] - b[1]) * s < 4) return null;
  const k = Math.max(22, Math.abs(flat ? a[0] - b[0] : a[1] - b[1]) * 0.6) * s, n = (v: number) => v.toFixed(1);
  const d = flat ? `M${n(a[0])} ${n(a[1])}C${n(a[0] - k)} ${n(a[1])} ${n(b[0] + k)} ${n(b[1])} ${n(b[0])} ${n(b[1])}` : `M${n(a[0])} ${n(a[1])}C${n(a[0])} ${n(a[1] - k)} ${n(b[0])} ${n(b[1] + k)} ${n(b[0])} ${n(b[1])}`;
  return { d, x: b[0], y: b[1], turn: side === 'right' ? 180 : side === 'left' ? 0 : side === 'bottom' ? -90 : 90 };
}
