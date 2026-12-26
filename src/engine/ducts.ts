import type { SystemPack } from '../systems/types';
import type { Grid } from './grid';
import { CABLE_GAP, stackRows, WALL } from './stack';
import { steady, type Beside, type Strip, type Wish } from './steady';
import type { Cable, CableRoute, Cell, ChannelInst, P3, Project, Solution } from './types';

type V2 = [number, number];
/** Przebieg kabla w kanałach, od wylotu do wylotu. */
export interface Duct {
  /** oś kabla: pierwszy i ostatni punkt leżą w płaszczyźnie otwartego końca kanału (albo wycięcia bocznego) */ pts: P3[];
  /** miejsce punktu na trasie, liczone w węzłach: 2.5 to połowa drogi między węzłem 2 i 3 */ at: number[];
  /** kierunek, w którym kabel wychodzi z kanału na początku i na końcu */ outA: V2; outB: V2;
}
/** Najszerszy odstęp między kablami, dopuszczalne wejście w sąsiada, krok próbkowania, rampa przejścia nad kablem i krótsza, gdy brakuje wysokości, luz nad podstawą [mm]. */
const SPREAD = 1.5, TOUCH = 0.1, STEP = 4, RAMP = 60, STEEP = 30, LIFT = 0.3, /** najdłuższa zmiana pasa po każdej stronie i luz między nią a łukiem */ DRIFT = 70, REST = 6;
const Q = Math.SQRT2;

/** Prosty odcinek trasy. v: przesunięcie osi na kolejnych krawędziach, w stronę rosnącego x lub y; A i B: gdzie zaczyna się i kończy część prosta, liczone od pierwszego węzła. */
interface Run { x: number; y: number; u: V2; L: number; k: number; v: number[]; /** zmiany pasa: przed krawędzią i, od a do b */ moves: { i: number; a: number; b: number }[]; A: number; B: number; stub: boolean }
/** Zakręt między odcinkiem i oraz i+1. ub, va: odsunięcie obu ramion do środka zakrętu. */
interface Turn { run: number; ub: number; va: number; cap: number; round: number; key: string; r: number }
interface Line { c: Cable; r: CableRoute; n: number[]; runs: Run[]; turns: Turn[]; ends: [V2, V2]; cut: [V2 | null, V2 | null]; reels: [number, number][]; h: number }

/**
 * Układa kable w kanałach. Na każdym odcinku leżą obok siebie w kolejności, w jakiej się potem rozchodzą, a gdy brak szerokości, warstwami.
 * Zakręty to łuki okręgu o wspólnym środku, a kable, które muszą się przeciąć, przechodzą łagodnie jeden nad drugim.
 */
