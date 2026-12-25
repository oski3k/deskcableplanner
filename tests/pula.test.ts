import { expect, test } from 'vitest';
import { crew, Pool, serve, solvePooled, type Helper } from '../src/engine/pool';
import { solve } from '../src/engine/solve';
import { run, type Stage } from '../src/engine/stages';
import type { Project } from '../src/engine/types';
import { rng } from '../src/engine/util';
import { randomProject, strictProject, tiedProject } from './random';

/** Atrapa workera: kopiuje wiadomości tak jak przeglądarka i odpowiada z losowym opóźnieniem. `fail` psuje ją przy tym zleceniu, a `mute` sprawia, że nie zgłosi się wcale. */
function fake(rand: () => number, o: { fail?: number; mute?: boolean } = {}): Helper & { dead: boolean } {
  let k = 0; const h: Helper & { dead: boolean } = { dead: false, onmessage: null, onerror: null, terminate() { h.dead = true; }, postMessage(m: unknown) {
    const data = structuredClone(m); if (o.mute) return; setTimeout(() => { if (h.dead) return; if (k++ === o.fail) h.onerror?.call(h as never, {} as ErrorEvent); else take(data as never); }, rand() * 12);
  } };
  const take = serve(m => { const data = structuredClone(m); setTimeout(() => { if (!h.dead) h.onmessage?.call(h as never, { data } as MessageEvent); }, rand() * 12); }); return h;
}
const small = (p: Project) => { p.rules.mode = 'smart'; return p; };

test.each([['losowe', randomProject(4)], ['ścisłe', small(strictProject(4))], ['spięte', tiedProject(4)]] as const)('pula daje ten sam wynik co liczenie po kolei: %s', async (_, p) => {
  const r = rng(5), l = Array.from({ length: 4 }, () => fake(r)), marks: number[] = [];
  expect(JSON.stringify(await solvePooled(p, l, v => marks.push(v), 2))).toBe(JSON.stringify(solve(p, undefined, 2)));
  expect(l.every(h => h.dead)).toBe(true);
  // pasek rośnie i dochodzi do końca
  expect(marks.length).toBeGreaterThan(15); expect(marks.every((v, i) => !i || v > marks[i - 1])).toBe(true); expect(marks[marks.length - 1]).toBe(1);
});
test('pomocnik, który padł, nie psuje wyniku, a gdy padną wszyscy, układ liczy się bez nich', async () => {
  const p = randomProject(4), r = rng(9), want = JSON.stringify(solve(p, undefined, 1));
  expect(JSON.stringify(await solvePooled(p, [fake(r, { fail: 3 }), fake(r), fake(r)], undefined, 1))).toBe(want);
  expect(JSON.stringify(await solvePooled(p, [fake(r, { fail: 0 }), fake(r, { fail: 4 })], undefined, 1))).toBe(want);
  expect(JSON.stringify(await solvePooled(p, [fake(r, { mute: true })], undefined, 1))).toBe(want);
  expect(JSON.stringify(await solvePooled(p, [], undefined, 1))).toBe(want);
});

/** Etap próbny: liczby do zebrania, przerwane na pierwszej podzielnej przez siedem, a w środku osobny etap. */
function* counting(log: number[]): Stage<number, number, number> {
  const inner = function* (a: number): Stage<number, number, number> { let k = 0; yield { jobs: [a, a + 1, a + 2], take: (r: number) => { k += r; } }; return k; }; let sum = 0;
  yield { jobs: [inner(1), inner(10), inner(100)], take: (r: number) => { log.push(r); sum += r; } };
  yield { jobs: (function* () { for (let k = 1; ; k++) yield k; })(), take: (r: number) => { log.push(r); return r % 7 === 0; } };
  yield { jobs: [], take: () => { throw new Error('nic do odebrania'); } }; return sum;
}
test('etap w puli odbiera wyniki w tej samej kolejności, a błąd zlecenia nie ginie', async () => {
  const helper = (d: number): Helper => { const h: Helper = { onmessage: null, onerror: null, terminate() { /* nic */ }, postMessage(m: { id: number; job: number }) { setTimeout(() => h.onmessage?.call(h as never, { data: 'id' in m ? { id: m.id, made: m.job * 2 } : { ready: true } } as MessageEvent), d / ((m.job ?? 0) + 1)); } }; return h; };
  const a: number[] = [], b: number[] = [], pool = new Pool<number, number>([helper(20), helper(3), helper(9)], {} as Project, j => j * 2);
  expect(await pool.run(counting(a))).toBe(run(counting(b), j => j * 2)); expect(a).toEqual(b); pool.close();
  const lone = new Pool<number, number>([], {} as Project, () => { throw new Error('zepsute'); }); await expect(lone.run(counting([]))).rejects.toThrow('zepsute'); lone.close();
});
test('liczba pomocników zostawia rdzeń dla interfejsu', () => {
  expect([1, 2, 3, 4, 8, 32].map(n => crew({ hardwareConcurrency: n }))).toEqual([0, 0, 2, 3, 6, 6]);
  expect(crew({ hardwareConcurrency: 8, userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile' })).toBe(3); expect(crew({})).toBe(0);
});
