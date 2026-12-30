import type { PlateInst } from './types';
import { both } from '../i18n/both';

/** Diamonds on the right and top edges of a plate, counted from the bottom left corner in the generator view (the plate looks the same from under the desk, with the front of the desk at the bottom). */
export interface Diamonds { keep: [number, number][]; cut: [number, number][] }
/**
 * The generator puts a diamond at every vertex of an edge without a border. Only those from `teeth` stay:
 * the others would land in an empty place or in a diamond of the neighbouring plate, so they have to be removed.
 */
export function diamonds(p: Pick<PlateInst, 'i' | 'j' | 'spec' | 'teeth'>): Diamonds {
  const { nx, ny, borders: b } = p.spec, has = new Set(p.teeth.map(t => `${p.i + nx - t[0]},${t[1] - p.j}`)), all: [number, number][] = [];
  if (!b.right) for (let y = 1; y <= ny - (b.top ? 1 : 0); y++) all.push([nx, y]);
  if (!b.top) for (let x = 1; x < nx; x++) all.push([x, ny]);
  return { keep: all.filter(q => has.has(q.join())), cut: all.filter(q => !has.has(q.join())) };
}
/** The same in words, for example for the CSV file, which has no drawing. */
export function cutText(p: Pick<PlateInst, 'i' | 'j' | 'spec' | 'teeth'>): string {
  const { nx, ny } = p.spec, { cut } = diamonds(p), corner = cut.some(q => q[0] === nx && q[1] === ny), right = cut.filter(q => q[0] === nx && q[1] < ny).map(q => q[1]), top = cut.filter(q => q[1] === ny && q[0] < nx).map(q => q[0]);
  return [right.length ? both(`right edge no. ${right.join(', ')} from the bottom`, `prawa krawędź: nr ${right.join(', ')} od dołu`) : '', top.length ? both(`top edge no. ${top.join(', ')} from the left`, `górna krawędź: nr ${top.join(', ')} od lewej`) : '', corner ? both('the top right corner', 'prawy górny róg') : ''].filter(Boolean).join('; ');
}
