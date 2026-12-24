import { expect, it } from 'vitest';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject, randomProject, strictProject, tiedProject } from './random';

/** Każdy plik losowe-N sprawdza swój kawałek, dzięki czemu vitest liczy je równolegle. Razem 320 biurek. */
export function randomDesks(from: number, count: number) {
  it(`losowe biurka ${from}–${from + count - 1}: bez kolizji, przerw i przepełnień`, () => {
    let routed = 0, cables = 0;
    for (let i = from; i < from + count; i++) {
      const p = randomProject(i), r = solve(p, undefined, 2);
      expect(r.solutions.length, `biurko ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) expect(validate(p, s, multiboard), `biurko ${i}, ${s.id}`).toEqual([]);
      cables += p.cables.length; routed += r.solutions[0].routes.length;
      for (const f of r.solutions[0].failed) { expect(f.issue.text.pl.length).toBeGreaterThan(20); expect(f.issue.text.en.length).toBeGreaterThan(20); }
    }
    expect(routed / cables).toBeGreaterThan(0.95);
  }, 240000);
}

/** Biurka z własnymi długościami kabli, wskazanymi miejscami i bez listwy. Za krótki kabel musi być nazwany, a reszta układu poprawna. */
export function strictDesks(from: number, count: number) {
  it(`ścisłe biurka ${from}–${from + count - 1}: długości i miejsca dotrzymane albo zgłoszone`, () => {
    for (let i = from; i < from + count; i++) {
      const p = strictProject(i), r = solve(p, undefined, 2); expect(r.solutions.length, `biurko ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) { expect(validate(p, s, multiboard), `biurko ${i}, ${s.id}`).toEqual([]); expect(s.failed.map(f => f.issue.code), `biurko ${i}`).not.toContain('no-start'); }
    }
  }, 240000);
}

/** Kąty, podniesienia i ramiona razem z długościami i miejscami. */
export function mixedDesks(from: number, count: number) {
  it(`mieszane biurka ${from}–${from + count - 1}: sprzęt pod kątem, długości i miejsca naraz`, () => {
    for (let i = from; i < from + count; i++) {
      const p = mixedProject(i), r = solve(p, undefined, 2); expect(r.solutions.length, `biurko ${i}`).toBeGreaterThan(0);
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) expect(validate(p, s, multiboard), `biurko ${i}, ${s.id}`).toEqual([]);
    }
  }, 240000);
}

/** Kable spięte w plecionki, także przy komputerze z sześcioma kablami. Kabel poza plecionką musi być nazwany. */
export function tiedDesks(from: number, count: number) {
  it(`spięte biurka ${from}–${from + count - 1}: wspólna droga każdej plecionki`, () => {
    let tied = 0;
    for (let i = from; i < from + count; i++) {
      const p = tiedProject(i), r = solve(p, undefined, 2); expect(r.solutions.length, `biurko ${i}`).toBeGreaterThan(0); tied += r.solutions[0].bundles.length;
      for (const s of r.solutions.flatMap(v => [v, v.twin!])) expect(validate(p, s, multiboard), `biurko ${i}, ${s.id}`).toEqual([]);
    }
    expect(tied).toBeGreaterThan(0);
  }, 240000);
}
