import type { SpoolSpec, SystemPack } from '../systems/types';
import type { Grid } from './grid';
import type { Laid, Want } from './router';
import type { Cable, Cell, ChannelInst, Coil, P3, Project, Rect, SpoolInst, Wound } from './types';
import { DX, DY, fits, opp, overlap, segHits } from './util';

/** Mniejszy nadmiar rozkłada się sam na luz przy wtyczkach. */
export const COIL_FROM = 300;
/** Od tej mocy przewód niskiego napięcia zostaje poza szpulą, bo nie znamy jego napięcia, więc i prądu. To nasza ostrożność, nie dane autora. */
export const SPOOL_WATTS = 200;
/** Najwięcej szpul na jednym kablu. */
const MOST = 4;
const MAINS = 230, /** gniazdko bez podanej mocy sprzętu */ SOCKET = 3680;

/** Na szpuli kabel leży nieruchomo. Gdy użytkownik nie podał promienia, przewód zasilający bierzemy z normy dla ułożenia na stałe, a inne kable najwyżej do 4 średnic. Mówimy o tym w uwagach. */
export const woundBend = (pack: SystemPack, c: Pick<Cable, 'diameter' | 'minBend' | 'bendKnown' | 'kind'>) => (c.bendKnown ? c.minBend : Math.min(c.minBend, c.kind === 'power' && pack.spool ? pack.spool.leadBend(c.diameter) : 4 * c.diameter));
/** Układ szpuli: u biegnie wzdłuż prostego kanału, v od niego w stronę bębna. */
const turn = (d: number) => (d + 1) & 3;
export const spoolCells = (pack: SystemPack, s: SpoolSpec, at: Cell, dir: number): Cell[] => { const v = turn(dir), out: Cell[] = []; for (let b = 0; b < pack.spool!.depth; b++) for (let a = 0; a < s.n; a++) out.push([at[0] + a * DX[dir] + b * DX[v], at[1] + a * DY[dir] + b * DY[v]]); return out; };
/** Róg pola początkowego, od którego liczymy u i v. */
export const spoolCorner = (g: Grid, at: Cell, dir: number): [number, number] => [g.ox + (at[0] + (dir === 1 || dir === 2 ? 1 : 0)) * g.p, g.oy + (at[1] + (dir > 1 ? 1 : 0)) * g.p];
export const spoolPoint = (g: Grid, s: { at: Cell; dir: number }, u: number, v: number): [number, number] => { const [x, y] = spoolCorner(g, s.at, s.dir), w = turn(s.dir); return [x + u * DX[s.dir] + v * DX[w], y + u * DY[s.dir] + v * DY[w]]; };
export const spoolRect = (g: Grid, s: { cells: Cell[] }): Rect => { const x = s.cells.map(c => c[0]), y = s.cells.map(c => c[1]), a = Math.min(...x), b = Math.min(...y); return { x: g.ox + a * g.p, y: g.oy + b * g.p, w: (Math.max(...x) - a + 1) * g.p, d: (Math.max(...y) - b + 1) * g.p }; };

/** Jak kabel układa się na szpuli, gdy na dnie prostego boku leżą cudze kable o wysokości `under`: promień pierwszej warstwy, ile pętli jedna na drugiej, ile kolumn do środka i ile pętli da się realnie nawinąć ręką. */
export function winding(pack: SystemPack, s: SpoolSpec, c: Pick<Cable, 'diameter' | 'minBend' | 'bendKnown' | 'kind'>, under = 0) {
  const S = pack.spool!, inner = S.inner - under, r = S.depth * pack.pitch / 2 - S.wall - c.diameter / 2, layers = Math.floor(inner / c.diameter), least = Math.max(woundBend(pack, c), S.core + c.diameter / 2);
  const cols = r < least || !layers ? 0 : Math.floor((r - least) / c.diameter) + 1, loop = (k: number) => 2 * Math.PI * (r - Math.floor(k / Math.max(1, layers)) * c.diameter) + 2 * (s.n - S.depth) * pack.pitch;
  const most = cols ? Math.min(cols * layers, Math.floor(((r - least) / c.diameter + 1) * inner / c.diameter * S.fill)) : 0; let capacity = 0; for (let k = 0; k < most; k++) capacity += loop(k);
  return { r, layers, cols, loop, most, capacity };
}
const loopsFor = (w: ReturnType<typeof winding>, spare: number) => { let n = 0, l = 0; while (n < w.most && l + w.loop(n) / 2 < spare) l += w.loop(n++); return Math.max(1, n); };

