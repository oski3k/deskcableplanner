import type { SystemPack } from '../systems/types';
import { deep, fallAt, MAT, wayAround } from './around';
import { portWorld } from './devices';
import { buildGrid, clamps, OK } from './grid';
import { alike, wired } from './outlets';
import { bendInC, bendInL, occupied } from './router';
import { fillLimit, makeCompat, maxHeight, pairRule } from './solve';
import type { Cell, ChannelInst, End, P3, Project, Rect, Solution } from './types';
import { bundleKey, channelKey, dropParts, holderKey, plateKey, spoolKey } from './bom';
import { liveBundles } from './bundles';
import { COIL_FROM, coolLength, spoolLow, woundBend } from './spools';
import { outline, placedSolids, polyHit, rectPoly, rotOf, segPoly } from './shape';
import { DX, DY, fits, segHits } from './util';

const k = (c: Cell) => `${c[0]},${c[1]}`;

/**
 * Checks a finished layout from scratch, only from the list of parts and the routes. It does not use the router structures,
 * so it catches the router's mistakes. An empty list means the layout can be built.
 */
export function validate(pr: Project, s: Solution, pack: SystemPack): string[] {
  const err: string[] = [];
  // sockets chosen by the layout: only identical ones on the same strip, without duplicates and never against the person's choice
  for (const [id, port] of Object.entries(s.ports ?? {})) {
    const c = pr.cables.find(q => q.id === id), d = c && pr.devices.find(q => q.id === c.from.device), a = d?.ports.find(q => q.id === c!.from.port), b = d?.ports.find(q => q.id === port);
    if (!d || !a || !b || c!.from.kept || !alike(d, a, b)) err.push(`${id}: cannot move to outlet ${port}`);
    else if (wired(pr, s).cables.some(q => q.id !== id && [q.from, q.to].some(e => e.device === d.id && e.port === port))) err.push(`${id}: outlet ${port} is taken`);
  }
  pr = wired(pr, s); const g = buildGrid(pr, pack), cab = new Map(pr.cables.map(c => [c.id, c]));
  const cells = new Set(s.cells.map(k)), plateOf = new Map<string, string>(), P = pack.pitch, W = s.width;
  for (const c of s.cells) if (g.s[c[1] * g.nx + c[0]] !== OK) err.push(`cell ${k(c)} is on an obstacle or off the grid`);

  // plates
  for (const p of s.plates) {
    if (!fits(pack.plate.size(p.spec), pr.printer)) err.push(`${p.id} does not fit on the printer`);
    for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) { const q = k([p.i + a, p.j + b]); if (plateOf.has(q)) err.push(`${p.id} overlaps ${plateOf.get(q)}`); if (!cells.has(q)) err.push(`${p.id} is off the grid`); plateOf.set(q, p.id); }
    for (const [i, j] of p.screws) if (![[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].every(c => cells.has(k(c as unknown as Cell)))) err.push(`${p.id}: screw without a hole`);
  }
  if (plateOf.size !== cells.size) err.push('plates do not cover the grid');
  const owners = new Map<string, number>(); s.plates.forEach(p => { for (const t of p.teeth) owners.set(k(t), (owners.get(k(t)) ?? 0) + 1); });
  for (const [q, n] of owners) if (n > 1) err.push(`two teeth in one spot ${q}`);

  // channels: shape, collisions, mounting
  const at = new Map<string, ChannelInst>(), joints = new Map<string, Set<string>>(), join = (a: Cell, b: Cell) => { joints.set(k(a), (joints.get(k(a)) ?? new Set()).add(k(b))); joints.set(k(b), (joints.get(k(b)) ?? new Set()).add(k(a))); };
  const holderCells = new Set<string>();
  for (const h of s.holders) {
    for (const q of h.snaps) if (!cells.has(k(q))) err.push(`${h.id}: snap without a hole ${k(q)}`);
    if (!h.snaps.length) err.push(`${h.id} has no fixing`);
    if (!fits(pack.holder.size(h.spec), pr.printer)) err.push(`${h.id} does not fit on the printer`);
  }
  const tilted = (d: Solution['devices'][number]) => outline(pr.devices.find(q => q.id === d.id)!, d.rect, d.rot);
  for (const d of s.devices) if (pr.devices.find(q => q.id === d.id)!.zone === 'under') for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const x = g.ox + i * P, y = g.oy + j * P; if (d.outer.x < x + P - 0.5 && d.outer.x + d.outer.w > x + 0.5 && d.outer.y < y + P - 0.5 && d.outer.y + d.outer.d > y + 0.5 && (d.rot % 90 === 0 || polyHit(tilted(d), rectPoly({ x, y, w: P, d: P }), 0.5))) { if (holderCells.has(k([i, j]))) err.push(`devices overlap at ${i},${j}`); holderCells.add(k([i, j])); } }
  // drops: separate, a free place, length from the desktop to the lower end, compatible cables
  const dropCells = new Map<string, string>(), compatible = makeCompat(pr);
  for (const q of s.drops) {
    for (const c of q.cells) { if (g.s[c[1] * g.nx + c[0]] !== OK) err.push(`${q.id} is off the grid`); if (holderCells.has(k(c)) || dropCells.has(k(c))) err.push(`${q.id} is on an occupied cell ${k(c)}`); dropCells.set(k(c), q.id); }
    const len = -pack.plate.thickness - q.foot, area = q.cables.reduce((a, i) => a + Math.PI * cab.get(i)!.diameter ** 2 / 4, 0);
    if (q.length < len) err.push(`${q.id} is too short`);
    if (area > (Math.PI * q.d ** 2 / 4) + 1e-6) err.push(`${q.id} is overfilled`);
    for (const a of q.cables) { for (const b of q.cables) if (a < b && !compatible(a, b)) err.push(`${a} and ${b} together in ${q.id}`); const r = s.routes.find(o => o.id === a), x = q.rect.x + q.rect.w / 2, y = q.rect.y + q.rect.d / 2; if (r && !r.direct && ![...r.startFree, ...r.endFree].some(p => Math.hypot(p[0] - x, p[1] - y) < 1 && Math.abs(p[2] - q.foot) < 1)) err.push(`${a} misses ${q.id}`); }
  }
  // bundles: the shared path of every cable, one crossing that the bunch fits through and a clear list of those left out
  const through = new Map<string, number>();
  for (const b of s.bundles) {
    const l = b.cables.map(i => cab.get(i)!), sum = l.reduce((a, c) => a + Math.PI * c.diameter ** 2 / 4, 0), run = b.path.reduce((a, p, i) => (i ? a + Math.hypot(...p.map((v, m) => v - b.path[i - 1][m])) : 0), 0), e = b.path[b.path.length - 1];
    if (l.length < 2 || new Set(b.cables).size !== l.length) err.push(`${b.id}: too few cables`); if (sum > Math.PI * b.d ** 2 / 4) err.push(`${b.id} is overfilled`); if (b.length < run) err.push(`${b.id} is too short`);
    for (const i of b.cables) {
      const c = cab.get(i)!, r = s.routes.find(o => o.id === i), p = r && (c.from.device === b.device ? r.startFree : [...r.endFree].reverse()); if (c.from.device !== b.device && c.to.device !== b.device) err.push(`${i}: does not belong in ${b.id}`);
      if (!p || r.direct || !b.path.every((q, n) => p[n + 1] && Math.hypot(...q.map((v, m) => v - p[n + 1][m])) < 1)) err.push(`${i} misses ${b.id}`);
      for (const j of b.cables) if (i < j && pairRule(pr, i, j) === 'apart') err.push(`${i} and ${j} together in ${b.id}`);
    }
    if (b.way === 'grommet') { const h = pr.desk.cutouts.find(o => o.id === b.hole); if (!h || b.d > Math.min(h.w, h.d) || Math.hypot(e[0] - h.x - h.w / 2, e[1] - h.y - h.d / 2) > 1) err.push(`${b.id} does not fit through the grommet`); else { const a = (through.get(h.id) ?? 0) + b.d ** 2 * Math.PI / 4; through.set(h.id, a); if (a > (h.round ? Math.PI * Math.min(h.w, h.d) ** 2 / 4 : h.w * h.d)) err.push(`${h.id}: too tight for the braids`); } }
    else if (b.way === 'rear') { if (b.d > pr.desk.wallGap || e[1] < pr.desk.depth) err.push(`${b.id} does not fit behind the desk`); }
    else if (!b.cells.length) err.push(`${b.id} has no place under the desk`);
    for (const c of b.cells) { if (g.s[c[1] * g.nx + c[0]] !== OK) err.push(`${b.id} is off the grid`); if (holderCells.has(k(c)) || dropCells.has(k(c))) err.push(`${b.id} is on an occupied cell ${k(c)}`); dropCells.set(k(c), b.id); }
  }
  for (const b of liveBundles(pr)) for (const c of b.cables) if (!s.bundles.some(q => q.device === b.device && q.cables.includes(c.id)) && !s.issues.some(q => q.code === 'bundle-left' && q.refs?.includes(c.id))) err.push(`${c.id}: left out of the braid without a warning`);
  for (const c of s.channels) {
    const q = pack.channel.prints(c.spec);
    if (!fits(q.base, pr.printer) || !fits(q.lid, pr.printer)) err.push(`${c.id} does not fit on the printer`);
    if (!c.snaps.length) err.push(`${c.id} has no fixing`);
    if (!pack.channel.heights.includes(c.spec.h) || c.spec.h > maxHeight(pr, pack)) err.push(`${c.id}: height not in the catalog`);
    if ((c.spec.cuts?.length ?? 0) > pack.channel.maxCuts) err.push(`${c.id}: too many cutouts`);
    const own = new Set(c.cells.map(k));
    if (own.size !== c.cells.length) err.push(`${c.id}: repeated cells`);
    for (const q2 of c.cells) { const o = at.get(k(q2)); if (o) err.push(`${c.id} overlaps ${o.id} at ${k(q2)}`); if (!cells.has(k(q2))) err.push(`${c.id} is off the grid at ${k(q2)}`); if (holderCells.has(k(q2))) err.push(`${c.id} runs into a device`); if (dropCells.has(k(q2))) err.push(`${c.id} runs into ${dropCells.get(k(q2))}`); at.set(k(q2), c); }
    for (const q2 of c.snaps) if (!own.has(k(q2))) err.push(`${c.id}: snap outside the channel`);
    // passages inside a part, reconstructed only from its description
    const axis = (d: number, n: number) => { const seq: Cell[] = []; for (let t = 0; t <= n; t++) seq.push([c.at[0] + DX[d] * t, c.at[1] + DY[d] * t]); return seq; };
    const link = (seq: Cell[]) => { for (let t = 1; t < seq.length; t++) join(seq[t - 1], seq[t]); };
    const S = c.spec, a = pack.channel.arm;
    if (S.kind === 'I') { if (c.cells.length !== S.w * S.len!) err.push(`${c.id}: length does not match its spec`); for (let u = 0; u < W; u++) link(axis(c.dirs[0], S.len! - 1).map(q3 => c.dirs[0] % 2 ? [q3[0] + u, q3[1]] : [q3[0], q3[1] + u])); }
    else {
      if (S.kind === 'L' || S.kind === 'C') { if (((c.dirs[0] + 1) & 3) !== c.dirs[1]) err.push(`${c.id}: mirrored arms`); }
      const lens = S.kind === 'L' ? [S.lx!, S.ly!] : S.kind === 'C' ? [S.r!, S.r!] : c.dirs.map(() => a);
      if (S.kind === 'T' && c.dirs.length !== 3) err.push(`${c.id}: T without three arms`); if (S.kind === 'X' && c.dirs.length !== 4) err.push(`${c.id}: X without four arms`);
      for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) { const o: Cell = [c.at[0] + u, c.at[1] + v]; if (u) join([o[0] - 1, o[1]], o); if (v) join([o[0], o[1] - 1], o); }
      c.dirs.forEach((d, i) => { for (let u = 0; u < W; u++) { const o: Cell = DX[d] ? [c.at[0] + (DX[d] > 0 ? W - 1 : 0), c.at[1] + u] : [c.at[0] + u, c.at[1] + (DY[d] > 0 ? W - 1 : 0)]; link(Array.from({ length: lens[i] + 1 }, (_, t): Cell => [o[0] + DX[d] * t, o[1] + DY[d] * t])); } });
    }
  }
  // spools: the straight side in line with a channel works like a channel, the drum only takes up cells
  const lines: ChannelInst[] = [], drum = new Map<string, string>(), mouth = new Map<string, { id: string; cable: string; d: number }>();
  for (const q of s.spools) {
    const S = pack.spool, n = q.spec.n, row = q.cells.slice(0, n), own = new Set(q.cells.map(k)); if (!S) { err.push(`${q.id}: the system has no spools`); continue; }
    const xs = q.cells.map(c => c[0]), ys = q.cells.map(c => c[1]), long = DX[q.dir] ? xs : ys, deep = DX[q.dir] ? ys : xs, span = (l: number[]) => Math.max(...l) - Math.min(...l) + 1;
    if (own.size !== n * S.depth || q.cells.length !== own.size || span(long) !== n || span(deep) !== S.depth || row.some((c, i) => c[0] !== q.at[0] + DX[q.dir] * i || c[1] !== q.at[1] + DY[q.dir] * i)) err.push(`${q.id}: shape does not match its spec`);
    const pr2 = S.prints(q.spec); if (!fits(pr2.base, pr.printer) || !fits(pr2.lid, pr.printer)) err.push(`${q.id} does not fit on the printer`);
    if (!spoolLow(pr, pack)) err.push(`${q.id}: taller than your limit`);
    if (!q.snaps.length) err.push(`${q.id} has no fixing`); for (const c of q.snaps) if (!own.has(k(c))) err.push(`${q.id}: snap outside the spool`);
    for (const c of q.cells) { const o = at.get(k(c))?.id ?? drum.get(k(c)); if (o) err.push(`${q.id} overlaps ${o} at ${k(c)}`); if (!cells.has(k(c))) err.push(`${q.id} is off the grid at ${k(c)}`); if (holderCells.has(k(c))) err.push(`${q.id} runs into a device`); drum.set(k(c), q.id); }
    const r = s.routes.find(o => o.id === q.cable); if (!r?.coil?.spools.some(w => w.id === q.id)) err.push(`${q.id}: has no cable`);
    if (q.inline) { const f = q.dir & 1, low = DX[q.dir] + DY[q.dir] > 0 ? row : [...row].reverse(), c: ChannelInst = { id: q.id, spec: { kind: 'I', w: 1, h: S.channel, len: n }, cells: low, at: low[0], dirs: [f], snaps: q.snaps, cables: [q.cable], comp: -1, mass: 0 }; lines.push(c); low.forEach((v, i) => { at.set(k(v), c); if (i) join(low[i - 1], v); }); if (W !== 1) err.push(`${q.id}: the spool does not fit a wide channel`); if (!row.every(v => r?.nodes.some(o => k(o) === k(v)))) err.push(`${q.id}: the cable does not pass through the spool`);
      // other cables may only pass straight, in one layer on the floor; none ends on a spool
      const mates = s.routes.filter(o => o.id !== q.cable && o.nodes.some(n => row.some(v => k(v) === k(n)))); if (mates.map(o => o.id).sort().join() !== [...q.pass].sort().join()) err.push(`${q.id}: wrong list of cables passing through`);
      if (mates.some(o => !row.every(v => o.nodes.some(n => k(n) === k(v))))) err.push(`${q.id}: another cable ends at the spool`); if (mates.reduce((a, o) => a + cab.get(o.id)!.diameter, 0) > pack.channel.innerWidth(1)) err.push(`${q.id}: too tight for the cables passing through`);
      for (const o of mates) if (!compatible(o.id, q.cable)) err.push(`${o.id} and ${q.cable} together in ${q.id}`); }
    else { mouth.set(k(row[0]), { id: q.id, cable: q.cable, d: (q.dir + 2) & 3 }); mouth.set(k(row[n - 1]), { id: q.id, cable: q.cable, d: q.dir }); }
  }
  // joints: neighbouring parts connect only through open ends
  const open = new Map<string, Set<number>>();
  for (const c of [...s.channels, ...lines]) {
    const S = c.spec, mark = (q: Cell, d: number) => open.set(k(q), (open.get(k(q)) ?? new Set()).add(d));
    const tips: [number, number][] = S.kind === 'I' ? [[c.dirs[0], S.len! - 1], [(c.dirs[0] + 2) & 3, 0]] : c.dirs.map((d, i) => [d, S.kind === 'L' ? [S.lx!, S.ly!][i] : S.kind === 'C' ? S.r! : pack.channel.arm]);
    for (const [d, l] of tips) for (let u = 0; u < W; u++) {
      const pos = DX[d] > 0 || DY[d] > 0, off = S.kind === 'I' ? (pos ? l : 0) : pos ? W - 1 + l : -l;
      mark(DX[d] ? [c.at[0] + off, c.at[1] + u] : [c.at[0] + u, c.at[1] + off], d);
    }
  }
  for (const [q, ds] of open) { const [i, j] = q.split(',').map(Number); for (const d of ds) { const n: Cell = [i + DX[d], j + DY[d]]; if (open.get(k(n))?.has((d + 2) & 3)) { const A = at.get(q), B = at.get(k(n)); if (!A || !B) { err.push(`open end without a channel at ${q}`); continue; } if (A !== B && A.comp >= 0 && B.comp >= 0 && (A.spec.h !== B.spec.h || A.spec.w !== B.spec.w)) err.push(`${A.id} and ${B.id} have different cross-sections`); join([i, j], n); } } }

  // cables
  const load = new Map<string, string[]>(), compat = makeCompat(pr), routed = new Set(s.routes.map(r => r.id)), failed = new Set(s.failed.map(f => f.cable));
  for (const c of pr.cables) if (routed.has(c.id) === failed.has(c.id)) err.push(`cable ${c.id}: no clear result`);
  const below = s.devices.filter(d => pr.devices.find(q => q.id === d.id)!.zone === 'under'), cuts = (a: P3, b: P3, d: Solution['devices'][number]) => (d.rot % 90 ? segPoly(a[0], a[1], b[0], b[1], tilted(d)) : segHits(a[0], a[1], b[0], b[1], d.rect));
  for (const r of s.routes) {
    // między sąsiadami pod blatem kabel nie przechodzi przez żaden sprzęt ani przeszkodę
    if (r.why === 'near') { const [, a, b] = r.startFree; if (a && b && ([...pr.obstacles, ...clamps(pr)].some(q => segHits(a[0], a[1], b[0], b[1], q)) || below.some(d => cuts(a, b, d)))) err.push(`${r.id}: a loose section passes through an obstacle`); }
    if (r.direct) continue;
    const c = cab.get(r.id)!, N = r.nodes;
    if (new Set(N.map(k)).size !== N.length) err.push(`${c.id}: the route doubles back`);
    N.forEach((n, i) => {
      const ch = at.get(k(n)); if (!ch) { err.push(`${c.id}: no channel at ${k(n)}`); return; }
      if (i === 0) return;
      const p = N[i - 1], dx = Math.sign(n[0] - p[0]), dy = Math.sign(n[1] - p[1]);
      if (Math.abs(n[0] - p[0]) + Math.abs(n[1] - p[1]) !== W) err.push(`${c.id}: gap at ${k(n)}`);
      for (let t = 1; t <= W; t++) { const a: Cell = [p[0] + dx * (t - 1), p[1] + dy * (t - 1)], b: Cell = [p[0] + dx * t, p[1] + dy * t]; if (!joints.get(k(a))?.has(k(b))) err.push(`${c.id}: wall between ${k(a)} and ${k(b)}`); }
      const e = [k(p), k(n)].sort().join('|'); load.set(e, [...(load.get(e) ?? []), c.id]);
    });
    for (const z of pr.avoid) if (!z.cables.length || z.cables.includes(c.id)) for (const n of N) { const x = g.ox + n[0] * P, y = g.oy + n[1] * P; if (z.x < x + P - 1 && z.x + z.w > x + 1 && z.y < y + P - 1 && z.y + z.d > y + 1) { err.push(`${c.id} enters an area to avoid`); break; } }
    for (const v of c.via) if (!N.some(n => Math.floor(v[0] / W) * W === n[0] && Math.floor(v[1] / W) * W === n[1])) err.push(`${c.id} misses point ${k(v)}`);
    // przeskok bez kanału: krótki i ciągły
    if (!N.length) { const [a, m, b] = [r.startFree[r.startFree.length - 2], r.endFree[0], r.endFree[1]], far = Math.hypot(a[0] - m[0], a[1] - m[1]) + Math.hypot(b[0] - m[0], b[1] - m[1]); if (r.exitA || r.exitB || r.startFree[r.startFree.length - 1].some((v, i) => Math.abs(v - m[i]) > 1e-6)) err.push(`${c.id}: the short hop is broken`); if (far > 350.5) err.push(`${c.id}: too long without a channel`); }
    for (const [i, end] of N.length ? [[0, r.exitA], [N.length - 1, r.exitB]] as const : []) {
      const deg = [...(joints.get(k(end!)) ?? [])].length, ch = at.get(k(N[i])); if (!ch) continue;
      const block: ChannelInst[] = []; for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) { const z = at.get(k([end![0] + u, end![1] + v])); if (z) block.push(z); }
      const cutHere = (side: number) => block.some(z => z.spec.kind === 'I' && z.dirs[0] % 2 !== side && z.spec.cuts?.some(t => { const d = z.dirs[0], v = (DX[d] ? z.at[0] : z.at[1]) + t, o = DX[d] ? end![0] : end![1]; return v >= o && v < o + W; }));
      const outs: number[] = []; for (let d = 0; d < 4; d++) { const q: Cell = [end![0] + (DX[d] > 0 ? W : DX[d]), end![1] + (DY[d] > 0 ? W : DY[d])], m = mouth.get(k(q)); if (at.get(k(q)) || holderCells.has(k(q)) || (drum.has(k(q)) && !(m && m.cable === c.id && m.d === ((d + 2) & 3)))) continue; const f: Cell = [end![0] + (DX[d] > 0 ? W - 1 : 0), end![1] + (DY[d] > 0 ? W - 1 : 0)]; const o = cutHere(d % 2) || open.get(k(f))?.has(d); if (o) outs.push(d); }
      if (!outs.length) err.push(`${c.id}: blocked channel opening at ${k(end!)}`);
      if (W === 1 && deg > 1 && !(ch.spec.kind === 'I' && ch.spec.cuts?.some(t => k([ch.at[0] + DX[ch.dirs[0]] * t, ch.at[1] + DY[ch.dirs[0]] * t]) === k(N[i])))) err.push(`${c.id}: exit through a wall at ${k(N[i])}`);
    }
    const cf = pr.cables.find(q => q.id === r.id)!, others = s.devices.filter(d => pr.devices.find(q => q.id === d.id)!.zone === 'under' && d.id !== cf.from.device && d.id !== cf.to.device), flat = [...pr.obstacles, ...clamps(pr), ...others.filter(d => d.rot % 90 === 0).map(d => d.rect)], skew = others.filter(d => d.rot % 90).map(tilted);
    for (const path of [r.startFree, r.endFree]) for (let i = 1; i < path.length; i++) if (path[i][2] < 0 && path[i - 1][2] < 0 && path[i][2] > -120 && path[i - 1][2] > -120 && (flat.some(q => segHits(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], q)) || skew.some(q => segPoly(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], q)))) err.push(`${c.id}: a loose section passes through an obstacle`);
    // własny sprzęt pod blatem: od końca wtyczki do kanału kabel idzie obok niego
    for (const [e, l] of [[cf.from, r.startFree], [cf.to, [...r.endFree].reverse()]] as const) { const d = below.find(q => q.id === e.device), port = pr.devices.find(q => q.id === e.device)?.ports.find(q => q.id === e.port); if (d && port && port.side !== 'bottom' && l.length === 3 && cuts(l[1], l[2], d)) err.push(`${c.id}: a loose section passes through its own device`); }
    if (r.needed + 1e-6 < r.length) err.push(`${c.id}: negative slack`);
  }
  // nad blatem: kabel omija bryły sprzętu. Błędem jest tylko droga, którą dało się poprowadzić obok; sprzęt ustawiony jeden w drugim zgłasza osobna uwaga
  const T = pr.desk.thickness, bodies = s.devices.flatMap(q => { const d = pr.devices.find(o => o.id === q.id)!; return d.zone === 'top' && d.h > MAT ? placedSolids(d, q.rect, q.rot).map(o => ({ id: d.id, ...o })) : []; });
  const pierced = (a: P3, b: P3, bodies: readonly { id: string; p: [number, number][]; z0: number; z1: number }[]) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 5) || 1; for (let i = 0; i <= n; i++) { const [x, y, z] = a.map((v, m) => v + (b[m] - v) * i / n), o = bodies.find(q => z - T > q.z0 + 1 && z - T < q.z1 - 1 && deep(q.p, x, y, 3)); if (o) return o.id; } return null; };
  const stop = (e: End) => { const d = pr.devices.find(q => q.id === e.device), port = d?.ports.find(q => q.id === e.port), q = s.devices.find(o => o.id === e.device); if (d?.zone !== 'top' || !port || !q) return null; const w = portWorld(d, port, q.rect, q.rot); return { d, w, at: { p: [w.x, w.y] as [number, number], u: w.u, own: d.id } }; };
  for (const r of s.routes) {
    const c = cab.get(r.id)!, A = stop(c.from), B = stop(c.to), parts = r.direct ? [{ l: r.startFree, e: c.from, a: A, b: B }] : [{ l: r.startFree, e: c.from, a: A, b: null }, { l: [...r.endFree].reverse(), e: c.to, a: B, b: null }];
    for (const { l, e, a, b } of parts) {
      // w plecionce kable najpierw schodzą się tuż za sprzętem (na ramieniu przy ekranie), a dopiero dalej jest droga, która coś omija
      const tied = !r.direct && s.bundles.some(q => q.device === e.device && q.cables.includes(c.id)), skip = !tied ? 0 : a?.d.arm ? 3 : 1;
      const lies = l.filter(p => p[2] === T + 5), from = (q: typeof a, p?: P3) => (q && p && Math.hypot(p[0] - q.w.x, p[1] - q.w.y) >= 0.5 ? { p: [p[0], p[1]] as [number, number] } : q?.at); const u = from(a, lies[0]), v = from(b, lies[lies.length - 1]); if (u && v && !wayAround(pr, u, v)) continue;
      // sprzęt, wewnątrz którego kabel zaczyna albo ma przelotkę, stoi tam z woli osoby
      const others = bodies.filter(q => !l.some(p => p[2] - T > q.z0 - 4 && p[2] - T < q.z1 + 4 && deep(q.p, p[0], p[1], 1)));
      const near = (p: P3) => [a, b].find(q => q && Math.hypot(p[0] - q.w.x, p[1] - q.w.y) < 0.5);
      for (let i = 1 + skip; i < l.length; i++) {
        const p = l[i - 1], q = l[i]; if (Math.min(p[2], q[2]) < T) continue; const id = pierced(p, q, others); if (!id) continue;
        const drop = Math.hypot(p[0] - q[0], p[1] - q[1]) < 1, P = near(p), Q = near(q);
        if (drop ? !!P && !P.d.arm && !!fallAt(pr, P.d.id, P.at.p, P.w.u, P.w.z) : Math.abs(p[2] - q[2]) < 1 && !!wayAround(pr, P && !P.d.arm ? P.at : { p: [p[0], p[1]] }, Q && !Q.d.arm ? Q.at : { p: [q[0], q[1]] }, p[2] - T)) err.push(`${c.id}: the cable passes through ${id} on the desk`);
      }
    }
  }
  // lengths: every shortage must be named, and the length computed from the same course that is shown
  const said = (id: string, code: string) => s.issues.some(q => q.code === code && q.refs?.includes(id)), run = (p: readonly (readonly number[])[]) => p.reduce((q, a, i) => (i ? q + Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1], a[2] - p[i - 1][2]) : 0), 0);
  for (const r of s.routes) {
    const c = cab.get(r.id)!, l = run(r.startFree) + run(r.endFree) + Math.max(0, r.nodes.length - 1) * W * P;
    if (Math.abs(l - r.length) > 1) err.push(`${c.id}: length does not match the route`);
    if (c.owned !== null && c.owned < l && !said(c.id, 'too-short')) err.push(`${c.id}: too short without a warning`);
    if (c.owned !== null && c.owned < l && s.ok) err.push(`${c.id}: does not reach, yet the layout counts as complete`);
    if (r.coil && (c.owned === null || Math.abs(r.coil.spare - (c.owned - r.needed)) > 1)) err.push(`${c.id}: the coil does not match the spare length`);
    if (r.coil?.spools.length) {
      const S = pack.spool!; let room = 0;
      for (const w of r.coil.spools) {
        const q = s.spools.find(o => o.id === w.id); if (!q || q.cable !== c.id) { err.push(`${c.id}: missing spool ${w.id}`); continue; }
        const under = Math.max(0, ...q.pass.map(i => cab.get(i)!.diameter)), R = S.depth * P / 2 - S.wall - c.diameter / 2, per = Math.floor((S.inner - under) / c.diameter), cols = Math.ceil(w.loops / per), one = 2 * Math.PI * R + 2 * (q.spec.n - S.depth) * P;
        if (Math.abs(under - w.under) > 0.01 || per < 1 || w.r > R - (cols - 1) * c.diameter + 0.01 || w.r < S.core) err.push(`${c.id}: the coil does not fit on ${w.id}`); if (w.r < woundBend(pack, c)) err.push(`${c.id}: ${w.id} bends the cable too tightly`);
        if ((w.loops - 1) * one * 0.75 > coolLength(pr, pack, c, q.spec)) err.push(`${c.id}: ${w.id} gets too warm`); room += w.loops * one;
      }
      if (new Set(r.coil.spools.map(w => w.id)).size !== r.coil.spools.length) err.push(`${c.id}: the same spool twice`);
      if (r.coil.loops > r.coil.spools.length && (room * 1.3 < r.coil.spare - r.coil.left || r.coil.left > COIL_FROM)) err.push(`${c.id}: too much cable on the spools`);
    } else if (r.coil && r.coil.r < c.minBend) err.push(`${c.id}: the coil is tighter than the cable may bend`);
  }
  // coils: on the desktop, away from channels, devices, obstacles and each other
  const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.d - 0.5 && b.y < a.y + a.d - 0.5, box = (l: readonly Cell[]): Rect => { const x = l.map(c => c[0]), y = l.map(c => c[1]), a = Math.min(...x), b = Math.min(...y); return { x: g.ox + a * P, y: g.oy + b * P, w: (Math.max(...x) - a + 1) * P, d: (Math.max(...y) - b + 1) * P }; };
  const coils = [...s.routes.flatMap(r => (r.coil?.box ? [{ id: r.id, b: r.coil.box }] : [])), ...s.spools.map(q => ({ id: q.id, b: box(q.cells) }))];
  // a coil tied to a part must touch it with its side, and a coil without `tie` must have none next to it and must say so in the notes
  for (const r of s.routes) if (r.coil?.box && !r.coil.spools.length) {
    const { tie, box: b } = r.coil, sides = [{ ...b, x: b.x - P, w: b.w + 2 * P }, { ...b, y: b.y - P, d: b.d + 2 * P }], next = (l: Rect[]) => l.some(q => sides.some(o => hit(o, q)));
    const by = [...s.channels.filter(c => next(c.cells.map(q => ({ x: g.ox + q[0] * P, y: g.oy + q[1] * P, w: P, d: P })))), ...s.holders.filter(h => next([h.rect]))].map(q => q.id);
    if (tie ? !by.includes(tie) : !s.issues.some(q => q.code === 'coil-loose')) err.push(`${r.id}: nothing to strap the coil to`);
    if (!tie && by.length) err.push(`${r.id}: the coil could be strapped to ${by[0]}`);
  }
  coils.forEach(({ id, b }, i) => {
    for (const q of [...s.drops, ...s.bundles]) if (q.rect && hit(b, q.rect)) err.push(`${id}: coil on drop ${q.id}`);
    if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > pr.desk.width + 0.5 || b.y + b.d > pr.desk.depth + 0.5) err.push(`${id}: coil outside the desk`);
    for (const c of s.channels) if (c.cells.some(q => hit(b, { x: g.ox + q[0] * P, y: g.oy + q[1] * P, w: P, d: P }))) err.push(`${id}: coil on channel ${c.id}`);
    for (const d of s.devices) if (pr.devices.find(q => q.id === d.id)!.zone === 'under' && (d.rot % 90 ? polyHit(rectPoly(b), tilted(d), 0.5) : hit(b, d.outer))) err.push(`${id}: coil on device ${d.id}`);
    for (const o of [...pr.obstacles, ...pr.desk.cutouts, ...clamps(pr)]) if (hit(b, o)) err.push(`${id}: coil on obstacle ${o.id}`);
    for (const o of coils.slice(i + 1)) if (hit(b, o.b)) err.push(`${id} and ${o.id}: the coils overlap`);
  });
  // places chosen by the user
  for (const d of pr.devices) {
    const q = s.devices.find(o => o.id === d.id); if (!q || d.zone !== 'under') continue;
    if (d.pinned && (Math.abs(q.rect.x - d.x) > P / 2 + 0.6 || Math.abs(q.rect.y - d.y) > P / 2 + 0.6 || q.rot !== rotOf(d))) err.push(`${d.id}: a pinned device moved`);
    if (!d.pinned && !d.anyRot && q.rot !== rotOf(d)) err.push(`${d.id}: device turned although that is not allowed`);
    if (!d.pinned && d.area) { const [h, v] = d.area.split('-'), x = q.outer.x + q.outer.w / 2, y = q.outer.y + q.outer.d / 2, W3 = pr.desk.width / 3, D3 = pr.desk.depth / 3, col = x <= W3 ? 'left' : x >= 2 * W3 ? 'right' : 'center', row = y <= D3 ? 'front' : y >= 2 * D3 ? 'back' : 'center'; if ((col !== h || row !== v) && !said(d.id, 'area-far')) err.push(`${d.id}: outside the chosen area without a warning`); }
  }
  const lim = fillLimit(pr), inner = pack.channel.innerWidth(W), area = (id: string) => Math.PI * cab.get(id)!.diameter ** 2 / 4;
  for (const [e, ids] of load) {
    // the straight side of a spool has its own rules, checked above
    const ch = e.split('|').map(q => at.get(q)).find(q => q && q.comp >= 0); if (!ch) continue; const a = ids.reduce((q, i) => q + area(i), 0);
    if (a > pack.channel.innerArea(W, ch.spec.h) * lim + 1e-6) err.push(`${ch.id} is overfilled`);
    for (const i of ids) { if (cab.get(i)!.diameter > ch.spec.h) err.push(`${i} does not fit in ${ch.id}`); for (const j of ids) if (i < j && !compat(i, j)) err.push(`${i} and ${j} cannot run together (${pairRule(pr, i, j) ?? 'rule'})`); }
  }
  for (const r of s.routes) for (let i = 1; i + 1 < r.nodes.length; i++) {
    const [a, b, c] = [r.nodes[i - 1], r.nodes[i], r.nodes[i + 1]]; if (a[0] === c[0] || a[1] === c[1]) continue;
    const ch = at.get(k(b)); if (!ch) continue; const d = cab.get(r.id)!, A = Math.max(...[[a, b], [b, c]].map(([x, y]) => (load.get([k(x), k(y)].sort().join('|')) ?? []).reduce((q, j) => q + area(j), 0)));
    if (ch.spec.kind === 'I') err.push(`${r.id} turns inside straight channel ${ch.id}`);
    const oc = occupied(A, ch.spec.h, d.diameter, inner), R = ch.spec.kind === 'C' ? bendInC(pack.channel.curveRadius(W, ch.spec.r!), inner, oc, d.diameter) : bendInL(inner, oc, d.diameter);
    if (R < d.minBend - 1e-6) err.push(`${r.id}: bend too tight in ${ch.id} (${R.toFixed(1)} < ${d.minBend})`);
  }
  // cables that meet in one part without a common stretch: only a perpendicular crossing is allowed
  for (const c of s.channels) if (c.spec.kind === 'T') { const ids = [...new Set(s.routes.filter(r => r.nodes.some(n => k(n) === k(c.at))).map(r => r.id))]; for (const i of ids) for (const j of ids) if (i < j && !compat(i, j)) err.push(`${i} and ${j} meet in ${c.id}`); }

  // list = model
  const want = new Map<string, number>(); const inc = (q: string) => want.set(q, (want.get(q) ?? 0) + 1);
  s.bundles.forEach(b => inc(bundleKey(b))); s.spools.forEach(q => inc(spoolKey(q))); s.plates.forEach(p => inc(plateKey(p))); s.channels.forEach(c => inc(channelKey(c.spec))); s.holders.forEach(h => inc(holderKey(h))); s.drops.forEach(q => dropParts(q).forEach(([key, n]) => { for (let i = 0; i < n; i++) inc(key); }));
  const have = new Map(s.bom.filter(r => r.ids.length).map(r => [r.key, r.qty]));
  if (have.size !== want.size || [...want].some(([q, n]) => have.get(q) !== n)) err.push('the part list does not match the model');
  const snaps = [...s.channels, ...s.holders, ...s.spools].reduce((q, c) => q + c.snaps.length, 0), screws = s.plates.reduce((q, p) => q + p.screws.length, 0);
  if ((s.bom.find(r => r.key === 'snap')?.qty ?? 0) !== snaps) err.push('wrong number of snaps'); if ((s.bom.find(r => r.key === 'screw')?.qty ?? 0) !== screws) err.push('wrong number of screws');
  // a screw must not go through the desktop without a word of warning
  { const q = pack.screw, l = s.bom.find(r => r.key === 'screw')?.thumb.screw; if (l && l - q.seat + q.margin > pr.desk.thickness && !s.issues.some(i => i.code === 'screw-long')) err.push(`screw: ${l} mm may go through the desktop without a warning`); }
  return [...new Set(err)];
}
