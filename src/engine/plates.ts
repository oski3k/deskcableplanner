import type { PlateSpec, SystemPack } from '../systems/types';
import type { Grid } from './grid';
import type { Cell, PlateInst, Printer } from './types';
import { fits } from './util';

interface R { u: number; v: number; w: number; h: number }

/**
 * Divides the cells into real plates. Works in the view from below (u grows to the left on the desk), because that is how a plate lies in the generator:
 * its teeth are on the right and at the top.
 */
export function makePlates(g: Grid, has: (i: number, j: number) => boolean, pack: SystemPack, printer: Printer): PlateInst[] {
  const { nx, ny } = g;
  const on = (u: number, v: number) => u >= 0 && v >= 0 && u < nx && v < ny && has(nx - 1 - u, v);
  const inner = (a: number, b: number) => on(a - 1, b - 1) && on(a, b - 1) && on(a - 1, b) && on(a, b);
  const spec = (r: R): { spec: PlateSpec; teeth: Cell[]; own: Cell[] } => {
    const own: Cell[] = [], teeth: Cell[] = [];
    for (let b = r.v + 1; b <= r.v + r.h; b++) for (let a = r.u + 1; a <= r.u + r.w; a++) if (inner(a, b)) { own.push([a, b]); if (a === r.u + r.w || b === r.v + r.h) teeth.push([a, b]); }
    const range = (n: number) => Array.from({ length: n }, (_, k) => k);
    const borders = {
      right: !teeth.some(t => t[0] === r.u + r.w), top: !teeth.some(t => t[1] === r.v + r.h),
      left: !range(r.h).some(k => on(r.u - 1, r.v + k)), bottom: !range(r.w).some(k => on(r.u + k, r.v - 1)),
    };
    let full = 0;
    if (!borders.right) full += r.h - (borders.top ? 1 : 0);
    if (!borders.top) full += r.w - (borders.right ? 1 : 0);
    if (!borders.right && !borders.top) full -= 1;
    return { spec: { nx: r.w, ny: r.h, borders, custom: teeth.length !== full }, teeth, own };
  };
  const cap = pack.plate.maxCells;
  const ok = (w: number, h: number, right: boolean, top: boolean) => w <= cap && h <= cap && fits(pack.plate.size({ nx: w, ny: h, borders: { right, top, left: false, bottom: false }, custom: false }), printer);
  const okR = (r: R) => { if (r.w > cap || r.h > cap) return false; return fits(pack.plate.size(spec(r).spec), printer); };

  /** The largest rectangle of free cells in the given window. */
  const largest = (free: (u: number, v: number) => boolean, u0: number, v0: number, w: number, h: number, mw: number, mh: number): R | null => {
    let best: R | null = null, ba = 0; const H = new Int32Array(w);
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      H[u] = free(u0 + u, v0 + v) ? Math.min(mh, H[u] + 1) : 0;
      let m = H[u];
      for (let k = u; k >= 0 && u - k < mw && m > 0; k--) {
        m = Math.min(m, H[k]); if (!m) break;
        const W = u - k + 1, a = W * m * (Math.min(W, m) === 1 ? 0.3 : 1);
        if (a > ba + 1e-9) { ba = a; best = { u: u0 + k, v: v0 + v - m + 1, w: W, h: m }; }
      }
    }
    return best;
  };
  const cuts = (n: number, core: number, last: number, from: number) => {
    const out: number[] = []; let left = n;
    if (from) { out.push(from); left -= from; }
    while (left > 0) { if (left <= last) { out.push(left); break; } let c = Math.min(core, left); if (left - c === 1 && c > 2) c--; out.push(c); left -= c; }
    return out;
  };
  const partition = (mw: number, mh: number, blocks: boolean, su: number, sv: number): R[] => {
    const taken = new Uint8Array(nx * ny), free = (u: number, v: number) => on(u, v) && !taken[v * nx + u];
    const out: R[] = [];
    const fill = (u0: number, v0: number, w: number, h: number) => { for (;;) { const r = largest(free, u0, v0, w, h, mw + 2, mh + 2); if (!r) return; while (!okR(r)) { if (r.w > mw || (r.w >= r.h && r.h <= mh)) r.w--; else r.h--; } for (let b = 0; b < r.h; b++) for (let a = 0; a < r.w; a++) taken[(r.v + b) * nx + r.u + a] = 1; out.push(r); } };
    if (!blocks) { fill(0, 0, nx, ny); return out; }
    let lw = mw, lh = mh;
    while (ok(lw + 1, mh, true, false)) lw++;
    while (ok(mw, lh + 1, false, true)) lh++;
    let v0 = 0;
    for (const h of cuts(ny, mh, lh, sv)) { let u0 = 0; for (const w of cuts(nx, mw, lw, su)) { fill(u0, v0, w, h); u0 += w; } v0 += h; }
    return out;
  };
  const polish = (rs: R[]) => {
    for (let again = true, guard = 0; again && guard < 200; guard++) {
      again = false;
      outer: for (let a = 0; a < rs.length; a++) for (let b = 0; b < rs.length; b++) {
        if (a === b) continue;
        const A = rs[a], B = rs[b];
        const horiz = A.v === B.v && A.h === B.h && A.u + A.w === B.u, vert = A.u === B.u && A.w === B.w && A.v + A.h === B.v;
        if (!horiz && !vert) continue;
        const M: R = horiz ? { ...A, w: A.w + B.w } : { ...A, h: A.h + B.h };
        if (okR(M)) { rs[a] = M; rs.splice(b, 1); again = true; break outer; }
        const p = horiz ? 'w' : 'h', q = horiz ? 'u' : 'v';
        if (A[p] === 1 && B[p] >= 3) { const A2 = { ...A, [p]: 2 }, B2 = { ...B, [p]: B[p] - 1, [q]: B[q] + 1 }; if (okR(A2) && okR(B2)) { rs[a] = A2; rs[b] = B2; again = true; break outer; } }
        if (B[p] === 1 && A[p] >= 3) { const A2 = { ...A, [p]: A[p] - 1 }, B2 = { ...B, [p]: 2, [q]: B[q] - 1 }; if (okR(A2) && okR(B2)) { rs[a] = A2; rs[b] = B2; again = true; break outer; } }
      }
    }
    return rs;
  };
  const score = (rs: R[]) => {
    const kinds = new Set<string>(); let bad = 0;
    for (const r of rs) { const s = spec(r); if (s.own.length < pack.plate.minScrews) bad++; kinds.add(JSON.stringify(s.spec)); }
    return bad * 6 + rs.length + kinds.size * 0.25;
  };
  const shapes: [number, number][] = [];
  for (let w = Math.min(cap, Math.max(nx, 1)); w >= 1; w--) { let h = 0; while (h < cap && ok(w, h + 1, false, false)) h++; if (h && !shapes.some(s => s[0] >= w && s[1] >= h)) shapes.push([w, h]); }
  let best: R[] | null = null, bs = Infinity;
  const trial = (rs: R[]) => { const p = polish(rs), s = score(p); if (s < bs - 1e-9) { bs = s; best = p; } };
  const top = shapes.sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 4);
  for (const [w, h] of top) { trial(partition(w, h, true, 0, 0)); trial(partition(w, h, false, 0, 0)); trial(partition(w, h, true, w >> 1, 0)); trial(partition(w, h, true, 0, h >> 1)); }
  const list = (best ?? []) as R[];
  list.sort((a, b) => b.v - a.v || a.u - b.u);
  return list.map((r, n) => {
    const s = spec(r), corners: Cell[] = [[r.u, r.v], [r.u + r.w, r.v], [r.u, r.v + r.h], [r.u + r.w, r.v + r.h]], pick: Cell[] = [];
    for (const c of corners) {
      let b: Cell | null = null, d = Infinity;
      for (const o of s.own) { const e = (o[0] - c[0]) ** 2 + (o[1] - c[1]) ** 2; if (e < d && !pick.includes(o)) { d = e; b = o; } }
      if (b && pick.length < pack.plate.screwsPerPlate) pick.push(b);
    }
    // the vertices back in the view from above
    const back = ([a, b]: Cell): Cell => [nx - a, b];
    return { id: `P${n + 1}`, i: nx - r.u - r.w, j: r.v, spec: s.spec, screws: pick.map(back), teeth: s.teeth.map(back), mass: r.w * r.h * pack.plate.massPerCell };
  });
}

