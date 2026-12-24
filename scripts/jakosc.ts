/** Porównanie jakości układów po zmianie algorytmu: vite-node scripts/jakosc.ts [od] [do] */
import { solve } from '../src/engine/solve';
import { smallProject } from '../src/data/sample';
import { benchProject } from '../tests/biurko';
import { randomProject } from '../tests/random';
const [a, b] = process.argv.slice(2).filter(q => /^\d+$/.test(q)).map(Number);
let len = 0, chan = 0, bends = 0, parts = 0, mass = 0, fail = 0, n = 0, vars = 0;
for (const p of [...(a ? [] : [benchProject(), smallProject()]), ...Array.from({ length: b - a }, (_, i) => randomProject(a + i))]) { const r = solve(p, undefined, 8), s = r.solutions[0]; n++; vars += r.solutions.length; len += s.metrics.cableLength; chan += s.routes.reduce((q, x) => q + x.channelLength, 0); bends += s.metrics.bends; parts += s.channels.length; mass += s.channels.reduce((q, c) => q + c.mass, 0); fail += s.failed.length; }
console.log(JSON.stringify({ n, len: Math.round(len / n), chan: Math.round(chan / n), bends: +(bends / n).toFixed(2), kanaly: +(parts / n).toFixed(2), masa: Math.round(mass / n), warianty: +(vars / n).toFixed(2), fail }));
