import { expect, it } from 'vitest';
import { solve } from '../../src/engine/solve';
import { validate } from '../../src/engine/validate';
import { multiboard } from '../../src/systems/multiboard';
import { mixedProject, randomProject, strictProject, tiedProject } from './random-desks';

/** Every random-N file checks its own share, so vitest computes them in parallel. 320 desks in total. */
export function randomDesks(from: number, count: number) {
  it(`random desks ${from}–${from + count - 1}: no collisions, gaps or overfilling`, () => {
    let routed = 0, cables = 0;
    for (let i = from; i < from + count; i++) {
      const p = randomProject(i), r = solve(p, undefined, 2);
      expect(r.solutions.length, `desk ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) expect(validate(p, s, multiboard), `desk ${i}, ${s.id}`).toEqual([]);
      cables += p.cables.length; routed += r.solutions[0].routes.length;
      for (const f of r.solutions[0].failed) { expect(f.issue.text.length).toBeGreaterThan(20); }
    }
    expect(routed / cables).toBeGreaterThan(0.95);
  }, 240000);
}

/** Desks with their own cable lengths, chosen places and no strip. A cable that is too short must be named, and the rest of the layout correct. */
export function strictDesks(from: number, count: number) {
  it(`strict desks ${from}–${from + count - 1}: lengths and places respected or reported`, () => {
    for (let i = from; i < from + count; i++) {
      const p = strictProject(i), r = solve(p, undefined, 2); expect(r.solutions.length, `desk ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) { expect(validate(p, s, multiboard), `desk ${i}, ${s.id}`).toEqual([]); expect(s.failed.map(f => f.issue.code), `desk ${i}`).not.toContain('no-start'); }
    }
  }, 240000);
}

/** Angles, risers and arms together with lengths and places. */
export function mixedDesks(from: number, count: number) {
  it(`mixed desks ${from}–${from + count - 1}: angled devices, lengths and places at once`, () => {
    for (let i = from; i < from + count; i++) {
      const p = mixedProject(i), r = solve(p, undefined, 2); expect(r.solutions.length, `desk ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) expect(validate(p, s, multiboard), `desk ${i}, ${s.id}`).toEqual([]);
    }
  }, 240000);
}

/** Cables tied into bundles, also at a computer with six cables. A cable outside its bundle must be named. */
export function tiedDesks(from: number, count: number) {
  it(`tied desks ${from}–${from + count - 1}: the shared path of every bundle`, () => {
    let tied = 0;
    for (let i = from; i < from + count; i++) {
      const p = tiedProject(i), r = solve(p, undefined, 2); expect(r.solutions.length, `desk ${i}`).toBeGreaterThan(0); tied += r.solutions[0].bundles.length;
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) expect(validate(p, s, multiboard), `desk ${i}, ${s.id}`).toEqual([]);
    }
    expect(tied).toBeGreaterThan(0);
  }, 240000);
}
