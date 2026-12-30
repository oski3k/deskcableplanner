/** How much cable is visible: vite-node scripts/cable-visibility.ts [from] [to] [strict|mixed|tied]. Without numbers it checks the example, and tidy, shortest, bends, filament or easy selects a single goal.
 * Computed from route geometry alone: sideways runs over the desktop, loose stretches under it, cables outside channels and anything that sticks out past the desk outline. */
import { inLang } from '../src/i18n/lang';
import { creatorProject } from '../src/data/sample';
import { buildGrid, notchRect } from '../src/engine/grid';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import type { P3, Preference, Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject, randomProject, strictProject, tiedProject } from '../tests/helpers/random-desks';
const args = process.argv.slice(2), [a, b] = args.filter(q => /^\d+$/.test(q)).map(Number), full = a === undefined;
const flat = (p: P3, q: P3) => Math.hypot(p[0] - q[0], p[1] - q[1]);
interface Row { id: string; name: string; why: string; top: number; open: number; out: number; chan: number; len: number }
function look(pr: Project, s: Solution): Row[] {
  const t = pr.desk.thickness, { width: W, depth: D, wallGap } = pr.desk, n = notchRect(pr), shapes = cableShapes(pr, s, buildGrid(pr, multiboard), multiboard);
  return s.routes.map(r => {
    const c = pr.cables.find(q => q.id === r.id)!, zone = (id: string) => pr.devices.find(d => d.id === id)!.zone; let top = 0, open = 0, out = 0;
    for (const l of [r.startFree, r.endFree]) l.forEach((q, i) => { if (!i) return; const p = l[i - 1]; if (Math.min(p[2], q[2]) >= t - 1) top += flat(p, q); else if (Math.max(p[2], q[2]) < 0 && Math.min(p[2], q[2]) > -120) open += flat(p, q); });
    // what is really seen in the model: a cable under the desktop must not come out past the front edge or into the cut-out of an L-shaped desk, and at the sides and back at most by the gap
    const own = [c.from.device, c.to.device].some(id => ['floor', 'wall'].includes(zone(id)));
    for (const q of shapes.get(r.id) ?? []) { if (q[2] > 0 || q[2] < -120) continue; const far = Math.max(-q[1], q[1] - D - wallGap, -q[0] - 20, q[0] - W - 20, n ? Math.min(q[0] - n.x, n.x + n.w - q[0], q[1] - n.y, n.y + n.d - q[1]) : -1); if (!own || q[1] < 0) out = Math.max(out, far); }
    return { id: r.id, name: c.name, why: r.direct ? r.why ?? '?' : '', top, open, out, chan: r.channelLength, len: r.length };
  });
}
const R = Math.round, sum = (l: Row[], k: 'top' | 'open' | 'chan' | 'len') => R(l.reduce((q, r) => q + r[k], 0));
const GOALS: Preference[] = ['tidy', 'shortest', 'bends', 'filament', 'easy'], goals = GOALS.filter(g => args.includes(g));
if (full) for (const preference of goals.length ? goals : GOALS) {
  const pr = creatorProject(); pr.rules = { ...pr.rules, preference }; const t0 = Date.now(), res = solve(pr);
  for (const s of res.solutions) {
    const l = look(pr, s); console.log(`\n== ${preference} ${s.id} W${s.width} ok=${s.ok} ${Date.now() - t0} ms, cables ${s.routes.length}/${pr.cables.length}, check: ${validate(pr, s, multiboard).length}, channel ${sum(l, 'chan')}, on the desktop ${sum(l, 'top')}, loose ${sum(l, 'open')}, length ${sum(l, 'len')}`);
    for (const r of l) console.log(`  ${r.id.padEnd(4)}${r.name.padEnd(28)}${r.why.padEnd(8)} desktop ${String(R(r.top)).padStart(5)}  loose ${String(R(r.open)).padStart(5)}  channel ${String(R(r.chan)).padStart(5)}  total ${String(R(r.len)).padStart(5)}${r.out > 1 ? `  STICKS OUT ${R(r.out)}` : ''}`);
    for (const i of s.issues) if (i.level !== 'info' || ['on-desk', 'side-exit', 'cut'].includes(i.code)) console.log(`  [${i.level}] ${i.code}: ${inLang(i.text)}`);
  }
} else {
  const make = args.includes('tied') ? tiedProject : args.includes('mixed') ? mixedProject : args.includes('strict') ? strictProject : randomProject, why: Record<string, number> = {}, bad: string[] = []; let all: Row[] = [], want = 0, wrong = 0;
  for (let i = a; i < b; i++) { const pr = make(i), s = solve(pr, undefined, 2).solutions[0]; if (!s) { bad.push(`#${i} no layout`); continue; } const l = look(pr, s); all = all.concat(l); want += pr.cables.length; wrong += validate(pr, s, multiboard).length;
    for (const r of l) { why[r.why || 'channel'] = (why[r.why || 'channel'] ?? 0) + 1; if (r.out > 1 || (!r.why && (r.top > 600 || r.open > 400))) bad.push(`#${i} ${r.id} ${r.name}: desktop ${R(r.top)}, loose ${R(r.open)}, sticks out ${R(Math.max(0, r.out))}`); } }
  const u = all.filter(r => !r.why); console.log(`${a}-${b}: routed ${all.length}/${want}, check errors ${wrong}, ${JSON.stringify(why)}; per cable in a channel: desktop ${R(sum(u, 'top') / u.length)}, loose ${R(sum(u, 'open') / u.length)}, channel ${R(sum(u, 'chan') / u.length)}`); console.log(bad.slice(0, 40).join('\n'));
}
