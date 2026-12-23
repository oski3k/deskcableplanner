import type { SystemPack } from '../systems/types';
import type { P3 } from './types';
import { DX, DY, opp } from './util';

/** Punkt, w którym kabel może wejść do kanału: węzeł siatki, koszt i swobodny odcinek od portu. */
export interface Cand { n: number; cost: number; path: P3[]; /** kierunek od kanału do portu, (0,0) gdy pionowo */ dir: [number, number]; /** węzły, nad którymi kabel wisi luzem między kanałem a portem */ over: number[] }
export interface RCable {
  id: string; d: number; area: number; minBend: number;
  /** 0: wystarczy L; r > 0: potrzebny łuk C o tym promieniu */ needR: number;
  starts: Cand[]; ends: Cand[]; via: number[]; avoid: Uint8Array | null; canCut: boolean; /** ma parę „zawsze razem”, więc wspólny kanał bywa tańszy */ bonus: boolean;
}
export interface Weights { len: number; fresh: number; bend: number; joint: number; /** ostatnia deska ratunku: dziura w ściance zamiast T */ cut: number; cross: number; near: number; /** kabel wychodzi bokiem względem portu */ side: number; /** kabel luzem nad cudzym kanałem, za każdy węzeł */ over: number }
export interface Route { nodes: number[]; a: Cand; b: Cand; needR: number }

const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
const POP2DIR: Record<number, number> = { 1: 0, 2: 1, 4: 2, 8: 3 };
const straight = (m: number) => m === 5 || m === 10;

/**
 * Sieć kanałów na siatce węzłów. Węzeł to blok W×W pól, więc kanały o szerokości W nigdy nie zachodzą na siebie częściowo.
 * „Zasięg” węzła: ile pól poza blokiem zajmuje element w tym miejscu
 * (-1 zwykły odcinek, 0 wycięcie boczne, 1 kształt L/T/X, r łuk C).
 */
export class Net {
  readonly mask: Uint8Array; readonly reach: Int8Array; readonly needC: Uint8Array; readonly extra: Uint8Array; readonly exits: Uint8Array;
  /** wyloty: ile kanałów i który (ostatni) potrzebuje, by to pole zostało puste */
  readonly mouths: Uint8Array; readonly mouthOf: Int32Array;
  nodeCables = new Map<number, string[]>(); edgeCables = new Map<number, string[]>(); edgeArea = new Map<number, number>();
  /** ile kabli wisi luzem nad węzłem */ readonly flown: Uint8Array;
  private used: number[] = [];
  private dist = new Float64Array(0); private prev = new Int32Array(0);
  readonly rmax: number;
  constructor(readonly mx: number, readonly my: number, readonly W: number, readonly avail: Uint8Array, readonly pack: SystemPack,
    readonly cables: Map<string, RCable>, readonly compat: (a: string, b: string) => boolean, readonly bonus: (a: string, b: string) => boolean, readonly cap: number, /** pola zajęte przez urządzenia i przeszkody: kabel tędy nie wyjdzie z kanału */ readonly solid: Uint8Array) {
    const n = mx * my;
    this.mask = new Uint8Array(n); this.reach = new Int8Array(n).fill(-1); this.needC = new Uint8Array(n); this.extra = new Uint8Array(n); this.exits = new Uint8Array(n);
    this.flown = new Uint8Array(n); this.mouths = new Uint8Array(n); this.mouthOf = new Int32Array(n).fill(-1);
    this.rmax = Math.max(pack.channel.arm, ...pack.channel.curves);
  }
  step(n: number, d: number) { const i = n % this.mx + DX[d], j = ((n / this.mx) | 0) + DY[d]; return i < 0 || j < 0 || i >= this.mx || j >= this.my ? -1 : j * this.mx + i; }
  dirOf(a: number, b: number) { return b === a + 1 ? 0 : b === a + this.mx ? 1 : b === a - 1 ? 2 : 3; }
  edge(n: number, d: number) { return d === 0 ? n * 2 : d === 1 ? n * 2 + 1 : d === 2 ? (n - 1) * 2 : (n - this.mx) * 2 + 1; }

