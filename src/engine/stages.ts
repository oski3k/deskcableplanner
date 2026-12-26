/** Consecutive jobs whose results the stage takes, always in job order. `jobs` is asked for the next one only when someone can take it; a whole separate stage may be among them.
 * `take` receives the results one by one, and when it returns true, the remaining jobs are discarded. A job taken ahead therefore sees the state from before the results were received. */
export interface Ask<J, R> { jobs: Iterable<J | Stage<J, R, unknown>>; take(r: any, i: number): boolean | void; /** how many jobs have been computed, for the progress bar */ tick?(done: number): void }
/** A computation stage: says what to compute, but not where. The same stage is carried out by `run` here, one job after another, or by `Pool` in several workers, with the same result. */
export type Stage<J, R, T> = Generator<Ask<J, R>, T, void>;
export const isStage = <J, R>(j: J | Stage<J, R, unknown>): j is Stage<J, R, unknown> => typeof (j as { next?: unknown }).next === 'function';

export function run<J, R, T>(s: Stage<J, R, T>, work: (j: J) => R): T {
  for (;;) {
    const q = s.next(); if (q.done) return q.value;
    let i = 0; for (const j of q.value.jobs) { const r = isStage(j) ? run(j, work) : work(j); q.value.tick?.(i + 1); if (q.value.take(r, i++)) break; }
  }
}
