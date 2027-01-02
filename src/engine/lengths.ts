import type { SystemPack } from '../systems/types';
import { rearDoors, stopAt, wayAround, type Way } from './around';
import { portWorld, topBlocked, topLead, type Placement } from './devices';
import { floorZ, isHigh, swing, wallLead } from './heights';
import { clamps, OBSTACLE, CUT, OFF, OK, type Grid } from './grid';
import { COIL_FROM, placeSpool, spoolRect, spoolSets, spoolSpot, type Gap, type Spot } from './spools';
import { cableSwaps } from './swap';
import type { Cable, CableRoute, Cell, ChannelInst, Coil, Issue, P3, Plug, Project, Rect, SpoolInst } from './types';
import { mm, overlap } from './util';
import { both, quo } from '../i18n/both';

/** Lengths in which cables are usually sold. Used only for the buying hint. */
const SHOP = [500, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000];
export const shopLength = (need: number) => SHOP.find(l => l >= need) ?? Math.ceil(need / 5000) * 5000;
export { COIL_FROM };
/** 0: enough with slack, 1: only just reaches, 2: does not reach. */
export const shortage = (c: Cable, length: number, slack: number) => (c.owned === null || c.owned >= length + 2 * slack ? 0 : c.owned >= length ? 1 : 2);

const behind = (p: Plug, gap: number) => Math.min(p.w, p.h) + 2 <= gap;
/** Droga bez kanału, gdy żaden koniec nie jest pod blatem: po blacie, za tylną krawędzią, po ścianie lub podłodze, zawsze obok sprzętu, a nie przez niego. rim: między sprzętem na blacie po samej tylnej krawędzi, w połowie jej grubości, więc na biurku nic nie leży. */
export function freePath(pr: Project, pl: Pick<Placement, 'placed'>, c: Cable, rim = false): P3[] | null {
  const ends = [c.from, c.to].map(e => { const d = pr.devices.find(q => q.id === e.device), o = d?.ports.find(q => q.id === e.port), at = d && pl.placed.get(d.id); return d && o && at ? { d, w: portWorld(d, o, at.rect, at.rot) } : null; });
  const [a, b] = ends; if (!a || !b || a.d.zone === 'under' || b.d.zone === 'under') return null;
  const t = pr.desk.thickness, D = pr.desk.depth, fz = floorZ(pr), z = (e: typeof a) => (e.d.zone === 'top' ? t : fz + (e.d.zone === 'wall' ? e.d.z : 0)) + e.w.z;
  const lead = (e: typeof a): P3[] => (e.d.zone === 'top' ? topLead(pr, e.d, e.w) : [[e.w.x, e.w.y, z(e)]]), la = lead(a), lb = lead(b), A = la[0], B = lb[0], topA = a.d.zone === 'top', topB = b.d.zone === 'top';
  const hi = [a, b].map(e => isHigh(pr, e.d)), ha = hi[0] ? wallLead(pr, a.d, a.w) : [A], hb = hi[1] ? wallLead(pr, b.d, b.w) : [B];
  if (!topA && !topB && hi.some(Boolean)) {
    // along the wall, a little below the lower device; down to the floor only when the other one stands there
    const p = ha[ha.length - 1], q = hb[hb.length - 1], wall = a.d.zone === 'wall' && b.d.zone === 'wall', low = wall ? Math.max(fz + 5, Math.min(p[2], q[2]) - 40) : fz + 5;
    return [...ha, [p[0], p[1], low], [q[0], q[1], low], ...hb.reverse()];
  }
  if (!topA && !topB) return [A, [A[0], A[1], fz + 5], [B[0], B[1], fz + 5], B];
  const flat = (l: Way['pts']) => l.map(([x, y]): P3 => [x, y, t + 5]), stop = (e: typeof a, l: P3[], p: Plug) => stopAt(e.d, e.w, l, c, p);
  /** Zejście za tylną krawędź najbliższe miejscu, do którego kabel dalej idzie. */
  const door = (e: typeof a, l: P3[], p: Plug, Y: number, to: number) => { const u = l[l.length - 1]; return rearDoors(pr, stop(e, l, p), Y).reduce<{ x: number; pts: Way['pts']; len: number } | null>((q, o) => (q && q.len + Math.abs(q.x - to) <= o.len + Math.abs(o.x - to) ? q : o), null) ?? { x: u[0], pts: [], len: 0 }; };
  if (rim && topA && topB) {
    if (!behind(c.plugA, pr.desk.wallGap) && !behind(c.plugB, pr.desk.wallGap)) return null;
    const p = la[la.length - 1], q = lb[lb.length - 1], y = D + Math.min(pr.desk.wallGap / 2, c.diameter / 2 + 3), u = door(a, la, c.plugA, y, q[0]), v = door(b, lb, c.plugB, y, p[0]); return [...la, ...flat(u.pts), [u.x, y, t + 5], [u.x, y, t / 2], [v.x, y, t / 2], [v.x, y, t + 5], ...flat(v.pts).reverse(), ...lb.reverse()];
  }
  if (rim) return null;
  if (topA && topB) { const p = la[la.length - 1], q = lb[lb.length - 1], near = Math.min(D - 5, Math.max(p[1], q[1]) + 15);
    // zwykle tuż za sprzętem, w poprzek blatu; gdy tam coś stoi, także sam łączony sprzęt, najkrótszą drogą obok
    const s = stop(a, la, c.plugA), e = stop(b, lb, c.plugB), u: [number, number] = [p[0], near], v: [number, number] = [q[0], near], way = [wayAround(pr, s, { p: u }), wayAround(pr, { p: u }, { p: v }), wayAround(pr, e, { p: v })].every(o => o && !o.pts.length) ? { pts: [u, v] } : wayAround(pr, s, e);
    if (way) return [...la, ...flat(way.pts), ...lb.reverse()];
    // przejścia nie ma: kabel idzie przy tylnej krawędzi
    const y = topBlocked(pr, pl.placed, [a.d.id, b.d.id])(p[0], near, q[0], near) ? D - 5 : near; return [...la, [p[0], y, t + 5], [q[0], y, t + 5], ...lb.reverse()]; }
  if (!hi.some(Boolean) && !behind(c.plugA, pr.desk.wallGap) && !behind(c.plugB, pr.desk.wallGap)) return null;
  const [l, v] = topA ? [la, B] : [lb, A], yb = D + Math.min(pr.desk.wallGap / 2, 10), u = door(topA ? a : b, l, topA ? c.plugA : c.plugB, yb, v[0]), path: P3[] = [...l, ...flat(u.pts), [u.x, yb, t + 5], [u.x, yb, v[2]], v];
  return topA ? path : path.reverse();
}

