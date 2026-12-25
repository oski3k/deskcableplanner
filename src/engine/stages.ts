/** Kolejne zlecenia, których wyniki odbiera etap, zawsze według kolejności zleceń. `jobs` pytamy o następne dopiero wtedy, gdy ma je kto wziąć; bywa wśród nich cały osobny etap.
 * `take` dostaje wyniki po kolei, a gdy zwróci true, reszta zleceń przepada. Zlecenie wzięte naprzód widzi więc stan sprzed odebrania wyników. */
export interface Ask<J, R> { jobs: Iterable<J | Stage<J, R, unknown>>; take(r: any, i: number): boolean | void; /** ile zleceń już policzono, do paska postępu */ tick?(done: number): void }
/** Etap liczenia: mówi, co policzyć, ale nie gdzie. Ten sam etap wykonuje `run` tutaj, po kolei, albo `Pool` w kilku workerach, z tym samym wynikiem. */
export type Stage<J, R, T> = Generator<Ask<J, R>, T, void>;
export const isStage = <J, R>(j: J | Stage<J, R, unknown>): j is Stage<J, R, unknown> => typeof (j as { next?: unknown }).next === 'function';

export function run<J, R, T>(s: Stage<J, R, T>, work: (j: J) => R): T {
  for (;;) {
    const q = s.next(); if (q.done) return q.value;
    let i = 0; for (const j of q.value.jobs) { const r = isStage(j) ? run(j, work) : work(j); q.value.tick?.(i + 1); if (q.value.take(r, i++)) break; }
  }
}
