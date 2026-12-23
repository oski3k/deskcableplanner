import type { Text } from '../systems/types';
import type { BomRow, Printer } from './types';
import { fits } from './util';

export interface BedItem { key: string; name: Text; size: string; label: Text; x: number; y: number; w: number; d: number }
export interface Bed { items: BedItem[]; diagonal: boolean }
const GAP = 4;

/** Rozkłada wszystkie wydruki na stoły (maxrects, najkrótszy bok). Kolejność zgodna z listą części. */
export function printBeds(bom: BomRow[], p: Printer): Bed[] {
  const X = p.x - 2 * p.margin, Y = p.y - 2 * p.margin;
  type Item = Omit<BedItem, 'x' | 'y'> & { group: string };
  const items: Item[] = [];
  for (const r of bom) for (let n = 0; n < r.qty; n++) for (const q of r.prints) items.push({ key: r.key, name: r.info.name, size: r.info.size, label: q.label, w: q.size.x, d: q.size.y, group: r.group === 'plates' ? 'a' : r.group === 'mounts' ? 'c' : 'b' });
  const beds: (Bed & { free: { x: number; y: number; w: number; d: number }[]; group: string })[] = [];
  items.sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : 0) || Math.max(b.w, b.d) - Math.max(a.w, a.d) || b.w * b.d - a.w * a.d || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  for (const { group, ...it } of items) {
    let best: { b: number; x: number; y: number; w: number; d: number; s: number } | null = null;
    const look = (i: number) => {
      const b = beds[i]; if (b.diagonal || b.group !== group) return;
      for (const f of b.free) for (const [w, d] of [[it.w, it.d], [it.d, it.w]]) if (w <= f.w + 1e-6 && d <= f.d + 1e-6) { const s = i * 1e6 + Math.min(f.w - w, f.d - d) * 1e3 + f.y + f.x * 0.01; if (!best || s < best.s) best = { b: i, x: f.x, y: f.y, w, d, s }; }
    };
    for (let i = 0; i < beds.length && !best; i++) look(i);
    if (!best) {
      const straight = (it.w <= X && it.d <= Y) || (it.d <= X && it.w <= Y);
      if (!straight) { if (fits({ x: it.w, y: it.d, z: 0 }, p)) beds.push({ items: [{ ...it, x: 0, y: 0 }], diagonal: true, free: [], group }); continue; }
      beds.push({ items: [], diagonal: false, free: [{ x: 0, y: 0, w: X, d: Y }], group }); look(beds.length - 1);
    }
    const q = best as unknown as { b: number; x: number; y: number; w: number; d: number } | null; if (!q) continue;
    const bed = beds[q.b]; bed.items.push({ ...it, x: q.x + p.margin, y: q.y + p.margin, w: q.w, d: q.d });
    const u = { x: q.x, y: q.y, w: q.w + GAP, d: q.d + GAP }, next: typeof bed.free = [];
    for (const f of bed.free) {
      if (u.x >= f.x + f.w || u.x + u.w <= f.x || u.y >= f.y + f.d || u.y + u.d <= f.y) { next.push(f); continue; }
      if (u.x > f.x) next.push({ ...f, w: u.x - f.x }); if (u.x + u.w < f.x + f.w) next.push({ ...f, x: u.x + u.w, w: f.x + f.w - u.x - u.w });
      if (u.y > f.y) next.push({ ...f, d: u.y - f.y }); if (u.y + u.d < f.y + f.d) next.push({ ...f, y: u.y + u.d, d: f.y + f.d - u.y - u.d });
    }
    bed.free = next.filter((a, i) => !next.some((b, j) => i !== j && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.d <= b.y + b.d && (j < i || a.w !== b.w || a.d !== b.d || a.x !== b.x || a.y !== b.y)));
  }
  return beds.map(({ items: i, diagonal }) => ({ items: i, diagonal }));
}