/** Moc płynąca do urządzenia, razem z tym, co zasila ono dalej. */
const watts = (pr: Project, id: string, seen = new Set<string>()): number => {
  if (seen.has(id)) return 0; seen.add(id); const d = pr.devices.find(q => q.id === id); if (!d) return 0; const out = (e: Cable['from']) => e.device === id && d.ports.find(o => o.id === e.port)?.dir === 'out';
  return Math.max(d.watts, pr.cables.reduce((a, c) => a + (c.kind !== 'power' ? 0 : out(c.from) ? watts(pr, c.to.device, seen) : out(c.to) ? watts(pr, c.from.device, seen) : 0), 0));
};
const portOf = (pr: Project, e: Cable['from']) => pr.devices.find(d => d.id === e.device)?.ports.find(o => o.id === e.port);
/** Ile metrów, liczonych w milimetrach, wolno zwinąć na jednej szpuli, żeby się za bardzo nie ogrzała. Bez ograniczenia dla danych i słabych przewodów. */
export function coolLength(pr: Project, pack: SystemPack, c: Cable, s: SpoolSpec): number {
  if (c.kind !== 'power') return Infinity;
  const into = [c.from, c.to].find(e => portOf(pr, e)?.dir === 'in') ?? c.to, src = pr.devices.find(d => d.id === (into === c.to ? c.from : c.to).device), to = pr.devices.find(d => d.id === into.device), load = to ? watts(pr, to.id) : 0;
  if (!src || !(src.strip || src.zone === 'wall' || src.template === 'ups')) return load && load <= SPOOL_WATTS ? Infinity : 0;
  // listwę liczymy z jej limitu, a sprzęt bez podanej mocy tak, jakby brał wszystko, co da mu listwa lub gniazdko
  const full = to?.strip ? to.stripMax || SOCKET : load || src.stripMax || SOCKET; return pack.spool!.heat(s) / ((full / MAINS) ** 2 * pack.spool!.ohm(c.diameter)) * 1000;
}
/** Zwinięty przewód, który przy pełnym obciążeniu wyraźnie się grzeje. */
export const warm = (pr: Project, pack: SystemPack, c: Cable) => !!pack.spool && Math.min(...pack.spool.sizes.map(s => coolLength(pr, pack, c, s))) < 2000;
/** Szpula jest wyższa niż zwykły kanał. Mieści się, gdy pozwala na to limit albo gdy pod blatem i tak wisi coś wyższego. */
export const spoolLow = (pr: Project, pack: SystemPack) => pack.spool!.inner <= pr.rules.maxHeight || pr.devices.some(d => d.zone === 'under' && d.h >= pack.spool!.height);
/** Ile nadmiaru mieści jedna szpula. */
const holds = (pr: Project, pack: SystemPack, c: Cable, s: SpoolSpec, under = 0) => Math.min(winding(pack, s, c, under).capacity, coolLength(pr, pack, c, s));
/** Ile nadmiaru zostanie poza szpulami tego zestawu. */
export const unwound = (pr: Project, pack: SystemPack, c: Cable, l: Want[], spare: number) => spare - l.reduce((a, q) => a + holds(pr, pack, c, pack.spool!.sizes.find(s => s.n === q.n)!), 0);
/** Rozdziela nadmiar na kolejne szpule. */
const share = (caps: number[], spare: number) => { let rest = spare; return caps.map(h => { const v = Math.min(h, rest); rest -= v; return v; }); };
/** Zestawy szpul na ten nadmiar, od najmniejszego (jedna szpula albo kilka na jednym kablu), albo powód, dla którego żaden się nie nadaje. */
export function spoolSets(pr: Project, pack: SystemPack, c: Cable, spare: number): { sets: Want[][]; why: Coil['why'] } {
  const S = pack.spool, no = (why: Coil['why']) => ({ sets: [], why }); if (!S || !spoolLow(pr, pack)) return no('low');
  const all = S.sizes.filter(s => { const q = S.prints(s); return fits(q.base, pr.printer) && fits(q.lid, pr.printer); }).map(s => ({ s, cap: winding(pack, s, c).capacity, hold: holds(pr, pack, c, s) })); if (all.every(q => !q.cap)) return no('stiff');
  const able = all.filter(q => q.hold >= COIL_FROM / 2), sets: (typeof all)[] = able.map(q => [q]);
  for (let i = 0; i < sets.length; i++) if (sets[i].length < MOST) for (const q of able) if (q.s.n <= sets[i][sets[i].length - 1].s.n) sets.push([...sets[i], q]);
  const room = (l: typeof all) => l.reduce((a, q) => a + q.hold, 0), size = (l: typeof all) => l.reduce((a, q) => a + q.s.n + 1.5, 0);
  // gdy brakuje niewiele, reszta zostaje jako zwykły luz przy wtyczkach
  const good = [...sets.filter(l => room(l) >= spare).sort((a, b) => size(a) - size(b)).slice(0, 2), ...sets.filter(l => room(l) < spare && spare - room(l) < COIL_FROM).sort((a, b) => size(a) - size(b)).slice(0, 1)];
  if (!good.length) return no(all.some(q => q.hold < q.cap) ? 'hot' : 'long');
  return { why: null, sets: good.map(l => { const part = share(l.map(q => q.hold), spare); return l.map((q, i) => { let under = 0; while (under < S.inner && holds(pr, pack, c, q.s, under + 0.5) >= part[i] - 1) under += 0.5; return { n: q.s.n, room: under }; }); }) };
}