/** “Only the grid that is needed”: the needed cells, thickened so that every plate has screw holes. */
export function minimalCells(g: Grid, need: Set<number>, ok: (k: number) => boolean): Set<number> {
  const out = new Set(need), { nx, ny } = g;
  for (const k of [...need].sort((a, b) => a - b)) {
    const i = k % nx, j = (k / nx) | 0; let best: number[] | null = null, bn = -1;
    for (const [a, b] of [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]]) {
      if (a < 0 || b < 0 || a + 1 >= nx || b + 1 >= ny) continue;
      const q = [b * nx + a, b * nx + a + 1, (b + 1) * nx + a, (b + 1) * nx + a + 1];
      if (!q.every(ok)) continue;
      const n = q.filter(c => out.has(c)).length; if (n > bn) { bn = n; best = q; }
    }
    best?.forEach(c => out.add(c));
  }
  return out;
}

/** Cells in a passage one cell wide. A plate lying there has no screw hole, because holes exist only at a corner shared by four cells. */
export function thinCells(g: Grid, ok: (k: number) => boolean): Uint8Array {
  const { nx, ny } = g, out = new Uint8Array(nx * ny); for (let k = 0; k < out.length; k++) if (ok(k)) out[k] = 1;
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const q = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1]; if (q.every(ok)) for (const k of q) out[k] = 0; }
  return out;
}

/** Adds cells around plates with too few screw holes: the smallest rectangle around the plate that has enough holes. `foreign`: the cost of a cell that already belongs to another plate. The split may give such a rectangle to the neighbour, and the plate stays too small. */
export function firmCells(g: Grid, cells: Set<number>, weak: PlateInst[], ok: (k: number) => boolean, screws: number, foreign: number): Set<number> {
  const out = new Set(cells), { nx, ny } = g;
  for (const p of weak) {
    const mine = (k: number) => { const a = k % nx - p.i, b = ((k / nx) | 0) - p.j; return a >= 0 && b >= 0 && a < p.spec.nx && b < p.spec.ny; }; let best: number[] | null = null, bs = Infinity;
    for (let w = Math.max(2, p.spec.nx); w <= Math.max(3, p.spec.nx + 1); w++) for (let h = Math.max(2, p.spec.ny); h <= Math.max(3, p.spec.ny + 1); h++) {
      if ((w - 1) * (h - 1) < screws) continue;
      for (let j = p.j + p.spec.ny - h; j <= p.j; j++) for (let i = p.i + p.spec.nx - w; i <= p.i; i++) {
        if (i < 0 || j < 0 || i + w > nx || j + h > ny) continue;
        const q = Array.from({ length: w * h }, (_, n) => (j + ((n / w) | 0)) * nx + i + (n % w)); if (!q.every(ok)) continue;
        const add = q.filter(k => !cells.has(k)), s = add.length + foreign * q.filter(k => cells.has(k) && !mine(k)).length; if (add.length && s < bs) { bs = s; best = add; }
      }
    }
    best?.forEach(k => out.add(k));
  }
  return out;
}
