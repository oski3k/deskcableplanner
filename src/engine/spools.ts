import type { SpoolSpec, SystemPack } from '../systems/types';
import type { Grid } from './grid';
import { spaced } from './channels';
import type { Cable, Cell, ChannelInst, Coil, P3, Project, Rect, SpoolInst } from './types';
import { DX, DY, opp, overlap, segHits } from './util';

/** Mniejszy nadmiar rozkłada się sam na luz przy wtyczkach. */
export const COIL_FROM = 300;
/** Zwinięty przewód 230 V się grzeje, więc do zamkniętej szpuli trafia tylko taki, który zasila niewiele. To nasza ostrożność, nie dane autora. */
export const SPOOL_WATTS = 200;

/** Na szpuli kabel leży nieruchomo. Gdy użytkownik nie podał promienia, przyjmujemy najwyżej 4 średnice (dolna granica zwykłych zaleceń 4–5 średnic) i mówimy o tym w uwagach. */
export const woundBend = (c: Pick<Cable, 'diameter' | 'minBend' | 'bendKnown'>) => (c.bendKnown ? c.minBend : Math.min(c.minBend, 4 * c.diameter));
/** Układ szpuli: u biegnie wzdłuż prostego kanału, v od niego w stronę bębna. */
const turn = (d: number) => (d + 1) & 3;
export const spoolCells = (pack: SystemPack, s: SpoolSpec, at: Cell, dir: number): Cell[] => { const v = turn(dir), out: Cell[] = []; for (let b = 0; b < pack.spool!.depth; b++) for (let a = 0; a < s.n; a++) out.push([at[0] + a * DX[dir] + b * DX[v], at[1] + a * DY[dir] + b * DY[v]]); return out; };
/** Róg pola początkowego, od którego liczymy u i v. */
export const spoolCorner = (g: Grid, at: Cell, dir: number): [number, number] => [g.ox + (at[0] + (dir === 1 || dir === 2 ? 1 : 0)) * g.p, g.oy + (at[1] + (dir > 1 ? 1 : 0)) * g.p];
export const spoolPoint = (g: Grid, s: { at: Cell; dir: number }, u: number, v: number): [number, number] => { const [x, y] = spoolCorner(g, s.at, s.dir), w = turn(s.dir); return [x + u * DX[s.dir] + v * DX[w], y + u * DY[s.dir] + v * DY[w]]; };
export const spoolRect = (g: Grid, s: { cells: Cell[] }): Rect => { const x = s.cells.map(c => c[0]), y = s.cells.map(c => c[1]), a = Math.min(...x), b = Math.min(...y); return { x: g.ox + a * g.p, y: g.oy + b * g.p, w: (Math.max(...x) - a + 1) * g.p, d: (Math.max(...y) - b + 1) * g.p }; };

/** Jak kabel układa się na szpuli: promień pierwszej warstwy, ile pętli jedna na drugiej, ile kolumn do środka i ile pętli da się realnie nawinąć ręką. */
export function winding(pack: SystemPack, s: SpoolSpec, c: Pick<Cable, 'diameter' | 'minBend' | 'bendKnown'>) {
  const S = pack.spool!, r = S.depth * pack.pitch / 2 - S.wall - c.diameter / 2, layers = Math.floor(S.inner / c.diameter), least = Math.max(woundBend(c), S.core + c.diameter / 2);
  const cols = r < least ? 0 : Math.floor((r - least) / c.diameter) + 1, loop = (k: number) => 2 * Math.PI * (r - Math.floor(k / Math.max(1, layers)) * c.diameter) + 2 * (s.n - S.depth) * pack.pitch;
  const most = cols ? Math.min(cols * layers, Math.floor(((r - least) / c.diameter + 1) * S.inner / c.diameter * S.fill)) : 0; let capacity = 0; for (let k = 0; k < most; k++) capacity += loop(k);
  return { r, layers, cols, loop, most, capacity };
}
const loopsFor = (w: ReturnType<typeof winding>, spare: number) => { let n = 0, l = 0; while (n < w.most && l + w.loop(n) / 2 < spare) l += w.loop(n++); return Math.max(1, n); };