  reachOf(mask: number, needR: number, exits: boolean): number | null {
    const c = POP[mask];
    if (c < 2) return -1;
    if (c === 2) return straight(mask) ? (exits ? 0 : -1) : exits ? null : Math.max(this.pack.channel.arm, needR);
    return exits || needR ? null : this.pack.channel.arm;
  }
  /** Pola, przez które przechodzi łuk C po wewnętrznej stronie zakrętu. */
  sweep(n: number, a: number, b: number, r: number): number[] {
    if (!r) return [];
    const S = this.W * this.pack.pitch, R = this.pack.channel.curveRadius(this.W, r), out: number[] = [], m = Math.ceil(R / S) + 1;
    const i = n % this.mx, j = (n / this.mx) | 0;
    for (let u = 1; u <= m; u++) for (let v = 1; v <= m; v++) {
      const near = (c: number) => Math.max(0, Math.abs(R - c * S) - S / 2), far = (c: number) => Math.abs(R - c * S) + S / 2;
      if (R - u * S < -S / 2 || R - v * S < -S / 2) continue;
      if (Math.hypot(near(u), near(v)) < R + S / 2 - 0.5 && Math.hypot(far(u), far(v)) > R - S / 2 + 0.5) {
        const x = i + DX[a] * u + DX[b] * v, y = j + DY[a] * u + DY[b] * v;
        out.push(x < 0 || y < 0 || x >= this.mx || y >= this.my ? -1 : y * this.mx + x);
      }
    }
    return out;
  }

  /** Buduje sieć z gotowych tras. Zwraca false, gdy z tras nie da się złożyć elementów. */
  build(routes: Iterable<[string, Route]>): boolean {
    for (const n of this.used) { this.mask[n] = 0; this.reach[n] = -1; this.needC[n] = 0; this.exits[n] = 0; this.extra[n] = 0; }
    this.mouths.fill(0); this.flown.fill(0);
    this.used = []; this.nodeCables.clear(); this.edgeCables.clear(); this.edgeArea.clear();
    const touch = (n: number) => { this.used.push(n); };
    let ok = true;
    for (const [id, r] of routes) {
      const c = this.cables.get(id)!, N = r.nodes; for (const e of [r.a, r.b]) for (const n of e.over) this.flown[n]++;
      for (let k = 0; k < N.length; k++) {
        const n = N[k]; touch(n);
        const l = this.nodeCables.get(n); if (l) l.push(id); else this.nodeCables.set(n, [id]);
        if (k === 0 || k === N.length - 1) this.exits[n] = 1;
        if (k + 1 < N.length) {
          const d = this.dirOf(n, N[k + 1]), e = this.edge(n, d);
          this.mask[n] |= 1 << d; this.mask[N[k + 1]] |= 1 << opp(d);
          const q = this.edgeCables.get(e); if (q) q.push(id); else this.edgeCables.set(e, [id]);
          const ar = (this.edgeArea.get(e) ?? 0) + c.area; this.edgeArea.set(e, ar); if (ar > this.cap + 1e-6) ok = false;
          if (k > 0 && this.dirOf(N[k - 1], n) !== d) this.needC[n] = Math.max(this.needC[n], r.needR);
        }
      }
    }
    for (const n of this.nodeCables.keys()) {
      const q = this.reachOf(this.mask[n], this.needC[n], this.exits[n] > 0);
      if (q === null) { ok = false; this.reach[n] = this.pack.channel.arm; } else this.reach[n] = q;
      if (this.needC[n] && POP[this.mask[n]] === 2) {
        const ds = [0, 1, 2, 3].filter(d => this.mask[n] & (1 << d));
        for (const s of this.sweep(n, ds[0], ds[1], this.needC[n])) if (s < 0 || !this.avail[s] || this.extra[s]) ok = false; else { this.extra[s] = 1; touch(s); }
      }
    }
    for (const n of this.nodeCables.keys()) {
      if (this.extra[n]) ok = false;
      if (this.reach[n] >= 0) for (let d = 0; d < 4; d++) if (this.mask[n] & (1 << d) && this.clear(n, d) < this.reach[n]) ok = false;
      if (this.exits[n]) {
        const m = this.mask[n], open = (d: number) => this.isOpen(this.step(n, d));
        if (POP[m] === 1) { const d = opp(POP2DIR[m]); if (!open(d)) ok = false; const q = this.step(n, d); if (q >= 0) { this.mouths[q]++; this.mouthOf[q] = n; } }
        else if (m === 0) { if (!(open(0) && open(2)) && !(open(1) && open(3))) ok = false; }
        else if (this.reach[n] === 0 && !(m === 5 ? open(1) || open(3) : open(0) || open(2))) ok = false;
      }
    }
    return ok;
  }
  /** Czy kabel może wyjść z kanału w stronę tego pola. Poza siatką zawsze może. */
  isOpen(q: number) { return q < 0 || (!this.nodeCables.has(q) && !this.extra[q] && !this.solid[q]); }
  /** Ile pól można zająć od węzła w stronę d, zanim zacznie się inny element. */
  clear(n: number, d: number): number {
    let q = n;
    for (let k = 1; k <= 2 * this.rmax + 1; k++) {
      q = this.step(q, d);
      if (this.reach[q] >= 0) return (k - 1) * this.W - this.reach[q];
      if (!(this.mask[q] & (1 << d))) return k * this.W;
    }
    return 99;
  }

