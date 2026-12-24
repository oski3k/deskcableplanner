import type { SystemPack } from '../systems/types';
import { portWorld, topBlocked, topLead, type Placement } from './devices';
import { floorZ } from './heights';
import { clamps, OBSTACLE, CUT, OFF, OK, type Grid } from './grid';
import { COIL_FROM, placeSpool, spoolRect, spoolSets, spoolSpot, type Gap, type Spot } from './spools';
import type { Cable, CableRoute, Cell, ChannelInst, Coil, Issue, P3, Plug, Project, Rect, SpoolInst } from './types';
import { mm, overlap, T } from './util';

/** Długości, w których zwykle sprzedaje się kable. Służą tylko do podpowiedzi zakupu. */
const SHOP = [500, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000];
export const shopLength = (need: number) => SHOP.find(l => l >= need) ?? Math.ceil(need / 5000) * 5000;
export { COIL_FROM };
/** 0: starcza z zapasem, 1: sięga na styk, 2: nie sięga. */
export const shortage = (c: Cable, length: number, slack: number) => (c.owned === null || c.owned >= length + 2 * slack ? 0 : c.owned >= length ? 1 : 2);

const behind = (p: Plug, gap: number) => Math.min(p.w, p.h) + 2 <= gap;
/** Droga bez kanału, gdy żaden koniec nie jest pod blatem: po blacie, za tylną krawędzią, po ścianie lub podłodze. rim: między sprzętem na blacie po samej tylnej krawędzi, w połowie jej grubości, więc na biurku nic nie leży. */
export function freePath(pr: Project, pl: Pick<Placement, 'placed'>, c: Cable, rim = false): P3[] | null {
  const ends = [c.from, c.to].map(e => { const d = pr.devices.find(q => q.id === e.device), o = d?.ports.find(q => q.id === e.port), at = d && pl.placed.get(d.id); return d && o && at ? { d, w: portWorld(d, o, at.rect, at.rot) } : null; });
  const [a, b] = ends; if (!a || !b || a.d.zone === 'under' || b.d.zone === 'under') return null;
  const t = pr.desk.thickness, D = pr.desk.depth, fz = floorZ(pr), z = (e: typeof a) => (e.d.zone === 'top' ? t : fz + (e.d.zone === 'wall' ? e.d.z : 0)) + e.w.z;
  const lead = (e: typeof a): P3[] => (e.d.zone === 'top' ? topLead(pr, e.d, e.w) : [[e.w.x, e.w.y, z(e)]]), la = lead(a), lb = lead(b), A = la[0], B = lb[0], topA = a.d.zone === 'top', topB = b.d.zone === 'top';
  if (!topA && !topB) return [A, [A[0], A[1], fz + 5], [B[0], B[1], fz + 5], B];
  if (rim && topA && topB) {
    if (!behind(c.plugA, pr.desk.wallGap) && !behind(c.plugB, pr.desk.wallGap)) return null;
    const p = la[la.length - 1], q = lb[lb.length - 1], y = D + Math.min(pr.desk.wallGap / 2, c.diameter / 2 + 3); return [...la, [p[0], y, t + 5], [p[0], y, t / 2], [q[0], y, t / 2], [q[0], y, t + 5], ...lb.reverse()];
  }
  if (rim) return null;
  if (topA && topB) { const p = la[la.length - 1], q = lb[lb.length - 1], near = Math.min(D - 5, Math.max(p[1], q[1]) + 15);
    // gdy po drodze coś stoi, kabel idzie za tym sprzętem, przy tylnej krawędzi
    const y = topBlocked(pr, pl.placed, [a.d.id, b.d.id])(p[0], near, q[0], near) ? D - 5 : near; return [...la, [p[0], y, t + 5], [q[0], y, t + 5], ...lb.reverse()]; }
  if (!behind(c.plugA, pr.desk.wallGap) && !behind(c.plugB, pr.desk.wallGap)) return null;
  const [l, v] = topA ? [la, B] : [lb, A], u = l[l.length - 1], yb = D + Math.min(pr.desk.wallGap / 2, 10), path: P3[] = [...l, [u[0], yb, t + 5], [u[0], yb, v[2]], v];
  return topA ? path : path.reverse();
}