/** Whether a cable without a channel runs along the back edge of the desktop rather than over the top. */
export const onRim = (pr: Project, r: Pick<CableRoute, 'direct' | 'startFree'>) => r.direct && r.startFree.some(p => p[2] === pr.desk.thickness / 2 && p[1] > pr.desk.depth);

export interface Busy { a: Uint8Array; /** whether the cell has a grid a connector can go into */ grid(i: number, j: number): boolean }
export function busyCells(g: Grid, pl: Placement, channels: { cells: Cell[] }[], allow: (k: number) => boolean = k => g.s[k] === OK): Busy {
  const a = new Uint8Array(g.nx * g.ny); for (let k = 0; k < a.length; k++) a[k] = pl.used[k] || pl.plug[k] || g.s[k] === OBSTACLE || g.s[k] === CUT || g.s[k] === OFF ? 1 : 0;
  for (const c of channels) for (const [i, j] of c.cells) a[j * g.nx + i] = 1;
  return { a, grid: (i, j) => allow(j * g.nx + i) };
}
/** Krótki przeskok pod blatem, bez kanału. */
export const isHop = (r: Pick<CableRoute, 'direct' | 'nodes'>) => !r.direct && !r.nodes.length;
/** Places under the desktop where the cable is outside a channel and its spare length can be led away. */
export function coilRefs(pr: Project, g: Grid, r: CableRoute, W: number): { end: 'a' | 'b'; p: [number, number] }[] {
  const mid = ([i, j]: Cell): [number, number] => [g.ox + (i + W / 2) * g.p, g.oy + (j + W / 2) * g.p], under = (p: P3) => p[2] < 0 && p[2] > -120 && p[0] >= 0 && p[1] >= 0 && p[0] <= pr.desk.width && p[1] <= pr.desk.depth;
  if (isHop(r)) return [{ end: 'a', p: [r.endFree[0][0], r.endFree[0][1]] }];
  return r.why === 'near' ? [{ end: 'a', p: [(r.startFree[1][0] + r.startFree[2][0]) / 2, (r.startFree[1][1] + r.startFree[2][1]) / 2] }] : r.direct ? [] : [{ end: 'a', p: mid(r.exitA!) }, { end: 'b', p: mid(r.exitB!) }, ...r.startFree.filter(under).map(p => ({ end: 'a' as const, p: [p[0], p[1]] as [number, number] })), ...r.endFree.filter(under).map(p => ({ end: 'b' as const, p: [p[0], p[1]] as [number, number] }))];
}
/** A 230 V cord is wound more loosely, because a tight coil heats up. */
export const leastRadius = (c: Cable) => Math.max(c.minBend, c.kind === 'power' ? 55 : 35) + 5;