export function ductPaths(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, Duct> {
  const W = s.width, S = W * g.p, inner = pack.channel.innerWidth(W), half = inner / 2, chan = new Map<number, ChannelInst>(), id = (c: Cell) => c[1] * g.nx + c[0];
  for (const c of s.channels) for (const q of c.cells) chan.set(id(q), c);
  const mid = (n: number): V2 => [g.ox + (n % g.nx + W / 2) * g.p, g.oy + (((n / g.nx) | 0) + W / 2) * g.p], own = new Map(pr.cables.map(c => [c.id, c])), lines: Line[] = [];
  const dir = (a: number, b: number): V2 => [Math.sign(b % g.nx - a % g.nx), Math.sign(((b / g.nx) | 0) - ((a / g.nx) | 0))];
  for (const r of [...s.routes].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const c = own.get(r.id); if (!c || r.direct || !r.nodes.length) continue;
    const n = r.nodes.map(id), m = n.length - 1, ch = n.map(q => chan.get(q)).find(q => q), tip = (p: P3 | undefined, at: number): V2 => { const o = mid(at); return p ? [p[0] - o[0], p[1] - o[1]] : [0, 0]; };
    const ends: [V2, V2] = [tip(r.startFree[r.startFree.length - 2], n[0]), tip(r.endFree[1], n[m])];
    // koniec w środku prostego kanału: kabel wychodzi bokiem, przez wycięcie
    const side = (k: number, e: V2): V2 | null => { const o = chan.get(n[k]); if (!m || !o?.spec.cuts?.length) return null; const f = o.dirs[0] % 2; return o.spec.cuts.includes(r.nodes[k][f] - o.at[f] + (W >> 1)) ? (f ? [e[0] < 0 ? -1 : 1, 0] : [0, e[1] < 0 ? -1 : 1]) : null; };
    const cut: Line['cut'] = [side(0, ends[0]), side(m, ends[1])]; cut.forEach((v, i) => { if (v) ends[i] = v; });
    const reels = s.spools.filter(q => q.inline && q.cable === r.id).flatMap((q): [number, number][] => { const row = new Set(q.cells.slice(0, q.spec.n).map(id)), i = n.findIndex(v => row.has(v)); return i < 0 ? [] : [[i - 0.5, i + q.spec.n - 0.5]]; });
    lines.push({ c, r, n, runs: [], turns: [], ends, cut, reels, h: ch?.spec.h ?? pack.spool?.channel ?? pack.channel.heights[0] });
  }

  /* 1. Kolejność i pasy na każdej krawędzi. */
  const angle = (d: V2, v: V2) => (v[0] || v[1] ? Math.atan2(d[0] * v[1] - d[1] * v[0], d[0] * v[0] + d[1] * v[1]) : 0);
  /** Dokąd rozchodzą się dwa kable idące razem: 1, gdy pierwszy odbija bardziej w lewo, i węzeł rozejścia. */
  const part = (a: Line, i: number, si: number, b: Line, j: number, sj: number): { v: number; at: number } => {
    let d = dir(a.n[i - si], a.n[i]);
    for (;;) {
      const x = a.n[i], p = a.n[i + si], q = b.n[j + sj]; if (p !== undefined && p === q) { d = dir(x, p); i += si; j += sj; continue; }
      const k = angle(d, p === undefined ? a.ends[si > 0 ? 1 : 0] : dir(x, p)) - angle(d, q === undefined ? b.ends[sj > 0 ? 1 : 0] : dir(x, q)); return { v: Math.abs(k) < 1e-3 ? 0 : Math.sign(k), at: x };
    }
  };
  interface On { l: Line; k: number; /** czy trasa idzie w stronę rosnących pól */ up: boolean }
  /** Czy pierwszy kabel leży z lewej, patrząc w stronę rosnących pól. Wynik jest ten sam na całym wspólnym odcinku. */
  const left = (a: On, b: On): number => {
    const go = (up: boolean) => part(a.l, a.up === up ? a.k + 1 : a.k, a.up === up ? 1 : -1, b.l, b.up === up ? b.k + 1 : b.k, b.up === up ? 1 : -1), f = go(true), z = go(false), low = f.at < z.at;
    return f.v && z.v ? (low ? f.v : -z.v) : f.v || -z.v || ((a.l.c.id < b.l.c.id) === low ? -1 : 1);
  };
  const edges = new Map<number, On[]>(), lane = new Map<number, Map<string, number>>(), lone = new Map<number, Line[]>(), key = (a: number, b: number) => Math.min(a, b) * 2 + (Math.abs(a - b) >= g.nx ? 1 : 0);
  for (const l of lines) { if (l.n.length === 1) lone.set(l.n[0], [...(lone.get(l.n[0]) ?? []), l]); for (let k = 0; k + 1 < l.n.length; k++) { const e = key(l.n[k], l.n[k + 1]), q = edges.get(e); if (q) q.push({ l, k, up: l.n[k] < l.n[k + 1] }); else edges.set(e, [{ l, k, up: l.n[k] < l.n[k + 1] }]); } }
  /** Miejsca kabli podanych od lewej: odległość w lewo od osi kanału i wolne miejsce po każdej stronie. */
  const spread = (d: number[]): { x: number[]; /** sąsiedzi: lewy, prawy, pożądany odstęp */ next: [number, number, number][] } => {
    const wide = inner - 2 * WALL, x: number[] = [], next: [number, number, number][] = [];
    for (const row of stackRows(d, wide)) { const sum = row.reduce((a, i) => a + d[i], 0), gap = row.length > 1 ? Math.min(SPREAD, (wide - sum) / (row.length - 1)) : 0, all = sum + gap * (row.length - 1); let at = all / 2; row.forEach((i, k) => { x[i] = at - d[i] / 2; at -= d[i] + gap; if (k) next.push([row[k - 1], i, gap]); }); }
    return { x, next };
  };
  const turnAt = (l: Line, m: number): number => { if (m < 1 || m + 1 >= l.n.length) return 0; const a = dir(l.n[m - 1], l.n[m]), b = dir(l.n[m], l.n[m + 1]); return a[0] * b[1] - a[1] * b[0]; };
  /** Promień osi gotowego łuku C w tym węźle, 0 poza nim. */
  const curve = (n: number) => { const c = chan.get(n); return c?.spec.kind === 'C' && id(c.at) === n ? pack.channel.curveRadius(W, c.spec.r!) : 0; };
  const beside: Beside[] = [], wishes: Wish[] = [], no = new Map(lines.map((l, i) => [l, i]));
  for (const on of edges.values()) {
    const win = on.map(() => 0); for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { const v = left(on[i], on[j]); win[i] += v; win[j] -= v; }
    const row = on.map((_, i) => i).sort((a, b) => win[b] - win[a] || a - b).map(i => on[i]), { x, next } = spread(row.map(o => o.l.c.diameter));
    for (const [i, j, gap] of next) { const a = row[i], b = row[j], r = (a.l.c.diameter + b.l.c.diameter) / 2; beside.push({ L: [no.get(a.l)!, a.k], R: [no.get(b.l)!, b.k], min: r + CABLE_GAP, want: r + gap }); }
    // przy zakręcie kabel leży tak daleko od wewnętrznego rogu, żeby zmieścił się jego promień zgięcia; w łuku C pośrodku swojego rzędu
    row.forEach((o, i) => { for (const m of [o.k, o.k + 1]) {
      const w = turnAt(o.l, m); if (!w) continue; const R = curve(o.l.n[m]), { diameter, minBend } = o.l.c, line = no.get(o.l)!; if (R) { wishes.push({ line, k: o.k, lo: x[i], hi: x[i], keep: Math.ceil(R / S + 0.5 - 1e-9) }); continue; }
      const most = Math.max(WALL + diameter / 2 - half, half - ((Q - 1) * minBend + diameter / 2 + WALL) / Q), inward = w * (o.up ? 1 : -1); wishes.push({ line, k: o.k, lo: inward > 0 ? -Infinity : -most, hi: inward > 0 ? most : Infinity, keep: Math.ceil(minBend / S + 0.5) });
    } });
  }
  const strips = lines.flatMap((l, line): Strip[] => { const out: Strip[] = [], most = half - WALL - l.c.diameter / 2; for (let k = 0; k + 1 < l.n.length; k++) if (!k || turnAt(l, k)) out.push({ line, a: k, b: k, lo: -most, hi: most, x: 0 }); else out[out.length - 1].b = k; return out; });
  for (const q of steady(strips, beside, wishes)) { const l = lines[q.line]; for (let k = q.a; k <= q.b; k++) { const e = key(l.n[k], l.n[k + 1]), m = lane.get(e) ?? new Map<string, number>(); lane.set(e, m.set(l.c.id, q.x * (e % 2 ? -1 : 1))); } }
  /** Jak długo może trwać zmiana pasa między krawędziami k-1 i k, zanim kabel dotknie sąsiada. */
  const drift = (l: Line, k: number, before: number, after: number): [number, number] => {
    const w = (e: number) => lane.get(key(l.n[e], l.n[e + 1])), v0 = w(k - 1)!.get(l.c.id)!, v1 = w(k)!.get(l.c.id)!, ease = (f: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, f)))) / 2;
    for (let h = DRIFT; h > S / 2; h -= 5) {
      const a = Math.max(S / 2, Math.min(h, before)), b = Math.max(S / 2, Math.min(h, after)); let ok = true;
      for (const [e0, f, room] of [[k - 1, -1, a], [k, 1, b]]) for (let t = 0; ok && t * S < room; t++) {
        const e = e0 + f * t, own = w(e)!, mine = own.get(l.c.id)!, now = v0 + (v1 - v0) * ease((a + f * t * S) / (a + b));
        for (const [i, v] of own) { if (i === l.c.id) continue; const o = byId.get(i)!, x = o.n.indexOf(l.n[k]), p = x > 0 && x + 1 < o.n.length && !turnAt(o, x) ? [x - 1, x].map(q => lane.get(key(o.n[q], o.n[q + 1]))!.get(i)!) : null, need = (l.c.diameter + o.c.diameter) / 2, was = Math.abs(mine - v);
          // sąsiad, który zmienia pas w tym samym miejscu, przesuwa się razem z tym kablem
          const flip = p && o.n[x - 1] !== l.n[k - 1] ? [p[1], p[0]] : p, his = flip && Math.abs(flip[0] - flip[1]) > 0.05 ? flip[0] + (flip[1] - flip[0]) * ease((a + f * t * S) / (a + b)) : v; if (was >= need && (Math.abs(now - his) < need || (now - his) * (mine - v) < 0)) ok = false; }
      }
      if (ok) return [a, b];
    }
    return [S / 2, S / 2];
  };
  const byId = new Map(lines.map(l => [l.c.id, l]));

  /* 2. Odcinki i zakręty. */
  const groups = new Map<string, number[]>(), /** środek wycięcia względem środka węzła */ gate = ((W >> 1) + 0.5 - W / 2) * g.p;
  for (const l of lines) {
    const { n, runs, turns } = l, m = n.length - 1, add = (k: number, u: V2, v: number[], stub = false) => { const [x, y] = mid(n[k]); runs.push({ x, y, u, L: stub || !m ? 0 : v.length * S, k, v, moves: [], A: -S / 2, B: 0, stub }); };
    if (!m) { // a one-cell channel: each end of the cable leaves on its own side
      const f = (chan.get(n[0])?.dirs[0] ?? 0) % 2, w = l.ends[1][f] < l.ends[0][f] ? -1 : 1, all = lone.get(n[0])!, at = (q: Line) => q.ends[0][1 - f] + q.ends[1][1 - f], row = [...all].sort((a, b) => at(b) - at(a) || (a.c.id < b.c.id ? -1 : 1));
      add(0, f ? [0, w] : [w, 0], [spread(row.map(q => q.c.diameter)).x[row.indexOf(l)]]);
    } else {
      /** W wycięciu kabel leży przy krawędzi dalszej od miejsca, z którego przyszedł, bo wtedy łuk jest łagodniejszy. */
      const hole = (d: V2) => gate + (d[0] + d[1]) * Math.max(0, pack.channel.cutWidth / 2 - l.c.diameter / 2 - WALL);
      if (l.cut[0]) add(0, [-l.cut[0][0], -l.cut[0][1]], [hole(dir(n[1], n[0]))], true);
      for (let k = 0; k < m;) { const u = dir(n[k], n[k + 1]), v: number[] = []; let j = k; while (j < m) { const d = dir(n[j], n[j + 1]); if (d[0] !== u[0] || d[1] !== u[1]) break; v.push(lane.get(key(n[j], n[j + 1]))!.get(l.c.id)!); j++; } add(k, u, v); k = j; }
      if (l.cut[1]) add(m, l.cut[1], [hole(dir(n[m - 1], n[m]))], true);
    }
    const round = (i: number) => (i < 0 || i + 1 >= runs.length || runs[i].stub || runs[i + 1].stub ? 0 : curve(n[runs[i + 1].k]));
    runs.forEach((q, i) => {
      if (q.stub) return; const at = q.v.flatMap((v, k) => (k && Math.abs(v - q.v[k - 1]) > 0.05 ? [k] : [])), edge = (j: number) => (j < 0 || j + 1 >= runs.length ? -S / 2 : (round(j) || l.c.minBend) + REST);
      q.moves = at.map((k, j) => { const p = k * S, [a, b] = drift(l, q.k + k, j ? (p - at[j - 1] * S) / 2 : p - edge(i - 1), j + 1 < at.length ? (at[j + 1] * S - p) / 2 : q.L - p - edge(i)); return { i: k, a: p - a, b: p + b }; });
    });
    /** Jak daleko od zakrętu kabel trzyma swój pas, więc ile miejsca ma łuk. */
    const hold = (i: number, back: boolean) => {
      const q = runs[i], move = q.moves[back ? q.moves.length - 1 : 0], far = back ? i - 1 : i, last = back ? i === 0 : i + 1 === runs.length, R = last ? 0 : round(far);
      let H = Math.min(move ? (back ? q.L - move.b : move.a) + 0.2 * S : Infinity, last ? q.L + S / 2 : R ? q.L - R : q.L / 2); if (!q.stub) for (const [a, b] of l.reels) { const t = back ? q.L - (b - q.k) * S : (a - q.k) * S; if (t > 0 && t < q.L) H = Math.min(H, t); } return H;
    };
    for (let i = 0; i + 1 < runs.length; i++) {
      const p = runs[i], q = runs[i + 1], va = p.v[p.v.length - 1] * (q.u[0] + q.u[1]), ub = -q.v[0] * (p.u[0] + p.u[1]), R = round(i), rad = l.c.diameter / 2, wu = q.stub ? pack.channel.cutWidth / 2 - gate * (p.u[0] + p.u[1]) : half, wv = p.stub ? pack.channel.cutWidth / 2 + gate * (q.u[0] + q.u[1]) : half;
      let cap = Math.max(1, Math.min(hold(i, true) - ub, hold(i + 1, false) - va, 4 * S)); while (!R && cap > rad && Math.hypot(Math.max(0, ub + cap - wu), Math.max(0, va + cap - wv)) > cap - rad - WALL) cap -= 0.5;
      const at = n[q.k], arms = [p.u.map(o => -o), q.u].map(String).sort().join('|'), t: Turn = { run: i, ub, va, cap, round: R, key: p.stub || q.stub ? `${l.c.id}:${i}` : `${at}:${arms}`, r: 0 }, w = groups.get(t.key) ?? [-Infinity, Infinity], o = Math.max(ub, va); turns.push(t);
      groups.set(t.key, [Math.max(w[0], l.c.minBend + o), Math.min(w[1], cap + o)]);
    }
  }
  for (const l of lines) {
    // wspólny środek łuku dla kabli, które skręcają razem: im bliżej wewnętrznego rogu, tym mniejszy promień
    for (const t of l.turns) { const o = Math.max(t.ub, t.va), w = groups.get(t.key)!; t.r = t.round ? t.round - o : Math.max(Math.min(t.cap, l.c.diameter), Math.min(...w) - o); l.runs[t.run].B = l.runs[t.run].L - t.ub - t.r; l.runs[t.run + 1].A = t.va + t.r; }
    const z = l.runs[l.runs.length - 1]; z.B = z.L + S / 2;
  }

  /* 3. Punkty osi, a potem wysokości. */
  const flats = lines.map(l => {
    const X: number[] = [], Y: number[] = [], K: number[] = [], put = (x: number, y: number, k: number) => { const e = X.length - 1; if (e >= 0 && Math.hypot(X[e] - x, Y[e] - y) < 0.01) return; X.push(x); Y.push(y); K.push(k); };
    l.runs.forEach((q, i) => {
      const mids = q.stub || !q.L ? [] : q.v.map((_, k) => (k + 0.5) * S).filter(t => t > q.A && t < q.B), lat = (t: number) => {
        let o = q.v[0]; for (const w of q.moves) { const a = Math.max(w.a, q.A), b = Math.min(w.b, q.B); if (t <= a) break; o += (q.v[w.i] - o) * (t >= b ? 1 : (1 - Math.cos(Math.PI * (t - a) / (b - a))) / 2); } return o; };
      const point = (t: number) => { const o = lat(t); put(q.x + q.u[0] * t + (q.u[1] ? o : 0), q.y + q.u[1] * t + (q.u[0] ? o : 0), q.stub ? NaN : q.k + t / S); };
      point(q.A); [...mids, q.B].forEach((b, j) => { const a = j ? mids[j - 1] : q.A, m = Math.max(1, Math.ceil((b - a) / STEP)); for (let k = 1; k <= m; k++) point(a + (b - a) * k / m); });
      const t = l.turns[i]; if (!t) return; const p = l.runs[i + 1], m = Math.max(4, Math.ceil(t.r * Math.PI / 2 / STEP)), ka = q.k + q.B / S, kb = p.k + p.A / S;
      for (let k = 1; k < m; k++) { const f = k / m * Math.PI / 2, u = t.ub + t.r * (1 - Math.sin(f)), v = t.va + t.r * (1 - Math.cos(f)); put(p.x - q.u[0] * u + p.u[0] * v, p.y - q.u[1] * u + p.u[1] * v, q.stub || p.stub ? NaN : ka + (kb - ka) * k / m); }
    });
    const skip = K.map(k => l.reels.some(([a, b]) => k > a + 1e-6 && k < b - 1e-6)), run = [0]; for (let i = 1; i < X.length; i++) run.push(run[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]));
    return { X, Y, K, skip, run, rad: l.c.diameter / 2, depth: X.map(() => l.c.diameter / 2 + LIFT) };
  });
  settle(flats, lines.map(l => l.h));
  const base = pack.plate.thickness + pack.channel.standoff + pack.channel.floor;
  return new Map(lines.map((l, i) => { const f = flats[i], a = l.runs[0].u, b = l.runs[l.runs.length - 1].u; return [l.c.id, { pts: f.X.map((x, k): P3 => [x, f.Y[k], -base - f.depth[k]]), at: f.K, outA: [-a[0], -a[1]], outB: [b[0], b[1]] }]; }));
}