/** Czy kabel bez kanału biegnie po tylnej krawędzi blatu, a nie po wierzchu. */
export const onRim = (pr: Project, r: Pick<CableRoute, 'direct' | 'startFree'>) => r.direct && r.startFree.some(p => p[2] === pr.desk.thickness / 2 && p[1] > pr.desk.depth);

export interface Busy { a: Uint8Array; /** czy pole ma siatkę, w którą wejdzie łącznik */ grid(i: number, j: number): boolean }
export function busyCells(g: Grid, pl: Placement, channels: { cells: Cell[] }[], allow: (k: number) => boolean = k => g.s[k] === OK): Busy {
  const a = new Uint8Array(g.nx * g.ny); for (let k = 0; k < a.length; k++) a[k] = pl.used[k] || pl.plug[k] || g.s[k] === OBSTACLE || g.s[k] === CUT || g.s[k] === OFF ? 1 : 0;
  for (const c of channels) for (const [i, j] of c.cells) a[j * g.nx + i] = 1;
  return { a, grid: (i, j) => allow(j * g.nx + i) };
}
/** Miejsca pod blatem, w których kabel jest poza kanałem i można od niego odprowadzić zapas. */
export function coilRefs(pr: Project, g: Grid, r: CableRoute, W: number): { end: 'a' | 'b'; p: [number, number] }[] {
  const mid = ([i, j]: Cell): [number, number] => [g.ox + (i + W / 2) * g.p, g.oy + (j + W / 2) * g.p], under = (p: P3) => p[2] < 0 && p[2] > -120 && p[0] >= 0 && p[1] >= 0 && p[0] <= pr.desk.width && p[1] <= pr.desk.depth;
  return r.why === 'near' ? [{ end: 'a', p: [(r.startFree[1][0] + r.startFree[2][0]) / 2, (r.startFree[1][1] + r.startFree[2][1]) / 2] }] : r.direct ? [] : [{ end: 'a', p: mid(r.exitA!) }, { end: 'b', p: mid(r.exitB!) }, ...r.startFree.filter(under).map(p => ({ end: 'a' as const, p: [p[0], p[1]] as [number, number] })), ...r.endFree.filter(under).map(p => ({ end: 'b' as const, p: [p[0], p[1]] as [number, number] }))];
}
/** Przewód 230 V zwijamy luźniej, bo ciasny zwój się grzeje. */
export const leastRadius = (c: Cable) => Math.max(c.minBend, c.kind === 'power' ? 55 : 35) + 5;

/** Ile kabla widać pod blatem: od wtyczki, przelotki albo zejścia do kanału i między sprzętem połączonym wprost. Sama wtyczka się nie liczy. */
export function openLength(pr: Project, g: Grid, r: CableRoute, W: number): number {
  if (r.direct && r.why !== 'near') return 0; const c = pr.cables.find(q => q.id === r.id)!, half = r.direct ? 0 : W * g.p / 2, D = pr.desk.depth, on = (x: number) => Math.min(pr.desk.width, Math.max(0, x));
  return [[c.from.device, r.startFree] as const, [c.to.device, [...r.endFree].reverse()] as const].reduce((sum, [id, p]) => {
    const under = pr.devices.find(d => d.id === id)?.zone === 'under'; let l = 0;
    for (let i = under ? 2 : 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if (a[1] > D && b[1] > D) continue; /* za tylną krawędzią, poza blatem: liczy się jako droga w bok */ if (Math.max(a[2], b[2]) < 0 && Math.min(a[2], b[2]) > -120) l += Math.hypot(on(a[0]) - on(b[0]), Math.min(D, a[1]) - Math.min(D, b[1])); }
    return sum + Math.max(0, l - half);
  }, 0);
}

