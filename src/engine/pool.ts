import { getSystem } from '../systems';
import { solveStages, solveWith, workshop, type Job, type Made } from './solve';
import { isStage, type Ask, type Stage } from './stages';
import type { Project, SolveResult } from './types';

/** Pomocnik liczący zlecenia: worker przeglądarki albo jego atrapa w testach. */
export type Helper = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;
type Order<J> = { project: Project } | { id: number; job: J };
type Reply<R> = { ready: true } | { id: number; made: R } | { id: number; failed: true };

/** Najwięcej pomocników na komputerze i na telefonie, gdzie jest mniej pamięci i tylko część rdzeni jest szybka. */
const CREW = 6, PHONE = 3;
/** Ilu pomocników wziąć. Jeden rdzeń zostaje dla interfejsu; zero znaczy, że podział się nie opłaca. */
export const crew = (nav: { hardwareConcurrency?: number; userAgent?: string }) => { const n = Math.min((nav.hardwareConcurrency ?? 1) - 1, /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '') ? PHONE : CREW); return n > 1 ? n : 0; };
/** Tyle milisekund czekamy na pierwszego gotowego pomocnika, zanim zaczniemy liczyć bez nich. */
const WAIT = 3000;

/** Strona pomocnika: przyjmuje projekt, a potem zlecenia. Zlecenie, które się wywróciło, wraca, a błąd zgłosi już ten, kto je rozdaje. */
export function serve(send: (m: Reply<Made>) => void) {
  let work: (j: Job) => Made; return (m: Order<Job>) => {
    if ('project' in m) { work = workshop(m.project, getSystem(m.project.system)); send({ ready: true }); return; }
    let made: Made; try { made = work(m.job); } catch { send({ id: m.id, failed: true }); return; } send({ id: m.id, made });
  };
}

interface Source<J, R> { ask: Ask<J, R>; jobs: Iterator<J | Stage<J, R, unknown>>; up: Source<J, R> | null; /** wyniki, które przyszły przed swoją kolejnością */ got: Map<number, unknown>; sent: number; next: number; count: number; /** ile zleceń jest teraz u pomocników */ busy: number; end: boolean; done: boolean; ok(): void; no(e: unknown): void }
interface Task<J, R> { s: Source<J, R>; i: number; job: J }
interface Hand<J, R> { w: Helper; ready: boolean; task: Task<J, R> | null }

/**
 * Rozdaje zlecenia etapu pomocnikom. Wyniki odbiera według kolejności zleceń, a nie nadejścia, więc wychodzi to samo co z `run`.
 * Pomocnik, który zawiedzie, odpada, a jego zlecenie wraca do rozdania. Gdy nie ma żadnego, zlecenia liczą się tutaj.
 */
export class Pool<J, R> {
  private hands: Hand<J, R>[]; private sources: Source<J, R>[] = []; private lost: Task<J, R>[] = [];
  private alone = false; private counting = false; private timer: ReturnType<typeof setTimeout>;
  constructor(helpers: Helper[], project: Project, private readonly work: (j: J) => R) {
    this.hands = helpers.map(w => ({ w, ready: false, task: null })); this.timer = setTimeout(() => { this.alone = true; this.deal(); }, WAIT);
    for (const h of this.hands) {
      h.w.onmessage = (e: MessageEvent<Reply<R>>) => {
        const m = e.data; if ('ready' in m) { h.ready = true; this.alone = false; clearTimeout(this.timer); this.deal(); return; }
        if ('failed' in m) { this.drop(h); return; }
        const t = h.task; if (!t) return; h.task = null; this.land(t, m.made); this.deal();
      };
      /* bez preventDefault błąd pomocnika poszedłby dalej, do strony */ h.w.onerror = e => { e.preventDefault?.(); this.drop(h); };
      try { h.w.postMessage({ project } satisfies Order<J>); } catch { this.drop(h); }
    }
  }
  close() { clearTimeout(this.timer); for (const h of this.hands) h.w.terminate(); this.hands = []; this.sources = []; this.lost = []; }

