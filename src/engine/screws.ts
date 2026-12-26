import type { SystemPack } from '../systems/types';

type Kind = Pick<SystemPack['screw'], 'length' | 'seat' | 'margin' | 'lengths'>;
/** A screw for a desktop of this thickness. enters: how far it goes into the desktop; safe: whether enough wood is left under the tip. The usual one if it fits, otherwise the longest safe one, and if none is safe, the shortest. */
export function screwFor(q: Kind, thickness: number): { length: number; enters: number; safe: boolean } {
  const ok = (l: number) => l - q.seat + q.margin <= thickness, fit = q.lengths.filter(l => l < q.length && ok(l)), length = ok(q.length) ? q.length : fit.length ? Math.max(...fit) : Math.min(q.length, ...q.lengths);
  return { length, enters: length - q.seat, safe: ok(length) };
}
/** What to fix a part with when no screw is safe. We do not know the load capacity, so we do not give one. */
export const GLUE = { name: 'Adhesive mounting', like: 'for example strong double-sided tape', test: 'We have no load rating for it, so test how it holds before you hang anything.' };
export const STICK = `Use adhesive mounting instead, ${GLUE.like}. ${GLUE.test}`;
/** Why even the shortest screw is too long. */
export const tooLong = (q: Kind, thickness: number) => { const s = screwFor(q, thickness), left = Math.round((thickness - s.enters) * 10) / 10; return `even the shortest listed screw, ${s.length} mm, enters about ${s.enters} mm, so ${left > 0 ? `only about ${left} mm of wood is left under the tip` : 'the tip would come through'}`; };
/** What to add for a screw that is unusual or unsafe. Empty when there is nothing to say. */
export function screwNote(q: Kind, thickness: number): string {
  const s = screwFor(q, thickness); if (!s.safe) return `Do not drive screws into this ${thickness} mm desktop: ${tooLong(q, thickness)}. ${STICK}`;
  return s.length === q.length ? '' : `Not longer: the desktop is only ${thickness} mm thick, and this screw enters about ${s.enters} mm of it.`;
}