/** Stawia obok trasy szpule na nadmiar kabli, dla których router nie znalazł miejsca na samej trasie. Dla reszty zwraca powód. */
export function planSpools(pr: Project, g: Grid, pack: SystemPack, pl: Placement, routes: CableRoute[], channels: ChannelInst[], W: number, { a: busy, grid }: Busy, /** szpule stojące już na trasach; wolny kabel do nowej szpuli musi je ominąć */ taken: Map<string, SpoolInst[]>, quick = false): { spools: { s: SpoolInst; end: 'a' | 'b' }[]; why: Map<string, Coil['why']> } {
  const allow = (k: number) => grid(k % g.nx, (k / g.nx) | 0);
  const solid = [...[...pr.obstacles, ...clamps(pr)].map(o => ({ id: `!${o.id}`, r: o as Rect })), ...pr.devices.flatMap(d => { const q = pl.placed.get(d.id); return d.zone === 'under' && q ? [{ id: d.id, r: q.rect }] : []; }), ...[...taken].flatMap(([id, l]) => l.map(q => ({ id: `#${id}`, r: spoolRect(g, q) })))];
  type Loose = Map<number, Set<string>>;
  const mark = (loose: Loose, q: number, id: string) => { loose.set(q, (loose.get(q) ?? new Set<string>()).add(id)); };
  const wire = (loose: Loose, id: string, path: P3[]) => { for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 5) + 1;
    for (let k = 0; k <= n; k++) { const [x, y, z] = a.map((v, m) => v + (b[m] - v) * k / n); if (z >= 0 || z < -120) continue; const u = Math.floor((x - g.ox) / g.p), v = Math.floor((y - g.oy) / g.p); if (u >= 0 && v >= 0 && u < g.nx && v < g.ny) mark(loose, v * g.nx + u, id); }
  } };
  const start: Loose = new Map(); for (const r of routes) { wire(start, r.id, r.startFree); wire(start, r.id, r.endFree); }
  // pole przed każdym wylotem zostaje wolne, żeby szpula nie zatkała kanału; wolno tam stanąć tylko szpuli tego samego kabla, w jednej linii
  for (const r of routes) for (const e of [r.exitA, r.exitB]) if (e) for (let u = 0; u < W; u++) for (const [i, j] of [[e[0] + W, e[1] + u], [e[0] - 1, e[1] + u], [e[0] + u, e[1] + W], [e[0] + u, e[1] - 1]]) if (i >= 0 && j >= 0 && i < g.nx && j < g.ny) mark(start, j * g.nx + i, r.id);
  const wants = routes.flatMap(r => {
    const c = pr.cables.find(q => q.id === r.id)!; if (c.owned === null || c.owned - r.needed < COIL_FROM || r.coil || taken.has(r.id) || (r.direct && r.why !== 'near')) return [];
    const spare = c.owned - r.needed, set = spoolSets(pr, pack, c, spare), fit = { why: set.why, sizes: set.sets.filter(l => l.length === 1).map(l => ({ n: l[0].n })) }, xy = (p: P3): [number, number] => [p[0], p[1]], S = r.startFree, E = r.endFree;
    const gaps: Gap[] = r.direct ? [{ end: 'a', exit: null, from: xy(S[1]), to: xy(S[2]) }] : [{ end: 'a', exit: r.exitA, from: xy(S[S.length - 2] ?? S[0]), to: xy(S[S.length - 1]) }, { end: 'b', exit: r.exitB, from: xy(E[0]), to: xy(E[1] ?? E[0]) }];
    return [{ r, c, spare, fit, gaps }];
  });
  const why = new Map<string, Coil['why']>(wants.filter(q => q.fit.why).map(q => [q.r.id, q.fit.why])), able = wants.filter(q => q.fit.sizes.length);
  const attempt = (order: typeof able) => {
    const loose: Loose = new Map([...start].map(([k, v]) => [k, new Set(v)])), used = busy.slice(), walls = [...solid], done: { q: (typeof able)[number]; s: SpoolInst; end: 'a' | 'b' }[] = []; let score = 0;
    for (const q of order) {
      let spot = null as Spot | null; for (const s of q.fit.sizes) { spot = spoolSpot({ pr, g, pack, W, channels, busy: used, solid: walls, loose, allow }, s, q.c, q.gaps); if (spot) break; } if (!spot) continue;
      const s = placeSpool(pack, spot, q.r.id); s.cells.forEach(([i, j]) => { used[j * g.nx + i] = 1; }); done.push({ q, s, end: spot.end }); score += spot.score;
      // następne szpule i ich kable omijają tę szpulę i jej kabel
      walls.push({ id: `#${q.r.id}`, r: spoolRect(g, s) }); spot.link.forEach(l => wire(loose, q.r.id, l.map(([x, y]): P3 => [x, y, -20])));
    }
    return { done, score };
  };
  // kolejność decyduje, kto komu zastawi drogę: próbujemy każdego kabla jako pierwszego i bierzemy układ z największą liczbą szpul
  let top = attempt(able); if (!quick) for (const base of [able, [...able].reverse()]) for (let i = 0; i < Math.min(8, able.length) && able.length > 1; i++) { const t = attempt([base[i], ...base.filter((_, k) => k !== i)]); if (t.done.length > top.done.length || (t.done.length === top.done.length && t.score < top.score - 1e-6)) top = t; }
  for (const q of wants) if (!q.fit.why && !top.done.some(o => o.q.r === q.r)) why.set(q.r.id, 'room');
  return { why, spools: top.done.map(({ s, end }) => { s.cells.forEach(([i, j]) => { busy[j * g.nx + i] = 1; }); return { s, end }; }) };
}

