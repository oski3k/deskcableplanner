import type { SystemPack } from '../systems/types';
import type { P3 } from './types';
import { bestArc, type Tip } from './bend';
import { CABLE_GAP, stackHeight, WALL } from './stack';
import { DX, DY, opp } from './util';

/** A point where a cable can enter a channel: grid node, cost and the free stretch from the port. */
export interface Cand { n: number; cost: number; path: P3[]; /** direction from the channel to the port, (0,0) when vertical */ dir: [number, number]; /** the direction in which the cable leaves the port; missing when vertical */ u?: readonly [number, number]; /** nodes the cable hangs over loosely between the channel and the port */ over: number[]; /** how many millimetres the cable runs over the desktop although it could run under it */ top?: number; /** the plug of a device under the desktop that the cable must reach in an arc */ tip?: Tip; /** centre of the mouth and the distance to its edge */ face?: { c: P3; half: number }; /** computed arcs: the turn and the missing bend room for the four mouth directions */ arcs?: Float64Array }
/** A candidate ready for route search; run is the length of the free stretch, computed once because it is asked for all the time. */
export interface Lead extends Cand { run: number }
export interface RCable {
  id: string; d: number; area: number; minBend: number;
  /** 0: an L is enough; r > 0: needs a C arc of this radius */ needR: number;
  starts: Lead[]; ends: Lead[]; via: number[]; avoid: Uint8Array | null; canCut: boolean; /** spools the route should pass through, in this order */ spools?: Want[]; /** has an “always together” pair, so a shared channel may be cheaper */ bonus: boolean;
}
export interface Weights { len: number; fresh: number; bend: number; joint: number; /** the last resort: a hole in the wall instead of a T */ cut: number; cross: number; near: number; /** the cable leaves the channel sideways to the port instead of through an elbow */ side: number; /** the mouth faces away from the port, so the cable would have to turn back */ back: number; /** a loose cable over another channel, per node */ over: number; /** a new channel mouth where no cable leaves yet */ gate: number; /** a channel shared with a cable from another side of the desk, per millimetre */ mix?: number }
export interface Route { nodes: number[]; a: Lead; b: Lead; needR: number; /** krótki przeskok bez kanału: jedyny węzeł tylko mówi, którędy kabel idzie */ hop?: true; spools?: Laid[]; /** what it cost at the time of the search */ cost?: number }
/** The spool a cable needs: side length and the thickest other cable that can pass under the winding. */
export interface Want { n: number; room: number }
/** A spool on a route: run is the nodes of the straight side in direction o, drum the drum cells on side s. It winds one cable, others may only pass straight through. */
export interface Laid { run: number[]; drum: number[]; o: number; s: number; room: number }
/** Nodes of the straight side where the spool behaves like a shape with arms: every third, starting from the second. */
const isMid = (i: number, n: number) => i % 3 === 1 || (i === n - 2 && n % 3 !== 0);