/** Moc płynąca do urządzenia, razem z tym, co zasila ono dalej. */
const watts = (pr: Project, id: string, seen = new Set<string>()): number => {
  if (seen.has(id)) return 0; seen.add(id); const d = pr.devices.find(q => q.id === id); if (!d) return 0; const out = (e: Cable['from']) => e.device === id && d.ports.find(o => o.id === e.port)?.dir === 'out';
  return Math.max(d.watts, pr.cables.reduce((a, c) => a + (c.kind !== 'power' ? 0 : out(c.from) ? watts(pr, c.to.device, seen) : out(c.to) ? watts(pr, c.from.device, seen) : 0), 0));
};
/** Przewód 230 V, który w zwoju może się grzać: zasila listwę, mocny sprzęt albo sprzęt o nieznanej mocy. */
export function runsHot(pr: Project, c: Cable): boolean {
  if (c.kind !== 'power') return false;
  const e = [c.from, c.to].find(q => pr.devices.find(d => d.id === q.device)?.ports.find(o => o.id === q.port)?.dir === 'in') ?? c.to, to = pr.devices.find(d => d.id === e.device), load = to ? watts(pr, to.id) : 0;
  return !to || !!to.strip || !load || load > SPOOL_WATTS;
}
/** Szpule pasujące do tego kabla, od najlepszej, albo powód, dla którego żadna się nie nadaje. */
export function spoolsFor(pr: Project, pack: SystemPack, c: Cable, spare: number): { sizes: SpoolSpec[]; why: Coil['why'] } {
  const S = pack.spool, no = (why: Coil['why']) => ({ sizes: [], why }); if (!S || S.inner > pr.rules.maxHeight) return no('low');
  if (runsHot(pr, c)) return no('hot');
  const w = S.sizes.map(s => ({ s, w: winding(pack, s, c) })); if (w.every(q => !q.w.most)) return no('stiff');
  // gdy brakuje niewiele, reszta zostaje jako zwykły luz przy wtyczkach
  const sizes = [...w.filter(q => q.w.capacity >= spare), ...w.filter(q => q.w.capacity < spare && spare - q.w.capacity < COIL_FROM).reverse()].map(q => q.s); return sizes.length ? { sizes, why: null } : no('long');
}

export interface Spot { spec: SpoolSpec; at: Cell; dir: number; end: 'a' | 'b'; inline: { c: ChannelInst; t: number } | null; /** wolne odcinki kabla między trasą a szpulą */ link: [number, number][][]; score: number }
interface Room { pr: Project; g: Grid; pack: SystemPack; W: number; channels: ChannelInst[]; /** pola niedostępne */ busy: Uint8Array; /** przeszkody i sprzęt, przez które wolny kabel nie może przejść */ solid: { id: string; r: Rect }[]; /** pola pod wolnymi odcinkami kabli */ loose: Map<number, Set<string>>; allow: (k: number) => boolean }
/** Wolny odcinek, w który można wpiąć szpulę: koniec kabla, pole wylotu i sąsiednie punkty trasy. */
export interface Gap { end: 'a' | 'b'; exit: Cell | null; from: [number, number]; to: [number, number] }

