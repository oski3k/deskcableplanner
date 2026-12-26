import type { SystemPack } from '../systems/types';
import { portWorld, type Placement } from './devices';
import { OK, type Grid } from './grid';
import { floorZ } from './heights';
import type { Cable, Cell, DropInst, Project, Rect } from './types';

/** Side of the place under the desktop where the bunch turns down, in grid cells. */
const SPAN = 2;
/** A shorter drop is not worth covering. */
const SHORT = 150;
/** A cable that is this many times longer through a shared drop than through its own, and takes a detour of at least DETOUR millimetres, gets its own drop nearby. A sleeve, not a second chain: dozens of prints for one cable are too much. */
const FAR = 1.5, DETOUR = 300;
const outside = (z?: string) => z === 'floor' || z === 'wall';
const ends = (pr: Project, pl: Placement, c: Cable) => [c.from, c.to].map(e => { const d = pr.devices.find(q => q.id === e.device), o = d?.ports.find(q => q.id === e.port), at = d && pl.placed.get(d.id); return d && o && at ? { d, w: portWorld(d, o, at.rect, at.rot), plug: e === c.from ? c.plugA : c.plugB } : null; });

/** Whether a cable can be threaded through a closed link. The strip lead is permanently attached to the strip, so only its plug counts. */
export function threads(pr: Project, c: Cable, inner: { w: number; h: number }): boolean {
  const strip = (id: string) => !!pr.devices.find(d => d.id === id)?.strip, fixed = c.kind === 'power' && strip(c.to.device);
  return [c.plugA, ...(fixed ? [] : [c.plugB])].some(p => (p.w <= inner.w && p.h <= inner.h) || (p.h <= inner.w && p.w <= inner.h));
}
/** Whether a channel cell touches the drop place with its side. */
export const beside = (a: Rect, b: Rect, p: number) => {
  const gx = Math.max(a.x - b.x - b.w, b.x - a.x - a.w), gy = Math.max(a.y - b.y - b.d, b.y - a.y - a.d);
  return (Math.abs(gx) < 1 && gy < -p * 0.9) || (Math.abs(gy) < 1 && gx < -p * 0.9);
};

/**
 * Gathers cables going down to the floor and the wall into shared drops. Each has one place under the desktop and one cover:
 * a chain when the desk moves and the plugs fit through the links, otherwise a sleeve that opens lengthwise.
 */
