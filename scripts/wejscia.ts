/** Czy kable naturalnie wychodzą z kanałów: vite-node scripts/wejscia.ts [od] [do] [scisle|mieszane|spiete]. Bez liczb sprawdza przykład kabel po kablu. */
import { sampleProject } from '../src/data/sample';
import { buildGrid } from '../src/engine/grid';
import { mouths, type Mouth } from '../src/engine/mouths';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { benchProject } from '../tests/biurko';
import { mixedProject, randomProject, strictProject, tiedProject } from '../tests/random';
const args = process.argv.slice(2), [a, b] = args.filter(q => /^\d+$/.test(q)).map(Number), make = args.includes('spiete') ? tiedProject : args.includes('mieszane') ? mixedProject : args.includes('scisle') ? strictProject : randomProject;
const say = (l: Mouth[]) => { const t = l.filter(q => q.turn !== null); return `wylotów kabli ${l.length}, nad kanałem ${l.filter(q => q.over).length} (pól ${l.reduce((s, q) => s + q.over, 0)}), odchylenie >45° ${t.filter(q => q.turn! > 46).length}, >75° ${t.filter(q => q.turn! > 75).length}, wstecz ${t.filter(q => q.turn! > 105).length}`; };
if (a === undefined) for (const p of [sampleProject(), benchProject()]) {
  const t = Date.now(), r = solve(p), g = buildGrid(p, multiboard); console.log(`== ${p.name} ${Date.now() - t} ms`);
  for (const s of r.solutions) { const l = mouths(g, s.routes, s.channels, s.width); console.log(`${s.id} ${s.title.pl} ok=${s.ok} kontrola ${validate(p, s, multiboard).length}, kanał ${s.channels.reduce((q, c) => q + c.cells.length, 0)} pól, części ${s.channels.length}, kable ${Math.round(s.metrics.cableLength)}: ${say(l)}`);
    for (const q of l) if (q.over || (q.turn ?? 0) > 46) { const c = p.cables.find(o => o.id === q.cable)!; console.log(`   ${q.cable} ${c.name} przy ${(q.end === 'a' ? c.from : c.to).device}: nad ${q.over}, ${q.turn === null ? '-' : Math.round(q.turn)}°`); } }
} else { const all: Mouth[] = []; let fail = 0, wrong = 0, len = 0, cells = 0; const t = Date.now(); for (let i = a; i < b; i++) { const p = make(i), s = solve(p, undefined, 2).solutions[0]; if (!s) continue; fail += s.failed.length; wrong += validate(p, s, multiboard).length; len += s.metrics.cableLength; cells += s.channels.reduce((q, c) => q + c.cells.length, 0); all.push(...mouths(buildGrid(p, multiboard), s.routes, s.channels, s.width)); } console.log(`${a}-${b}: ${say(all)}; nieułożone ${fail}, błędy ${wrong}, kable ${Math.round(len)}, pola ${cells}, ${Date.now() - t} ms`); }