/** Zapamiętane przecięcia par tras: trasa raz znaleziona się nie zmienia, a pytamy o nią przy każdej próbie. */
const CROSSED = new WeakMap<Route, WeakMap<Route, boolean>>();
/** Do tylu milimetrów pod blatem kabel idzie wprost. Kanał o jednym polu niczego by tu nie schował, a kabel i tak przechodziłby obok jego ścianek. */
const HOP = 225, /** a tyle, gdy kabel i tak dostałby tylko samotny kanał o jednym polu */ LONE = 350;
const bare = (e: Cand) => { const l = e.path, a = l[l.length - 2], b = l[l.length - 1]; return a ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
/** Czy między tymi końcami kabel obejdzie się bez kanału. */
export const hops = (a: Cand, b: Cand, max = HOP) => bare(a) + bare(b) <= max;
/** Zdejmuje samotne kanały o jednym polu: nic nie chowają, a kabel ociera się w nich o ścianki. */
export function unlone(routes: Map<string, Route>, cables: Map<string, RCable>, keep: (id: string) => boolean) {
  const uses = new Map<number, number>(); for (const r of routes.values()) if (!r.hop) for (const n of r.nodes) uses.set(n, (uses.get(n) ?? 0) + 1);
  for (const [id, r] of routes) if (!r.hop && r.nodes.length === 1 && uses.get(r.nodes[0]) === 1 && !cables.get(id)!.via.length && !keep(id) && hops(r.a, r.b, LONE)) routes.set(id, { ...r, hop: true });
}

/** Only the comparison of directions, without the weight of the goal. */
const EVEN = { side: 1, back: 4 } as Weights;
/** After this many steps per grid cell the search for a route through spools gives up: if there is one, it is usually found much earlier. */
const PATIENCE = 4;
const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
const POP2DIR: Record<number, number> = { 1: 0, 2: 1, 4: 2, 8: 3 };
const straight = (m: number) => m === 5 || m === 10;
/** Up to this many radians of turn an entry is natural; a right angle costs the whole side, and turning back costs back on top of it. */
const CALM = 0.25, SQUARE = Math.PI / 2, /** a hairpin at the plug is the worst thing that can happen to a thick cable: this many times back for a full turn */ HAIRPIN = 3;
/** The turn and the missing bend room (0–1) on the way from a mouth facing out to the plug. */
const arcOf = (e: Cand, out: number): [number, number] => {
  const l = e.arcs ??= new Float64Array(8).fill(-1); if (l[out * 2] < 0) { const { c, half } = e.face!, r = bestArc([c[0] + DX[out] * half, c[1] + DY[out] * half, c[2]], [DX[out], DY[out]], e.tip!); l[out * 2] = r.turn; l[out * 2 + 1] = Math.min(1, Math.max(0, 1 - r.ease)); }
  return [l[out * 2], l[out * 2 + 1]];
};
/** Penalty for a mouth facing out that does not look at the plug. The cable should leave the channel straight, without turning back and without an arc tighter than its thickness allows. */
export const awkward = (e: Cand, out: number, w: Weights) => {
  if (e.tip && e.face) { const [turn, tight] = arcOf(e, out); return Math.max(0, turn - CALM) / (SQUARE - CALM) * w.side + (Math.max(0, turn - SQUARE) / SQUARE * HAIRPIN + tight) * w.back; }
  const [x, y] = e.dir, t = x * DX[out] + y * DY[out], face = e.u ? -(e.u[0] * DX[out] + e.u[1] * DY[out]) : 1; if (x === 0 && y === 0) return 0;
  return t < -0.25 || face < -0.5 ? w.back : Math.max(0, Math.acos(Math.min(1, t)) - CALM) / (SQUARE - CALM) * w.side + (face < 0.3 ? w.side * 0.25 : 0);
};

/** A queue with the smallest key first and, in a tie, the smallest value, so the order of removal depends only on the contents. Four children per node: it is shallower than a binary one. */
class Heap {
  k = new Float64Array(1 << 14); private v = new Int32Array(1 << 14); size = 0;
  push(k: number, v: number) {
    if (this.size === this.k.length) { const a = new Float64Array(this.size * 2), b = new Int32Array(this.size * 2); a.set(this.k); b.set(this.v); this.k = a; this.v = b; }
    const K = this.k, V = this.v; let i = this.size++; while (i) { const p = (i - 1) >> 2; if (K[p] < k || (K[p] === k && V[p] <= v)) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], n = --this.size; if (!n) return top; const k = K[n], x = V[n]; let i = 0;
    for (;;) { let q = 4 * i + 1; if (q >= n) break; const e = q + 4 < n ? q + 4 : n; let kq = K[q]; for (let j = q + 1; j < e; j++) { const kj = K[j]; if (kj < kq || (kj === kq && V[j] < V[q])) { q = j; kq = kj; } } if (kq > k || (kq === k && V[q] >= x)) break; K[i] = kq; V[i] = V[q]; i = q; }
    K[i] = k; V[i] = x; return top;
  }
}

/**
 * The channel network on a grid of nodes. A node is a block of W×W cells, so channels of width W never overlap partially.
 * The “reach” of a node: how many cells outside the block the part in this place takes
 * (-1 a plain stretch, 0 a side cut-out, 1 an L/T/X shape, r a C arc).
 */
export class Net {
  readonly mask: Uint8Array; readonly reach: Int8Array; readonly needC: Uint8Array; readonly extra: Uint8Array; readonly exits: Uint8Array; /** wychodzi tędy kabel za gruby na wycięcie boczne, więc wylot musi zostać otwartym końcem */ private readonly thick: Uint8Array; private readonly slim: number;
  /** mouths: how many channels, and which one (the last), need this cell to stay empty */
  readonly mouths: Uint8Array; readonly mouthOf: Int32Array;
  nodeCables = new Map<number, string[]>(); edgeCables = new Map<number, string[]>(); edgeArea = new Map<number, number>();
  /** how many cables hang loosely over the node */ readonly flown: Uint8Array; /** whether any cable runs through the node; the same as nodeCables.has, but faster */ private readonly busy: Uint8Array;
  /** the straight side of a spool: 1 a plain cell, 2 a cell that keeps its distance from neighbouring shapes */ readonly wound: Uint8Array; /** the spool standing on a cell and the cable it winds */ readonly winder = new Map<number, { id: string; room: number }>();
  /** neighbours of every node, -1 outside the grid */ private readonly next: Int32Array;
  /** routes that fit in a single cell */ private readonly single = new Map<number, Route>();
  private used: number[] = []; /** the routes the network consists of, and whether parts can be put together from them */ private laid: [string, Route][] = []; private sound = true;
  private dist = new Float64Array(0); private prev = new Int32Array(0); /** the search queue and the queue of distances computed backwards from the plug */ private readonly ahead = new Heap(); private readonly behind = new Heap();
  /** working arrays of the search, reused all the time */ private readonly stepK: Float64Array; private readonly passQ: Int8Array; private readonly passK: Float64Array;
  readonly rmax: number;
  constructor(readonly mx: number, readonly my: number, readonly W: number, readonly avail: Uint8Array, readonly pack: SystemPack,
    readonly cables: ReadonlyMap<string, Pick<RCable, 'd' | 'area'>>, readonly compat: (a: string, b: string) => boolean, readonly bonus: (a: string, b: string) => boolean, readonly cap: number, /** cells taken by devices and obstacles: a cable cannot leave a channel through them */ readonly solid: Uint8Array, /** extra charge for a new channel at this node, e.g. at the front near the knees */ readonly toll: Float64Array = new Float64Array(mx * my), /** whether the cables belong to different sides of the desk, so it is better for them to run apart */ readonly foreign: (a: string, b: string) => boolean = () => false, /** wysokość wnętrza najwyższego dozwolonego kanału: tyle miejsca mają warstwy kabli */ readonly tall = Infinity) {
    const n = mx * my;
    this.mask = new Uint8Array(n); this.reach = new Int8Array(n).fill(-1); this.needC = new Uint8Array(n); this.extra = new Uint8Array(n); this.exits = new Uint8Array(n); this.thick = new Uint8Array(n); this.slim = Math.min(pack.channel.cutWidth - 1, pack.channel.cutHeight(pack.channel.heights[0]));
    this.flown = new Uint8Array(n); this.busy = new Uint8Array(n); this.wound = new Uint8Array(n); this.mouths = new Uint8Array(n); this.mouthOf = new Int32Array(n).fill(-1);
    this.next = new Int32Array(n * 4); for (let q = 0; q < n; q++) for (let d = 0; d < 4; d++) { const i = q % mx + DX[d], j = ((q / mx) | 0) + DY[d]; this.next[q * 4 + d] = i < 0 || j < 0 || i >= mx || j >= my ? -1 : j * mx + i; }
    this.stepK = new Float64Array(n * 4); this.passQ = new Int8Array(n * 16); this.passK = new Float64Array(n * 16);
    this.rmax = Math.max(pack.channel.arm, ...pack.channel.curves);
  }
  step(n: number, d: number) { return n < 0 ? -1 : this.next[n * 4 + d]; }
  dirOf(a: number, b: number) { return b === a + 1 ? 0 : b === a + this.mx ? 1 : b === a - 1 ? 2 : 3; }
  edge(n: number, d: number) { return d === 0 ? n * 2 : d === 1 ? n * 2 + 1 : d === 2 ? (n - 1) * 2 : (n - this.mx) * 2 + 1; }

  reachOf(mask: number, needR: number, exits: boolean): number | null {
    const c = POP[mask];
    if (c < 2) return -1;
    if (c === 2) return straight(mask) ? (exits ? 0 : -1) : exits ? null : Math.max(this.pack.channel.arm, needR);
    return exits || needR ? null : this.pack.channel.arm;
  }
  /** Cells the C arc passes through on the inside of the bend. */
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

  /** Builds the network from finished routes. Returns false when parts cannot be put together from the routes. The same routes as last time are already in place: every third call only asks about them. */
  build(list: Iterable<[string, Route]>): boolean {
    const routes = [...list], was = this.laid;
    if (routes.length !== was.length || routes.some((q, i) => q[0] !== was[i][0] || q[1] !== was[i][1])) { this.laid = routes; this.sound = this.lay(routes); } return this.sound;
  }
  private lay(routes: [string, Route][]): boolean {
    for (const n of this.used) { this.mask[n] = 0; this.reach[n] = -1; this.needC[n] = 0; this.exits[n] = 0; this.thick[n] = 0; this.extra[n] = 0; this.wound[n] = 0; this.busy[n] = 0; }
    this.mouths.fill(0); this.flown.fill(0); this.winder.clear(); this.single.clear();
    this.used = []; this.nodeCables.clear(); this.edgeCables.clear(); this.edgeArea.clear();
    const touch = (n: number) => { this.used.push(n); };
    let ok = true;
    for (const [id, r] of routes) {
      const c = this.cables.get(id)!, N = r.nodes; if (r.hop) { for (const n of new Set([...r.a.over, ...r.b.over, ...N])) this.flown[n]++; continue; } if (N.length === 1) this.single.set(N[0], r); for (const e of [r.a, r.b]) for (const n of e.over) this.flown[n]++;
      for (let k = 0; k < N.length; k++) {
        const n = N[k]; touch(n);
        const l = this.nodeCables.get(n); if (l) l.push(id); else { this.nodeCables.set(n, [id]); this.busy[n] = 1; }
        if (k === 0 || k === N.length - 1) { this.exits[n] = 1; if (c.d > this.slim) this.thick[n] = 1; }
        if (k + 1 < N.length) {
          const d = this.dirOf(n, N[k + 1]), e = this.edge(n, d);
          this.mask[n] |= 1 << d; this.mask[N[k + 1]] |= 1 << opp(d);
          const q = this.edgeCables.get(e); if (q) q.push(id); else this.edgeCables.set(e, [id]);
          const ar = (this.edgeArea.get(e) ?? 0) + c.area; this.edgeArea.set(e, ar); if (ar > this.cap + 1e-6) ok = false;
          if (k > 0 && this.dirOf(N[k - 1], n) !== d) this.needC[n] = Math.max(this.needC[n], r.needR);
        }
      }
    }
    for (const l of this.edgeCables.values()) if (l.length > 1 && !this.layered(l)) ok = false;
    for (const [id, r] of routes) for (const p of r.spools ?? []) {
      p.run.forEach((n, i) => { if (this.wound[n] || !this.passes(this.nodeCables.get(n)!.filter(q => q !== id), p.room)) ok = false; this.wound[n] = isMid(i, p.run.length) ? 2 : 1; this.winder.set(n, { id, room: p.room }); });
      for (const n of p.drum) if (!this.avail[n] || this.extra[n]) ok = false; else { this.extra[n] = 1; touch(n); }
    }
    for (const n of this.nodeCables.keys()) {
      const q = this.wound[n] === 2 ? (straight(this.mask[n]) && !this.exits[n] ? 1 : null) : this.reachOf(this.mask[n], this.needC[n], this.exits[n] > 0);
      if (q === null) { ok = false; this.reach[n] = this.pack.channel.arm; } else { this.reach[n] = q; if (q === 0 && this.thick[n] && !this.nodeCables.get(n)!.every(o => this.locked.has(o))) ok = false; }
      if (this.needC[n] && POP[this.mask[n]] === 2) {
        const ds = [0, 1, 2, 3].filter(d => this.mask[n] & (1 << d));
        for (const s of this.sweep(n, ds[0], ds[1], this.needC[n])) if (s < 0 || !this.avail[s] || this.extra[s]) ok = false; else { this.extra[s] = 1; touch(s); }
      }
    }
    for (const n of this.nodeCables.keys()) {
      if (this.extra[n] || (this.mask[n] && this.single.has(n))) ok = false;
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
  private readonly piles = new Map<string, number>();
  /** Wysokość, jaką zajmują te kable ułożone warstwami. */
  pile(l: string[]): number { const k = l.join(); let h = this.piles.get(k); if (h === undefined) this.piles.set(k, h = stackHeight(l.map(q => this.cables.get(q)!.d), this.pack.channel.innerWidth(this.W) - 2 * WALL)); return h; }
  /** Kable z zablokowanymi trasami. Między sobą zachowują dawne zasady, żeby układ ze starszego projektu się nie unieważnił. */
  locked: ReadonlySet<string> = new Set();
  /** Czy warstwy tych kabli, razem z dokładanym, mieszczą się w najwyższym dozwolonym kanale. Samo pole przekroju nie wystarcza: okrągłe kable nie wypełniają go do końca. */
  private layered(l: string[], more?: string): boolean {
    if (this.tall === Infinity) return true; let wide = more ? this.cables.get(more)!.d : -CABLE_GAP; for (const q of l) wide += CABLE_GAP + this.cables.get(q)!.d; if (wide <= this.pack.channel.innerWidth(this.W) - 2 * WALL) return true;
    const all = more ? [...l, more] : l; return this.pile(all) <= this.tall + 1e-6 || all.every(q => this.locked.has(q));
  }
  /** Czy dwa kable muszą się w kanale przeciąć, więc jeden przechodzi nad drugim: prosto na krzyż albo dlatego, że z obu końców wspólnego odcinka rozchodzą się na przeciwne strony. */
  crossed(a: Route, b: Route): boolean {
    let m = CROSSED.get(a); if (!m) CROSSED.set(a, m = new WeakMap()); let v = m.get(b); if (v === undefined) m.set(b, v = this.crosses(a, b)); return v;
  }
  private crosses(a: Route, b: Route): boolean {
    const N = a.nodes, M = b.nodes, at = new Map(M.map((n, j) => [n, j])), line = (l: number[], i: number) => (i > 0 && i + 1 < l.length && l[i] - l[i - 1] === l[i + 1] - l[i] ? this.dirOf(l[i - 1], l[i]) % 2 : -1);
    /** Kąt, o jaki kabel odbija w lewo od kierunku d: ku następnemu węzłowi, a na końcu trasy ku wtyczce. */
    const bend = (d: number, l: number[], i: number, s: number, r: Route) => { const n = l[i + s], [x, y] = n === undefined ? (s > 0 ? r.b : r.a).dir : [DX[this.dirOf(l[i], n)], DY[this.dirOf(l[i], n)]]; return x || y ? Math.atan2(DX[d] * y - DY[d] * x, DX[d] * x + DY[d] * y) : 0; };
    const side = (p: number, q: number) => (Math.abs(p - q) < 1e-3 ? 0 : Math.sign(p - q));
    for (let i = 0; i < N.length; i++) {
      const j = at.get(N[i]); if (j === undefined) continue; const next = N[i + 1], s = next === undefined ? 0 : M[j + 1] === next ? 1 : M[j - 1] === next ? -1 : 0;
      if (!s) { const u = line(N, i), v = line(M, j); if (u >= 0 && v >= 0 && u !== v) return true; continue; }
      let k = 1; while (N[i + k + 1] !== undefined && M[j + s * (k + 1)] === N[i + k + 1]) k++;
      const e = i + k, h = j + s * k, d = this.dirOf(N[e - 1], N[e]), z = this.dirOf(N[i + 1], N[i]), f = side(bend(d, N, e, 1, a), bend(d, M, h, s, b)), g = side(bend(z, N, i, -1, a), bend(z, M, j, -s, b));
      if (f && f === g) return true; i = e;
    }
    return false;
  }
  /** Whether a cable can leave the channel towards this cell. Outside the grid it always can. */
  isOpen(q: number) { return q < 0 || (!this.nodeCables.has(q) && !this.extra[q] && !this.solid[q]); }
  /** How many cells can be taken from the node towards d before another part starts. */
  clear(n: number, d: number): number {
    let q = n;
    for (let k = 1; k <= 2 * this.rmax + 1; k++) {
      q = this.step(q, d);
      if (this.reach[q] >= 0) return (k - 1) * this.W - this.reach[q];
      if (!(this.mask[q] & (1 << d))) return k * this.W;
    }
    return 99;
  }

  /** Direction of a one-cell channel: the free one in which both ends face their plugs. */
  private lone(n: number, a: Cand, b: Cand, w: Weights): { d: number; k: number } | null {
    let best: { d: number; k: number } | null = null;
    for (let d = 0; d < 4; d++) if (this.isOpen(this.step(n, d)) && this.isOpen(this.step(n, opp(d)))) { const k = awkward(a, d, w) + awkward(b, opp(d), w); if (!best || k < best.k) best = { d, k }; }
    return best;
  }
  /** Whether a one-cell channel lies across the desktop, from left to right. */
  level(n: number) { const r = this.single.get(n), q = r && this.lone(n, r.a, r.b, EVEN); return q ? q.d % 2 === 0 : this.isOpen(this.step(n, 0)) && this.isOpen(this.step(n, 2)); }
  /** The cost of unnatural entries of a laid route: mouths not facing the plugs and loose stretches over channels. Needs a built network. */
  fret(r: Route, w: Weights) {
    const N = r.nodes, m = N.length - 1; let k = r.hop ? 0 : m ? awkward(r.a, this.dirOf(N[1], N[0]), w) + awkward(r.b, this.dirOf(N[m - 1], N[m]), w) : this.lone(N[0], r.a, r.b, w)?.k ?? 0;
    for (const e of [r.a, r.b]) for (const n of e.over) k += this.under(n, w); return k;
  }

  /** limit: a more expensive route does not count; useful when searching for a way through spools */
  route(c: RCable, w: Weights, limit = Infinity): Route | null {
    const ban = new Set<number>(); let spare: Route | null = null;
    for (let t = 0; t < (c.spools ? 10 : 8); t++) {
      const r = this.search(c, w, ban, limit);
      if (!r || (spare && r.cost! > spare.cost! + w.over)) return spare;
      const seen = new Set<number>(); let dup = -1;
      for (const n of r.nodes) { if (seen.has(n)) { dup = n; break; } seen.add(n); }
      if (dup < 0 && c.needR) for (let k = 1; k + 1 < r.nodes.length && dup < 0; k++) {
        const a = this.dirOf(r.nodes[k], r.nodes[k - 1]), b = this.dirOf(r.nodes[k], r.nodes[k + 1]);
        if (a !== opp(b)) for (const s of this.sweep(r.nodes[k], a, b, c.needR)) if (seen.has(s)) { dup = s; break; }
      }
      if (dup < 0 && r.spools) { // the drum cannot stand on its own route, on another spool or under a free end of the cable
        const loose = new Set([...r.a.over, ...r.b.over, r.a.n, r.b.n]);
        for (const p of r.spools) for (const n of p.drum) { if (dup < 0 && (seen.has(n) || loose.has(n))) dup = n; seen.add(n); }
      }
      if (dup < 0) { // the cable's own loose end over its own channel: look for a way around it
        const loose = new Set([...r.a.over, ...r.b.over]), under = r.nodes.find(n => loose.has(n)); if (under === undefined) return r;
        if (!spare || r.cost! < spare.cost!) spare = r; dup = under;
      }
      ban.add(dup);
    }
    return spare;
  }

  /* The hottest loop of the program. */
  private search(c: RCable, w: Weights, ban: Set<number>, limit: number): Route | null {
    const { W, rmax, mask } = this, N = this.mx * this.my, F = 2 * rmax + 1, VV = c.via.length + 1, want = c.spools ?? [], LY = VV * (want.length + 1), S = N * 4 * F * LY;
    if (this.dist.length < S) { this.dist = new Float64Array(S); this.prev = new Int32Array(S); }
    const dist = this.dist, prev = this.prev; dist.fill(Infinity, 0, S);
    const goal = new Map<number, number>(), endCost = c.ends.map(e => { let k = e.cost + this.gate(e.n, w); for (const n of e.over) k += this.under(n, w); return k; }); c.ends.forEach((e, i) => { const o = goal.get(e.n); if (o === undefined || endCost[o] > endCost[i]) goal.set(e.n, i); });
    const goalAt = new Int32Array(N).fill(-1); goal.forEach((i, n) => { goalAt[n] = i; });
    const startOf = new Map<number, number>(); c.starts.forEach((e, i) => { const o = startOf.get(e.n); if (o === undefined || c.starts[o].cost > e.cost) startOf.set(e.n, i); });
    const ahead = this.ahead, behind = this.behind; ahead.size = behind.size = 0;
    const okAll = (l: string[] | undefined) => !l || l.every(o => o === c.id || this.compat(c.id, o));
    const can = (n: number) => this.avail[n] === 1 && /* kabel w kanale o jednym polu wchodzi jednym końcem, a wychodzi drugim, więc nikt już się tam nie dołączy */ !this.single.has(n) && !this.extra[n] && !ban.has(n) && (!this.wound[n] || this.passes([...this.nodeCables.get(n)!.filter(q => q !== this.winder.get(n)!.id), c.id], this.winder.get(n)!.room)) && !(c.avoid && c.avoid[n]);
    const open = new Uint8Array(N); for (let n = 0; n < N; n++) if (can(n)) open[n] = 1;
    const usable = (n: number) => n >= 0 && open[n] === 1;
    const okEnd = (n: number) => { const here = this.nodeCables.get(n); return !here || (!this.wound[n] && okAll(here)); };
    const pitch = W * this.pack.pitch, mix = pitch * (w.mix ?? 0);
    const sideOpen = (n: number, m: number) => m === 5 ? this.isOpen(this.step(n, 1)) || this.isOpen(this.step(n, 3)) : this.isOpen(this.step(n, 0)) || this.isOpen(this.step(n, 2));
    const overs = (e: Cand) => { let k = this.gate(e.n, w); for (const n of e.over) k += this.under(n, w); return k; };
    let best = limit, found = false, bestS = -1, bestZero = -1;
    const low = pitch * (w.len * (c.bonus ? 0.7 : 1) + (want.length ? w.fresh : 0)), h = new Float64Array(N).fill(Infinity), { mx, my } = this;
    for (const e of c.ends) if (e.cost < h[e.n]) h[e.n] = e.cost;

    /** The cost of a step from n towards o, computed once per search; NaN: not computed yet, Infinity: no way through. */
    const steps4 = this.stepK.fill(NaN), stepCost = (n: number, o: number): number => {
      const m = this.step(n, o); if (!usable(m) || (this.mouths[m] && !(this.mouths[m] === 1 && this.mouthOf[m] === n))) return Infinity;
      const l = mask[n] & (1 << o) ? this.edgeCables.get(this.edge(n, o)) : undefined; let k = pitch * w.len;
      if (l) {
        if (!okAll(l) || (this.edgeArea.get(this.edge(n, o)) ?? 0) + c.area > this.cap || !this.layered(l, c.id)) return Infinity;
        if (l.some(q => this.bonus(c.id, q))) k -= pitch * w.len * 0.3;
        return mix && l.some(q => this.foreign(c.id, q)) ? k + mix : k;
      }
      if (c.area > this.cap) return Infinity;
      k += pitch * w.fresh + this.toll[m];
      if (!mask[m]) { for (const s of [(o + 1) & 3, (o + 3) & 3]) { const q = this.step(m, s); if (q >= 0 && this.busy[q]) k += w.near; } if (this.flown[m]) k += w.over; }
      return k;
    };
    for (let n = 0; n < N; n++) if (h[n] < Infinity) { if (open[n]) behind.push(h[n], n); else h[n] = Infinity; }
    /** The cheapest way from x to the plug, from the real costs of steps: thanks to it the search does not look into empty parts of the desktop. Computed backwards and only as far as someone asks. The side of a spool pays nothing for its neighbourhood, so with spools that is not counted here either. */
    const left = (x: number): number => {
      while (behind.size && behind.k[0] < h[x]) {
        const top = behind.k[0]; if (top >= limit) break; const m = behind.pop(); if (top > h[m]) continue;
        for (let o = 0; o < 4; o++) {
          const n = this.step(m, opp(o)); if (n < 0 || !open[n]) continue; const i = n * 4 + o; let d = steps4[i]; if (d !== d) d = steps4[i] = stepCost(n, o);
          if (want.length && d < Infinity) d = Math.min(d, pitch * (w.len + (mask[n] & (1 << o) ? 0 : w.fresh)) + this.toll[m]);
          if (top + d < h[n]) { h[n] = top + d; behind.push(h[n], n); }
        }
      }
      return h[x];
    };
    /** A step from n towards o; f is the number of free cells since the last shape. */
    const go = (from: number, base: number, n: number, o: number, f: number, layer: number) => {
      const i = n * 4 + o; let d = steps4[i]; if (d !== d) d = steps4[i] = stepCost(n, o); if (d === Infinity) return;
      const m = this.next[i], v = layer % VV, lay = v < c.via.length && m === c.via[v] ? layer + 1 : layer, k = base + d;
      const st = (((lay * N + m) * 4 + o) * F) + (f > rmax ? rmax : f < -rmax ? -rmax : f) + rmax;
      if (k >= dist[st] - 1e-9) return; const t = k + left(m); if (t < best) { dist[st] = k; prev[st] = from; if (laid.size) laid.delete(st); ahead.push(t, st); }
    };
    /** Spools placed on the way to the given state. */
    const laid = new Map<number, Laid>(), deep = this.pack.spool?.depth ?? 0;
    const clean = (n: number) => usable(n) && !this.nodeCables.has(n) && !this.mouths[n];
    /** Whether a spool can stand on a cell: a free one, or one on a straight channel that other cables only pass through. */
    const fit = (n: number, o: number, room: number) => { if (clean(n)) return true; const l = this.nodeCables.get(n); return !!l && usable(n) && !this.wound[n] && !this.exits[n] && !this.mouths[n] && this.reach[n] < 0 && !(mask[n] & ~((1 << o) | (1 << opp(o)))) && okAll(l) && this.passes(l, room); };
    /** The sum of free cells in a rectangle from the corner of the grid, so a free drum is checked with one lookup. */
    const sum = new Int32Array(want.length ? (mx + 1) * (my + 1) : 0); if (want.length) for (let y = 0; y < my; y++) for (let x = 0; x < mx; x++) { const n = y * mx + x; sum[(y + 1) * (mx + 1) + x + 1] = sum[y * (mx + 1) + x + 1] + sum[(y + 1) * (mx + 1) + x] - sum[y * (mx + 1) + x] + (clean(n) && !this.flown[n] ? 1 : 0); }
    const free = (x: number, y: number, a: number, b: number) => x >= 0 && y >= 0 && x + a <= mx && y + b <= my && sum[(y + b) * (mx + 1) + x + a] - sum[y * (mx + 1) + x + a] - sum[(y + b) * (mx + 1) + x] + sum[y * (mx + 1) + x] === a * b;
    /** How many consecutive cells from the given one can serve as a straight side, to the right and towards the back. */
    const lines = new Map<number, [Uint8Array, Uint8Array]>(), line = (room: number) => { let l = lines.get(room); if (!l) { l = [new Uint8Array(N), new Uint8Array(N)]; for (let n = N - 1; n >= 0; n--) for (const o of [0, 1]) if (fit(n, o, room)) { const m = this.step(n, o); l[o][n] = Math.min(250, (m < 0 ? 0 : l[o][m]) + 1); } lines.set(room, l); } return l; };
    /** A place for spool p whose straight side starts at first and runs towards o. It does not depend on the way there, so it is computed once. */
    const spots = new Map<number, { l: Laid; k: number } | null>(), spot = (p: number, first: number, o: number) => {
      const { n: size, room } = want[p], x = first % mx, y = (first / mx) | 0, X = o === 2 ? x - size + 1 : x, Y = o === 3 ? y - size + 1 : y; if (X < 0 || Y < 0 || line(room)[o & 1][Y * mx + X] < size) return null;
      const s = [(o + 1) & 3, (o + 3) & 3].find(s => (o & 1 ? free(s === 0 ? X + 1 : X - deep + 1, Y, deep - 1, size) : free(X, s === 1 ? Y + 1 : Y - deep + 1, size, deep - 1))); if (s === undefined) return null;
      const key = (p * N + first) * 4 + o, old = spots.get(key); if (old !== undefined) return old; spots.set(key, null);
      const run: number[] = [], drum: number[] = [], back = opp(o); let k = 0;
      for (let i = 0, m = first; i < size; i++, m = this.step(m, o)) {
        if (isMid(i, size)) for (const d of [o, back]) if (mask[m] & (1 << d) && this.clear(m, d) < 1) return null;
        const e = this.step(m, back) < 0 ? undefined : this.edge(m, back); if (e !== undefined && (this.edgeArea.get(e) ?? 0) + c.area > this.cap) return null;
        k += pitch * (w.len + (e !== undefined && this.edgeCables.has(e) ? 0 : w.fresh)) + this.toll[m]; if (mix && e !== undefined && this.edgeCables.get(e)?.some(q => this.foreign(c.id, q))) k += mix; run.push(m);
        for (let b = 1, q = this.step(m, s); b < deep; b++, q = this.step(q, s)) drum.push(q);
      }
      const q = { l: { run, drum, o, s, room }, k }; spots.set(key, q); return q;
    };
    /** Passing through the next spool: the straight side from node first towards o, the drum on one of the two sides. */
    const hop = (from: number, base: number, first: number, o: number, layer: number) => {
      const p = Math.floor(layer / VV); if (p >= want.length || W !== 1 || c.area > this.cap || base + want[p].n * low >= best) return;
      const q = spot(p, first, o); if (!q) return; let v = layer % VV; for (const m of q.l.run) if (v < c.via.length && m === c.via[v]) v++;
      const { run } = q.l, last = run[run.length - 1], st = (((((p + 1) * VV + v) * N + last) * 4 + o) * F) + rmax - 1, k = base + q.k;
      if (k >= dist[st] - 1e-9 || k + left(last) >= best) return;
      dist[st] = k; prev[st] = from; laid.set(st, q.l); ahead.push(k + h[last], st);
    };

    for (const [n, ci] of startOf) {
      if (!usable(n) || this.wound[n]) continue;
      const cost = c.starts[ci].cost + overs(c.starts[ci]), g = goal.get(n), m0 = mask[n], lay = c.via[0] === n ? 1 : 0;
      if (g !== undefined && !this.nodeCables.has(n) && !this.mouths[n] && lay === c.via.length && !want.length) { const l = this.lone(n, c.starts[ci], c.ends[g], w), k = l ? cost + endCost[g] + pitch * w.fresh + l.k : Infinity; if (k < best) { best = k; bestZero = n; bestS = -1; found = true; } }
      if (this.nodeCables.has(n) && !okAll(this.nodeCables.get(n))) continue;
      for (let o = 0; o < 4; o++) {
        const nm = m0 | (1 << o), q = this.reachOf(nm, this.needC[n], true);
        if (q === null) continue;
        if (q === 0) { // a cut-out in an existing channel
          if (!c.canCut || this.thick[n] || !sideOpen(n, nm)) continue;
          let okc = true; for (let d = 0; d < 4; d++) if (m0 & (1 << d) && this.clear(n, d) < 0) okc = false;
          if (!okc) continue;
          go(-1 - n, cost + w.cut, n, o, 0, lay);
        } else if (this.mouths[n] === 0 && this.isOpen(this.step(n, opp(o)))) {
          const k = cost + awkward(c.starts[ci], opp(o), w); go(-1 - n, k, n, o, W, lay);
          if (want.length && !mask[n]) { hop(-1 - n, k, n, o, 0); const m = this.step(n, o); if (m >= 0) hop(-1 - n, k, m, o, lay); }
        }
      }
    }
    /** Passing through node n from direction din towards o. Depends only on the network, so it is computed once: the reach of the resulting shape and the extra charge. */
    const UNKNOWN = -100, CLOSED = -99, passQ = this.passQ.fill(UNKNOWN), passK = this.passK, pass = (n: number, din: number, o: number, i: number): number => {
      const m0 = mask[n], back = opp(din), inBit = 1 << back, inNew = !(m0 & inBit), here = this.nodeCables.get(n), outNew = !(m0 & (1 << o)), turn = o !== din, nm = m0 | inBit | (1 << o); let cost = 0;
      if (this.wound[n] === 2 && (inNew || outNew)) return CLOSED;
      if (here && (inNew || outNew)) {
        const perp = (1 << ((din + 1) & 3)) | (1 << ((din + 3) & 3)), crossing = inNew && outNew && !turn && m0 === perp && !this.exits[n];
        if (!crossing && !okAll(here)) return CLOSED;
        if (crossing) cost += w.cross + /* jeden kabel musi przejść nad drugim, a najwyższy kanał jest na to za niski */ (this.pile(here) + c.d > this.tall + 1e-6 ? w.over : 0);
      }
      const needR = Math.max(this.needC[n], turn ? c.needR : 0), q = this.wound[n] === 2 ? 1 : this.reachOf(nm, needR, this.exits[n] > 0);
      if (q === null || (q === 0 && this.thick[n])) return CLOSED;
      if (turn) cost += w.bend;
      if (q === 0 && this.reach[n] < 0) cost += w.cut;
      if (q >= 0) {
        if (here && (q > this.reach[n] || nm !== m0)) for (let d = 0; d < 4; d++) if (m0 & (1 << d) && this.clear(n, d) < q) return CLOSED;
        if (needR > this.needC[n] && POP[nm] === 2 && this.sweep(n, back, o, needR).some(s => s < 0 || !usable(s) || this.mouths[s] || this.nodeCables.has(s))) return CLOSED;
        if (POP[nm] > 2 && POP[nm] > POP[m0]) cost += w.joint;
      }
      passK[i] = cost; return q;
    };
    let steps = 0;
    while (ahead.size) {
      const key = ahead.k[0]; if (key >= best) break;
      const st = ahead.pop(), top = dist[st]; if (want.length && ++steps > PATIENCE * N) break;
      const f = st % F - rmax; let r = (st / F) | 0; const din = r & 3; r >>= 2; const n = r % N, layer = (r / N) | 0; if (key > top + h[n] + 1e-9) continue;
      const back = opp(din);
      // end of the route
      const g = goalAt[n];
      if (g >= 0 && layer === LY - 1 && okEnd(n)) {
        const m0 = mask[n], nm = m0 | (1 << back), q = this.reachOf(nm, this.needC[n], true);
        let extra = -1;
        if (q === -1) { if (f + W >= 0 && this.isOpen(this.step(n, din))) extra = awkward(c.ends[g], din, w); }
        else if (q === 0 && c.canCut && !this.thick[n] && f >= 0 && sideOpen(n, nm)) { extra = w.cut; for (let d = 0; d < 4; d++) if (m0 & (1 << d) && this.clear(n, d) < 0) extra = -1; }
        if (extra >= 0) { const t = top + extra + endCost[g]; if (t < best) { best = t; bestS = st; bestZero = -1; found = true; } }
      }
      for (let o = 0; o < 4; o++) {
        if (o === back) continue;
        const i = (n * 4 + din) * 4 + o; let q = passQ[i]; if (q === UNKNOWN) q = passQ[i] = pass(n, din, o, i);
        if (q === CLOSED || (q >= 0 && f < q)) continue;
        const cost = top + passK[i], nf = q >= 0 ? -q : f + W;
        go(st, cost, n, o, nf, layer);
        if (want.length && nf >= 0) { const m = this.step(n, o); if (m >= 0) hop(st, cost, m, o, layer); }
      }
    }
    if (!found) return null;
    if (bestZero >= 0) return { nodes: [bestZero], a: c.starts[startOf.get(bestZero)!], b: c.ends[goal.get(bestZero)!], needR: c.needR, cost: best, ...(!c.via.length && hops(c.starts[startOf.get(bestZero)!], c.ends[goal.get(bestZero)!]) ? { hop: true as const } : {}) };
    const nodes: number[] = [], spools: Laid[] = []; let s = bestS;
    while (s >= 0) { const p = laid.get(s); if (p) { spools.unshift(p); nodes.push(...[...p.run].reverse()); } else nodes.push((((s / F) | 0) >> 2) % N); s = prev[s]; }
    if (nodes[nodes.length - 1] !== -1 - s) nodes.push(-1 - s); nodes.reverse();
    return { nodes, a: c.starts[startOf.get(nodes[0])!], b: c.ends[goal.get(nodes[nodes.length - 1])!], needR: c.needR, cost: best, ...(spools.length ? { spools } : {}) };
  }
  /** The cost of a loose stretch over a node: over another channel, or over a spool, which sticks out lower. */
  private under(n: number, w: Weights) { return this.nodeCables.has(n) ? w.over : this.extra[n] ? w.over * 4 : 0; }
  /** A mouth shared by several cables is free, each further one costs. */
  private gate(n: number, w: Weights) { return this.exits[n] ? 0 : w.gate; }
  /** Whether these cables can pass straight through the spool: in one layer on the floor, under the winding. */
  passes(ids: string[], room: number) { const d = ids.map(i => this.cables.get(i)!.d); return d.every(q => q <= room) && d.reduce((a, q) => a + q, 0) <= this.pack.channel.innerWidth(1) - 1; }
  /** Puts spools on a finished, locked route if it has long enough straight stretches of its own. Needs a network built together with this route. */
  inlay(c: RCable, r: Route, want: Want[]): Laid[] | null {
    const deep = this.pack.spool?.depth ?? 0, N = r.nodes, out: Laid[] = [], taken = new Set<number>(N), mine = new Set([...r.a.over, ...r.b.over]); let at = 0; if (this.W !== 1) return null;
    for (const { n, room } of want) {
      let got: Laid | null = null;
      for (; at + n <= N.length && !got; at++) {
        const run = N.slice(at, at + n), o = this.dirOf(run[0], run[1]); if (!run.every((q, i) => (!i || this.dirOf(run[i - 1], q) === o) && this.reach[q] < 0 && !(this.exits[q] && this.nodeCables.get(q)!.length > 1) && this.passes(this.nodeCables.get(q)!.filter(x => x !== c.id), room) && !this.wound[q])) continue;
        if (run.some((q, i) => isMid(i, n) && [o, opp(o)].some(d => this.mask[q] & (1 << d) && this.clear(q, d) < 1))) continue;
        for (const s of [(o + 1) & 3, (o + 3) & 3]) {
          const drum = run.flatMap(q => { const l: number[] = []; for (let b = 1, m = this.step(q, s); b < deep; b++, m = m < 0 ? m : this.step(m, s)) l.push(m); return l; });
          if (drum.every(m => m >= 0 && this.avail[m] && !this.extra[m] && !this.wound[m] && !this.nodeCables.has(m) && !this.mouths[m] && !this.flown[m] && !taken.has(m) && !mine.has(m) && !c.avoid?.[m])) { got = { run, drum, o, s, room }; break; }
        }
      }
      if (!got) return null; got.drum.forEach(m => taken.add(m)); out.push(got); at += n - 1;
    }
    return out;
  }

  /** Separate channel networks (crossings also connect them). */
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

/** The largest radius of the cable axis in an L bend when other cables take part of the width. */
export function bendInL(inner: number, occupied: number, d: number) {
  const c = inner - Math.max(0, occupied - d) - d / 2;
  return Math.max(0, (Math.SQRT2 * c - d / 2) / (Math.SQRT2 - 1));
}
export const bendInC = (R: number, inner: number, occupied: number, d: number) => R - inner / 2 + Math.max(0, inner - Math.max(occupied, d)) + d / 2;
/** The width taken by a bunch; 0.7 is the packing density of round cables (an assumption). */
export const occupied = (area: number, h: number, d: number, inner: number) => Math.min(inner, Math.max(d, area / (0.7 * h)));
