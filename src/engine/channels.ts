import type { ChannelSpec, SystemPack } from '../systems/types';
import type { Grid } from './grid';
import type { Net } from './router';
import type { Cell, ChannelInst, Printer } from './types';
import { DX, DY, fits, opp } from './util';

const fitsBoth = (pack: SystemPack, s: ChannelSpec, p: Printer) => { const q = pack.channel.prints(s); return fits(q.base, p) && fits(q.lid, p); };

/** The longest straight channel that fits the printer. */
export function maxStraight(pack: SystemPack, w: number, h: number, p: Printer) {
  let n = 0; while (n < pack.channel.maxLen && fitsBoth(pack, { kind: 'I', w, h, len: n + 1 }, p)) n++;
  return n;
}

/**
 * Splits a stretch into parts: as few as possible, no short leftovers, at most `maxCuts` cut-outs in one,
 * and joints preferably not on a plate seam (the channel then ties neighbouring plates together).
 */
export function splitRun(n: number, max: number, cuts: number[], maxCuts: number, seam: (at: number) => boolean): number[] {
  const cost = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1); cost[0] = 0;
  for (let e = 1; e <= n; e++) for (let l = 1; l <= Math.min(max, e); l++) {
    const s = e - l; if (cost[s] === Infinity || cuts.filter(c => c >= s && c < e).length > maxCuts) continue;
    const k = cost[s] + 10 + (l === 1 ? 25 : l === 2 ? 6 : 0) + (e < n && seam(e) ? 2 : 0) - l * l * 0.002;
    if (k < cost[e] - 1e-9) { cost[e] = k; from[e] = l; }
  }
  if (cost[n] === Infinity) return [];
  const out: number[] = []; for (let e = n; e > 0; e -= from[e]) out.push(from[e]);
  return out.reverse();
}

/** Connector cells on a straight stretch: the ends and at most `maxSpacing` cells between them. */
export const spaced = (pack: SystemPack, len: number) => { const m = Math.max(1, Math.ceil((len - 1) / pack.snap.maxSpacing)); return len === 1 ? [0] : Array.from({ length: m + 1 }, (_, i) => Math.round(i * (len - 1) / m)); };
/** Numbered the way the view from below is read: from back to front, starting at the right side of the desk. */
export function numbered(out: ChannelInst[]) { out.sort((a, b) => b.at[1] - a.at[1] || b.at[0] - a.at[0] || a.spec.kind.localeCompare(b.spec.kind)); out.forEach((c, i) => { c.id = `K${i + 1}`; }); return out; }

