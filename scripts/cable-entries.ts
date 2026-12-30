/** Whether cables leave their channels naturally: vite-node scripts/cable-entries.ts [from] [to] [strict|mixed|tied]. Without numbers it checks the example cable by cable. */
import { inLang } from '../src/i18n/lang';
import { creatorProject } from '../src/data/sample';
import { buildGrid } from '../src/engine/grid';
import { mouths, type Mouth } from '../src/engine/mouths';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { benchProject } from '../tests/helpers/bench-desk';
import { mixedProject, randomProject, strictProject, tiedProject } from '../tests/helpers/random-desks';
const args = process.argv.slice(2), [a, b] = args.filter(q => /^\d+$/.test(q)).map(Number), make = args.includes('tied') ? tiedProject : args.includes('mixed') ? mixedProject : args.includes('strict') ? strictProject : randomProject;
const say = (l: Mouth[]) => { const t = l.filter(q => q.turn !== null); return `cable mouths ${l.length}, over a channel ${l.filter(q => q.over).length} (cells ${l.reduce((s, q) => s + q.over, 0)}), deviation >45° ${t.filter(q => q.turn! > 46).length}, >75° ${t.filter(q => q.turn! > 75).length}, backwards ${t.filter(q => q.turn! > 105).length}`; };
if (a === undefined) for (const p of [creatorProject(), benchProject()]) {
  const t = Date.now(), r = solve(p), g = buildGrid(p, multiboard); console.log(`== ${p.name} ${Date.now() - t} ms`);
  for (const s of r.solutions) { const l = mouths(g, s.routes, s.channels, s.width); console.log(`${s.id} ${inLang(s.title)} ok=${s.ok} check ${validate(p, s, multiboard).length}, channel ${s.channels.reduce((q, c) => q + c.cells.length, 0)} cells, parts ${s.channels.length}, cables ${Math.round(s.metrics.cableLength)}: ${say(l)}`);
    for (const q of l) if (q.over || (q.turn ?? 0) > 46) { const c = p.cables.find(o => o.id === q.cable)!; console.log(`   ${q.cable} ${c.name} at ${(q.end === 'a' ? c.from : c.to).device}: over ${q.over}, ${q.turn === null ? '-' : Math.round(q.turn)}°`); } }
} else { const all: Mouth[] = []; let fail = 0, wrong = 0, len = 0, cells = 0; const t = Date.now(); for (let i = a; i < b; i++) { const p = make(i), s = solve(p, undefined, 2).solutions[0]; if (!s) continue; fail += s.failed.length; wrong += validate(p, s, multiboard).length; len += s.metrics.cableLength; cells += s.channels.reduce((q, c) => q + c.cells.length, 0); all.push(...mouths(buildGrid(p, multiboard), s.routes, s.channels, s.width)); } console.log(`${a}-${b}: ${say(all)}; unrouted ${fail}, errors ${wrong}, cables ${Math.round(len)}, cells ${cells}, ${Date.now() - t} ms`); }
