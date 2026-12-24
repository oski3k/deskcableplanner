import type { SystemPack } from '../systems/types';
import { buildGrid, clamps, OK } from './grid';
import { bendInC, bendInL, occupied } from './router';
import { fillLimit, makeCompat, maxHeight, pairRule } from './solve';
import type { Cell, ChannelInst, Project, Rect, Solution } from './types';
import { bundleKey, channelKey, dropParts, holderKey, plateKey, spoolKey } from './bom';
import { liveBundles } from './bundles';
import { COIL_FROM, coolLength, spoolLow, woundBend } from './spools';
import { outline, polyHit, rectPoly, rotOf, segPoly } from './shape';
import { DX, DY, fits, segHits } from './util';

const k = (c: Cell) => `${c[0]},${c[1]}`;

/**
 * Sprawdza gotowy układ od zera, tylko z listy elementów i tras. Nie korzysta ze struktur routera,
 * więc wychwytuje jego błędy. Pusta lista oznacza układ możliwy do zbudowania.
 */
export function validate(pr: Project, s: Solution, pack: SystemPack): string[] {
  const err: string[] = [], g = buildGrid(pr, pack), cab = new Map(pr.cables.map(c => [c.id, c]));
  const cells = new Set(s.cells.map(k)), plateOf = new Map<string, string>(), P = pack.pitch, W = s.width;
  for (const c of s.cells) if (g.s[c[1] * g.nx + c[0]] !== OK) err.push(`pole ${k(c)} leży na przeszkodzie lub poza siatką`);

  // płytki
  for (const p of s.plates) {
    if (!fits(pack.plate.size(p.spec), pr.printer)) err.push(`${p.id} nie mieści się na drukarce`);
    for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) { const q = k([p.i + a, p.j + b]); if (plateOf.has(q)) err.push(`${p.id} nachodzi na ${plateOf.get(q)}`); if (!cells.has(q)) err.push(`${p.id} poza siatką`); plateOf.set(q, p.id); }
    for (const [i, j] of p.screws) if (![[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].every(c => cells.has(k(c as unknown as Cell)))) err.push(`${p.id}: wkręt bez otworu`);
  }
  if (plateOf.size !== cells.size) err.push('płytki nie pokrywają siatki');
  const owners = new Map<string, number>(); s.plates.forEach(p => { for (const t of p.teeth) owners.set(k(t), (owners.get(k(t)) ?? 0) + 1); });
  for (const [q, n] of owners) if (n > 1) err.push(`dwa zaczepy w jednym miejscu ${q}`);

  // kanały: kształt, kolizje, mocowanie
  const at = new Map<string, ChannelInst>(), joints = new Map<string, Set<string>>(), join = (a: Cell, b: Cell) => { joints.set(k(a), (joints.get(k(a)) ?? new Set()).add(k(b))); joints.set(k(b), (joints.get(k(b)) ?? new Set()).add(k(a))); };
  const holderCells = new Set<string>();
  for (const h of s.holders) {
    for (const q of h.snaps) if (!cells.has(k(q))) err.push(`${h.id}: snap bez otworu ${k(q)}`);
    if (!h.snaps.length) err.push(`${h.id} bez mocowania`);
    if (!fits(pack.holder.size(h.spec), pr.printer)) err.push(`${h.id} nie mieści się na drukarce`);
  }
  const tilted = (d: Solution['devices'][number]) => outline(pr.devices.find(q => q.id === d.id)!, d.rect, d.rot);
  for (const d of s.devices) if (pr.devices.find(q => q.id === d.id)!.zone === 'under') for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const x = g.ox + i * P, y = g.oy + j * P; if (d.outer.x < x + P - 0.5 && d.outer.x + d.outer.w > x + 0.5 && d.outer.y < y + P - 0.5 && d.outer.y + d.outer.d > y + 0.5 && (d.rot % 90 === 0 || polyHit(tilted(d), rectPoly({ x, y, w: P, d: P }), 0.5))) { if (holderCells.has(k([i, j]))) err.push(`urządzenia nachodzą na siebie w ${i},${j}`); holderCells.add(k([i, j])); } }
  // zejścia: osobne, wolne miejsce, długość od blatu do dolnego końca, zgodne kable
  const dropCells = new Map<string, string>(), compatible = makeCompat(pr);
  for (const q of s.drops) {
    for (const c of q.cells) { if (g.s[c[1] * g.nx + c[0]] !== OK) err.push(`${q.id} poza siatką`); if (holderCells.has(k(c)) || dropCells.has(k(c))) err.push(`${q.id} na zajętym miejscu ${k(c)}`); dropCells.set(k(c), q.id); }
    const len = -pack.plate.thickness - q.foot, area = q.cables.reduce((a, i) => a + Math.PI * cab.get(i)!.diameter ** 2 / 4, 0), C = pack.drop.chain;
    if (q.kind === 'chain' ? q.links * C.pitch < len : q.length < len) err.push(`${q.id} za krótkie`);
    if (area > (q.kind === 'chain' ? C.inner.w * C.inner.h * fillLimit(pr) : Math.PI * q.d ** 2 / 4) + 1e-6) err.push(`${q.id} przepełnione`);
    for (const a of q.cables) { for (const b of q.cables) if (a < b && !compatible(a, b)) err.push(`${a} i ${b} razem w ${q.id}`); const r = s.routes.find(o => o.id === a), x = q.rect.x + q.rect.w / 2, y = q.rect.y + q.rect.d / 2; if (r && !r.direct && ![...r.startFree, ...r.endFree].some(p => Math.hypot(p[0] - x, p[1] - y) < 1 && Math.abs(p[2] - q.foot) < 1)) err.push(`${a} omija ${q.id}`); }
  }
  // plecionki: wspólna droga każdego kabla, jedno przejście, w którym pęk się mieści, i jasna lista tych, które zostały poza nią
  const through = new Map<string, number>();
  for (const b of s.bundles) {
    const l = b.cables.map(i => cab.get(i)!), sum = l.reduce((a, c) => a + Math.PI * c.diameter ** 2 / 4, 0), run = b.path.reduce((a, p, i) => (i ? a + Math.hypot(...p.map((v, m) => v - b.path[i - 1][m])) : 0), 0), e = b.path[b.path.length - 1];
    if (l.length < 2 || new Set(b.cables).size !== l.length) err.push(`${b.id}: za mało kabli`); if (sum > Math.PI * b.d ** 2 / 4) err.push(`${b.id} przepełnione`); if (b.length < run) err.push(`${b.id} za krótkie`);
    for (const i of b.cables) {
      const c = cab.get(i)!, r = s.routes.find(o => o.id === i), p = r && (c.from.device === b.device ? r.startFree : [...r.endFree].reverse()); if (c.from.device !== b.device && c.to.device !== b.device) err.push(`${i}: obcy kabel w ${b.id}`);
      if (!p || r.direct || !b.path.every((q, n) => p[n + 1] && Math.hypot(...q.map((v, m) => v - p[n + 1][m])) < 1)) err.push(`${i} omija ${b.id}`);
      for (const j of b.cables) if (i < j && pairRule(pr, i, j) === 'apart') err.push(`${i} i ${j} razem w ${b.id}`);
    }
    if (b.way === 'grommet') { const h = pr.desk.cutouts.find(o => o.id === b.hole); if (!h || b.d > Math.min(h.w, h.d) || Math.hypot(e[0] - h.x - h.w / 2, e[1] - h.y - h.d / 2) > 1) err.push(`${b.id} nie przechodzi przez przelotkę`); else { const a = (through.get(h.id) ?? 0) + b.d ** 2 * Math.PI / 4; through.set(h.id, a); if (a > (h.round ? Math.PI * Math.min(h.w, h.d) ** 2 / 4 : h.w * h.d)) err.push(`${h.id}: za ciasno na plecionki`); } }
    else if (b.way === 'rear') { if (b.d > pr.desk.wallGap || e[1] < pr.desk.depth) err.push(`${b.id} nie mieści się za blatem`); }
    else if (!b.cells.length) err.push(`${b.id} bez miejsca pod blatem`);
    for (const c of b.cells) { if (g.s[c[1] * g.nx + c[0]] !== OK) err.push(`${b.id} poza siatką`); if (holderCells.has(k(c)) || dropCells.has(k(c))) err.push(`${b.id} na zajętym miejscu ${k(c)}`); dropCells.set(k(c), b.id); }
  }
  for (const b of liveBundles(pr)) for (const c of b.cables) if (!s.bundles.some(q => q.device === b.device && q.cables.includes(c.id)) && !s.issues.some(q => q.code === 'bundle-left' && q.refs?.includes(c.id))) err.push(`${c.id}: poza plecionką bez ostrzeżenia`);
  for (const c of s.channels) {
    const q = pack.channel.prints(c.spec);
    if (!fits(q.base, pr.printer) || !fits(q.lid, pr.printer)) err.push(`${c.id} nie mieści się na drukarce`);
    if (!c.snaps.length) err.push(`${c.id} bez mocowania`);
    if (!pack.channel.heights.includes(c.spec.h) || c.spec.h > maxHeight(pr, pack)) err.push(`${c.id}: wysokość spoza katalogu`);
    if ((c.spec.cuts?.length ?? 0) > pack.channel.maxCuts) err.push(`${c.id}: za dużo wycięć`);
    const own = new Set(c.cells.map(k));
    if (own.size !== c.cells.length) err.push(`${c.id}: powtórzone pola`);
    for (const q2 of c.cells) { const o = at.get(k(q2)); if (o) err.push(`${c.id} nachodzi na ${o.id} w ${k(q2)}`); if (!cells.has(k(q2))) err.push(`${c.id} poza siatką w ${k(q2)}`); if (holderCells.has(k(q2))) err.push(`${c.id} wchodzi w urządzenie`); if (dropCells.has(k(q2))) err.push(`${c.id} wchodzi w ${dropCells.get(k(q2))}`); at.set(k(q2), c); }
    for (const q2 of c.snaps) if (!own.has(k(q2))) err.push(`${c.id}: snap poza kanałem`);
    // przejścia wewnątrz elementu, odtworzone tylko z jego opisu
    const axis = (d: number, n: number) => { const seq: Cell[] = []; for (let t = 0; t <= n; t++) seq.push([c.at[0] + DX[d] * t, c.at[1] + DY[d] * t]); return seq; };
    const link = (seq: Cell[]) => { for (let t = 1; t < seq.length; t++) join(seq[t - 1], seq[t]); };
    const S = c.spec, a = pack.channel.arm;
    if (S.kind === 'I') { if (c.cells.length !== S.w * S.len!) err.push(`${c.id}: długość niezgodna z opisem`); for (let u = 0; u < W; u++) link(axis(c.dirs[0], S.len! - 1).map(q3 => c.dirs[0] % 2 ? [q3[0] + u, q3[1]] : [q3[0], q3[1] + u])); }
    else {
      if (S.kind === 'L' || S.kind === 'C') { if (((c.dirs[0] + 1) & 3) !== c.dirs[1]) err.push(`${c.id}: lustrzane ramiona`); }
      const lens = S.kind === 'L' ? [S.lx!, S.ly!] : S.kind === 'C' ? [S.r!, S.r!] : c.dirs.map(() => a);
      if (S.kind === 'T' && c.dirs.length !== 3) err.push(`${c.id}: T bez trzech ramion`); if (S.kind === 'X' && c.dirs.length !== 4) err.push(`${c.id}: X bez czterech ramion`);
      for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) { const o: Cell = [c.at[0] + u, c.at[1] + v]; if (u) join([o[0] - 1, o[1]], o); if (v) join([o[0], o[1] - 1], o); }
      c.dirs.forEach((d, i) => { for (let u = 0; u < W; u++) { const o: Cell = DX[d] ? [c.at[0] + (DX[d] > 0 ? W - 1 : 0), c.at[1] + u] : [c.at[0] + u, c.at[1] + (DY[d] > 0 ? W - 1 : 0)]; link(Array.from({ length: lens[i] + 1 }, (_, t): Cell => [o[0] + DX[d] * t, o[1] + DY[d] * t])); } });
    }
  }
  // szpule: prosty bok w linii kanału działa jak kanał, bęben tylko zajmuje pola
  const lines: ChannelInst[] = [], drum = new Map<string, string>(), mouth = new Map<string, { id: string; cable: string; d: number }>();
  for (const q of s.spools) {
    const S = pack.spool, n = q.spec.n, row = q.cells.slice(0, n), own = new Set(q.cells.map(k)); if (!S) { err.push(`${q.id}: system nie ma szpul`); continue; }
    const xs = q.cells.map(c => c[0]), ys = q.cells.map(c => c[1]), long = DX[q.dir] ? xs : ys, deep = DX[q.dir] ? ys : xs, span = (l: number[]) => Math.max(...l) - Math.min(...l) + 1;
    if (own.size !== n * S.depth || q.cells.length !== own.size || span(long) !== n || span(deep) !== S.depth || row.some((c, i) => c[0] !== q.at[0] + DX[q.dir] * i || c[1] !== q.at[1] + DY[q.dir] * i)) err.push(`${q.id}: kształt niezgodny z opisem`);
    const pr2 = S.prints(q.spec); if (!fits(pr2.base, pr.printer) || !fits(pr2.lid, pr.printer)) err.push(`${q.id} nie mieści się na drukarce`);
    if (!spoolLow(pr, pack)) err.push(`${q.id}: wyżej niż pozwala użytkownik`);
    if (!q.snaps.length) err.push(`${q.id} bez mocowania`); for (const c of q.snaps) if (!own.has(k(c))) err.push(`${q.id}: snap poza szpulą`);
    for (const c of q.cells) { const o = at.get(k(c))?.id ?? drum.get(k(c)); if (o) err.push(`${q.id} nachodzi na ${o} w ${k(c)}`); if (!cells.has(k(c))) err.push(`${q.id} poza siatką w ${k(c)}`); if (holderCells.has(k(c))) err.push(`${q.id} wchodzi w urządzenie`); drum.set(k(c), q.id); }
    const r = s.routes.find(o => o.id === q.cable); if (!r?.coil?.spools.some(w => w.id === q.id)) err.push(`${q.id}: bez kabla`);
    if (q.inline) { const f = q.dir & 1, low = DX[q.dir] + DY[q.dir] > 0 ? row : [...row].reverse(), c: ChannelInst = { id: q.id, spec: { kind: 'I', w: 1, h: S.channel, len: n }, cells: low, at: low[0], dirs: [f], snaps: q.snaps, cables: [q.cable], comp: -1, mass: 0 }; lines.push(c); low.forEach((v, i) => { at.set(k(v), c); if (i) join(low[i - 1], v); }); if (W !== 1) err.push(`${q.id}: szpula nie pasuje do szerokiego kanału`); if (!row.every(v => r?.nodes.some(o => k(o) === k(v)))) err.push(`${q.id}: kabel nie przechodzi przez szpulę`);
      // inne kable mogą tylko przejść prosto, jedną warstwą na dnie; żaden nie kończy się na szpuli
      const mates = s.routes.filter(o => o.id !== q.cable && o.nodes.some(n => row.some(v => k(v) === k(n)))); if (mates.map(o => o.id).sort().join() !== [...q.pass].sort().join()) err.push(`${q.id}: zła lista kabli przechodzących`);
      if (mates.some(o => !row.every(v => o.nodes.some(n => k(n) === k(v))))) err.push(`${q.id}: cudzy kabel kończy się na szpuli`); if (mates.reduce((a, o) => a + cab.get(o.id)!.diameter, 0) > pack.channel.innerWidth(1)) err.push(`${q.id}: za ciasno dla kabli przechodzących`);
      for (const o of mates) if (!compatible(o.id, q.cable)) err.push(`${o.id} i ${q.cable} razem w ${q.id}`); }
    else { mouth.set(k(row[0]), { id: q.id, cable: q.cable, d: (q.dir + 2) & 3 }); mouth.set(k(row[n - 1]), { id: q.id, cable: q.cable, d: q.dir }); }
  }
  // styki: sąsiednie elementy łączą się tylko otwartymi końcami
  const open = new Map<string, Set<number>>();
  for (const c of [...s.channels, ...lines]) {
    const S = c.spec, mark = (q: Cell, d: number) => open.set(k(q), (open.get(k(q)) ?? new Set()).add(d));
    const tips: [number, number][] = S.kind === 'I' ? [[c.dirs[0], S.len! - 1], [(c.dirs[0] + 2) & 3, 0]] : c.dirs.map((d, i) => [d, S.kind === 'L' ? [S.lx!, S.ly!][i] : S.kind === 'C' ? S.r! : pack.channel.arm]);
    for (const [d, l] of tips) for (let u = 0; u < W; u++) {
      const pos = DX[d] > 0 || DY[d] > 0, off = S.kind === 'I' ? (pos ? l : 0) : pos ? W - 1 + l : -l;
      mark(DX[d] ? [c.at[0] + off, c.at[1] + u] : [c.at[0] + u, c.at[1] + off], d);
    }
  }
  for (const [q, ds] of open) { const [i, j] = q.split(',').map(Number); for (const d of ds) { const n: Cell = [i + DX[d], j + DY[d]]; if (open.get(k(n))?.has((d + 2) & 3)) { const A = at.get(q), B = at.get(k(n)); if (!A || !B) { err.push(`otwarty koniec bez kanału w ${q}`); continue; } if (A !== B && A.comp >= 0 && B.comp >= 0 && (A.spec.h !== B.spec.h || A.spec.w !== B.spec.w)) err.push(`${A.id} i ${B.id} mają różne przekroje`); join([i, j], n); } } }

  // kable
  const load = new Map<string, string[]>(), compat = makeCompat(pr), routed = new Set(s.routes.map(r => r.id)), failed = new Set(s.failed.map(f => f.cable));
  for (const c of pr.cables) if (routed.has(c.id) === failed.has(c.id)) err.push(`kabel ${c.id}: brak jasnego wyniku`);
  for (const r of s.routes) {
    if (r.direct) continue;
    const c = cab.get(r.id)!, N = r.nodes;
    if (new Set(N.map(k)).size !== N.length) err.push(`${c.id}: trasa zawraca`);
    N.forEach((n, i) => {
      const ch = at.get(k(n)); if (!ch) { err.push(`${c.id}: brak kanału w ${k(n)}`); return; }
      if (i === 0) return;
      const p = N[i - 1], dx = Math.sign(n[0] - p[0]), dy = Math.sign(n[1] - p[1]);
      if (Math.abs(n[0] - p[0]) + Math.abs(n[1] - p[1]) !== W) err.push(`${c.id}: przerwa przy ${k(n)}`);
      for (let t = 1; t <= W; t++) { const a: Cell = [p[0] + dx * (t - 1), p[1] + dy * (t - 1)], b: Cell = [p[0] + dx * t, p[1] + dy * t]; if (!joints.get(k(a))?.has(k(b))) err.push(`${c.id}: ścianka między ${k(a)} a ${k(b)}`); }
      const e = [k(p), k(n)].sort().join('|'); load.set(e, [...(load.get(e) ?? []), c.id]);
    });
    for (const z of pr.avoid) if (!z.cables.length || z.cables.includes(c.id)) for (const n of N) { const x = g.ox + n[0] * P, y = g.oy + n[1] * P; if (z.x < x + P - 1 && z.x + z.w > x + 1 && z.y < y + P - 1 && z.y + z.d > y + 1) { err.push(`${c.id} wchodzi w obszar do omijania`); break; } }
    for (const v of c.via) if (!N.some(n => Math.floor(v[0] / W) * W === n[0] && Math.floor(v[1] / W) * W === n[1])) err.push(`${c.id} omija punkt ${k(v)}`);
    for (const [i, end] of [[0, r.exitA], [N.length - 1, r.exitB]] as const) {
      const deg = [...(joints.get(k(end!)) ?? [])].length, ch = at.get(k(N[i])); if (!ch) continue;
      const block: ChannelInst[] = []; for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) { const z = at.get(k([end![0] + u, end![1] + v])); if (z) block.push(z); }
      const cutHere = (side: number) => block.some(z => z.spec.kind === 'I' && z.dirs[0] % 2 !== side && z.spec.cuts?.some(t => { const d = z.dirs[0], v = (DX[d] ? z.at[0] : z.at[1]) + t, o = DX[d] ? end![0] : end![1]; return v >= o && v < o + W; }));
      const outs: number[] = []; for (let d = 0; d < 4; d++) { const q: Cell = [end![0] + (DX[d] > 0 ? W : DX[d]), end![1] + (DY[d] > 0 ? W : DY[d])], m = mouth.get(k(q)); if (at.get(k(q)) || holderCells.has(k(q)) || (drum.has(k(q)) && !(m && m.cable === c.id && m.d === ((d + 2) & 3)))) continue; const f: Cell = [end![0] + (DX[d] > 0 ? W - 1 : 0), end![1] + (DY[d] > 0 ? W - 1 : 0)]; const o = cutHere(d % 2) || open.get(k(f))?.has(d); if (o) outs.push(d); }
      if (!outs.length) err.push(`${c.id}: zasłonięty wylot kanału w ${k(end!)}`);
      if (W === 1 && deg > 1 && !(ch.spec.kind === 'I' && ch.spec.cuts?.some(t => k([ch.at[0] + DX[ch.dirs[0]] * t, ch.at[1] + DY[ch.dirs[0]] * t]) === k(N[i])))) err.push(`${c.id}: wyjście przez ściankę w ${k(N[i])}`);
    }
    const cf = pr.cables.find(q => q.id === r.id)!, others = s.devices.filter(d => pr.devices.find(q => q.id === d.id)!.zone === 'under' && d.id !== cf.from.device && d.id !== cf.to.device), flat = [...pr.obstacles, ...clamps(pr), ...others.filter(d => d.rot % 90 === 0).map(d => d.rect)], skew = others.filter(d => d.rot % 90).map(tilted);
    for (const path of [r.startFree, r.endFree]) for (let i = 1; i < path.length; i++) if (path[i][2] < 0 && path[i - 1][2] < 0 && path[i][2] > -120 && path[i - 1][2] > -120 && (flat.some(q => segHits(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], q)) || skew.some(q => segPoly(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], q)))) err.push(`${c.id}: wolny odcinek przechodzi przez przeszkodę`);
    if (r.needed + 1e-6 < r.length) err.push(`${c.id}: zapas ujemny`);
  }
  // długości: każdy brak musi być nazwany, a długość policzona z tego samego przebiegu, który widać
  const said = (id: string, code: string) => s.issues.some(q => q.code === code && q.refs?.includes(id)), run = (p: readonly (readonly number[])[]) => p.reduce((q, a, i) => (i ? q + Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1], a[2] - p[i - 1][2]) : 0), 0);
  for (const r of s.routes) {
    const c = cab.get(r.id)!, l = run(r.startFree) + run(r.endFree) + Math.max(0, r.nodes.length - 1) * W * P;
    if (Math.abs(l - r.length) > 1) err.push(`${c.id}: długość nie zgadza się z trasą`);
    if (c.owned !== null && c.owned < l && !said(c.id, 'too-short')) err.push(`${c.id}: za krótki bez ostrzeżenia`);
    if (c.owned !== null && c.owned < l && s.ok) err.push(`${c.id}: nie sięga, a układ uchodzi za gotowy`);
    if (r.coil && (c.owned === null || Math.abs(r.coil.spare - (c.owned - r.needed)) > 1)) err.push(`${c.id}: zwój nie zgadza się z nadmiarem`);
    if (r.coil?.spools.length) {
      const S = pack.spool!; let room = 0;
      for (const w of r.coil.spools) {
        const q = s.spools.find(o => o.id === w.id); if (!q || q.cable !== c.id) { err.push(`${c.id}: brak szpuli ${w.id}`); continue; }
        const under = Math.max(0, ...q.pass.map(i => cab.get(i)!.diameter)), R = S.depth * P / 2 - S.wall - c.diameter / 2, per = Math.floor((S.inner - under) / c.diameter), cols = Math.ceil(w.loops / per), one = 2 * Math.PI * R + 2 * (q.spec.n - S.depth) * P;
        if (Math.abs(under - w.under) > 0.01 || per < 1 || w.r > R - (cols - 1) * c.diameter + 0.01 || w.r < S.core) err.push(`${c.id}: zwój nie mieści się na ${w.id}`); if (w.r < woundBend(pack, c)) err.push(`${c.id}: ${w.id} zgina kabel za ciasno`);
        if ((w.loops - 1) * one * 0.75 > coolLength(pr, pack, c, q.spec)) err.push(`${c.id}: ${w.id} za bardzo się grzeje`); room += w.loops * one;
      }
      if (new Set(r.coil.spools.map(w => w.id)).size !== r.coil.spools.length) err.push(`${c.id}: dwa razy ta sama szpula`);
      if (r.coil.loops > r.coil.spools.length && (room * 1.3 < r.coil.spare - r.coil.left || r.coil.left > COIL_FROM)) err.push(`${c.id}: za dużo kabla na szpulach`);
    } else if (r.coil && r.coil.r < c.minBend) err.push(`${c.id}: zwój ciaśniejszy niż wolno zginać kabel`);
  }
  // zwoje: na blacie, z dala od kanałów, sprzętu, przeszkód i siebie nawzajem
  const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.d - 0.5 && b.y < a.y + a.d - 0.5, box = (l: readonly Cell[]): Rect => { const x = l.map(c => c[0]), y = l.map(c => c[1]), a = Math.min(...x), b = Math.min(...y); return { x: g.ox + a * P, y: g.oy + b * P, w: (Math.max(...x) - a + 1) * P, d: (Math.max(...y) - b + 1) * P }; };
  const coils = [...s.routes.flatMap(r => (r.coil?.box ? [{ id: r.id, b: r.coil.box }] : [])), ...s.spools.map(q => ({ id: q.id, b: box(q.cells) }))];
  coils.forEach(({ id, b }, i) => {
    for (const q of [...s.drops, ...s.bundles]) if (q.rect && hit(b, q.rect)) err.push(`${id}: zwój na zejściu ${q.id}`);
    if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > pr.desk.width + 0.5 || b.y + b.d > pr.desk.depth + 0.5) err.push(`${id}: zwój poza blatem`);
    for (const c of s.channels) if (c.cells.some(q => hit(b, { x: g.ox + q[0] * P, y: g.oy + q[1] * P, w: P, d: P }))) err.push(`${id}: zwój na kanale ${c.id}`);
    for (const d of s.devices) if (pr.devices.find(q => q.id === d.id)!.zone === 'under' && (d.rot % 90 ? polyHit(rectPoly(b), tilted(d), 0.5) : hit(b, d.outer))) err.push(`${id}: zwój na urządzeniu ${d.id}`);
    for (const o of [...pr.obstacles, ...pr.desk.cutouts, ...clamps(pr)]) if (hit(b, o)) err.push(`${id}: zwój na przeszkodzie ${o.id}`);
    for (const o of coils.slice(i + 1)) if (hit(b, o.b)) err.push(`${id} i ${o.id}: zwoje nachodzą na siebie`);
  });
  // miejsca wskazane przez użytkownika
  for (const d of pr.devices) {
    const q = s.devices.find(o => o.id === d.id); if (!q || d.zone !== 'under') continue;
    if (d.pinned && (Math.abs(q.rect.x - d.x) > P / 2 + 0.6 || Math.abs(q.rect.y - d.y) > P / 2 + 0.6 || q.rot !== rotOf(d))) err.push(`${d.id}: przypięte urządzenie zmieniło miejsce`);
    if (!d.pinned && !d.anyRot && q.rot !== rotOf(d)) err.push(`${d.id}: urządzenie obrócone mimo zakazu`);
    if (!d.pinned && d.area) { const [h, v] = d.area.split('-'), x = q.outer.x + q.outer.w / 2, y = q.outer.y + q.outer.d / 2, W3 = pr.desk.width / 3, D3 = pr.desk.depth / 3, col = x <= W3 ? 'left' : x >= 2 * W3 ? 'right' : 'center', row = y <= D3 ? 'front' : y >= 2 * D3 ? 'back' : 'center'; if ((col !== h || row !== v) && !said(d.id, 'area-far')) err.push(`${d.id}: poza wybranym rejonem bez ostrzeżenia`); }
  }
  const lim = fillLimit(pr), inner = pack.channel.innerWidth(W), area = (id: string) => Math.PI * cab.get(id)!.diameter ** 2 / 4;
  for (const [e, ids] of load) {
    // prosty bok szpuli ma własne zasady, sprawdzone wyżej
    const ch = e.split('|').map(q => at.get(q)).find(q => q && q.comp >= 0); if (!ch) continue; const a = ids.reduce((q, i) => q + area(i), 0);
    if (a > pack.channel.innerArea(W, ch.spec.h) * lim + 1e-6) err.push(`przepełniony ${ch.id}`);
    for (const i of ids) { if (cab.get(i)!.diameter > ch.spec.h) err.push(`${i} nie mieści się w ${ch.id}`); for (const j of ids) if (i < j && !compat(i, j)) err.push(`${i} i ${j} nie mogą iść razem (${pairRule(pr, i, j) ?? 'zasada'})`); }
  }
  for (const r of s.routes) for (let i = 1; i + 1 < r.nodes.length; i++) {
    const [a, b, c] = [r.nodes[i - 1], r.nodes[i], r.nodes[i + 1]]; if (a[0] === c[0] || a[1] === c[1]) continue;
    const ch = at.get(k(b)); if (!ch) continue; const d = cab.get(r.id)!, A = Math.max(...[[a, b], [b, c]].map(([x, y]) => (load.get([k(x), k(y)].sort().join('|')) ?? []).reduce((q, j) => q + area(j), 0)));
    if (ch.spec.kind === 'I') err.push(`${r.id} skręca w prostym kanale ${ch.id}`);
    const oc = occupied(A, ch.spec.h, d.diameter, inner), R = ch.spec.kind === 'C' ? bendInC(pack.channel.curveRadius(W, ch.spec.r!), inner, oc, d.diameter) : bendInL(inner, oc, d.diameter);
    if (R < d.minBend - 1e-6) err.push(`${r.id}: za ciasny zakręt w ${ch.id} (${R.toFixed(1)} < ${d.minBend})`);
  }
  // kable stykające się w jednym elemencie bez wspólnego odcinka: dozwolone tylko prostopadłe skrzyżowanie
  for (const c of s.channels) if (c.spec.kind === 'T') { const ids = [...new Set(s.routes.filter(r => r.nodes.some(n => k(n) === k(c.at))).map(r => r.id))]; for (const i of ids) for (const j of ids) if (i < j && !compat(i, j)) err.push(`${i} i ${j} spotykają się w ${c.id}`); }

  // lista = model
  const want = new Map<string, number>(); const inc = (q: string) => want.set(q, (want.get(q) ?? 0) + 1);
  s.bundles.forEach(b => inc(bundleKey(b))); s.spools.forEach(q => inc(spoolKey(q))); s.plates.forEach(p => inc(plateKey(p))); s.channels.forEach(c => inc(channelKey(c.spec))); s.holders.forEach(h => inc(holderKey(h))); s.drops.forEach(q => dropParts(q, pack).forEach(([key, n]) => { for (let i = 0; i < n; i++) inc(key); }));
  const have = new Map(s.bom.filter(r => r.ids.length).map(r => [r.key, r.qty]));
  if (have.size !== want.size || [...want].some(([q, n]) => have.get(q) !== n)) err.push('lista części nie zgadza się z modelem');
  const snaps = [...s.channels, ...s.holders, ...s.spools].reduce((q, c) => q + c.snaps.length, 0), screws = s.plates.reduce((q, p) => q + p.screws.length, 0);
  if ((s.bom.find(r => r.key === 'snap')?.qty ?? 0) !== snaps) err.push('zła liczba snapów'); if ((s.bom.find(r => r.key === 'screw')?.qty ?? 0) !== screws) err.push('zła liczba wkrętów');
  return [...new Set(err)];
}