/** Najlepsze miejsce: w linii kanału, na jego wylocie, a gdy się nie da, tuż obok wolnego odcinka. */
export function spoolSpot(R: Room, spec: SpoolSpec, c: Cable, nodes: Cell[], gaps: Gap[]): Spot | null {
  const { g, pack, W, busy, loose, allow } = R, S = pack.spool!, key = ([i, j]: Cell) => j * g.nx + i, inside = ([i, j]: Cell) => i >= 0 && j >= 0 && i < g.nx && j < g.ny;
  const zones = R.pr.avoid.filter(z => !z.cables.length || z.cables.includes(c.id)), clear = (q: Cell, own: boolean) => { if (!inside(q)) return false; const k = key(q), l = loose.get(k); return !busy[k] && allow(k) && (!l || (own && l.size === 1 && l.has(c.id))) && !zones.some(z => overlap(z, { x: g.ox + q[0] * g.p, y: g.oy + q[1] * g.p, w: g.p, d: g.p }, 1)); };
  let best = null as Spot | null; const take = (s: Spot) => { if (!best || s.score < best.score - 1e-9) best = s; }, d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const pass = (l: [number, number][]) => !R.solid.some(o => o.id !== c.from.device && o.id !== c.to.device && l.some((b, i) => i && i !== 2 && segHits(l[i - 1][0], l[i - 1][1], b[0], b[1], o.r)));
  const front = (at: Cell) => Math.max(0, R.pr.desk.depth * 0.45 - (g.oy + at[1] * g.p)) * 0.4;
  if (W === 1) {
    const on = new Set(nodes.map(key));
    for (const ch of R.channels) {
      if (ch.spec.kind !== 'I' || ch.spec.h !== S.channel || ch.cables.length !== 1 || ch.cables[0] !== c.id) continue; const n = ch.spec.len!, f = ch.dirs[0];
      for (let t = 0; t + spec.n <= n; t++) {
        if (ch.spec.cuts?.some(q => q >= t && q < t + spec.n) || !ch.cells.slice(t, t + spec.n).every(q => on.has(key(q)))) continue; const rest = [t, n - t - spec.n].reduce((a, l) => a + (l === 1 ? 25 : l === 2 ? 6 : 0), 0);
        for (const back of [false, true]) { const at = ch.cells[back ? t + spec.n - 1 : t], dir = back ? opp(f) : f; if (spoolCells(pack, spec, at, dir).slice(spec.n).every(q => clear(q, false))) take({ spec, at, dir, end: 'a', inline: { c: ch, t }, link: [], score: rest + front(at) * 0.1 }); }
      }
    }
    if (best) return best;
    for (const q of gaps) if (q.exit) {
      const ch = R.channels.find(o => o.cells.some(x => key(x) === key(q.exit!))); if (!ch || ch.spec.h !== S.channel || ch.spec.kind !== 'I') continue; const f = ch.dirs[0];
      for (const o of [f, opp(f)]) {
        const tip = o === f ? ch.cells[ch.cells.length - 1] : ch.cells[0]; if (key(tip) !== key(q.exit)) continue;
        for (const back of [false, true]) {
          const k = back ? spec.n : 1, at: Cell = [tip[0] + DX[o] * k, tip[1] + DY[o] * k], dir = back ? opp(o) : o, cs = spoolCells(pack, spec, at, dir); if (!cs.every((x, i) => clear(x, i < spec.n))) continue;
          const m: [number, number] = [g.ox + (tip[0] + 0.5) * g.p, g.oy + (tip[1] + 0.5) * g.p], out: [number, number] = [m[0] + DX[o] * (spec.n + 0.5) * g.p, m[1] + DY[o] * (spec.n + 0.5) * g.p], other = q.end === 'a' ? q.from : q.to, more = d(m, out) + d(out, other) - d(m, other);
          if (more <= 250 && pass([other, out, out, out])) take({ spec, at, dir, end: q.end, inline: null, link: [[out, other]], score: 60 + more + front(at) });
        }
      }
    }
    if (best) return best;
  }
  for (const q of gaps) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (clear([i, j], false)) for (let dir = 0; dir < 4; dir++) {
    const s = { at: [i, j] as Cell, dir }, A = spoolPoint(g, s, 0, g.p / 2), B = spoolPoint(g, s, spec.n * g.p, g.p / 2), more = Math.min(d(q.from, A) + d(B, q.to), d(q.from, B) + d(A, q.to)) + spec.n * g.p - d(q.from, q.to), score = 140 + more + front(s.at);
    if (more > 500 || (best && score >= best.score - 1e-9) || !spoolCells(pack, spec, s.at, dir).every(x => clear(x, false))) continue;
    const [E, F] = d(q.from, A) + d(B, q.to) <= d(q.from, B) + d(A, q.to) ? [A, B] : [B, A]; if (pass([q.from, E, F, q.to])) take({ spec, ...s, end: q.end, inline: null, link: [[q.from, E], [F, q.to]], score });
  }
  return best;
}