/** Szuka pod blatem miejsca na zwinięty nadmiar każdego za długiego kabla, blisko miejsca, w którym kabel wychodzi z kanału. */
export function planCoils(pr: Project, g: Grid, routes: CableRoute[], { a: busy }: Busy, W: number) {
  for (const r of routes) {
    const c = pr.cables.find(q => q.id === r.id)!; if (c.owned === null || c.owned - r.needed < COIL_FROM || r.coil) continue;
    const spare = c.owned - r.needed, refs = coilRefs(pr, g, r, W);
    const least = leastRadius(c), wide = Math.min(least * 1.6, Math.max(least, spare / (2 * Math.PI * 5)));
    const avoid = pr.avoid.filter(z => !z.cables.length || z.cables.includes(c.id)); let best = null as Coil | null, bs = Infinity;
    for (const R of wide > least + 1 ? [wide, least] : [least]) {
      const loops = Math.max(1, Math.round(spare / (2 * Math.PI * R))), n = Math.ceil((2 * R + (Math.ceil(Math.sqrt(loops)) + 1) * c.diameter + 4) / g.p);
      for (let j = 0; j + n <= g.ny; j++) for (let i = 0; i + n <= g.nx; i++) {
        const x = g.ox + (i + n / 2) * g.p, y = g.oy + (j + n / 2) * g.p; let near = refs[0], d = Infinity; for (const q of refs) { const e = Math.hypot(q.p[0] - x, q.p[1] - y); if (e < d) { d = e; near = q; } }
        if (d > n * g.p / 2 + 200) continue; const s = d + Math.max(0, pr.desk.depth * 0.45 - y) * 0.4; if (s >= bs) continue;
        let free = true; for (let v = 0; v < n && free; v++) for (let u = 0; u < n; u++) if (busy[(j + v) * g.nx + i + u]) { free = false; break; }
        const box = { x: g.ox + i * g.p, y: g.oy + j * g.p, w: n * g.p, d: n * g.p }; if (!free || avoid.some(z => overlap(z, box, 1))) continue;
        bs = s; best = { end: near.end, at: [x, y], r: R, loops, spare, box, spools: [], left: 0, why: null };
      }
      if (best) break;
    }
    r.coil = best ?? { end: 'a', at: null, r: least, loops: Math.max(1, Math.round(spare / (2 * Math.PI * least))), spare, box: null, spools: [], left: 0, why: null };
    if (best?.box) { const b = best.box, n = Math.round(b.w / g.p), i0 = Math.round((b.x - g.ox) / g.p), j0 = Math.round((b.y - g.oy) / g.p); for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) busy[(j0 + v) * g.nx + i0 + u] = 1; }
  }
}