/** How much cable is visible under the desktop: from the plug, grommet or drop to the channel, and between directly connected devices. The plug itself does not count. */
export function openLength(pr: Project, g: Grid, r: CableRoute, W: number): number {
  if (r.direct && r.why !== 'near') return 0; const c = pr.cables.find(q => q.id === r.id)!, half = r.direct || isHop(r) ? 0 : W * g.p / 2, D = pr.desk.depth, on = (x: number) => Math.min(pr.desk.width, Math.max(0, x));
  return [[c.from.device, r.startFree] as const, [c.to.device, [...r.endFree].reverse()] as const].reduce((sum, [id, p]) => {
    const under = pr.devices.find(d => d.id === id)?.zone === 'under'; let l = 0;
    for (let i = under ? 2 : 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if (a[1] > D && b[1] > D) continue; /* behind the back edge, off the desktop: counts as a sideways path */ if (Math.max(a[2], b[2]) < 0 && Math.min(a[2], b[2]) > -120) l += Math.hypot(on(a[0]) - on(b[0]), Math.min(D, a[1]) - Math.min(D, b[1])); }
    return sum + Math.max(0, l - half);
  }, 0);
}

/** Puts spools next to the route for spare cable that the router found no place for on the route itself. For the rest it returns a reason. */
export function planSpools(pr: Project, g: Grid, pack: SystemPack, pl: Placement, routes: CableRoute[], channels: ChannelInst[], W: number, { a: busy, grid }: Busy, /** spools already standing on the routes; the loose cable to a new spool has to avoid them */ taken: Map<string, SpoolInst[]>, quick = false): { spools: { s: SpoolInst; end: 'a' | 'b' }[]; why: Map<string, Coil['why']> } {
  const allow = (k: number) => grid(k % g.nx, (k / g.nx) | 0);
  const solid = [...[...pr.obstacles, ...clamps(pr)].map(o => ({ id: `!${o.id}`, r: o as Rect })), ...pr.devices.flatMap(d => { const q = pl.placed.get(d.id); return d.zone === 'under' && q ? [{ id: d.id, r: q.rect }] : []; }), ...[...taken].flatMap(([id, l]) => l.map(q => ({ id: `#${id}`, r: spoolRect(g, q) })))];
  type Loose = Map<number, Set<string>>;
  const mark = (loose: Loose, q: number, id: string) => { loose.set(q, (loose.get(q) ?? new Set<string>()).add(id)); };
  const wire = (loose: Loose, id: string, path: P3[]) => { for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 5) + 1;
    for (let k = 0; k <= n; k++) { const [x, y, z] = a.map((v, m) => v + (b[m] - v) * k / n); if (z >= 0 || z < -120) continue; const u = Math.floor((x - g.ox) / g.p), v = Math.floor((y - g.oy) / g.p); if (u >= 0 && v >= 0 && u < g.nx && v < g.ny) mark(loose, v * g.nx + u, id); }
  } };
  const start: Loose = new Map(); for (const r of routes) { wire(start, r.id, r.startFree); wire(start, r.id, r.endFree); }
  // the cell in front of each mouth stays free so that a spool does not block the channel; only a spool of the same cable, in one line, may stand there
  for (const r of routes) for (const e of [r.exitA, r.exitB]) if (e) for (let u = 0; u < W; u++) for (const [i, j] of [[e[0] + W, e[1] + u], [e[0] - 1, e[1] + u], [e[0] + u, e[1] + W], [e[0] + u, e[1] - 1]]) if (i >= 0 && j >= 0 && i < g.nx && j < g.ny) mark(start, j * g.nx + i, r.id);
  const wants = routes.flatMap(r => {
    const c = pr.cables.find(q => q.id === r.id)!; if (c.owned === null || c.owned - r.needed < COIL_FROM || r.coil || taken.has(r.id) || (r.direct && r.why !== 'near')) return [];
    const spare = c.owned - r.needed, set = spoolSets(pr, pack, c, spare), fit = { why: set.why, sizes: set.sets.filter(l => l.length === 1).map(l => ({ n: l[0].n })) }, xy = (p: P3): [number, number] => [p[0], p[1]], S = r.startFree, E = r.endFree;
    const gaps: Gap[] = r.direct ? [{ end: 'a', exit: null, from: xy(S[1]), to: xy(S[2]) }] : isHop(r) ? [{ end: 'a', exit: null, from: xy(S[S.length - 2]), to: xy(E[1]) }] : [{ end: 'a', exit: r.exitA, from: xy(S[S.length - 2] ?? S[0]), to: xy(S[S.length - 1]) }, { end: 'b', exit: r.exitB, from: xy(E[0]), to: xy(E[1] ?? E[0]) }];
    return [{ r, c, spare, fit, gaps }];
  });
  const why = new Map<string, Coil['why']>(wants.filter(q => q.fit.why).map(q => [q.r.id, q.fit.why])), able = wants.filter(q => q.fit.sizes.length);
  const attempt = (order: typeof able) => {
    const loose: Loose = new Map([...start].map(([k, v]) => [k, new Set(v)])), used = busy.slice(), walls = [...solid], done: { q: (typeof able)[number]; s: SpoolInst; end: 'a' | 'b' }[] = []; let score = 0;
    for (const q of order) {
      let spot = null as Spot | null; for (const s of q.fit.sizes) { spot = spoolSpot({ pr, g, pack, W, channels, busy: used, solid: walls, loose, allow }, s, q.c, q.gaps); if (spot) break; } if (!spot) continue;
      const s = placeSpool(pack, spot, q.r.id); s.cells.forEach(([i, j]) => { used[j * g.nx + i] = 1; }); done.push({ q, s, end: spot.end }); score += spot.score;
      // further spools and their cables avoid this spool and its cable
      walls.push({ id: `#${q.r.id}`, r: spoolRect(g, s) }); spot.link.forEach(l => wire(loose, q.r.id, l.map(([x, y]): P3 => [x, y, -20])));
    }
    return { done, score };
  };
  // the order decides who blocks whose way: try each cable first and take the layout with the most spools
  let top = attempt(able); if (!quick) for (const base of [able, [...able].reverse()]) for (let i = 0; i < Math.min(8, able.length) && able.length > 1; i++) { const t = attempt([base[i], ...base.filter((_, k) => k !== i)]); if (t.done.length > top.done.length || (t.done.length === top.done.length && t.score < top.score - 1e-6)) top = t; }
  for (const q of wants) if (!q.fit.why && !top.done.some(o => o.q.r === q.r)) why.set(q.r.id, 'room');
  return { why, spools: top.done.map(({ s, end }) => { s.cells.forEach(([i, j]) => { busy[j * g.nx + i] = 1; }); return { s, end }; }) };
}