/** Luźny odcinek od a do b, który nie przechodzi przez żadną z brył: prosto albo za jednym rogiem. null: nie da się. */
export function around(walls: Rect[], a: [number, number], b: [number, number], gap: number): [number, number][] | null {
  const hit = (p: [number, number], q: [number, number]) => walls.filter(r => segHits(p[0], p[1], q[0], q[1], r)), l = hit(a, b); if (!l.length) return [a, b]; let best: [number, number][] | null = null, bl = Infinity;
  for (const r of l) for (const x of [r.x - gap, r.x + r.w + gap]) for (const y of [r.y - gap, r.y + r.d + gap]) { const c: [number, number] = [x, y], k = Math.hypot(a[0] - x, a[1] - y) + Math.hypot(b[0] - x, b[1] - y); if (k < bl - 1e-9 && !hit(a, c).length && !hit(c, b).length) { bl = k; best = [a, c, b]; } }
  return best;
}
export interface Spot { spec: SpoolSpec; at: Cell; dir: number; end: 'a' | 'b'; /** wolne odcinki kabla między trasą a szpulą */ link: [number, number][][]; score: number }
interface Room { pr: Project; g: Grid; pack: SystemPack; W: number; channels: ChannelInst[]; /** pola niedostępne */ busy: Uint8Array; /** przeszkody i sprzęt, przez które wolny kabel nie może przejść */ solid: { id: string; r: Rect }[]; /** pola pod wolnymi odcinkami kabli */ loose: Map<number, Set<string>>; allow: (k: number) => boolean }
/** Wolny odcinek, w który można wpiąć szpulę: koniec kabla, pole wylotu i sąsiednie punkty trasy. */
export interface Gap { end: 'a' | 'b'; exit: Cell | null; from: [number, number]; to: [number, number] }