/** Komunikaty o długości: czego brakuje, co z tym zrobić i gdzie podziać nadmiar. */
export function lengthIssues(pr: Project, routes: CableRoute[]): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c])), need = new Map(routes.map(r => [r.id, r])), zone = (id: string) => pr.devices.find(d => d.id === id)?.zone;
  for (const r of routes) {
    const c = cab.get(r.id)!, k = shortage(c, r.length, pr.rules.slack);
    if (r.why === 'short' && onRim(pr, r)) out.push({ level: 'info', code: 'outside', refs: [c.id], text: T(`„${c.name}” jest za krótki na drogę pod blatem, więc idzie po tylnej krawędzi biurka.`, `“${c.name}” is too short to go under the desk, so it runs along the rear edge.`), fix: T('Na blacie nie leży, ale przypnij go do krawędzi klipsami. Dłuższy kabel da się schować w kanale.', 'It does not lie on the desk, but clip it to the edge. A longer cable could be hidden in a channel.') });
    else if (r.why === 'short') out.push({ level: 'info', code: 'outside', refs: [c.id], text: T(`„${c.name}” jest za krótki na drogę pod blatem, więc idzie poza kanałem.`, `“${c.name}” is too short to go under the desk, so it runs outside the channels.`), fix: T('Z dłuższym kablem można go schować w kanale.', 'With a longer cable it could be hidden in a channel.') });
    if (r.why === 'nopass') out.push({ level: 'warn', code: 'outside', refs: [c.id], text: T(`„${c.name}” nie ma jak zejść pod blat, więc idzie po wierzchu.`, `“${c.name}” has no way to get under the desk, so it runs on top.`), fix: T('Dodaj przelotkę albo odsuń biurko od ściany, żeby schować ten kabel.', 'Add a grommet or move the desk away from the wall to hide this cable.') });
    if (!k) continue;
    const swap = pr.cables.find(o => { const q = need.get(o.id); return o.id !== c.id && q && o.kind === c.kind && o.diameter === c.diameter && JSON.stringify([o.plugA, o.plugB]) === JSON.stringify([c.plugA, c.plugB]) && o.owned !== null && o.owned >= r.needed && c.owned! >= q.needed; });
    const off = [zone(c.from.device), zone(c.to.device)].filter(z => z === 'floor' || z === 'wall').length === 1, reach = pr.desk.heightMax - (r.length - c.owned!), low = pr.desk.sitStand && off && k === 2 && reach >= pr.desk.heightMin;
    const buy = shopLength(r.needed), end = swap ? T(`Zamień go z kablem „${swap.name}”: wtedy oba wystarczą.`, `Swap it with “${swap.name}”: then both are long enough.`) : T(`Użyj kabla o długości co najmniej ${mm(buy)} albo przysuń urządzenia.`, `Use a cable at least ${mm(buy)} long, or move the devices closer.`);
    const pre = low ? T(`Sięgnie tylko do wysokości blatu ${mm(reach)}. `, `It only reaches up to a desk height of ${mm(reach)}. `) : T('', '');
    out.push(k === 2 ? { level: 'error', code: 'too-short', refs: [c.id], text: T(`„${c.name}” nie sięgnie: masz ${mm(c.owned!)}, a najkrótsza znaleziona droga z zapasem ma ${mm(r.needed)}.`, `“${c.name}” will not reach: you have ${mm(c.owned!)}, and the shortest route found, including slack, is ${mm(r.needed)}.`), fix: T(pre.pl + end.pl, pre.en + end.en) }
      : { level: 'warn', code: 'tight', refs: [c.id], text: T(`„${c.name}” sięgnie na styk: masz ${mm(c.owned!)}, z zapasem potrzeba ${mm(r.needed)}.`, `“${c.name}” only just reaches: you have ${mm(c.owned!)}, with slack it needs ${mm(r.needed)}.`), fix: end });
  }
  // bez długości nie wiadomo, ile kabla zostanie, więc szpuli nie zgadujemy
  const blind = pr.rules.hide ? routes.filter(r => !r.direct && cab.get(r.id)!.owned === null) : [];
  if (blind.length) out.push({ level: 'info', code: 'length-unknown', refs: blind.map(r => r.id), text: T(`Kable bez podanej długości: ${blind.length}. Układ przyjmuje dla nich długość w sam raz, więc nic nie trzeba zwijać.`, `Cables with no length given: ${blind.length}. The layout assumes just the right length, so there is nothing to coil.`), fix: T('Ile kupić, widać przy każdym kablu. Jeśli masz już kabel, wpisz jego długość w kroku Kable.', 'Each cable shows what to buy. If you already have the cable, enter its length in the Cables step.') });
  const long = routes.filter(r => r.coil), lost = long.filter(r => !r.coil!.at && !r.direct), wound = long.filter(r => r.coil!.spools.length).length, loose = long.length - wound, names = (w: NonNullable<CableRoute['coil']>['why']) => long.filter(r => r.coil!.why === w).map(r => cab.get(r.id)!.name);
  if (long.length) out.push({ level: 'info', code: 'too-long', refs: long.slice(0, 1).map(r => r.id), text: T(`Za długie kable: ${long.length}. Do zwinięcia zostaje razem ${mm(long.reduce((a, r) => a + r.coil!.spare, 0))}.`, `Cables longer than needed: ${long.length}. Total spare length to coil: ${mm(long.reduce((a, r) => a + r.coil!.spare, 0))}.`), fix: T(`${wound ? `Na szpulach: ${wound}. ` : ''}${loose ? `W luźnych zwojach z opaską rzepową: ${loose}. ` : ''}Miejsca są na rysunku.`, `${wound ? `On spools: ${wound}. ` : ''}${loose ? `In loose coils with a hook-and-loop strap: ${loose}. ` : ''}The drawing shows where they go.`) });
  const say = (w: Parameters<typeof names>[0], pl: string, en: string, fpl: string, fen: string) => { const l = names(w); if (l.length) out.push({ level: 'info', code: `spool-${w}`, refs: [long.find(r => r.coil!.why === w)!.id], text: T(`${pl}: ${l.map(n => `„${n}”`).join(', ')}.`, `${en}: ${l.map(n => `“${n}”`).join(', ')}.`), fix: T(fpl, fen) }); };
  say('stiff', 'Za sztywne na szpulę', 'Too stiff for the spool', 'Szpula zgina kabel ciaśniej, niż pozwala jego promień zgięcia. Zwiń nadmiar luźno na opasce rzepowej albo użyj krótszego kabla.', 'The spool bends the cable tighter than its bend radius allows. Coil the excess loosely with a hook-and-loop strap, or use a shorter cable.');
  say('long', 'Za duży nadmiar na szpule', 'Too much spare length for spools', 'Zostaje luźny zwój, bo nie mieści się nawet na czterech szpulach. Zmieściłby się krótszy albo cieńszy kabel.', 'It stays in a loose coil because it does not fit even on four spools. A shorter or thinner cable would fit.');
  say('hot', 'Bez szpuli ze względu na prąd', 'No spool because of the current', 'Przy pełnym obciążeniu tyle zwiniętego przewodu za bardzo ogrzałoby zamkniętą szpulę. Użyj krótszego przewodu. Jeśli pobór mocy sprzętu jest nieznany, wpisz go w kroku Sprzęt.', 'At full load this much coiled lead would warm a closed spool too much. Use a shorter lead. If the power draw of the device is unknown, enter it in the Devices step.');
  say('room', 'Brak miejsca na szpulę', 'No room for a spool', 'Obok trasy nie ma wolnych 3×3 pól. Przesuń sprzęt pod blatem albo zostaw luźny zwój.', 'There are no free 3×3 cells next to the route. Move the gear under the desk or keep the loose coil.');
  say('low', 'Szpula jest za wysoka', 'The spool is too tall', 'Szpula ma w środku więcej, niż pozwala ustawiony najwyższy kanał. Nic pod blatem nie wisi też niżej od niej. Podnieś ten limit w zasadach, jeśli pod blatem jest miejsce.', 'The spool is taller inside than your tallest-channel limit, and nothing under the desk hangs lower than it. Raise that limit in the rules if there is room under the desk.');
  const bent = long.filter(r => r.coil!.spools.length && r.coil!.r < cab.get(r.id)!.minBend); if (bent.length) out.push({ level: 'info', code: 'spool-bend', refs: [bent[0].id], text: T(`Na szpuli zagięte mocniej niż w kanale: ${bent.map(r => `„${cab.get(r.id)!.name}” do ${mm(r.coil!.r)}`).join(', ')}.`, `Bent tighter on the spool than in the channels: ${bent.map(r => `“${cab.get(r.id)!.name}” to ${mm(r.coil!.r)}`).join(', ')}.`), fix: T('Nie znamy promienia Twojego kabla, więc przyjęliśmy do 4 średnic, a dla przewodów zasilających 3 średnice od wewnątrz, jak przy ułożeniu na stałe. Sprawdź u producenta, czy Twój kabel to wytrzyma.', 'We do not know your cable’s bend radius, so we assumed 4 diameters, and for mains leads 3 diameters on the inside, as in a fixed installation. Check with the maker that your cable can take it.') });
  if (lost.length) out.push({ level: 'warn', code: 'coil-place', refs: [lost[0].id], text: T(`Pod blatem nie ma miejsca na zwój: ${lost.map(r => `„${cab.get(r.id)!.name}”`).join(', ')}.`, `There is no room under the desk for the coil of: ${lost.map(r => `“${cab.get(r.id)!.name}”`).join(', ')}.`), fix: T('Zostaw nadmiar poza biurkiem albo użyj krótszego kabla.', 'Leave the spare length outside the desk or use a shorter cable.') });
  return out;
}