export function planDrops(pr: Project, g: Grid, pack: SystemPack, pl: Placement, W: number, skip: Set<string>, compat: (a: string, b: string) => boolean, fill: number): { drops: DropInst[]; used: Uint8Array } {
  const none = { drops: [], used: pl.used }; if (!pr.rules.hide) return none;
  const area = (c: Cable) => Math.PI * c.diameter ** 2 / 4, chain = pack.drop.chain, zc = -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + 5);
  const list = pr.cables.flatMap(c => { if (skip.has(c.id) || c.way === 'free') return []; const [a, b] = ends(pr, pl, c); if (!a || !b || outside(a.d.zone) === outside(b.d.zone)) return []; const [lo, hi] = outside(a.d.zone) ? [a, b] : [b, a]; return [{ c, lo, hi, z: floorZ(pr) + (lo.d.zone === 'wall' ? lo.d.z : 0) + lo.w.z, thread: pr.desk.sitStand && threads(pr, c, chain.inner) }]; });
  const groups: (typeof list)[] = [];
  for (const m of list) {
    const q = groups.find(o => o.every(x => compat(x.c.id, m.c.id)) && o[0].thread === m.thread && (!m.thread || o.reduce((s, x) => s + area(x.c), area(m.c)) <= chain.inner.w * chain.inner.h * fill));
    if (q) q.push(m); else groups.push([m]);
  }
  const used = new Uint8Array(pl.used), drops: DropInst[] = [], free = (i: number, j: number) => i >= 0 && j >= 0 && i < g.nx && j < g.ny && g.s[j * g.nx + i] === OK && !used[j * g.nx + i] && !pl.plug[j * g.nx + i];
  for (let n = 0; n < groups.length; n++) {
    let q = groups[n];
    // the places a cable can head for under the desktop, and the path from there to the port
    const goals = (m: (typeof list)[number]): [number, number, number][] => {
      const { d, w } = m.hi; if (d.zone === 'under') return [[w.x, w.y, 0]]; const up = pr.desk.thickness + w.z + 30;
      return [[w.x, pr.desk.depth, Math.max(0, pr.desk.depth - w.y) + up], ...pr.desk.cutouts.filter(h => h.kind === 'grommet').map((h): [number, number, number] => [h.x + h.w / 2, h.y + h.d / 2, Math.hypot(h.x + h.w / 2 - w.x, h.y + h.d / 2 - w.y) + up])];
    };
    const onward = (m: (typeof list)[number], x: number, y: number) => Math.min(...goals(m).map(t => Math.abs(x - t[0]) + Math.abs(y - t[1]) + t[2]));
    const foot = Math.max(floorZ(pr) + 30, Math.min(...q.map(m => m.z))), len = -pack.plate.thickness - foot; if (len < SHORT) continue;
    // a locked route must still end at the drop
    const locks = pr.locks.flatMap(l => (l.kind !== 'cable' ? [] : q.filter(m => l.cables.includes(m.c.id)).map(m => (m.lo.d.id === m.c.from.device ? l.cells[0] : l.cells[l.cells.length - 1]))));
    const put = (l: typeof q) => {
      let best: { i: number; j: number; s: number } | null = null;
      for (let j = 0; j + SPAN <= g.ny; j++) for (let i = 0; i + SPAN <= g.nx; i++) {
        const x = g.ox + (i + SPAN / 2) * g.p, y = g.oy + (j + SPAN / 2) * g.p; let s = Math.max(0, pr.desk.depth * 0.55 - y) * 3;
        for (const m of l) s += Math.hypot(x - m.lo.w.x, y - m.lo.w.y) * 2.2 + onward(m, x, y) * 0.5;
        if (best && s >= best.s) continue;
        let ok = true; for (let v = 0; v < SPAN && ok; v++) for (let u = 0; u < SPAN; u++) if (!free(i + u, j + v)) { ok = false; break; } if (!ok) continue;
        const r = { x: g.ox + i * g.p, y: g.oy + j * g.p, w: SPAN * g.p, d: SPAN * g.p };
        if (!locks.every(n => beside(r, { x: g.ox + n[0] * g.p, y: g.oy + n[1] * g.p, w: W * g.p, d: W * g.p }, g.p))) continue;
        // the channel needs a way in: a whole free cell of the channel grid right next to it, with a spare one for a second cable
        let open = 0; for (let v = Math.floor(j / W) * W - W; v <= j + SPAN; v += W) for (let u = Math.floor(i / W) * W - W; u <= i + SPAN; u += W) if (beside(r, { x: g.ox + u * g.p, y: g.oy + v * g.p, w: W * g.p, d: W * g.p }, g.p)) { let all = true; for (let f = 0; f < W * W && all; f++) all = free(u + f % W, v + Math.floor(f / W)); if (all) open++; }
        if (open < (W > 1 ? 1 : SPAN + 1)) continue;
        best = { i, j, s };
      }
      return best;
    };
    // a cable that is too short leaves the shared drop and tries on its own, closer to its device
    const lack = (m: (typeof list)[number], n: { i: number; j: number }) => {
      if (m.c.owned === null) return 0; const x = g.ox + (n.i + SPAN / 2) * g.p, y = g.oy + (n.j + SPAN / 2) * g.p;
      return Math.abs(m.z - foot) + Math.hypot(x - m.lo.w.x, y - m.lo.w.y) + zc - foot + onward(m, x, y) + 2 * pr.rules.slack - m.c.owned;
    };
    let at = put(q);
    // an outlet behind the router and a computer on the other side of the desk do not need a shared drop
    const run = (m: (typeof list)[number], n: { i: number; j: number }) => { const x = g.ox + (n.i + SPAN / 2) * g.p, y = g.oy + (n.j + SPAN / 2) * g.p; return Math.hypot(x - m.lo.w.x, y - m.lo.w.y) + onward(m, x, y); };
    /** How much of a detour a cable takes, if it is large compared with its whole path including the vertical part, otherwise 0. */
    const far = (m: (typeof list)[number], k: number, own: number) => { const down = Math.abs(m.z - foot) + zc - foot; return k - own > DETOUR && down + k > (down + own) * FAR ? k - own : 0; };
    const alone = new Map<string, number>(), extra = (m: (typeof list)[number], n: { i: number; j: number }) => { const k = run(m, n); /* nothing is shorter than a straight line, so usually there is no need to look for a separate place */ if (!far(m, k, Math.min(...goals(m).map(t => Math.hypot(m.lo.w.x - t[0], m.lo.w.y - t[1]) + t[2])))) return 0; let own = alone.get(m.c.id); if (own === undefined) { const o = put([m]); alone.set(m.c.id, own = o ? run(m, o) : k); } return far(m, k, own); };
    const apart: typeof q = [];
    while (at && q.length > 1) { const n = at, worst = q.map(m => ({ m, k: extra(m, n) })).sort((a, b) => b.k - a.k)[0]; if (!worst.k) break; apart.push({ ...worst.m, thread: false }); q = q.filter(m => m !== worst.m); at = put(q); }
    if (apart.length) groups.push(apart);
    while (at && q.length) { const n = at, worst = q.map(m => ({ m, k: lack(m, n) })).sort((a, b) => b.k - a.k)[0]; if (worst.k <= 0) break; if (q.length > 1) groups.push([worst.m]); q = q.filter(m => m !== worst.m); at = q.length ? put(q) : null; }
    if (!at) continue;
    const cells: Cell[] = []; for (let v = 0; v < SPAN; v++) for (let u = 0; u < SPAN; u++) { cells.push([at.i + u, at.j + v]); used[(at.j + v) * g.nx + at.i + u] = 1; }
    const kind = q[0].thread ? 'chain' : 'sleeve', links = kind === 'chain' ? Math.ceil(len / chain.pitch) + chain.spare : 0;
    drops.push({ id: `Z${drops.length + 1}`, kind, cables: q.map(m => m.c.id), rect: { x: g.ox + at.i * g.p, y: g.oy + at.j * g.p, w: SPAN * g.p, d: SPAN * g.p }, cells, foot, links, length: Math.ceil(len / 100) * 100, d: Math.max(20, Math.ceil(Math.sqrt(q.reduce((s, m) => s + area(m.c), 0) / 0.5 * 4 / Math.PI) / 5) * 5) });
  }
  return { drops, used };
}
