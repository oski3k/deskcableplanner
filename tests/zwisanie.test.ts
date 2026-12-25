import { describe, expect, it } from 'vitest';
import { solve } from '../src/engine/solve';
import type { P3 } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject } from './random';

/** Luźny odcinek pod blatem, od wylotu kanału do wtyczki, krawędzi albo zejścia. */
const last = (l: P3[]) => Math.hypot(l[l.length - 1][0] - l[l.length - 2][0], l[l.length - 1][1] - l[l.length - 2][1]);

describe('kable na styk nie wiszą pod blatem', () => {
  it('kabel, któremu wystarcza długości, idzie kanałem, choć na skos miałby trochę więcej luzu', () => {
    const p = mixedProject(401), s = solve(p, undefined, 2).solutions[0], r = s.routes.find(q => q.id === 'k1')!, c = p.cables.find(q => q.id === 'k1')!;
    expect(validate(p, s, multiboard)).toEqual([]); expect(c.owned!).toBeGreaterThanOrEqual(r.length);
    // odkąd kanał omija pole, pod którym płytki nie da się przykręcić, idzie nim 400 mm zamiast 725, a kabel jest dłuższy o 41 mm; luzem dalej wisi najwyżej 73 mm
    expect(r.channelLength).toBeGreaterThan(300); expect(Math.max(last(r.startFree), last([...r.endFree].reverse()))).toBeLessThan(300);
  });
  it('długi odcinek luzem jest zawsze wymieniony w uwagach', () => {
    for (const i of [401, 408, 409]) {
      const p = mixedProject(i), s = solve(p, undefined, 2).solutions[0], long = s.routes.filter(r => !r.direct && Math.max(last(r.startFree), last([...r.endFree].reverse())) > 300).map(r => r.id).sort();
      expect([...(s.issues.find(q => q.code === 'hanging')?.refs ?? [])].sort(), `biurko ${i}`).toEqual(long);
    }
  });
});
