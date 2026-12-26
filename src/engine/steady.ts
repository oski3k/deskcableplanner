/**
 * Stałe pasy: każdy kabel trzyma na prostej jedno miejsce w poprzek kanału tak długo, jak pozwalają sąsiedzi i ścianki.
 * To układ warunków „lewy leży co najmniej g dalej niż prawy”. Gdy nie da się ich spełnić naraz, jeden kabel zmienia pas, możliwie daleko od obu przyczyn.
 */
/** Kawałek prostej jednego kabla, krawędzie a..b, z jednym pasem x w granicach lo..hi (w lewo dodatnie). */
export interface Strip { line: number; a: number; b: number; lo: number; hi: number; x: number }
/** Sąsiedzi na jednej krawędzi: [kabel, krawędź] z lewej i z prawej, najmniejszy i pożądany odstęp osi. */
export interface Beside { L: [number, number]; R: [number, number]; min: number; want: number }
/** Zakręt przy krawędzi k chce pasa w granicach lo..hi na co najmniej `keep` krawędziach. */
export interface Wish { line: number; k: number; lo: number; hi: number; keep: number }
interface Rule { L: number; R: number; g: number; all: Beside[] }

export function steady(first: Strip[], beside: Beside[], wishes: Wish[]): Strip[] {
  let strips = first.map(q => ({ ...q })), rules: Rule[] = [], /** te same warunki od lewej do prawej */ back: Rule[] = [], order: number[] = [], lo: number[] = [], hi: number[] = [], under: (Rule | null)[] = [], over: (Rule | null)[] = [];
  const of = new Map<string, number>(), at = ([l, k]: [number, number]) => of.get(`${l}:${k}`)!;
  const build = () => {
    of.clear(); strips.forEach((q, i) => { for (let k = q.a; k <= q.b; k++) of.set(`${q.line}:${k}`, i); });
    const m = new Map<number, Rule>(), n = strips.length; for (const p of beside) { const L = at(p.L), R = at(p.R), o = m.get(L * n + R); if (o) { o.g = Math.max(o.g, p.min); o.all.push(p); } else m.set(L * n + R, { L, R, g: p.min, all: [p] }); }
    rules = [...m.values()];
    // od prawej do lewej; warunki zapętlone (kable, które i tak muszą się przeciąć) odpadają
    for (;;) { const wait = strips.map(() => 0), next: number[][] = strips.map(() => []); for (const r of rules) { wait[r.L]++; next[r.R].push(r.L); } order = strips.flatMap((_, i) => (wait[i] ? [] : [i])); for (let i = 0; i < order.length; i++) for (const j of next[order[i]]) if (!--wait[j]) order.push(j);
      if (order.length === n) break; const k = rules.findIndex(r => wait[r.L] > 0 && wait[r.R] > 0); rules.splice(k, 1); }
    const rank = new Map(order.map((i, k) => [i, k])); rules.sort((a, b) => rank.get(a.R)! - rank.get(b.R)! || rank.get(a.L)! - rank.get(b.L)!); back = [...rules].sort((a, b) => rank.get(b.L)! - rank.get(a.L)! || rank.get(b.R)! - rank.get(a.R)!); pass();
  };
  /** Dokładny zakres, w którym może leżeć każdy pas przy wszystkich warunkach. */
  const pass = () => {
    lo = strips.map(q => q.lo); hi = strips.map(q => q.hi); under = strips.map(() => null); over = strips.map(() => null);
    for (const r of rules) if (lo[r.R] + r.g > lo[r.L] + 1e-9) { lo[r.L] = lo[r.R] + r.g; under[r.L] = r; }
    for (const r of back) if (hi[r.L] - r.g < hi[r.R] - 1e-9) { hi[r.R] = hi[r.L] - r.g; over[r.R] = r; }
  };
  const cut = (i: number, k: number) => { const q = strips[i]; strips.splice(i, 1, { ...q, b: k - 1 }, { ...q, a: k }); build(); };
  const bad = () => strips.findIndex((_, i) => lo[i] > hi[i] + 1e-6);
  build();
  for (let n = 0; n < 200; n++) {
    let i = bad(); if (i < 0) break; const chain: Rule[] = []; for (let j = i, r; (r = under[j]); j = r.R) chain.unshift(r); for (let j = i, r; (r = over[j]); j = r.L) chain.push(r);
    // kabel z łańcucha, którego sąsiedzi są najdalej od siebie, zmienia pas w połowie drogi między nimi
    let best = -Infinity, k = 0; i = -1;
    for (let c = 0; c + 1 < chain.length; c++) { const s = chain[c].L, q = strips[s], put = (r: Rule, left: boolean) => r.all.map(p => (left ? p.L : p.R)[1]), A = put(chain[c], true), B = put(chain[c + 1], false), a0 = Math.min(...A), a1 = Math.max(...A), b0 = Math.min(...B), b1 = Math.max(...B);
      for (const [end, start] of [[a1, b0], [b1, a0], [a0 - 1, b0 - 1], [b0 - 1, a0 - 1], [a1, b1], [b1, a1]]) { const d = start - end, m = d > 0 ? Math.ceil((start + end) / 2 + 0.25) : end + 1, clear = d > 0 && ((end === a1 && start === b0) || (end === b1 && start === a0)); if (m <= q.a || m > q.b) continue; const v = clear ? d : -10 - Math.abs(d); if (v > best) { best = v; i = s; k = m; } } }
    if (i < 0) { const r = chain[0]; if (!r) break; beside = beside.filter(p => !r.all.includes(p)); build(); } else cut(i, k);
  }
  for (const w of [...wishes].sort((a, b) => a.hi - a.lo - (b.hi - b.lo) || a.line - b.line || a.k - b.k)) {
    const fits = () => { const i = at([w.line, w.k]); return Math.max(lo[i], w.lo) <= Math.min(hi[i], w.hi) + 1e-9; }, take = () => { const i = at([w.line, w.k]), q = strips[i]; q.lo = Math.max(q.lo, Math.min(w.lo, hi[i])); q.hi = Math.min(q.hi, Math.max(w.hi, lo[i])); q.hi = Math.max(q.lo, q.hi); pass(); };
    if (!fits()) {
      const i = at([w.line, w.k]), q = strips[i], len = q.b - q.a + 1, head = w.k - q.a < q.b - w.k || (w.k === q.a && w.k !== q.b), save = strips.map(o => ({ ...o })), wide = first.find(o => o.line === q.line && o.a <= q.a && o.b >= q.b)!;
      for (const n of Array.from({ length: Math.max(0, len - w.keep) }, (_, m) => m + w.keep).sort((a, b) => Math.abs(a - len / 2) - Math.abs(b - len / 2) || b - a)) {
        cut(i, head ? q.a + n : q.b - n + 1); const near = strips[head ? i : i + 1]; near.lo = wide.lo; near.hi = wide.hi; pass(); if (bad() < 0 && fits()) break; strips = save.map(o => ({ ...o })); build();
      }
    }
    take();
  }
  // odstępy: od najciaśniejszych, dopóki zostaje miejsce
  for (const r of rules) { const g = Math.min(...r.all.map(p => p.want)); if (g > r.g) { r.g = Math.max(r.g, Math.min(g, hi[r.L] - lo[r.R])); pass(); } }
  // najbliżej środka: średnia z układania od prawej i od lewej, więc warunki nadal są spełnione
  const up = [...lo], down = [...hi]; for (const i of order) up[i] = Math.max(lo[i], Math.min(hi[i], 0)); for (const r of rules) up[r.L] = Math.max(up[r.L], up[r.R] + r.g);
  strips.forEach((_, i) => { down[i] = Math.max(lo[i], Math.min(hi[i], 0)); }); for (const r of back) down[r.R] = Math.min(down[r.R], down[r.L] - r.g);
  strips.forEach((q, i) => { q.x = (up[i] + down[i]) / 2; }); return strips;
}