/** Looks for a place under the desktop for the coiled spare length of every cable that is too long, close to where the cable leaves its channel.
 * hold: cells of channels and holders with their numbers. Between them and the plate there is a gap for a strap, while the plate itself lies flat on the desktop and cannot hold a coil. So the coil sits right next to a channel or holder, and elsewhere only when that is impossible. `tie` always says what really lies next to it. */
export function planCoils(pr: Project, g: Grid, routes: CableRoute[], { a: busy }: Busy, W: number, hold: Map<number, { id: string; cables: string[] }> | null = null) {
  // the cell in front of another cable's mouth stays free, so that a coil at a channel does not block it
  const gate = new Map<number, Set<string>>(); if (hold) for (const r of routes) for (const e of [r.exitA, r.exitB]) if (e) for (let u = 0; u < W; u++) for (const [i, j] of [[e[0] + W, e[1] + u], [e[0] - 1, e[1] + u], [e[0] + u, e[1] + W], [e[0] + u, e[1] - 1]]) if (i >= 0 && j >= 0 && i < g.nx && j < g.ny) gate.set(j * g.nx + i, (gate.get(j * g.nx + i) ?? new Set<string>()).add(r.id));
  /** What a coil on cells (i, j)…n × n can be tied to: the longest shared side and, in a tie, the cable's own channel. */
  const tieAt = (id: string, i: number, j: number, n: number): string | null => {
    const len = new Map<string, number>(); for (let v = 0; v < n; v++) for (const [a, b] of [[i - 1, j + v], [i + n, j + v], [i + v, j - 1], [i + v, j + n]]) { const h = a >= 0 && b >= 0 && a < g.nx && b < g.ny ? hold!.get(b * g.nx + a) : undefined; if (h) len.set(h.id, (len.get(h.id) ?? (h.cables.includes(id) ? 0.5 : 0)) + 1); }
    return [...len].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
  };
  for (const r of routes) {
    const c = pr.cables.find(q => q.id === r.id)!; if (c.owned === null || c.owned - r.needed < COIL_FROM || r.coil) continue;
    const spare = c.owned - r.needed, refs = coilRefs(pr, g, r, W);
    const least = leastRadius(c), wide = Math.min(least * 1.6, Math.max(least, spare / (2 * Math.PI * 5)));
    const avoid = pr.avoid.filter(z => !z.cables.length || z.cables.includes(c.id)); let best = null as Coil | null, bs = Infinity;
    for (const firm of hold ? [true, false] : [false]) { if (best) break; for (const R of wide > least + 1 ? [wide, least] : [least]) {
      const loops = Math.max(1, Math.round(spare / (2 * Math.PI * R))), n = Math.ceil((2 * R + (Math.ceil(Math.sqrt(loops)) + 1) * c.diameter + 4) / g.p);
      for (let j = 0; j + n <= g.ny; j++) for (let i = 0; i + n <= g.nx; i++) {
        const x = g.ox + (i + n / 2) * g.p, y = g.oy + (j + n / 2) * g.p; let near = refs[0], d = Infinity; for (const q of refs) { const e = Math.hypot(q.p[0] - x, q.p[1] - y); if (e < d) { d = e; near = q; } }
        if (d > n * g.p / 2 + 200) continue; const s = d + Math.max(0, pr.desk.depth * 0.45 - y) * 0.4; if (s >= bs) continue;
        let free = true; for (let v = 0; v < n && free; v++) for (let u = 0; u < n; u++) { const k = (j + v) * g.nx + i + u, q = firm ? gate.get(k) : undefined; if (busy[k] || (q && [...q].some(o => o !== r.id))) { free = false; break; } }
        const box = { x: g.ox + i * g.p, y: g.oy + j * g.p, w: n * g.p, d: n * g.p }; if (!free || avoid.some(z => overlap(z, box, 1))) continue;
        const tie = hold ? tieAt(r.id, i, j, n) : null; if (firm && !tie) continue;
        bs = s; best = { end: near.end, at: [x, y], r: R, loops, spare, box, spools: [], left: 0, tie, why: null };
      }
      if (best) break;
    } }
    r.coil = best ?? { end: 'a', at: null, r: least, loops: Math.max(1, Math.round(spare / (2 * Math.PI * least))), spare, box: null, spools: [], left: 0, why: null };
    if (best?.box) { const b = best.box, n = Math.round(b.w / g.p), i0 = Math.round((b.x - g.ox) / g.p), j0 = Math.round((b.y - g.oy) / g.p); for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) busy[(j0 + v) * g.nx + i0 + u] = 1; }
  }
}

