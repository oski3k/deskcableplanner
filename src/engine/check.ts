import type { SystemPack } from '../systems/types';
import type { Project, Solution, SolveResult } from './types';
import { T } from './util';
import { validate } from './validate';

/** Ostatnia kontrola przed pokazaniem wyniku: warianty z błędem odpadają, a gdy nie ma innych, wynik jest wyraźnie oznaczony. */
export function checked(pr: Project, r: SolveResult, pack: SystemPack): SolveResult {
  // zły wariant z drugą siatką znika, a układ zostaje z tą, która jest dobra
  const sound = (s: Solution): Solution => (s.twin && validate(pr, s.twin, pack).length ? { ...s, twin: null } : s);
  const l = r.solutions.map(s => ({ s, e: validate(pr, s, pack) })), good = l.filter(q => !q.e.length);
  if (good.length || !l.length) return { ...r, solutions: good.map(q => sound(q.s)) };
  const { s, e } = l[0];
  return { ...r, solutions: [{ ...s, twin: null, ok: false, issues: [{ level: 'error', code: 'check', text: T(`Kontrola znalazła błąd w układzie, więc go nie drukuj: ${e.slice(0, 3).join('; ')}.`, `The final check found a fault in this layout, so do not print it: ${e.slice(0, 3).join('; ')}.`), fix: T('Zmień zasady albo przesuń urządzenie i ułóż ponownie.', 'Change the rules or move a device, then route again.') }, ...s.issues] }] };
}
