import { expect, it } from 'vitest';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { randomProject } from './random';

/** Każdy plik losowe-N sprawdza swój kawałek, dzięki czemu vitest liczy je równolegle. Razem 320 biurek. */
export function randomDesks(from: number, count: number) {
  it(`losowe biurka ${from}–${from + count - 1}: bez kolizji, przerw i przepełnień`, () => {
    let routed = 0, cables = 0;
    for (let i = from; i < from + count; i++) {
      const p = randomProject(i), r = solve(p, undefined, 2);
      expect(r.solutions.length, `biurko ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions) expect(validate(p, s, multiboard), `biurko ${i}, ${s.id}`).toEqual([]);
      cables += p.cables.length; routed += r.solutions[0].routes.length;
      for (const f of r.solutions[0].failed) { expect(f.issue.text.pl.length).toBeGreaterThan(20); expect(f.issue.text.en.length).toBeGreaterThan(20); }
    }
    expect(routed / cables).toBeGreaterThan(0.95);
  }, 240000);
}
