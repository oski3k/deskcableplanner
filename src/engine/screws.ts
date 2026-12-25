import type { SystemPack } from '../systems/types';

type Kind = Pick<SystemPack['screw'], 'length' | 'seat' | 'margin' | 'lengths'>;
/** Wkręt do blatu tej grubości. enters: ile wchodzi w blat; safe: czy zostaje pod czubkiem dość drewna. Zwykły, jeśli się mieści, inaczej najdłuższy bezpieczny, a gdy żaden nie jest bezpieczny, najkrótszy. */
export function screwFor(q: Kind, thickness: number): { length: number; enters: number; safe: boolean } {
  const ok = (l: number) => l - q.seat + q.margin <= thickness, fit = q.lengths.filter(l => l < q.length && ok(l)), length = ok(q.length) ? q.length : fit.length ? Math.max(...fit) : Math.min(q.length, ...q.lengths);
  return { length, enters: length - q.seat, safe: ok(length) };
}
/** Czym umocować część, gdy żaden wkręt nie jest bezpieczny. Nośności nie znamy, więc jej nie podajemy. */
export const GLUE = { name: 'Adhesive mounting', like: 'for example strong double-sided tape', test: 'We have no load rating for it, so test how it holds before you hang anything.' };
export const STICK = `Use adhesive mounting instead, ${GLUE.like}. ${GLUE.test}`;
/** Dlaczego nawet najkrótszy wkręt jest za długi. */
export const tooLong = (q: Kind, thickness: number) => { const s = screwFor(q, thickness), left = Math.round((thickness - s.enters) * 10) / 10; return `even the shortest listed screw, ${s.length} mm, enters about ${s.enters} mm, so ${left > 0 ? `only about ${left} mm of wood is left under the tip` : 'the tip would come through'}`; };
/** Co dopisać przy wkręcie innym niż zwykle albo niebezpiecznym. Pusto, gdy nie ma o czym mówić. */
export function screwNote(q: Kind, thickness: number): string {
  const s = screwFor(q, thickness); if (!s.safe) return `Do not drive screws into this ${thickness} mm desktop: ${tooLong(q, thickness)}. ${STICK}`;
  return s.length === q.length ? '' : `Not longer: the desktop is only ${thickness} mm thick, and this screw enters about ${s.enters} mm of it.`;
}