  route(c: RCable, w: Weights): Route | null {
    const ban = new Set<number>();
    for (let t = 0; t < 8; t++) {
      const r = this.search(c, w, ban);
      if (!r) return null;
      const seen = new Set<number>(); let dup = -1;
      for (const n of r.nodes) { if (seen.has(n)) { dup = n; break; } seen.add(n); }
      if (dup < 0 && c.needR) for (let k = 1; k + 1 < r.nodes.length && dup < 0; k++) {
        const a = this.dirOf(r.nodes[k], r.nodes[k - 1]), b = this.dirOf(r.nodes[k], r.nodes[k + 1]);
        if (a !== opp(b)) for (const s of this.sweep(r.nodes[k], a, b, c.needR)) if (seen.has(s)) { dup = s; break; }
      }
      if (dup < 0) return r;
      ban.add(dup);
    }
    return null;
  }

  /* Najgorętsza pętla programu. */
  private search(c: RCable, w: Weights, ban: Set<number>): Route | null {
    const { W, rmax, mask } = this, N = this.mx * this.my, F = 2 * rmax + 1, LY = c.via.length + 1, S = N * 4 * F * LY;
    if (this.dist.length < S) { this.dist = new Float64Array(S); this.prev = new Int32Array(S); }
    const dist = this.dist, prev = this.prev; dist.fill(Infinity, 0, S);
    const goal = new Map<number, number>(), endCost = c.ends.map(e => { let k = e.cost; for (const n of e.over) if (this.nodeCables.has(n)) k += w.over; return k; }); c.ends.forEach((e, i) => { const o = goal.get(e.n); if (o === undefined || endCost[o] > endCost[i]) goal.set(e.n, i); });
    const startOf = new Map<number, number>(); c.starts.forEach((e, i) => { const o = startOf.get(e.n); if (o === undefined || c.starts[o].cost > e.cost) startOf.set(e.n, i); });
    const heapK: number[] = [], heapV: number[] = [];
    const push = (k: number, v: number) => { let i = heapK.length; heapK.push(k); heapV.push(v); while (i) { const p = (i - 1) >> 1; if (heapK[p] < k || (heapK[p] === k && heapV[p] <= v)) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = k; heapV[i] = v; };
    const pop = () => { const v = heapV[0], k = heapK.pop()!, x = heapV.pop()!, n = heapK.length; if (n) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && (heapK[q + 1] < heapK[q] || (heapK[q + 1] === heapK[q] && heapV[q + 1] < heapV[q]))) q++; if (heapK[q] > k || (heapK[q] === k && heapV[q] >= x)) break; heapK[i] = heapK[q]; heapV[i] = heapV[q]; i = q; } heapK[i] = k; heapV[i] = x; } return v; };
    const okAll = (l: string[] | undefined) => !l || l.every(o => o === c.id || this.compat(c.id, o));
    const usable = (n: number) => n >= 0 && this.avail[n] === 1 && !this.extra[n] && !ban.has(n) && !(c.avoid && c.avoid[n]);
    const pitch = W * this.pack.pitch;
    const sideOpen = (n: number, m: number) => m === 5 ? this.isOpen(this.step(n, 1)) || this.isOpen(this.step(n, 3)) : this.isOpen(this.step(n, 0)) || this.isOpen(this.step(n, 2));
    /** Kara, gdy kabel po wyjściu z kanału musi zawrócić w stronę portu. */
    const awkward = (e: Cand, out: number) => { const [x, y] = e.dir, t = x * DX[out] + y * DY[out]; return x === 0 && y === 0 ? 0 : t < -0.3 ? 90 : t < 0.3 ? w.side : 0; };
    const overs = (e: Cand) => { let k = 0; for (const n of e.over) if (this.nodeCables.has(n)) k += w.over; return k; };
    let best = Infinity, bestS = -1, bestZero = -1;
    // A*: najtańszy możliwy koszt do końca, policzony transformatą odległości (nigdy nie zawyża)
    const low = pitch * w.len * (c.bonus ? 0.7 : 1), h = new Float64Array(N).fill(Infinity), { mx, my } = this;
    for (const e of c.ends) if (e.cost < h[e.n]) h[e.n] = e.cost;
    for (let n = 0; n < N; n++) { if (n % mx) h[n] = Math.min(h[n], h[n - 1] + low); if (n >= mx) h[n] = Math.min(h[n], h[n - mx] + low); }
    for (let n = N - 1; n >= 0; n--) { if (n % mx < mx - 1) h[n] = Math.min(h[n], h[n + 1] + low); if (n < mx * (my - 1)) h[n] = Math.min(h[n], h[n + mx] + low); }

    /** Krok z n w stronę o; f to wolne pola od ostatniego kształtu. */
    const go = (from: number, base: number, n: number, o: number, f: number, layer: number) => {
      const m = this.step(n, o); if (!usable(m) || (this.mouths[m] && !(this.mouths[m] === 1 && this.mouthOf[m] === n))) return;
      const e = this.edge(n, o), l = this.edgeCables.get(e);
      let k = base + pitch * w.len;
      if (l) {
        if (!okAll(l) || (this.edgeArea.get(e) ?? 0) + c.area > this.cap) return;
        if (!l.some(q => this.bonus(c.id, q))) k += 0; else k -= pitch * w.len * 0.3;
      } else {
        if (c.area > this.cap) return;
        k += pitch * w.fresh;
        if (!mask[m]) for (const s of [(o + 1) & 3, (o + 3) & 3]) { const q = this.step(m, s); if (q >= 0 && this.nodeCables.has(q)) k += w.near; }
        if (!mask[m] && this.flown[m]) k += w.over;
      }
      const lay = layer < c.via.length && m === c.via[layer] ? layer + 1 : layer;
      const st = (((lay * N + m) * 4 + o) * F) + Math.min(rmax, Math.max(-rmax, f)) + rmax;
      if (k < dist[st] - 1e-9 && k + h[m] < best) { dist[st] = k; prev[st] = from; push(k + h[m], st); }
    };

    for (const [n, ci] of startOf) {
      if (!usable(n)) continue;
      const cost = c.starts[ci].cost + overs(c.starts[ci]), g = goal.get(n), m0 = mask[n], lay = c.via[0] === n ? 1 : 0;
      if (g !== undefined && !this.nodeCables.has(n) && !this.mouths[n] && ((this.isOpen(this.step(n, 0)) && this.isOpen(this.step(n, 2))) || (this.isOpen(this.step(n, 1)) && this.isOpen(this.step(n, 3)))) && lay === c.via.length && cost + endCost[g] < best) { best = cost + endCost[g] + pitch * w.fresh; bestZero = n; bestS = -1; }
      if (this.nodeCables.has(n) && !okAll(this.nodeCables.get(n))) continue;
      for (let o = 0; o < 4; o++) {
        const nm = m0 | (1 << o), q = this.reachOf(nm, this.needC[n], true);
        if (q === null) continue;
        if (q === 0) { // wycięcie w istniejącym kanale
          if (!c.canCut || !sideOpen(n, nm)) continue;
          let okc = true; for (let d = 0; d < 4; d++) if (m0 & (1 << d) && this.clear(n, d) < 0) okc = false;
          if (!okc) continue;
          go(-1 - n, cost + w.cut, n, o, 0, lay);
        } else if (this.mouths[n] === 0 && this.isOpen(this.step(n, opp(o)))) go(-1 - n, cost + awkward(c.starts[ci], opp(o)), n, o, W, lay);
      }
    }
    while (heapK.length) {
      const key = heapK[0]; if (key >= best) break;
      const st = pop(), top = dist[st];
      const f = st % F - rmax; let r = (st / F) | 0; const din = r & 3; r >>= 2; const n = r % N, layer = (r / N) | 0; if (key > top + h[n] + 1e-9) continue;
      const m0 = mask[n], back = opp(din), inBit = 1 << back, inNew = !(m0 & inBit), here = this.nodeCables.get(n);
      // koniec trasy
      const g = goal.get(n);
      if (g !== undefined && layer === c.via.length && (!here || okAll(here))) {
        const nm = m0 | inBit, q = this.reachOf(nm, this.needC[n], true);
        let extra = -1;
        if (q === -1) { if (f + W >= 0 && this.isOpen(this.step(n, din))) extra = awkward(c.ends[g], din); }
        else if (q === 0 && c.canCut && f >= 0 && sideOpen(n, nm)) { extra = w.cut; for (let d = 0; d < 4; d++) if (m0 & (1 << d) && this.clear(n, d) < 0) extra = -1; }
        if (extra >= 0) { const t = top + extra + endCost[g]; if (t < best) { best = t; bestS = st; bestZero = -1; } }
      }
      for (let o = 0; o < 4; o++) {
        if (o === back) continue;
        const outNew = !(m0 & (1 << o)), turn = o !== din, nm = m0 | inBit | (1 << o);
        let cost = top;
        if (here && (inNew || outNew)) {
          const perp = (1 << ((din + 1) & 3)) | (1 << ((din + 3) & 3));
          const crossing = inNew && outNew && !turn && m0 === perp && !this.exits[n];
          if (!crossing && !okAll(here)) continue;
          if (crossing) cost += w.cross;
        }
        const needR = Math.max(this.needC[n], turn ? c.needR : 0), q = this.reachOf(nm, needR, this.exits[n] > 0);
        if (q === null) continue;
        if (turn) cost += w.bend;
        let nf = f + W;
        if (q >= 0) {
          if (f < q) continue;
          const old = this.reach[n];
          if (here && (q > old || nm !== m0)) { let okc = true; for (let d = 0; d < 4; d++) if (m0 & (1 << d) && this.clear(n, d) < q) { okc = false; break; } if (!okc) continue; }
          if (needR > this.needC[n] && POP[nm] === 2 && this.sweep(n, back, o, needR).some(s => s < 0 || !usable(s) || this.mouths[s] || this.nodeCables.has(s))) continue;
          if (POP[nm] > 2 && POP[nm] > POP[m0]) cost += w.joint;
          nf = -q;
        }
        go(st, cost, n, o, nf, layer);
      }
    }
    if (best === Infinity) return null;
    if (bestZero >= 0) return { nodes: [bestZero], a: c.starts[startOf.get(bestZero)!], b: c.ends[goal.get(bestZero)!], needR: c.needR };
    const nodes: number[] = []; let s = bestS;
    while (s >= 0) { nodes.push((((s / F) | 0) >> 2) % N); s = prev[s]; }
    nodes.push(-1 - s); nodes.reverse();
    return { nodes, a: c.starts[startOf.get(nodes[0])!], b: c.ends[goal.get(nodes[nodes.length - 1])!], needR: c.needR };
  }

  /** Rozłączne sieci kanałów (połączone także skrzyżowaniami). */
  components(): Map<number, number> {
    const id = new Map<number, number>(); let c = 0;
    for (const n0 of [...this.nodeCables.keys()].sort((a, b) => a - b)) {
      if (id.has(n0)) continue;
      const st = [n0]; id.set(n0, c);
      while (st.length) { const n = st.pop()!; for (let d = 0; d < 4; d++) if (this.mask[n] & (1 << d)) { const m = this.step(n, d); if (!id.has(m)) { id.set(m, c); st.push(m); } } }
      c++;
    }
    return id;
  }
}

/** Największy promień osi kabla w zakręcie L, gdy inne kable zajmują część szerokości. */
export function bendInL(inner: number, occupied: number, d: number) {
  const c = inner - Math.max(0, occupied - d) - d / 2;
  return Math.max(0, (Math.SQRT2 * c - d / 2) / (Math.SQRT2 - 1));
}
export const bendInC = (R: number, inner: number, occupied: number, d: number) => R - inner / 2 + Math.max(0, inner - Math.max(occupied, d)) + d / 2;
/** Szerokość zajęta przez wiązkę; 0,7 to gęstość upakowania okrągłych kabli (założenie). */
export const occupied = (area: number, h: number, d: number, inner: number) => Math.min(inner, Math.max(d, area / (0.7 * h)));