interface Flat { X: number[]; Y: number[]; skip: boolean[]; /** droga od początku */ run: number[]; rad: number; /** odległość osi od podstawy kanału */ depth: number[] }
/**
 * Wysokości: kable leżą na podstawie, a tam, gdzie widziane z góry nachodzą na siebie, jeden kładzie się na drugim i łagodnie schodzi z powrotem.
 * Kable, które się nie spotykają, trafiają na ten sam poziom, grubsze niżej. Gdy brakuje wysokości, kabel zostaje tuż pod pokrywą.
 */
function settle(l: Flat[], high: number[]) {
  const C = 2 * Math.max(0, ...l.map(q => q.rad)) + STEP + 2, cells = new Map<number, number[]>(), at = (x: number, y: number) => (Math.floor(x / C) + 4096) * 8192 + Math.floor(y / C) + 4096;
  l.forEach((q, i) => { for (let k = 0; k + 1 < q.X.length; k++) { if (q.skip[k] || q.skip[k + 1]) continue; const o = at(q.X[k], q.Y[k]), e = cells.get(o); if (e) e.push(i, k); else cells.set(o, [i, k]); } });
  /** k: punkt, j: drugi kabel, s i f: jego odcinek i miejsce na nim, d: odległość osi widziana z góry */
  const hits = l.map((q, i) => {
    const out: { k: number; j: number; s: number; f: number; d: number }[] = [];
    for (let k = 0; k < q.X.length; k++) { if (q.skip[k]) continue; const x = q.X[k], y = q.Y[k];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const e = cells.get(at(x + a * C, y + b * C)); if (e) for (let m = 0; m < e.length; m += 2) {
        const j = e[m]; if (j === i) continue; const o = l[j], s = e[m + 1], R = q.rad + o.rad - TOUCH, px = o.X[s], py = o.Y[s], dx = o.X[s + 1] - px, dy = o.Y[s + 1] - py, f = Math.min(1, Math.max(0, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy))), d = Math.hypot(px + dx * f - x, py + dy * f - y); if (d < R) out.push({ k, j, s, f, d });
      } } }
    return out;
  });
  const meets = l.map(() => new Set<number>()); hits.forEach((h, i) => h.forEach(o => { meets[i].add(o.j); meets[o.j].add(i); }));
  const order = l.map((_, i) => i).sort((a, b) => l[b].rad - l[a].rad || a - b), level = l.map(() => -1), done = l.map(() => false);
  for (const i of order) { const no = new Set([...meets[i]].map(j => level[j])); let v = 0; while (no.has(v)) v++; level[i] = v; }
  order.sort((a, b) => level[a] - level[b]);
  /** Układa wszystkie kable i mówi, którym zabrakło wysokości. */
  const lay = (long: number[]) => { done.fill(false); const short: number[] = []; for (const i of order) {
    const q = l[i], n = q.X.length, low = q.rad + LIFT, need = new Float64Array(n), most = Math.max(0, high[i] - q.rad - 0.1 - low);
    for (const { k, j, s, f, d } of hits[i]) { if (!done[j]) continue; const o = l[j], a = o.depth[s], b = o.depth[s + 1], R = q.rad + o.rad - TOUCH; need[k] = Math.max(need[k], a + (b - a) * f + Math.sqrt(R * R - d * d) * Math.hypot(1, (b - a) / (o.run[s + 1] - o.run[s])) - low); }
    done[i] = true; q.depth.fill(low); if (!need.some(v => v > 0)) continue; if (need.some(v => v > most + 0.05)) short.push(i);
    const lift = new Float64Array(n), ramp = (k: number, m: number) => { const u = Math.abs(q.run[k] - q.run[m]) - STEP; if (u >= long[i]) return false; lift[m] = Math.max(lift[m], need[k] * (u <= 0 ? 1 : (1 + Math.cos(Math.PI * u / long[i])) / 2)); return true; };
    for (let k = 0; k < n; k++) if (need[k] > 0) { let m = k; while (m < n && ramp(k, m)) m++; m = k - 1; while (m >= 0 && ramp(k, m)) m--; }
    for (let k = 0; k < n; k++) q.depth[k] = low + Math.min(most, lift[k]);
  } return short; };
  // długa rampa może wypaść już na następnym skrzyżowaniu: tam, gdzie przez to brakuje wysokości, kable schodzą szybciej
  const long = l.map(() => RAMP); for (let n = 0; n < 3; n++) { const short = lay(long), steep = short.flatMap(i => [i, ...meets[i]]).filter(i => long[i] > STEEP); if (!steep.length) break; for (const i of steep) long[i] = STEEP; if (n === 2) lay(long); }
}
