/** Ile kabla widać: vite-node scripts/widocznosc.ts [od] [do] [scisle|mieszane|spiete]. Bez liczb sprawdza przykład, a słowo tidy, shortest, bends, filament lub easy wybiera jeden cel.
 * Liczy z samej geometrii tras: droga w bok po blacie, odcinki luzem pod blatem, kable poza kanałami i wszystko, co wystaje poza obrys biurka. */
import { sampleProject } from '../src/data/sample';
import { buildGrid, notchRect } from '../src/engine/grid';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import type { P3, Preference, Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject, randomProject, strictProject, tiedProject } from '../tests/random';
const args = process.argv.slice(2), [a, b] = args.filter(q => /^\d+$/.test(q)).map(Number), full = a === undefined;
const flat = (p: P3, q: P3) => Math.hypot(p[0] - q[0], p[1] - q[1]);
interface Row { id: string; name: string; why: string; top: number; open: number; out: number; chan: number; len: number }
function look(pr: Project, s: Solution): Row[] {
  const t = pr.desk.thickness, { width: W, depth: D, wallGap } = pr.desk, n = notchRect(pr), shapes = cableShapes(pr, s, buildGrid(pr, multiboard), multiboard);
  return s.routes.map(r => {
    const c = pr.cables.find(q => q.id === r.id)!, zone = (id: string) => pr.devices.find(d => d.id === id)!.zone; let top = 0, open = 0, out = 0;
    for (const l of [r.startFree, r.endFree]) l.forEach((q, i) => { if (!i) return; const p = l[i - 1]; if (Math.min(p[2], q[2]) >= t - 1) top += flat(p, q); else if (Math.max(p[2], q[2]) < 0 && Math.min(p[2], q[2]) > -120) open += flat(p, q); });
    // to, co naprawdę widać na modelu: kabel pod blatem nie może wyjść przed przednią krawędź ani w wycięcie blatu L, a z boku i z tyłu najwyżej na szczelinę
    const own = [c.from.device, c.to.device].some(id => ['floor', 'wall'].includes(zone(id)));
    for (const q of shapes.get(r.id) ?? []) { if (q[2] > 0 || q[2] < -120) continue; const far = Math.max(-q[1], q[1] - D - wallGap, -q[0] - 20, q[0] - W - 20, n ? Math.min(q[0] - n.x, n.x + n.w - q[0], q[1] - n.y, n.y + n.d - q[1]) : -1); if (!own || q[1] < 0) out = Math.max(out, far); }
    return { id: r.id, name: c.name, why: r.direct ? r.why ?? '?' : '', top, open, out, chan: r.channelLength, len: r.length };
  });
}
const R = Math.round, sum = (l: Row[], k: 'top' | 'open' | 'chan' | 'len') => R(l.reduce((q, r) => q + r[k], 0));
const GOALS: Preference[] = ['tidy', 'shortest', 'bends', 'filament', 'easy'], goals = GOALS.filter(g => args.includes(g));
if (full) for (const preference of goals.length ? goals : GOALS) {
  const pr = sampleProject(); pr.rules = { ...pr.rules, preference }; const t0 = Date.now(), res = solve(pr);
  for (const s of res.solutions) {
    const l = look(pr, s); console.log(`\n== ${preference} ${s.id} W${s.width} ok=${s.ok} ${Date.now() - t0} ms, kabli ${s.routes.length}/${pr.cables.length}, kontrola: ${validate(pr, s, multiboard).length}, kanał ${sum(l, 'chan')}, po blacie ${sum(l, 'top')}, luzem ${sum(l, 'open')}, długość ${sum(l, 'len')}`);
    for (const r of l) console.log(`  ${r.id.padEnd(4)}${r.name.padEnd(28)}${r.why.padEnd(8)} blat ${String(R(r.top)).padStart(5)}  luzem ${String(R(r.open)).padStart(5)}  kanał ${String(R(r.chan)).padStart(5)}  razem ${String(R(r.len)).padStart(5)}${r.out > 1 ? `  WYSTAJE ${R(r.out)}` : ''}`);
    for (const i of s.issues) if (i.level !== 'info' || ['on-desk', 'side-exit', 'cut'].includes(i.code)) console.log(`  [${i.level}] ${i.code}: ${i.text.pl}`);
  }
} else {
  const make = args.includes('spiete') ? tiedProject : args.includes('mieszane') ? mixedProject : args.includes('scisle') ? strictProject : randomProject, why: Record<string, number> = {}, bad: string[] = []; let all: Row[] = [], want = 0, wrong = 0;
  for (let i = a; i < b; i++) { const pr = make(i), s = solve(pr, undefined, 2).solutions[0]; if (!s) { bad.push(`#${i} brak układu`); continue; } const l = look(pr, s); all = all.concat(l); want += pr.cables.length; wrong += validate(pr, s, multiboard).length;
    for (const r of l) { why[r.why || 'kanał'] = (why[r.why || 'kanał'] ?? 0) + 1; if (r.out > 1 || (!r.why && (r.top > 600 || r.open > 400))) bad.push(`#${i} ${r.id} ${r.name}: blat ${R(r.top)}, luzem ${R(r.open)}, wystaje ${R(Math.max(0, r.out))}`); } }
  const u = all.filter(r => !r.why); console.log(`${a}-${b}: ułożone ${all.length}/${want}, błędy kontroli ${wrong}, ${JSON.stringify(why)}; na kabel w kanale: blat ${R(sum(u, 'top') / u.length)}, luzem ${R(sum(u, 'open') / u.length)}, kanał ${R(sum(u, 'chan') / u.length)}`); console.log(bad.slice(0, 40).join('\n'));
}
