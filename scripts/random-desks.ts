/** Quick check of random desks: vite-node scripts/random-desks.ts [from] [to] [seeds] [strict|mixed|tied] [smart]
 * “strict” adds owned cable lengths, chosen places and desks without a strip, and “mixed” also angles, risers and arms. “tied” ties cables into bundles.
 * “smart” switches to the layout divided by the sides of the desk. The summary shows how many shared channel cells hold cables from different sides. */
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { cableGroups, mixing } from '../src/engine/groups';
import { liveBundles } from '../src/engine/bundles';
import { mixedProject, randomProject, strictProject, tiedProject } from '../tests/helpers/random-desks';
const [a, b, n] = process.argv.slice(2).filter(q => /^\d+$/.test(q)).map(Number);
const codes: Record<string, number> = {}, errs: string[] = []; let want = 0, got = 0, sol = 0, cab = 0, bad = 0, max = 0, mixed = 0, shared = 0, chan = 0; const t = Date.now();
for (let i = a; i < b; i++) {
  const p = (process.argv.includes('tied') ? tiedProject : process.argv.includes('mixed') ? mixedProject : process.argv.includes('strict') ? strictProject : randomProject)(i); if (process.argv.includes('smart')) p.rules.mode = 'smart'; const t0 = Date.now(), r = solve(p, undefined, n || 2); max = Math.max(max, Date.now() - t0);
  for (const s of r.solutions.flatMap(v => [v, v.twin!])) { sol++; const e = validate(p, s, multiboard); if (e.length) { bad++; errs.push(`#${i} ${s.id} W${s.width}: ${e.slice(0, 3).join('; ')}`); } }
  const s = r.solutions[0], x = mixing(cableGroups(p), s?.routes ?? []); mixed += x.mixed; shared += x.shared; chan += x.all; cab += p.cables.length; want += liveBundles(p).reduce((q, b) => q + b.cables.length, 0); got += s?.bundles.reduce((q, b) => q + b.cables.length, 0) ?? 0; for (const f of s?.failed ?? []) codes[f.issue.code] = (codes[f.issue.code] ?? 0) + 1; for (const q of s?.issues ?? []) if (q.level === 'error') codes['!' + q.code] = (codes['!' + q.code] ?? 0) + 1;
}
console.log(`${a}-${b}: ${sol} layouts, ${bad} invalid, ${cab} cables, ${Date.now() - t} ms, longest ${max} ms${want ? `, tied ${got} of ${want}` : ''}, cells with cables from different sides ${mixed}, shared ${shared}, all ${chan}`, JSON.stringify(codes)); console.log(errs.slice(0, 14).join('\n'));