/** Messages about length: what is missing, what to do about it and where to put the excess. */
export function lengthIssues(pr: Project, routes: CableRoute[]): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c])), swaps = cableSwaps(pr, routes), zone = (id: string) => pr.devices.find(d => d.id === id)?.zone;
  for (const r of routes) {
    const c = cab.get(r.id)!, k = shortage(c, r.length, pr.rules.slack);
    if (r.why === 'short' && onRim(pr, r)) out.push({ level: 'info', code: 'outside', refs: [c.id], text: both(`${quo(c.name)} is too short to go under the desk, so it runs along the rear edge.`, `${quo(c.name)} jest za krótki, by przejść pod biurkiem, więc biegnie wzdłuż tylnej krawędzi.`), fix: both('It does not lie on the desk, but clip it to the edge. A longer cable could be hidden in a channel.', 'Nie leży na blacie, ale przypnij go do krawędzi. Dłuższy kabel dałoby się schować w kanale.') });
    else if (r.why === 'short') out.push({ level: 'info', code: 'outside', refs: [c.id], text: both(`${quo(c.name)} is too short to go under the desk, so it runs outside the channels.`, `${quo(c.name)} jest za krótki, by przejść pod biurkiem, więc biegnie poza kanałami.`), fix: both('With a longer cable it could be hidden in a channel.', 'Dłuższy kabel dałoby się schować w kanale.') });
    if (r.why === 'nopass') out.push({ level: 'warn', code: 'outside', refs: [c.id], text: both(`${quo(c.name)} has no way to get under the desk, so it runs on top.`, `${quo(c.name)} nie ma jak zejść pod biurko, więc biegnie po blacie.`), fix: both('To hide it, add a grommet, or leave a gap to the wall and some free grid at the rear edge.', 'Żeby go schować, dodaj przelotkę albo zostaw szparę przy ścianie i trochę wolnej siatki przy tylnej krawędzi.') });
    const more = swing(pr, c);
    if (k < 2 && more && c.owned !== null && c.owned < r.length + more) { out.push({ level: 'warn', code: 'tight', refs: [c.id], text: both(`${quo(c.name)} is too short for the lowest position of the desk: the device on the wall does not move with it.`, `${quo(c.name)} jest za krótki dla najniższej pozycji biurka, bo urządzenie na ścianie nie jeździ razem z nim.`), fix: both(`Use a cable at least ${mm(shopLength(r.length + more + pr.rules.slack))} long.`, `Użyj kabla o długości co najmniej ${mm(shopLength(r.length + more + pr.rules.slack))}.`) }); continue; }
    if (!k) continue;
    const swap = swaps.get(c.id);
    const off = [zone(c.from.device), zone(c.to.device)].filter(z => z === 'floor' || z === 'wall').length === 1, reach = pr.desk.heightMax - (r.length - c.owned!), low = pr.desk.sitStand && off && k === 2 && reach >= pr.desk.heightMin;
    const buy = shopLength(r.needed), end = swap ? both(`Swap it with ${quo(swap.name)}: then both are long enough.`, `Zamień go z ${quo(swap.name)}: wtedy oba będą wystarczająco długie.`) : both(`Use a cable at least ${mm(buy)} long, or move the devices closer.`, `Użyj kabla o długości co najmniej ${mm(buy)} albo przysuń urządzenia do siebie.`);
    const pre = low ? both(`It only reaches up to a desk height of ${mm(reach)}. `, `Wystarcza tylko do wysokości biurka ${mm(reach)}. `) : '';
    out.push(k === 2 ? { level: 'error', code: 'too-short', refs: [c.id], text: both(`${quo(c.name)} will not reach: you have ${mm(c.owned!)}, and the shortest route found, including slack, is ${mm(r.needed)}.`, `${quo(c.name)} nie sięgnie: masz ${mm(c.owned!)}, a najkrótsza znaleziona trasa z zapasem to ${mm(r.needed)}.`), fix: pre + end }
      : { level: 'warn', code: 'tight', refs: [c.id], text: both(`${quo(c.name)} only just reaches: you have ${mm(c.owned!)}, with slack it needs ${mm(r.needed)}.`, `${quo(c.name)} ledwo sięga: masz ${mm(c.owned!)}, a z zapasem potrzeba ${mm(r.needed)}.`), fix: end });
  }
  // without a length it is not known how much cable will be left over, so no spool is guessed
  const blind = pr.rules.hide ? routes.filter(r => !r.direct && cab.get(r.id)!.owned === null) : [];
  if (blind.length) out.push({ level: 'info', code: 'length-unknown', refs: blind.map(r => r.id), text: both(`Cables with no length given: ${blind.length}. The layout assumes just the right length, so there is nothing to coil.`, `Kable bez podanej długości: ${blind.length}. Układ zakłada długość w sam raz, więc nie ma czego zwijać.`), fix: both('Each cable shows what to buy. If you already have the cable, enter its length in the Cables step.', 'Przy każdym kablu widać, co kupić. Jeśli już go masz, wpisz jego długość w kroku Kable.') });
  const long = routes.filter(r => r.coil), lost = long.filter(r => !r.coil!.at && !r.direct), wound = long.filter(r => r.coil!.spools.length).length, loose = long.length - wound, names = (w: NonNullable<CableRoute['coil']>['why']) => long.filter(r => r.coil!.why === w).map(r => cab.get(r.id)!.name);
  if (long.length) out.push({ level: 'info', code: 'too-long', refs: long.slice(0, 1).map(r => r.id), text: both(`Cables longer than needed: ${long.length}. Total spare length to coil: ${mm(long.reduce((a, r) => a + r.coil!.spare, 0))}.`, `Kable dłuższe, niż trzeba: ${long.length}. Łączny nadmiar do zwinięcia: ${mm(long.reduce((a, r) => a + r.coil!.spare, 0))}.`), fix: `${wound ? both(`On spools: ${wound}. `, `Na szpulach: ${wound}. `) : ''}${loose ? both(`In loose coils with a hook-and-loop strap: ${loose}. `, `W luźnych zwojach spiętych opaską rzepową: ${loose}. `) : ''}${both('The drawing shows where they go.', 'Rysunek pokazuje, gdzie je umieścić.')}` });
  const say = (w: Parameters<typeof names>[0], text: string, fix: string) => { const l = names(w); if (l.length) out.push({ level: 'info', code: `spool-${w}`, refs: [long.find(r => r.coil!.why === w)!.id], text: `${text}: ${l.map(n => `${quo(n)}`).join(', ')}.`, fix }); };
  say('stiff', both('Too stiff for the spool', 'Zbyt sztywny na szpulę'), both('The spool bends the cable tighter than its bend radius allows. Coil the excess loosely with a hook-and-loop strap, or use a shorter cable.', 'Szpula zgina kabel mocniej, niż pozwala jego promień gięcia. Zwiń nadmiar luźno i zepnij opaską rzepową albo użyj krótszego kabla.'));
  say('long', both('Too much spare length for spools', 'Za duży nadmiar na szpule'), both('It stays in a loose coil because it does not fit even on four spools. A shorter or thinner cable would fit.', 'Zostaje w luźnym zwoju, bo nie mieści się nawet na czterech szpulach. Krótszy lub cieńszy kabel by się zmieścił.'));
  say('hot', both('No spool because of the current', 'Bez szpuli ze względu na prąd'), both('At full load this much coiled lead would warm a closed spool too much. Use a shorter lead. If the power draw of the device is unknown, enter it in the Devices step.', 'Przy pełnym obciążeniu tyle zwiniętego przewodu za mocno nagrzałoby zamkniętą szpulę. Użyj krótszego przewodu. Jeśli pobór mocy urządzenia nie jest podany, wpisz go w kroku Urządzenia.'));
  say('room', both('No room for a spool', 'Brak miejsca na szpulę'), both('There are no free 3×3 cells next to the route. Move the gear under the desk or keep the loose coil.', 'Przy trasie nie ma wolnych pól 3×3. Przesuń sprzęt pod biurkiem albo zostaw luźny zwój.'));
  say('low', both('The spool is too tall', 'Szpula jest za wysoka'), both('The spool is taller inside than your tallest-channel limit, and nothing under the desk hangs lower than it. Raise that limit in the rules if there is room under the desk.', 'Szpula jest wyższa niż ustawiony limit wysokości kanału, a nic innego pod biurkiem nie sięga niżej. Jeśli jest tam miejsce, podnieś ten limit w zasadach.'));
  const bent = long.filter(r => r.coil!.spools.length && r.coil!.r < cab.get(r.id)!.minBend); if (bent.length) out.push({ level: 'info', code: 'spool-bend', refs: [bent[0].id], text: both(`Bent tighter on the spool than in the channels: ${bent.map(r => `${quo(cab.get(r.id)!.name)} to ${mm(r.coil!.r)}`).join(', ')}.`, `Na szpuli zgięte mocniej niż w kanałach: ${bent.map(r => `${quo(cab.get(r.id)!.name)} do ${mm(r.coil!.r)}`).join(', ')}.`), fix: both('We do not know your cable’s bend radius, so we assumed 4 diameters, and for mains leads 3 diameters on the inside, as in a fixed installation. Check with the maker that your cable can take it.', 'Nie znamy promienia gięcia Twojego kabla, więc przyjęliśmy 4 średnice, a dla przewodów zasilających 3 średnice po wewnętrznej stronie, jak w instalacji stałej. Sprawdź u producenta, czy Twój kabel to wytrzyma.') });
  if (lost.length) out.push({ level: 'warn', code: 'coil-place', refs: [lost[0].id], text: both(`There is no room under the desk for the coil of: ${lost.map(r => `${quo(cab.get(r.id)!.name)}`).join(', ')}.`, `Pod biurkiem nie ma miejsca na zwinięty nadmiar: ${lost.map(r => `${quo(cab.get(r.id)!.name)}`).join(', ')}.`), fix: `${both('Strap the spare length next to one of its devices, outside the desk.', 'Zepnij nadmiar przy jednym z urządzeń, poza biurkiem.')}${lost.some(r => shopLength(r.needed) < cab.get(r.id)!.owned!) ? `${both(' Or use a shorter cable: ', ' Możesz też użyć krótszego kabla: ')}${lost.filter(r => shopLength(r.needed) < cab.get(r.id)!.owned!).map(r => both(`${mm(shopLength(r.needed))} is enough for ${quo(cab.get(r.id)!.name)}`, `${mm(shopLength(r.needed))} wystarczy dla ${quo(cab.get(r.id)!.name)}`)).join(', ')}.` : ''}` });
  const stray = long.filter(r => r.coil!.at && !r.coil!.spools.length && !r.coil!.tie);
  if (stray.length) out.push({ level: 'info', code: 'coil-loose', refs: [stray[0].id], text: both(`No channel or holder to strap the coil to: ${stray.map(r => `${quo(cab.get(r.id)!.name)}`).join(', ')}.`, `Nie ma kanału ani uchwytu, do którego można przypiąć zwój: ${stray.map(r => `${quo(cab.get(r.id)!.name)}`).join(', ')}.`), fix: both('Hold the strap with an adhesive cable clip under the desk, or use a shorter cable.', 'Przymocuj opaskę pod biurkiem samoprzylepnym uchwytem do kabli albo użyj krótszego kabla.') });
  return out;
}
