import type { SystemPack } from '../systems/types';

type Kind = Pick<SystemPack['screw'], 'length' | 'seat' | 'margin' | 'lengths'>;
/** Wkręt do blatu tej grubości. enters: ile wchodzi w blat; safe: czy zostaje pod czubkiem dość drewna. Zwykły, jeśli się mieści, inaczej najdłuższy bezpieczny, a gdy żaden nie jest bezpieczny, najkrótszy. */
export function screwFor(q: Kind, thickness: number): { length: number; enters: number; safe: boolean } {
  const ok = (l: number) => l - q.seat + q.margin <= thickness, fit = q.lengths.filter(l => l < q.length && ok(l)), length = ok(q.length) ? q.length : fit.length ? Math.max(...fit) : Math.min(q.length, ...q.lengths);
  return { length, enters: length - q.seat, safe: ok(length) };
}
/** Co dopisać przy wkręcie innym niż zwykle albo niebezpiecznym. Pusto, gdy nie ma o czym mówić. */
export function screwNote(q: Kind, thickness: number): string {
  const s = screwFor(q, thickness); if (!s.safe) return `It may go through: even this shortest listed screw enters about ${s.enters} mm of a ${thickness} mm desktop. Do not drive it before you test the depth.`;
  return s.length === q.length ? '' : `Not longer: the desktop is only ${thickness} mm thick, and this screw enters about ${s.enters} mm of it.`;
}