  async run<T>(s: Stage<J, R, T>, up: Source<J, R> | null = null): Promise<T> {
    for (;;) {
      const q = s.next(); if (q.done) return q.value;
      await new Promise<void>((ok, no) => { this.sources.push({ ask: q.value, jobs: q.value.jobs[Symbol.iterator](), up, got: new Map(), sent: 0, next: 0, count: 0, busy: 0, end: false, done: false, ok, no }); queueMicrotask(() => this.deal()); });
    }
  }
  /** Etap, którego wynik już się nie przyda, bo wcześniejszy zakończył całość, nie dostaje więcej zleceń. */
  private alive(s: Source<J, R>) { for (let q: Source<J, R> | null = s; q; q = q.up) if (q.done) return false; return true; }
  private finish(s: Source<J, R>, e?: { error: unknown }) { if (s.done) return; s.done = true; this.sources = this.sources.filter(q => this.alive(q)); if (e) s.no(e.error); else s.ok(); }
  private land({ s, i }: Omit<Task<J, R>, 'job'>, r: unknown, nested = false) {
    if (!nested) s.busy--; if (!this.alive(s)) return;
    try {
      s.got.set(i, r); s.ask.tick?.(++s.count);
      while (s.got.has(s.next)) { const v = s.got.get(s.next); s.got.delete(s.next); if (s.ask.take(v, s.next++)) { this.finish(s); return; } }
      if (s.end && s.next === s.sent) this.finish(s);
    } catch (error) { this.finish(s, { error }); }
  }
  /** Następne zlecenie: z etapu, który ma ich teraz najmniej w pracy, bo każde kolejne naprzód ma mniejszą szansę się przydać. */
  private next(): Task<J, R> | null {
    for (let t = this.lost.shift(); t; t = this.lost.shift()) if (this.alive(t.s)) { t.s.busy++; return t; }
    for (;;) {
      let s: Source<J, R> | null = null; for (const q of this.sources) if (!q.end && (!s || q.busy < s.busy)) s = q; if (!s) return null;
      try {
        const q = s.jobs.next(); if (q.done) { s.end = true; if (s.next === s.sent) this.finish(s); continue; }
        const at = { s, i: s.sent++ }, job = q.value; if (!isStage(job)) { s.busy++; return { ...at, job }; }
        this.run(job, s).then(r => { this.land(at, r, true); this.deal(); }, error => this.finish(at.s, { error }));
      } catch (error) { this.finish(s, { error }); }
    }
  }
  private drop(h: Hand<J, R>) { if (!this.hands.includes(h)) return; h.w.terminate(); this.hands = this.hands.filter(q => q !== h); if (h.task) { h.task.s.busy--; this.lost.push(h.task); } queueMicrotask(() => this.deal()); }
  private deal() {
    for (const h of this.hands) if (h.ready && !h.task) {
      const t = this.next(); if (!t) return; h.task = t;
      try { h.w.postMessage({ id: t.i, job: t.job } satisfies Order<J>); } catch { this.drop(h); }
    }
    if ((this.hands.length && !this.alone) || this.counting) return; const t = this.next(); if (!t) return;
    // jedno zlecenie na raz, żeby w przerwie mógł się zgłosić spóźniony pomocnik
    this.counting = true; setTimeout(() => { this.counting = false; let r: R; try { r = this.work(t.job); } catch (error) { this.finish(t.s, { error }); return; } this.land(t, r); this.deal(); }, 0);
  }
}

/** To samo co `solve`, ale zlecenia liczą pomocnicy, a bez nich zwykła droga po kolei. Kończy ich pracę, gdy wynik jest gotowy. */
export async function solvePooled(pr: Project, helpers: Helper[], onProgress: (p: number) => void = () => {}, seeds?: number): Promise<SolveResult> {
  const pack = getSystem(pr.system); if (!helpers.length) return solveWith(pr, pack, onProgress, seeds);
  const pool = new Pool<Job, Made>(helpers, pr, workshop(pr, pack));
  try { return await pool.run(solveStages(pr, pack, onProgress, seeds)); } finally { pool.close(); }
}