export function makeChannels(net: Net, g: Grid, pack: SystemPack, printer: Printer, heights: Map<number, number>, seamX: Set<string>, seamY: Set<string>): { list: ChannelInst[]; tooBig: string | null } {
  const { W } = net, comp = net.components(), arm = pack.channel.arm, out: ChannelInst[] = [];
  let tooBig: string | null = null;
  const org = (n: number): Cell => [(n % net.mx) * W, ((n / net.mx) | 0) * W];
  const block = (n: number): Cell[] => { const [i, j] = org(n), r: Cell[] = []; for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) r.push([i + a, j + b]); return r; };
  /** A row of W cells at distance k (from 1) outside the node block towards d. */
  const row = (n: number, d: number, k: number): Cell[] => { const [i, j] = org(n), r: Cell[] = []; for (let a = 0; a < W; a++) r.push(DX[d] ? [DX[d] > 0 ? i + W - 1 + k : i - k, j + a] : [i + a, DY[d] > 0 ? j + W - 1 + k : j - k]); return r; };
  const lanes = (c: Cell[]) => c.length > 1 ? [c[0], c[c.length - 1]] : c;
  const add = (p: Omit<ChannelInst, 'id' | 'mass'>) => { if (!fitsBoth(pack, p.spec, printer)) tooBig = pack.channel.info(p.spec).name; out.push({ ...p, id: '', mass: pack.channel.mass(p.spec) }); };

  const legs = new Map<string, number>(); // extra cells of L arms: "node:direction"
  const nodes = [...net.nodeCables.keys()].sort((a, b) => a - b);
  const special = (n: number) => net.reach[n] >= arm;
  const isL = (n: number) => special(n) && !net.wound[n] && !net.needC[n] && [0, 1, 2, 3].filter(d => net.mask[n] & (1 << d)).length === 2;

  /** a single cell without neighbours is placed so that both mouths are free and face the plugs */
  const flat = (n: number) => net.level(n);
  // straight stretches
  for (const horiz of [true, false]) {
    const f = horiz ? 0 : 1, b = opp(f);
    for (const a of nodes) {
      const startHere = net.mask[a] & (1 << f) ? !(net.mask[a] & (1 << b)) || special(a) : net.mask[a] === 0 && horiz === flat(a);
      if (!startHere) continue;
      const run = [a]; let q = a;
      while (net.mask[q] & (1 << f)) { q = net.step(q, f); run.push(q); if (special(q)) break; }
      const z = run[run.length - 1], sa = special(a), sz = run.length > 1 && special(z);
      const cells: Cell[][] = []; // further rows of cells
      run.forEach((n, k) => { if ((k === 0 && sa) || (k === run.length - 1 && sz)) return; const [i, j] = org(n); for (let t = 0; t < W; t++) { const r: Cell[] = []; for (let u = 0; u < W; u++) r.push(horiz ? [i + t, j + u] : [i + u, j + t]); cells.push(r); } });
      const rowsOff = sa ? net.reach[a] : 0, body = cells.slice(rowsOff, cells.length - (sz ? net.reach[z] : 0));
      const n = body.length; if (n <= 0) continue;
      const h = heights.get(comp.get(a)!)!, /* from the stretches, not the cells: cables also cross a crossing cell sideways */ cableIds = [...new Set((run.length > 1 ? run.slice(1).map((_, k) => net.edgeCables.get(net.edge(run[k], f))) : [net.nodeCables.get(a)]).flatMap(l => l ?? []))].sort();
      const cutRows: number[] = [];
      run.forEach((m, k) => { if (net.reach[m] === 0 && net.exits[m]) cutRows.push((k - (sa ? 1 : 0)) * W + (W >> 1) - rowsOff); });
      if (n <= 2 && !cutRows.length) {
        const t = sa && isL(a) ? [a, f] : sz && isL(z) ? [z, b] : null;
        if (t) { const o = legs.get(`${t[0]}:${(t[1] + 1) & 3}`) ?? legs.get(`${t[0]}:${(t[1] + 3) & 3}`) ?? 0; if (fitsBoth(pack, { kind: 'L', w: W, h, lx: arm + n, ly: arm + o }, printer) && fitsBoth(pack, { kind: 'L', w: W, h, lx: arm + o, ly: arm + n }, printer)) { legs.set(`${t[0]}:${t[1]}`, n); continue; } }
      }
      const max = maxStraight(pack, W, h, printer);
      if (!max) { tooBig = pack.channel.info({ kind: 'I', w: W, h, len: 1 }).name; continue; }
      const seam = (e: number) => { const c = body[e][0]; return horiz ? seamX.has(`${c[0]},${c[1]}`) : seamY.has(`${c[0]},${c[1]}`); };
      let s = 0;
      for (const l of splitRun(n, max, cutRows, pack.channel.maxCuts, seam)) {
        const part = body.slice(s, s + l), cuts = cutRows.filter(c => c >= s && c < s + l).map(c => c - s);
        add({ spec: { kind: 'I', w: W, h, len: l, ...(cuts.length ? { cuts } : {}) }, cells: part.flat(), at: part[0][0], dirs: [f], snaps: spaced(pack, l).flatMap(k => lanes(part[k])), cables: cableIds, comp: comp.get(a)! });
        s += l;
      }
    }
  }
  // shapes
  for (const n of nodes) {
    if (!special(n) || net.wound[n]) continue;
    const ds = [0, 1, 2, 3].filter(d => net.mask[n] & (1 << d)), h = heights.get(comp.get(n)!)!, base = { at: org(n), cables: [...net.nodeCables.get(n)!].sort(), comp: comp.get(n)! };
    const mid = block(n), centre = lanes(mid);
    if (ds.length === 2) {
      // in the view from above the Y arm lies 90° counter-clockwise from the X arm
      const X = ((ds[0] + 1) & 3) === ds[1] ? ds[0] : ds[1], Y = (X + 1) & 3;
      if (net.needC[n]) {
        const r = net.needC[n], leg = (d: number) => Array.from({ length: r }, (_, k) => row(n, d, k + 1)).flat();
        const inner = net.sweep(n, X, Y, r).flatMap(s => block(s));
        add({ ...base, spec: { kind: 'C', w: W, h, r }, cells: [...mid, ...leg(X), ...leg(Y), ...inner], dirs: [X, Y], snaps: [...lanes(row(n, X, r)), ...lanes(row(n, Y, r))] });
      } else {
        const lx = arm + (legs.get(`${n}:${X}`) ?? 0), ly = arm + (legs.get(`${n}:${Y}`) ?? 0), leg = (d: number, l: number) => Array.from({ length: l }, (_, k) => row(n, d, k + 1)).flat();
        add({ ...base, spec: { kind: 'L', w: W, h, lx, ly }, cells: [...mid, ...leg(X, lx), ...leg(Y, ly)], dirs: [X, Y], snaps: [centre[0], ...lanes(row(n, X, lx)), ...lanes(row(n, Y, ly))] });
      }
    } else {
      const arms = ds.flatMap(d => row(n, d, 1));
      const dirs = ds.length === 4 ? ds : (() => { const stem = ds.find(d => !ds.includes(opp(d)))!; return [(stem + 1) & 3, (stem + 3) & 3, stem]; })();
      add({ ...base, spec: { kind: ds.length === 4 ? 'X' : 'T', w: W, h }, cells: [...mid, ...arms], dirs, snaps: [centre[0], ...ds.flatMap(d => lanes(row(n, d, 1)))] });
    }
  }
  numbered(out);
  void g;
  return { list: out, tooBig };
}
