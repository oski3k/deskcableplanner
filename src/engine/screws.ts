import type { SystemPack } from '../systems/types';
import { both } from '../i18n/both';

type Kind = Pick<SystemPack['screw'], 'length' | 'seat' | 'margin' | 'lengths'>;
/** A screw for a desktop of this thickness. enters: how far it goes into the desktop; safe: whether enough wood is left under the tip. The usual one if it fits, otherwise the longest safe one, and if none is safe, the shortest. */
export function screwFor(q: Kind, thickness: number): { length: number; enters: number; safe: boolean } {
  const ok = (l: number) => l - q.seat + q.margin <= thickness, fit = q.lengths.filter(l => l < q.length && ok(l)), length = ok(q.length) ? q.length : fit.length ? Math.max(...fit) : Math.min(q.length, ...q.lengths);
  return { length, enters: length - q.seat, safe: ok(length) };
}
/** What to fix a part with when no screw is safe. We do not know the load capacity, so we do not give one. */
export const GLUE = { name: both('Adhesive mounting', 'Mocowanie klejone'), like: both('for example strong double-sided tape', 'na przykład mocna taśma dwustronna'), test: both('We have no load rating for it, so test how it holds before you hang anything.', 'Nie znamy jego nośności, więc zanim cokolwiek powiesisz, sprawdź, jak trzyma.') };
export const STICK = both(`Use adhesive mounting instead, ${GLUE.like}. ${GLUE.test}`, `Zamiast tego użyj mocowania klejonego (${GLUE.like}). ${GLUE.test}`);
/** Why even the shortest screw is too long. */
export const tooLong = (q: Kind, thickness: number) => { const s = screwFor(q, thickness), left = Math.round((thickness - s.enters) * 10) / 10; return both(`even the shortest listed screw, ${s.length} mm, enters about ${s.enters} mm, so ${left > 0 ? `only about ${left} mm of wood is left under the tip` : 'the tip would come through'}`, `nawet najkrótszy wkręt z listy, ${s.length} mm, wchodzi na około ${s.enters} mm, więc ${left > 0 ? `pod czubkiem zostaje tylko około ${left} mm drewna` : 'czubek wyszedłby na wylot'}`); };
/** What to add for a screw that is unusual or unsafe. Empty when there is nothing to say. */
export function screwNote(q: Kind, thickness: number): string {
  const s = screwFor(q, thickness); if (!s.safe) return both(`Do not drive screws into this ${thickness} mm desktop: ${tooLong(q, thickness)}. ${STICK}`, `Nie wkręcaj wkrętów w ten blat o grubości ${thickness} mm: ${tooLong(q, thickness)}. ${STICK}`);
  return s.length === q.length ? '' : both(`Not longer: the desktop is only ${thickness} mm thick, and this screw enters about ${s.enters} mm of it.`, `Nie dłuższy: blat ma tylko ${thickness} mm grubości, a ten wkręt wchodzi w niego na około ${s.enters} mm.`);
}
