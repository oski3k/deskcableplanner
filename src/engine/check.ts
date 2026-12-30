import type { SystemPack } from '../systems/types';
import type { Project, Solution, SolveResult } from './types';
import { validate } from './validate';
import { both } from '../i18n/both';

/** The last check before a result is shown: variants with an error are dropped, and if there are no others, the result is clearly marked. */
export function checked(pr: Project, r: SolveResult, pack: SystemPack): SolveResult {
  // a bad variant with the other grid disappears, and the layout keeps the one that is good
  const sound = (s: Solution): Solution => (s.twin && validate(pr, s.twin, pack).length ? { ...s, twin: null } : s);
  const l = r.solutions.map(s => ({ s, e: validate(pr, s, pack) })), good = l.filter(q => !q.e.length);
  if (good.length || !l.length) return { ...r, solutions: good.map(q => sound(q.s)) };
  const { s, e } = l[0];
  return { ...r, solutions: [{ ...s, twin: null, ok: false, issues: [{ level: 'error', code: 'check', text: both(`The final check found a fault in this layout, so do not print it: ${e.slice(0, 3).join('; ')}.`, `Końcowa kontrola znalazła błąd w tym układzie, więc go nie drukuj: ${e.slice(0, 3).join('; ')}.`), fix: both('Change the rules or move a device, then route again.', 'Zmień zasady albo przesuń urządzenie, a potem wyznacz trasy ponownie.') }, ...s.issues] }] };
}
