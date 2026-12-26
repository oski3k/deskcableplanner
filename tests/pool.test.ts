import { expect, test } from 'vitest';
import { crew, Pool, serve, solvePooled, type Helper } from '../src/engine/pool';
import { solve } from '../src/engine/solve';
import { run, type Stage } from '../src/engine/stages';
import type { Project } from '../src/engine/types';
import { rng } from '../src/engine/util';
import { randomProject, strictProject, tiedProject } from './helpers/random-desks';

/** A stand-in for a worker: copies messages like the browser does and answers with a random delay. `fail` breaks it at that job, and `mute` makes it never report in. */
function fake(rand: () => number, o: { fail?: number; mute?: boolean } = {}): Helper & { dead: boolean } {
  let k = 0; const h: Helper & { dead: boolean } = { dead: false, onmessage: null, onerror: null, terminate() { h.dead = true; }, postMessage(m: unknown) {
    const data = structuredClone(m); if (o.mute) return; setTimeout(() => { if (h.dead) return; if (k++ === o.fail) h.onerror?.call(h as never, {} as ErrorEvent); else take(data as never); }, rand() * 12);
  } };
  const take = serve(m => { const data = structuredClone(m); setTimeout(() => { if (!h.dead) h.onmessage?.call(h as never, { data } as MessageEvent); }, rand() * 12); }); return h;
}
const small = (p: Project) => { p.rules.mode = 'smart'; return p; };

test.each([['random', randomProject(4)], ['strict', small(strictProject(4))], ['tied', tiedProject(4)]] as const)('the pool gives the same result as computing in order: %s', async (_, p) => {
  const r = rng(5), l = Array.from({ length: 4 }, () => fake(r)), marks: number[] = [];
  expect(JSON.stringify(await solvePooled(p, l, v => marks.push(v), 2))).toBe(JSON.stringify(solve(p, undefined, 2)));
  expect(l.every(h => h.dead)).toBe(true);
  // the bar grows and reaches the end
  expect(marks.length).toBeGreaterThan(15); expect(marks.every((v, i) => !i || v > marks[i - 1])).toBe(true); expect(marks[marks.length - 1]).toBe(1);
});
test('a helper that died does not spoil the result, and when all die, the layout is computed without them', async () => {
  const p = randomProject(4), r = rng(9), want = JSON.stringify(solve(p, undefined, 1));
  expect(JSON.stringify(await solvePooled(p, [fake(r, { fail: 3 }), fake(r), fake(r)], undefined, 1))).toBe(want);
  expect(JSON.stringify(await solvePooled(p, [fake(r, { fail: 0 }), fake(r, { fail: 4 })], undefined, 1))).toBe(want);
  expect(JSON.stringify(await solvePooled(p, [fake(r, { mute: true })], undefined, 1))).toBe(want);
  expect(JSON.stringify(await solvePooled(p, [], undefined, 1))).toBe(want);
});

/** A trial stage: numbers to collect, interrupted at the first one divisible by seven, with a separate stage inside. */
function* counting(log: number[]): Stage<number, number, number> {
  const inner = function* (a: number): Stage<number, number, number> { let k = 0; yield { jobs: [a, a + 1, a + 2], take: (r: number) => { k += r; } }; return k; }; let sum = 0;
  yield { jobs: [inner(1), inner(10), inner(100)], take: (r: number) => { log.push(r); sum += r; } };
  yield { jobs: (function* () { for (let k = 1; ; k++) yield k; })(), take: (r: number) => { log.push(r); return r % 7 === 0; } };
  yield { jobs: [], take: () => { throw new Error('nothing to collect'); } }; return sum;
}
test('a stage in the pool receives results in the same order, and a job error is not lost', async () => {
  const helper = (d: number): Helper => { const h: Helper = { onmessage: null, onerror: null, terminate() { /* nothing */ }, postMessage(m: { id: number; job: number }) { setTimeout(() => h.onmessage?.call(h as never, { data: 'id' in m ? { id: m.id, made: m.job * 2 } : { ready: true } } as MessageEvent), d / ((m.job ?? 0) + 1)); } }; return h; };
  const a: number[] = [], b: number[] = [], pool = new Pool<number, number>([helper(20), helper(3), helper(9)], {} as Project, j => j * 2);
  expect(await pool.run(counting(a))).toBe(run(counting(b), j => j * 2)); expect(a).toEqual(b); pool.close();
  const lone = new Pool<number, number>([], {} as Project, () => { throw new Error('broken'); }); await expect(lone.run(counting([]))).rejects.toThrow('broken'); lone.close();
});
test('the number of helpers leaves a core for the interface', () => {
  expect([1, 2, 3, 4, 8, 32].map(n => crew({ hardwareConcurrency: n }))).toEqual([0, 0, 2, 3, 6, 6]);
  expect(crew({ hardwareConcurrency: 8, userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile' })).toBe(3); expect(crew({})).toBe(0);
});