/** Stawia szpulę w wybranym miejscu. W linii kanału zastępuje kawałek prostej, a resztę zostawia jako krótsze proste. */
export function placeSpool(pack: SystemPack, channels: ChannelInst[], s: Spot, cable: string): SpoolInst {
  const cells = spoolCells(pack, s.spec, s.at, s.dir), holes = pack.spool!.snaps(s.spec), v = turn(s.dir);
  if (s.inline) {
    const { c, t } = s.inline, cut = (a: number, b: number): ChannelInst[] => { if (b <= a) return []; const own = c.cells.slice(a, b), cuts = c.spec.cuts?.filter(q => q >= a && q < b).map(q => q - a), spec = { kind: 'I' as const, w: c.spec.w, h: c.spec.h, len: b - a, ...(cuts?.length ? { cuts } : {}) }; return [{ ...c, spec, cells: own, at: own[0], snaps: spaced(pack, b - a).map(k => own[k]), mass: pack.channel.mass(spec) }]; };
    channels.splice(channels.indexOf(c), 1, ...cut(0, t), ...cut(t + s.spec.n, c.spec.len!));
  }
  return { id: '', cable, spec: s.spec, at: s.at, dir: s.dir, cells, snaps: holes.map(([a, b]): Cell => [s.at[0] + a * DX[s.dir] + b * DX[v], s.at[1] + a * DY[s.dir] + b * DY[v]]), inline: !!s.inline, mass: pack.spool!.mass(s.spec) };
}
export function spoolCoil(pack: SystemPack, g: Grid, s: Spot, sp: SpoolInst, c: Cable, spare: number): Coil {
  const w = winding(pack, s.spec, c), box = spoolRect(g, sp); return { end: s.end, at: [box.x + box.w / 2, box.y + box.d / 2], r: w.r - (Math.ceil(loopsFor(w, spare) / w.layers) - 1) * c.diameter, loops: loopsFor(w, spare), spare, box, spool: null, left: Math.max(0, spare - w.capacity), why: null };
}

/** Przebieg kabla przez szpulę: wejście prostym kanałem, pętle wokół rdzenia i wyjście drugim końcem. `z` to wysokość osi kabla przy dnie. */
export function spoolPath(pack: SystemPack, g: Grid, s: SpoolInst, loops: number, c: Cable, from: P3, to: P3, z: number): P3[] {
  const P = pack.pitch, L = s.spec.n * P, S = pack.spool!, w = winding(pack, s.spec, c), h = (s.spec.n - S.depth) * P / 2, mid = S.depth * P / 2, e = [0, L].map(u => spoolPoint(g, s, u, P / 2));
  const back = Math.hypot(from[0] - e[1][0], from[1] - e[1][1]) + Math.hypot(to[0] - e[0][0], to[1] - e[0][1]) < Math.hypot(from[0] - e[0][0], from[1] - e[0][1]) + Math.hypot(to[0] - e[1][0], to[1] - e[1][1]);
  const at = (u: number, v: number, q: number): P3 => [...spoolPoint(g, s, back ? L - u : u, v), q] as P3, out: P3[] = [at(0, P / 2, z), at(P * 0.4, P / 2, z)];
  const pos = (r: number, q: number): [number, number] => { const a = Math.PI * r, x = q * (4 * h + 2 * a); return x < h ? [L / 2 + x, mid - r] : x < h + a ? [L / 2 + h + r * Math.sin((x - h) / r), mid - r * Math.cos((x - h) / r)] : x < 3 * h + a ? [L / 2 + h - (x - h - a), mid + r] : x < 3 * h + 2 * a ? [L / 2 - h - r * Math.sin((x - 3 * h - a) / r), mid + r * Math.cos((x - 3 * h - a) / r)] : [L / 2 - h + (x - 3 * h - 2 * a), mid - r]; };
  const spot = (k: number) => ({ r: w.r - Math.floor(k / w.layers) * c.diameter, z: z - (Math.floor(k / w.layers) % 2 ? w.layers - 1 - k % w.layers : k % w.layers) * c.diameter }), N = 28;
  for (let k = 0; k < loops; k++) { const a = spot(k), b = spot(Math.min(loops - 1, k + 1)); for (let i = k ? 1 : 0; i <= N; i++) { const q = i / N, m = Math.max(0, (q - 0.75) / 0.25); out.push(at(...pos(a.r + (b.r - a.r) * m, q % 1), a.z + (b.z - a.z) * m)); } }
  out.push(at(L - P * 0.4, P / 2, z), at(L, P / 2, z)); return out;
}