/** Miejsce dla szpuli, której nie udało się wstawić w trasę: na wylocie kanału, a gdy się nie da, tuż obok wolnego odcinka. */
export function spoolSpot(R: Room, spec: SpoolSpec, c: Cable, gaps: Gap[]): Spot | null {
  const { g, pack, W, busy, loose, allow } = R, key = ([i, j]: Cell) => j * g.nx + i, inside = ([i, j]: Cell) => i >= 0 && j >= 0 && i < g.nx && j < g.ny;
  const zones = R.pr.avoid.filter(z => !z.cables.length || z.cables.includes(c.id)), clear = (q: Cell, own: boolean) => { if (!inside(q)) return false; const k = key(q), l = loose.get(k); return !busy[k] && allow(k) && (!l || (own && l.size === 1 && l.has(c.id))) && !zones.some(z => overlap(z, { x: g.ox + q[0] * g.p, y: g.oy + q[1] * g.p, w: g.p, d: g.p }, 1)); };
  let best = null as Spot | null; const take = (s: Spot) => { if (!best || s.score < best.score - 1e-9) best = s; }, d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const pass = (l: [number, number][]) => !R.solid.some(o => o.id !== c.from.device && o.id !== c.to.device && l.some((b, i) => i && i !== 2 && segHits(l[i - 1][0], l[i - 1][1], b[0], b[1], o.r)));
  /** Kabel wychodzi ze szpuli prosto, a skręca dopiero dalej: dopłata za ostry skręt tuż przy niej i za brak miejsca na łuk. */
  const kink = (p: [number, number], o: number, to: [number, number]) => { const l = d(p, to); return l < 1 ? 0 : 160 * Math.max(0, Math.acos(Math.min(1, Math.max(-1, ((to[0] - p[0]) * DX[o] + (to[1] - p[1]) * DY[o]) / l))) - Math.PI / 4) + 2 * Math.max(0, 2 * c.minBend - l); };
  const front = (at: Cell) => Math.max(0, R.pr.desk.depth * 0.45 - (g.oy + at[1] * g.p)) * 0.4;
  if (W === 1) {
    for (const q of gaps) if (q.exit) {
      const ch = R.channels.find(o => o.cells.some(x => key(x) === key(q.exit!))); if (!ch || ch.spec.kind !== 'I') continue; const f = ch.dirs[0];
      for (const o of [f, opp(f)]) {
        const tip = o === f ? ch.cells[ch.cells.length - 1] : ch.cells[0]; if (key(tip) !== key(q.exit)) continue;
        for (const back of [false, true]) {
          const k = back ? spec.n : 1, at: Cell = [tip[0] + DX[o] * k, tip[1] + DY[o] * k], dir = back ? opp(o) : o, cs = spoolCells(pack, spec, at, dir); if (!cs.every((x, i) => clear(x, i < spec.n))) continue;
          const m: [number, number] = [g.ox + (tip[0] + 0.5) * g.p, g.oy + (tip[1] + 0.5) * g.p], out: [number, number] = [m[0] + DX[o] * (spec.n + 0.5) * g.p, m[1] + DY[o] * (spec.n + 0.5) * g.p], other = q.end === 'a' ? q.from : q.to, more = d(m, out) + d(out, other) - d(m, other);
          if (more <= 250 && pass([other, out, out, out])) take({ spec, at, dir, end: q.end, link: [[out, other]], score: 60 + more + front(at) });
        }
      }
    }
    if (best) return best;
  }
  for (const q of gaps) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (clear([i, j], false)) for (let dir = 0; dir < 4; dir++) {
    const s = { at: [i, j] as Cell, dir }, A = spoolPoint(g, s, 0, g.p / 2), B = spoolPoint(g, s, spec.n * g.p, g.p / 2), straight = d(q.from, A) + d(B, q.to) <= d(q.from, B) + d(A, q.to), more = Math.min(d(q.from, A) + d(B, q.to), d(q.from, B) + d(A, q.to)) + spec.n * g.p - d(q.from, q.to), score = 140 + more + front(s.at) + kink(straight ? A : B, straight ? opp(dir) : dir, q.from) + kink(straight ? B : A, straight ? dir : opp(dir), q.to);
    if (more > 500 || (best && score >= best.score - 1e-9) || !spoolCells(pack, spec, s.at, dir).every(x => clear(x, false))) continue;
    const [E, F] = straight ? [A, B] : [B, A]; /* własny sprzęt kabel omija tak samo jak cudzy, poza odcinkiem od wtyczki, która wisi pod nim */ const near = q.exit ? (q.end === 'a' ? [c.from.device, ''] : ['', c.to.device]) : [c.from.device, c.to.device]; const link = ([[q.from, E], [F, q.to]] as const).map(([a, b], n) => around(R.solid.filter(o => o.id !== near[n]).map(o => o.r), a, b, 8 + c.diameter)); if (!link[0] || !link[1]) continue;
    const far = link.reduce((k, l) => k + (l!.length > 2 ? 60 + d(l![0], l![1]) + d(l![1], l![2]) - d(l![0], l![2]) : 0), 0); if (more + far <= 500) take({ spec, ...s, end: q.end, link: link as [number, number][][], score: score + far });
  }
  return best;
}

const inst = (pack: SystemPack, spec: SpoolSpec, at: Cell, dir: number, cable: string, inline: boolean): SpoolInst => {
  const v = turn(dir); return { id: '', cable, pass: [], spec, at, dir, loose: 0, cells: spoolCells(pack, spec, at, dir), snaps: pack.spool!.snaps(spec).map(([a, b]): Cell => [at[0] + a * DX[dir] + b * DX[v], at[1] + a * DY[dir] + b * DY[v]]), inline, mass: pack.spool!.mass(spec) };
};
export const placeSpool = (pack: SystemPack, s: Spot, cable: string): SpoolInst => ({ ...inst(pack, s.spec, s.at, s.dir, cable, false), loose: s.link.reduce((a, l) => a + l.reduce((k, p, i) => (i ? k + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0), 0) });
/** Szpula, przez którą prowadzi trasa. Bęben leży zawsze po lewej stronie kierunku, więc przy bębnie z prawej liczymy ją od drugiego końca. */
export function laidSpool(pack: SystemPack, g: Grid, p: Laid, cable: string): SpoolInst {
  const cell = (n: number): Cell => [n % g.nx, (n / g.nx) | 0], left = p.s === turn(p.o); return inst(pack, { n: p.run.length }, cell(p.run[left ? 0 : p.run.length - 1]), left ? p.o : opp(p.o), cable, true);
}
/** Nawija nadmiar na szpule stojące na jednym kablu, w kolejności od jego początku. */
export function windCoil(pr: Project, pack: SystemPack, g: Grid, l: SpoolInst[], c: Cable, spare: number, end: 'a' | 'b' = 'a'): Coil {
  const under = l.map(q => Math.max(0, ...q.pass.map(i => pr.cables.find(o => o.id === i)!.diameter))), part = share(l.map((q, i) => holds(pr, pack, c, q.spec, under[i])), spare), b = spoolRect(g, l[0]);
  const spools = l.map((q, i): Wound => { const w = winding(pack, q.spec, c, under[i]), loops = loopsFor(w, part[i]); return { id: q.id, loops, under: under[i], r: w.r - (Math.ceil(loops / w.layers) - 1) * c.diameter }; });
  return { end, at: [b.x + b.w / 2, b.y + b.d / 2], r: Math.min(...spools.map(q => q.r)), loops: spools.reduce((a, q) => a + q.loops, 0), spare, box: null, spools, left: Math.max(0, spare - part.reduce((a, q) => a + q, 0)), why: null };
}

/** Przebieg kabla przez szpulę: wejście prostym kanałem, pętle wokół rdzenia i wyjście drugim końcem. `z` to wysokość osi kabla przy dnie. */
export function spoolPath(pack: SystemPack, g: Grid, s: SpoolInst, { loops, under }: Wound, c: Cable, from: P3, to: P3, z: number): P3[] {
  const P = pack.pitch, L = s.spec.n * P, S = pack.spool!, w = winding(pack, s.spec, c, under), h = (s.spec.n - S.depth) * P / 2, mid = S.depth * P / 2, e = [0, L].map(u => spoolPoint(g, s, u, P / 2));
  const back = Math.hypot(from[0] - e[1][0], from[1] - e[1][1]) + Math.hypot(to[0] - e[0][0], to[1] - e[0][1]) < Math.hypot(from[0] - e[0][0], from[1] - e[0][1]) + Math.hypot(to[0] - e[1][0], to[1] - e[1][1]);
  const at = (u: number, v: number, q: number): P3 => [...spoolPoint(g, s, back ? L - u : u, v), q] as P3, out: P3[] = [at(0, P / 2, z), at(P * 0.4, P / 2, z)];
  const pos = (r: number, q: number): [number, number] => { const a = Math.PI * r, x = q * (4 * h + 2 * a); return x < h ? [L / 2 + x, mid - r] : x < h + a ? [L / 2 + h + r * Math.sin((x - h) / r), mid - r * Math.cos((x - h) / r)] : x < 3 * h + a ? [L / 2 + h - (x - h - a), mid + r] : x < 3 * h + 2 * a ? [L / 2 - h - r * Math.sin((x - 3 * h - a) / r), mid + r * Math.cos((x - 3 * h - a) / r)] : [L / 2 - h + (x - 3 * h - 2 * a), mid - r]; };
  z -= under; const spot = (k: number) => ({ r: w.r - Math.floor(k / w.layers) * c.diameter, z: z - (Math.floor(k / w.layers) % 2 ? w.layers - 1 - k % w.layers : k % w.layers) * c.diameter }), N = 28;
  for (let k = 0; k < loops; k++) { const a = spot(k), b = spot(Math.min(loops - 1, k + 1)); for (let i = k ? 1 : 0; i <= N; i++) { const q = i / N, m = Math.max(0, (q - 0.75) / 0.25); out.push(at(...pos(a.r + (b.r - a.r) * m, q % 1), a.z + (b.z - a.z) * m)); } }
  out.push(at(L - P * 0.4, P / 2, z), at(L, P / 2, z)); return out;
}
