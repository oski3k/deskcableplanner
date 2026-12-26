import { getSystem } from '../systems';
import type { SystemPack } from '../systems/types';
import { makeBom } from './bom';
import { bundleOf, inBundle, liveBundles, planBundles, tieKey, WAYS, type Left } from './bundles';
import { makeChannels } from './channels';
import { areaGap, clearLine, inArea, placeDevices, type Place, type Placement } from './devices';
import { planDrops } from './drops';
import { TOPSIDE, deviceName, directPath, endCands, lattice, sideExit, astray, type Direct } from './ends';
import { cableGroups, mixing, type Side3 } from './groups';
import { buildGrid, cellRect, gridIssues, OBSTACLE, OK, type Grid } from './grid';
import { busyCells, freePath, openLength, planCoils, planSpools, shortage } from './lengths';
import { BELOW } from './mouths';
import { wired } from './outlets';
import { makePlates, firmCells, minimalCells, thinCells } from './plates';
import { COIL_FROM, laidSpool, spoolSets, unwound, windCoil } from './spools';
import { bendInC, bendInL, hops, Net, occupied, unlone, type Cand, type Lead, type RCable, type Route, type Weights } from './router';
import { bundleIssues, mountAdvice, projectSafety, resultSafety } from './safety';
import { run, type Stage } from './stages';
import type { BundleInst, Cable, CableRoute, Cell, ChannelInst, Coil, HolderInst, Issue, Metrics, P3, PlateInst, Preference, Project, Solution, SolveResult, SpoolInst } from './types';
import { mm, opp, overlap, polyLen, rng } from './util';

export const WEIGHTS: Record<Preference, Weights> = {
  tidy: { len: 0.4, fresh: 0.6, bend: 40, joint: 0, cut: 300, cross: 30, near: 20, side: 700, back: 1500, over: 3000, gate: 600 },
  shortest: { len: 1, fresh: 0.25, bend: 12, joint: 10, cut: 300, cross: 40, near: 6, side: 400, back: 1000, over: 3000, gate: 40 },
  bends: { len: 0.5, fresh: 0.3, bend: 260, joint: 50, cut: 300, cross: 60, near: 6, side: 500, back: 1200, over: 3000, gate: 40 },
  filament: { len: 0.2, fresh: 2.2, bend: 15, joint: 15, cut: 300, cross: 40, near: 6, side: 400, back: 1000, over: 3000, gate: 40 },
  easy: { len: 0.4, fresh: 1.1, bend: 110, joint: 120, cut: 300, cross: 200, near: 12, side: 450, back: 1200, over: 3000, gate: 40 },
};
export const PREF_TITLE = {
  tidy: 'Connected network',
  shortest: 'Shortest cables', bends: 'Fewest bends',
  filament: 'Least filament', easy: 'Easiest assembly',
};
/** Gdy kabel użytkownika jest za krótki na zwykłą trasę, liczy się już tylko prawdziwa długość. */
const TIGHT: Weights = { len: 1, fresh: 0.02, bend: 1, joint: 1, cut: 1, cross: 2, near: 0, side: 30, back: 120, over: 300, gate: 0 };
/** Przejście luzem przez cudzy kanał to ostateczność. Tyle kosztuje dopiero wtedy, gdy kabel inaczej w ogóle nie sięga. */
const DESPERATE: Weights = { ...TIGHT, over: 80 };
const SEEDS = 6, PASSES = 3;
/** O tyle droższą trasę bierzemy, żeby kabel przeszedł przez szpulę zamiast leżeć w zwoju. */
const DETOUR = 1200;
/** Ile razy układamy całość od nowa, zaczynając od kabla, który nie dostał szpuli. */
const RETRY = 2;
/** Kabel wchodzi do sieci przez otwarty koniec, T lub X. Dziura w ściance zostaje, gdy nic innego się nie mieści, więc układ z nią przegrywa. */
const CUT = 400;
/** Milimetr kabla na widoku pod blatem liczy się jak kilka milimetrów schowanych w kanale. */
const OPEN = 8;
/** Zapas kabla poza szpulą. Liczy się tak samo przy każdym celu, bo szpula jest ważniejsza niż kilka centymetrów kanału mniej. */
const BARE = 6;
/** Dopłata za każdy kabel, którego zapas został w luźnym zwoju, choć szpula by go pomieściła. */
const COILED = 2000, /** i jeszcze tyle, gdy na zwój też nie ma miejsca i trzeba go powiesić poza biurkiem: to ostrzeżenie, a nie drobiazg */ HOMELESS = 5000;
/** Kabel, który nadkłada w kanale więcej niż tyle milimetrów i więcej niż taką część najkrótszej drogi, dostaje pierwszeństwo przy ponownym układaniu. */
const LOOP = 200, LONGER = 0.1, /** tyle kabli najwyżej zdejmujemy mu z drogi naraz */ EVICT = 7;
/** To samo dotyczy kabla, który idzie w bok po blacie dalej niż tyle milimetrów. Tyle razy układamy całość w nowej kolejności. */
const ATOP = 100, UNTANGLE = 1;
/** Ile razy na końcu poprawiamy pojedyncze kable razem z sąsiadami i od ilu punktów uciążliwości warto. */
const POLISH = 6, NEAT = 400;
/** Tyle najlepszych szkiców dopracowujemy dłużej, każdy w tylu próbach. */
const BEST = 6, FINISH = 120, STALL = 30, /** gdy został jeden wariant, tyle innych szkiców próbujemy jeszcze poprawić */ SECOND = 4;
/** Ustawianie sprzętu razem z kablami: tyle najlepszych szkiców dostaje po tyle prób, a najlepszy z nich dalszych tyle. Do tego: ile nowych miejsc na urządzenie, ile poprawek tras po przestawieniu i najmniejsza różnica między miejscami [mm]. */
const MOVERS = 3, TASTE = 30, SHOTS = 90, PLACES = 14, SHIFT = 10, /** tyle razy na koniec szlifujemy zwycięzcę, za każdym razem w innej kolejności */ LAST = 1, APART = 60, /** gorszego o więcej punktów nie ma co poprawiać */ HOPE = 1500;
/** Układ ma być zwarty: tyle kosztuje milimetr kanału, milimetr nadłożonej drogi i milimetr kanału w przedniej części blatu, przy kolanach. */
const CHANNEL = 1, AROUND = 4, KNEES = 6;
/** Wariant pokazujemy tylko wtedy, gdy jego kanały razem z nadłożoną drogą nie są dużo dłuższe niż w najzwartszym układzie. */
const SPRAWL = 1.5, SPARE_ROOM = 500, /** ani gdy jest ogólnie dużo gorszy od najlepszego: tyle razy więcej punktów */ WORSE = 1.3;
/** Od tylu milimetrów kabla na wierzchu mówimy o nim w uwagach. */
const TOP_SAY = 250;
/** Kabel na wierzchu i kanał przy kolanach, razem w milimetrach: o tyle więcej niż w najlepszym układzie może ich mieć wariant. */
const PLAIN_ROOM = 700;
/** Kanał w przejściu szerokim na jedno pole: płytki pod nim nie da się przykręcić. Tyle punktów za pole, więc trasa idzie tędy tylko wtedy, gdy nie ma innej drogi. */
const THIN = 1000;
/** Od której części głębokości blatu, licząc od przodu, zaczyna się miejsce na kable. */
const BACK = 0.45;
/** Dojście do szpuli stojącej obok trasy to dwa kable na widoku, a do tego psuje cały układ, więc liczy się mocniej. */
const ASIDE = 3;

/** Kabel, który idzie w bok poza kanałem dalej niż tyle milimetrów, to wada, a nie drobna strata: dostaje dodatkowe punkty. */
const STRAY = 200, ASTRAY = 5000, /** a w sicie wariantów tyle milimetrów */ ASTOP = 1000;
/** Kabel, który miał iść w plecionce, a idzie osobno. Plecionkę wybrała osoba, więc jest ważniejsza niż krótsza droga. */
const UNTIED = 8000;
/** Układ inteligentny: tyle kosztuje milimetr kanału, który dzielą kable z różnych stron biurka. */
const MIXED = 4;
/** Tyle razy droższy od nowego kanału obok jest kanał wspólny z inną stroną biurka. Zakazać go nie można, bo w wąskim przejściu bywa jedyną drogą. */
const SPLIT = 4;
/** Kolejność układania stron biurka przy rozdzielaniu kabli i tyle milimetrów wspólnego kanału, przy których już nie szukamy lepszego układu. */
const TURN: readonly Side3[] = ['left', 'center', 'right'], BLEND = 150;

/** Od tylu milimetrów luźnego odcinka pod blatem mówimy o nim w uwagach. */
const HANG_SAY = 300;
/** Ile milimetrów kabla wisi pod blatem między wylotem kanału a wtyczką, krawędzią albo zejściem. */
const hangs = (q: { path: readonly (readonly number[])[] }) => { const a = q.path[q.path.length - 2], b = q.path[q.path.length - 1]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };

const areaOf = (c: Cable) => Math.PI * c.diameter ** 2 / 4;
/** nets: osobne sieci kanałów, cuts: wycięcia boczne; short: kable, które nie sięgną; tight: sięgną na styk; over: ile milimetrów brakuje razem */
type Rough = Metrics & { failed: number; loose: number; nets: number; cuts: number; short: number; tight: number; over: number; /** milimetry zapasu i zejść, których nie udało się schować */ bare: number; /** kable z zapasem w luźnym zwoju, choć szpula by go pomieściła, i kable, na których zwój nie ma miejsca */ coiled: number; /** same te ostatnie */ homeless: number; /** milimetry kabla na widoku między kanałami a sprzętem */ open: number; /** kable, które miały być w plecionce, a idą osobno */ untied: number; /** milimetry kanałów */ chan: number; /** milimetry kanałów z przodu blatu */ front: number; /** pola kanałów tam, gdzie płytki nie da się przykręcić */ thin: number; /** o ile milimetrów kable nadkładają drogi ponad najkrótszą */ around: number; /** miejsca, w których kable wychodzą z kanałów */ gates: number; /** milimetry kabli idących po blacie zamiast pod nim */ top: number; /** nienaturalne wejścia do kanałów: wylot nie w stronę wtyczki, kabel luzem nad kanałem */ fret: number; /** kable idące daleko w bok poza kanałem */ stray: number; /** milimetry kanałów wspólnych dla kabli z różnych stron biurka, tylko w układzie inteligentnym */ mixed: number };
/** Mniej znaczy lepiej. Najpierw komplet kabli, potem główny cel, na końcu drobne przewagi (m.in. mało kabla luzem). */
const scoreOf = (p: Preference, m: Rough) => m.failed * 1e7 + m.short * 1e5 + m.tight * 1500 + m.over * 5 + m.loose * 0.04 + m.cuts * CUT + m.bare * BARE + m.coiled * COILED + m.homeless * HOMELESS + m.open * OPEN * (p === 'tidy' ? 1 : 0.4) + m.untied * UNTIED + m.chan * CHANNEL + m.around * AROUND + m.top * TOPSIDE + m.front * KNEES + m.thin * THIN + m.mixed * MIXED + m.fret + m.stray * ASTRAY + m.gates * (p === 'tidy' ? 600 : 50) + (p === 'tidy' ? m.nets * 700 + m.loose * 0.15 + m.cableLength * 0.3 + m.parts * 10 + m.bends * 40 : p === 'shortest' ? m.cableLength + m.filament * 0.3 + m.bends * 15 : p === 'bends' ? m.bends * 400 + m.cableLength * 0.3 + m.parts * 15
  : p === 'filament' ? m.filament * 12 + m.cableLength * 0.1 : m.parts * 90 + m.bends * 40 + m.cableLength * 0.1);
export const netsOf = (l: ChannelInst[]) => new Set(l.map(c => c.comp)).size;
const goalOf = (p: Preference, m: Metrics, nets: number) => (p === 'tidy' ? nets : p === 'shortest' ? m.cableLength : p === 'bends' ? m.bends : p === 'filament' ? m.filament : m.parts);

export function pairRule(pr: Project, a: string, b: string) { return pr.rules.pairs.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a))?.rule; }
/** Czy kabel ma mieć prowadnicę tylko dla siebie: jego własny wybór albo zasada dla całego biurka. */
export const ownChannel = (pr: Project, c: Cable) => c.solo ?? pr.rules.mode === 'separate';
export function makeCompat(pr: Project) {
  const kind = new Map(pr.cables.map(c => [c.id, c.kind === 'power'])), own = new Map(pr.cables.map(c => [c.id, ownChannel(pr, c)]));
  return (a: string, b: string) => {
    const r = pairRule(pr, a, b);
    if (r) return r === 'together';
    if (own.get(a) || own.get(b)) return false;
    return !(pr.rules.separatePower && kind.get(a) !== kind.get(b));
  };
}
export const fillLimit = (pr: Project) => pr.rules.maxFill * (1 - pr.rules.spare);
export const maxHeight = (pr: Project, pack: SystemPack) => Math.max(pack.channel.heights[0], ...pack.channel.heights.filter(h => h <= pr.rules.maxHeight));

/** Szkic to same dane, bo wędruje między workerami. Sieć kanałów w razie potrzeby odbudowuje się z tras, zob. netOf. */
interface Draft { placement: Placement; /** rozmiar siatki węzłów, pola wolne i pola, którymi kabel nie wyjdzie z kanału */ mx: number; my: number; avail: Uint8Array; solid: Uint8Array; routes: Map<string, Route>; direct: Map<string, Direct>; failed: { cable: string; issue: Issue }[]; heights: Map<number, number>; W: number; rough: Rough; channels: ChannelInst[]; tooBig: string | null; /** ocena układu ze szlifu, do szybkiego porównania po przestawieniu sprzętu */ sum: number; /** kable, które nie zmieściły się we wspólnych zejściach i plecionkach */ shed?: { skip: Set<string>; loose: Set<string> }; /** którędy plecionki mijają blat, zob. WAYS */ ties?: number }
/** Tyle ze szkicu, ile trzeba, żeby ułożyć go od nowa po przestawieniu sprzętu. */
type Old = Pick<Draft, 'routes' | 'sum' | 'shed' | 'ties'>;
/** Sieć złożona od nowa z tras szkicu, do cięcia jej na elementy. */
function netOf(pr: Project, pack: SystemPack, d: Draft): Net { const n = new Net(d.mx, d.my, d.W, d.avail, pack, new Map(pr.cables.map(c => [c.id, { d: c.diameter, area: areaOf(c) }])), () => true, () => false, Infinity, d.solid); n.build(d.routes); return n; }

const TIES = new WeakMap<Placement, Map<string, ReturnType<typeof planBundles>>>();
/** Układ z plecionkami i wspólnymi zejściami. Kabel, który przez wspólną drogę nie dochodzi albo nie sięga, wraca na własną drogę. */
function draft(pr: Project, g: Grid, pack: SystemPack, W: number, pref: Preference, seed: number, pl: Placement, /** układ sprzed przestawienia sprzętu: jego trasy zostają wszędzie tam, gdzie nadal pasują */ old?: Old, way = old?.ties ?? seed): Draft {
  pr = wired(pr, pl); const skip = new Set<string>(old?.shed?.skip), len = (r: Route) => (r.nodes.length - 1) * W * g.p + r.a.run + r.b.run, lack = (d: Draft, id: string) => { const r = d.routes.get(id); return r ? shortage(pr.cables.find(q => q.id === id)!, len(r), pr.rules.slack) : 2; };
  // spięty kabel, który sięga na styk, zostaje w plecionce: układ i tak o tym mówi
  const snug = (d: Draft) => new Set((d.placement.bundles ?? []).flatMap(b => b.cables).filter(id => lack(d, id) === 1)).size;
  const bad = (d: Draft) => d.rough.failed * 1000 + d.rough.short * 10 + d.rough.tight - snug(d) + [...(d.placement.drops ?? []), ...(d.placement.bundles ?? [])].flatMap(q => q.cables).filter(id => d.direct.get(id)?.why === 'short').length * 10; let best: Draft | null = null;
  const loose = new Set<string>(old?.shed?.loose), compat = makeCompat(pr);
  // droga plecionki nie zależy od celu układu, więc liczymy ją raz na ustawienie sprzętu
  const ties = () => { const m = TIES.get(pl) ?? new Map<string, ReturnType<typeof planBundles>>(), k = `${W} ${way} ${[...loose].sort().join(' ')}`, r = m.get(k) ?? planBundles(pr, g, pack, pl, W, loose, way, compat); m.set(k, r); TIES.set(pl, m); return r; };
  for (let t = 0; t < (pr.bundles.length ? 6 : 4); t++) {
    const { bundles, used: mine, left } = ties(), at: Placement = { ...pl, used: mine, bundles, left }, tied = bundles.filter(b => b.way === 'floor').flatMap(b => b.cables);
    const { drops, used } = planDrops(pr, g, pack, at, W, new Set([...skip, ...tied]), compat), d = attempt(pr, g, pack, W, pref, seed, { ...at, used, drops }, old?.routes, Infinity, old ? { bar: old.sum } : null); d.shed = { skip: new Set(skip), loose: new Set(loose) }; d.ties = way;
    if (!best || bad(d) < bad(best)) best = d; /* po przestawieniu sprzętu wystarczy jedna próba: gorszy układ i tak odpadnie */ if (old || (!drops.length && !bundles.length) || !bad(d)) break;
    const missed = (l: { cables: string[] }[], ok: number) => l.flatMap(q => q.cables).filter(id => lack(d, id) > ok);
    const lost = missed(drops, 0), untie = bundles.flatMap(b => missed([b], 1).map(id => tieKey(b.device, id)));
    if (lost.length || untie.length) { lost.forEach(id => skip.add(id)); untie.forEach(k => loose.add(k)); }
    // kabel, który sam z siebie sięga na styk, nie zyska na zdjęciu osłon i plecionek innych kabli
    else if (!d.rough.failed && !d.rough.short) break;
    else if (drops.length) drops.flatMap(q => q.cables).forEach(id => skip.add(id)); else bundles.forEach(b => b.cables.forEach(id => loose.add(tieKey(b.device, id))));
  }
  return best!;
}
function attempt(pr: Project, g: Grid, pack: SystemPack, W: number, pref: Preference, seed: number, pl: Placement, /** gotowe trasy do dalszego szlifowania zamiast układania od zera */ from?: Map<string, Route>, /** szlif nie może wyprowadzić na blat ani przed kolana więcej niż tyle: sito wariantów i tak by to odrzuciło */ room = Infinity, /** sprzęt stoi inaczej niż przy tych trasach; bar: ocena układu do pobicia */ moved: { bar: number } | null = null): Draft {
  pr = wired(pr, pl); const lat = lattice(g, W), N = lat.mx * lat.my;
  const avail = new Uint8Array(N), blocked = (bad: (k: number) => boolean) => { const a = new Uint8Array(N); for (let n = 0; n < N; n++) { const i = (n % lat.mx) * W, j = ((n / lat.mx) | 0) * W; for (let b = 0; b < W; b++) for (let c = 0; c < W; c++) if (bad((j + b) * g.nx + i + c)) a[n] = 1; } return a; };
  const no = blocked(k => g.s[k] !== OK || pl.used[k] === 1 || pl.plug[k] === 1); for (let n = 0; n < N; n++) avail[n] = no[n] ? 0 : 1;
  const Hmax = maxHeight(pr, pack), inner = pack.channel.innerWidth(W), cap = pack.channel.innerArea(W, Hmax) * fillLimit(pr), curves = [...pack.channel.curves].sort((a, b) => a - b);
  const failed: Draft['failed'] = [], direct = new Map<string, Direct>(), cables = new Map<string, RCable>();
  const fail = (c: Cable, issue: Issue) => { failed.push({ cable: c.id, issue }); };

  /** Węzły pod luźnym odcinkiem od kanału do portu, bez samego wylotu. */
  const over = (q: Omit<Cand, 'over'>): Lead => {
    const s = new Set<number>();
    for (let i = 1; i < q.path.length; i++) { const a = q.path[i - 1], b = q.path[i]; /* gniazda komputera są głęboko, a kabel i tak mija kanały po drodze do nich */ if (a[2] > 0 || b[2] > 0 || Math.max(a[2], b[2]) < -200) continue; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / 8); for (let t = 0; t <= m && m; t++) { if (a[2] + (b[2] - a[2]) * t / m < -BELOW) continue; const x = Math.floor((a[0] + (b[0] - a[0]) * t / m - g.ox) / g.p / W), y = Math.floor((a[1] + (b[1] - a[1]) * t / m - g.oy) / g.p / W); if (x >= 0 && y >= 0 && x < lat.mx && y < lat.my) s.add(y * lat.mx + x); } }
    s.delete(q.n); return { ...q, over: [...s], run: polyLen(q.path) };
  };
  /** Pole z projektu w siatce węzłów. Punkt lub blokada sprzed zwężenia biurka mogą leżeć poza nią, a numer zawinąłby się wtedy do innego wiersza. */
  const fits = ([i, j]: Cell) => i >= 0 && j >= 0 && i < lat.mx * W && j < lat.my * W, node = ([i, j]: Cell) => Math.floor(j / W) * lat.mx + Math.floor(i / W);
  /** Pola, na których płytki nie da się przykręcić. Krok na takie pole kosztuje w `toll`, a pierwsze pole trasy tutaj. */
  const thin = W === 1 ? thinCells(g, k => g.s[k] === OK) : new Uint8Array(N);
  /** Sąsiednie urządzenia łączymy wprost dopiero wtedy, gdy kanał się między nimi nie mieści. */
  const near = new Map<string, Direct>();
  for (const c of pr.cables) {
    const d = directPath(pr, pl, c); if (d && !(d.why === 'near' && pr.rules.hide)) { direct.set(c.id, d); continue; } if (d) near.set(c.id, d);
    const A = endCands(pr, g, pack, pl, lat, avail, c, c.from), B = endCands(pr, g, pack, pl, lat, avail, c, c.to);
    if (d && (A.issue || B.issue)) { direct.set(c.id, d); continue; }
    if (A.issue || B.issue) { const path = freePath(pr, pl, c); if (path && !c.via.length) direct.set(c.id, { path, why: 'nopass' }); else fail(c, (A.issue ?? B.issue)!); continue; }
    const lost = c.via.filter(q => !fits(q)).length; if (lost) { fail(c, { level: 'error', code: 'via', refs: [c.id], text: `${lost === 1 ? 'A waypoint' : `${lost} waypoints`} of “${c.name}” ${lost === 1 ? 'lies' : 'lie'} outside the grid under the desk.`, fix: 'Clear the waypoints of this cable in the Cables step and pick new ones, or make the desk larger again.' }); continue; }
    const area = areaOf(c);
    if (area > cap || c.diameter > Math.min(Hmax, inner) - 1) { fail(c, { level: 'error', code: 'capacity', refs: [c.id], text: `“${c.name}” (${c.diameter} mm) does not fit a channel with a ${Hmax} mm height limit and ${Math.round(fillLimit(pr) * 100)}% fill.`, fix: 'Raise the maximum channel height or the allowed fill.' }); continue; }
    const needR = bendInL(inner, c.diameter, c.diameter) >= c.minBend ? 0 : curves.find(r => bendInC(pack.channel.curveRadius(W, r), inner, c.diameter, c.diameter) >= c.minBend);
    if (needR === undefined) { fail(c, bendIssue(c)); continue; }
    const zones = pr.avoid.filter(z => !z.cables.length || z.cables.includes(c.id));
    const avoid = zones.length ? blocked(k => { const r = { x: g.ox + (k % g.nx) * g.p, y: g.oy + ((k / g.nx) | 0) * g.p, w: g.p, d: g.p }; return zones.some(z => overlap(z, r, 1)); }) : null;
    cables.set(c.id, { id: c.id, d: c.diameter, area, minBend: c.minBend, needR, starts: A.cands.map(q => over(thin[q.n] ? { ...q, cost: q.cost + THIN } : q)), ends: B.cands.map(over), via: c.via.map(node), avoid, bonus: pr.rules.pairs.some(q => q.rule === 'together' && (q.a === c.id || q.b === c.id)), canCut: c.diameter <= pack.channel.cutWidth - 1 && c.diameter <= pack.channel.cutHeight(pack.channel.heights[0]) });
  }
  const holes = new Set([...cables.values()].filter(c => c.canCut).map(c => c.id)); for (const c of cables.values()) c.canCut = false;
  const compat = makeCompat(pr), bonus = (a: string, b: string) => pairRule(pr, a, b) === 'together';
  // za nogą biurka, od strony boku, kanał nie przeszkadza kolanom
  const sit = pr.desk.seat?.x ?? pr.desk.width / 2, legs = pr.obstacles.filter(o => o.kind === 'leg').map(o => ({ o, m: o.x + o.w / 2 - sit }));
  const knees = (n: number) => { const [x, y] = lat.mid(n); return y < pr.desk.depth * BACK && !legs.some(({ o, m }) => y > o.y && y < o.y + o.d && (x - sit) * m > 0 && Math.abs(x - sit) > Math.abs(m)); }, knee = Uint8Array.from({ length: N }, (_, n) => (knees(n) ? 1 : 0)), toll = Float64Array.from(knee, (k, n) => k * W * g.p * KNEES + thin[n] * THIN);
  const sides = pr.rules.mode === 'smart' ? cableGroups(pr) : null, foreign = (a: string, b: string) => { const p = sides?.get(a), q = sides?.get(b); return !!p && !!q && p !== q && !bonus(a, b); };
  // miejsce zejścia do podłogi nie zasłania wylotu: kabel wchodzi z niego do kanału na wprost
  const shaft = new Set([...(pl.drops ?? []), ...(pl.bundles ?? [])].flatMap(q => q.cells.map(([i, j]) => j * g.nx + i)));
  const net = new Net(lat.mx, lat.my, W, avail, pack, cables, compat, bonus, cap, blocked(k => (pl.used[k] === 1 && !shaft.has(k)) || g.s[k] === OBSTACLE), toll, foreign, Hmax); net.locked = new Set(pr.locks.flatMap(l => l.cables));
  const w = { ...WEIGHTS[pref] }; if (pr.rules.mode === 'together') w.fresh = w.fresh * 3 + 1;
  // osobny kanał obok, razem z dopłatą za sąsiedztwo, ma być tańszy niż wspólny z inną stroną biurka
  if (sides) w.mix = (w.fresh + w.near / g.p + 1) * SPLIT;
  /** Dla kabla, który krąży: nadłożona droga kosztuje tyle, ile w ocenie całego układu. Zwykłe wagi wolą cudzy kanał dookoła niż krótki własny. */
  const brief: Weights = { ...w, len: Math.max(w.len, AROUND), fresh: Math.max(w.fresh, CHANNEL) };
  const routes = new Map<string, Route>(), rand = rng(seed * 104729 + 7);

  // blokady: całe trasy wstawiamy bez zmian, fragmenty zamieniamy na punkty obowiązkowe
  const fixed = new Set<string>(), runLocks = new Map<string, number[][]>();
  for (const l of pr.locks) {
    const inside = l.cells.every(fits), ns = inside ? l.cells.map(node) : [];
    for (const id of l.cables) {
      const c = cables.get(id); if (!c) continue;
      if (l.kind === 'run' && inside) { runLocks.set(id, [...(runLocks.get(id) ?? []), ns]); continue; }
      const a = c.starts.find(q => q.n === ns[0]), b = c.ends.find(q => q.n === ns[ns.length - 1]), r = a && b ? { nodes: ns, a, b, needR: c.needR } : null;
      const free = inside && ns.every(n => avail[n]);
      if (r && free && net.build([...routes, [id, r]])) { routes.set(id, r); fixed.add(id); }
      else { fail(pr.cables.find(q => q.id === id)!, { level: 'error', code: 'lock', refs: [id], text: `The locked route “${pr.cables.find(q => q.id === id)!.name}” no longer fits the desk or devices.`, fix: 'Unlock the cable and route again, or undo the last change.' }); cables.delete(id); }
    }
  }
  const cellOf = (n: number): Cell => [n % lat.mx, (n / lat.mx) | 0], own = new Map(pr.cables.map(c => [c.id, c])), lenOf = (r: Route) => (r.nodes.length - 1) * W * g.p + r.a.run + r.b.run, lack = (id: string, r?: Route) => (r ? shortage(own.get(id)!, lenOf(r), pr.rules.slack) : 0);
  /** Najkrótsza możliwa droga kabla, gdyby nic nie stało na przeszkodzie. */
  const ideal = new Map([...cables.values()].map(c => { let k = Infinity; for (const a of c.starts) for (const b of c.ends) { const l = a.run + b.run; if (l < k) k = Math.min(k, l + (Math.abs(a.n % lat.mx - b.n % lat.mx) + Math.abs(((a.n / lat.mx) | 0) - ((b.n / lat.mx) | 0))) * W * g.p); } return [c.id, k]; }));
  const detour = (id: string) => { const r = routes.get(id); return r ? Math.max(0, lenOf(r) - ideal.get(id)!) : 0; }, loops = (id: string) => detour(id) > Math.max(LOOP, ideal.get(id)! * LONGER);
  const real = (l: RCable['starts'], top: number, bare: number) => l.map(q => ({ ...q, cost: q.run + (q.top ?? 0) * top + hangs(q) * bare }));
  /** Ile kosztuje droga kabla, który nie ma pełnego zapasu: najpierw ma sięgać, potem nie zwisać długim odcinkiem, a dalej liczy się luz przy wtyczkach i najkrótsza droga. */
  const price = (id: string, r: Route) => { const k = lack(id, r), miss = Math.max(0, lenOf(r) + 2 * pr.rules.slack - (own.get(id)!.owned ?? Infinity)); return k === 2 ? 1e6 + miss * 100 : (k ? 1500 + miss * 5 : 0) + [r.a, r.b].reduce((a, q) => a + Math.max(0, hangs(q) - HANG_SAY), 0) * OPEN + (r.a.top ?? 0) + (r.b.top ?? 0) + lenOf(r); };
  const has = (r: Route, seq: number[]) => { const s = r.nodes.join(','), f = seq.join(','), b = [...seq].reverse().join(','); return `,${s},`.includes(`,${f},`) || `,${s},`.includes(`,${b},`); };
  const find = (id: string, how = w): Route | null => {
    const c = cables.get(id)!, r = seek(id, c, how); if (!r || !lack(id, r)) return r && reel(id, c, r);
    // droga w kanale i najkrótsza pod blatem, a po blacie tylko wtedy, gdy kabel inaczej nie sięga
    const least = (top: number, bare: number, v = TIGHT) => seek(id, { ...c, starts: real(c.starts, top, bare), ends: real(c.ends, top, bare) }, v);
    let q = r; for (const [top, bare] of [[1, 3], [1, 0], [0, 0]]) { if (!top && lack(id, q) < 2) break; const o = least(top, bare); if (o && price(id, o) < price(id, q) - 1) q = o; }
    if (lack(id, q) === 2) { const o = least(0, 0, DESPERATE); if (o && price(id, o) < price(id, q) - 1) q = o; } return q;
  };
  /** Ta sama trasa, ale przez szpule na nadmiar kabla, jeśli jest na nie miejsce. */
  let reeling = false, /** tylko szpule na gotowej trasie: szukanie nowej drogi przez nie jest za wolne na każdą próbę szlifu */ brisk = false; const extra = (id: string) => { const r = routes.get(id), o = own.get(id)!.owned; return r && o !== null ? o - lenOf(r) : 0; };
  const reel = (id: string, c: RCable, r: Route): Route => {
    const o = own.get(id)!; if (!reeling || !pr.rules.hide || W !== 1 || o.owned === null || !pack.spool) return r;
    const spare = (q: Route) => o.owned! - lenOf(q) - 2 * pr.rules.slack; if (spare(r) < COIL_FROM) return r;
    const { sets } = spoolSets(pr, pack, o, spare(r));
    // najpierw szpule na prostych odcinkach tej samej trasy: nic jej nie wydłuża i nie trzeba szukać nowej
    if (sets.length) { net.build([...routes, [id, r]]); let same: Route | null = null; for (const set of sets) { const l = net.inlay(c, r, set); if (l) { same = { ...r, spools: l }; break; } } const ok = same && net.build([...routes, [id, same]]); net.build(routes); if (ok) return same!; }
    if (brisk) return r;
    for (const set of sets) for (const l of set.length > 1 && set[0].n !== set[set.length - 1].n ? [set, [...set].reverse()] : [set]) {
      const q = seek(id, { ...c, spools: l }, w, (r.cost ?? 0) + DETOUR * (l.length + 1)); if (q && spare(q) >= COIL_FROM / 2 * l.length && spare(q) <= spare(r) + 100 && /* na krótszej drodze zostaje więcej kabla */ unwound(pr, pack, o, l, spare(q)) < COIL_FROM) return q;
    }
    return r;
  };
  const seek = (id: string, c: RCable, w: Weights, limit = Infinity): Route | null => {
    const locks = runLocks.get(id);
    if (!locks) return net.route(c, w, limit);
    let best: Route | null = null, bl = Infinity; const n = Math.min(locks.length, 3);
    const perms = locks.length === 1 ? [[0]] : locks.length === 2 ? [[0, 1], [1, 0]] : [locks.map((_, i) => i), locks.map((_, i) => i).reverse()];
    for (const p of perms) for (let m = 0; m < 1 << n; m++) {
      const seqs = p.map(i => (m >> Math.min(i, n - 1)) & 1 ? [...locks[i]].reverse() : locks[i]);
      const via = [...seqs.flatMap(s => s.filter((q, i) => i === 0 || i === s.length - 1 || net.dirOf(s[i - 1], q) !== net.dirOf(q, s[i + 1]))), ...c.via].filter((q, i, a) => a.indexOf(q) === i);
      const r = net.route({ ...c, via }, w, limit);
      if (r && locks.every(s => has(r, s))) { const l = r.nodes.length * W * g.p + r.a.cost + r.b.cost; if (l < bl) { bl = l; best = r; } }
    }
    return best;
  };
  const order = [...cables.values()].filter(c => !fixed.has(c.id)).map(c => ({ c, k: (runLocks.has(c.id) ? -1e9 : 0) + (c.needR ? -3000 : 0) + (c.via.length ? -2000 : 0) - (c.starts.length + c.ends.length < 40 ? 1000 : 0) - c.area * 5 + (seed ? rand() * 4000 : 0) })).sort((a, b) => a.k - b.k || (a.c.id < b.c.id ? -1 : 1)).map(q => q.c.id);
  const tryRoute = (id: string, how = w) => { const old = routes.get(id); routes.delete(id); net.build(routes); const r = find(id, how); if (r) { routes.set(id, r); if (net.build(routes)) return; routes.delete(id); } if (old) routes.set(id, old); };
  if (from && moved) {
    reeling = true; const again = (l: Lead[], q: Cand) => l.find(o => o.n === q.n && String(o.path) === String(q.path)) ?? l.find(o => o.n === q.n);
    from.forEach((v, k) => { const c = cables.get(k); if (!c || routes.has(k) || !v.nodes.every(n => avail[n])) return; const a = again(c.starts, v.a), b = again(c.ends, v.b); if (!a || !b || (v.hop && !hops(a, b))) return; routes.set(k, { ...v, a, b }); if (!net.build(routes)) routes.delete(k); });
    brisk = true; for (const id of order) if (!routes.has(id)) tryRoute(id); brisk = false;
  } else if (from) { reeling = true; routes.clear(); from.forEach((v, k) => { if (cables.has(k)) routes.set(k, v); }); if (!net.build(routes)) routes.clear(); }
  const fresh = !from || !routes.size; if (fresh) for (const id of order) tryRoute(id);
  for (let p = fresh ? 0 : PASSES; p < PASSES; p++) {
    const miss = order.filter(id => !routes.has(id) || lack(id, routes.get(id)));
    if (miss.length && p === 0) { // nieudane i za krótkie kable dostają pierwszeństwo
      const keep = [...routes].filter(([id]) => fixed.has(id) || runLocks.has(id)); const rest = order.filter(id => !miss.includes(id) && !runLocks.has(id));
      const save = new Map(routes); routes.clear(); keep.forEach(([k, v]) => routes.set(k, v));
      for (const id of [...miss, ...rest]) tryRoute(id);
      const bad = (m: Map<string, Route>) => [...m].reduce((s, [id, r]) => s + lack(id, r), 0);
      if (routes.size < save.size || (routes.size === save.size && bad(routes) > bad(save))) { routes.clear(); save.forEach((v, k) => routes.set(k, v)); }
    }
    // szpule dopiero na końcu, gdy trasy już się ułożyły: szukanie drogi przez nie trwa dłużej
    reeling = p === PASSES - 1; for (const id of reeling ? [...order].sort((a, b) => extra(b) - extra(a)) : order) tryRoute(id);
  }
  // zablokowana trasa zostaje bez zmian, ale jej proste odcinki mogą dostać szpule
  const inlay = () => { for (const id of fixed) { const r = routes.get(id), c = own.get(id)!; if (!r || r.spools || !pr.rules.hide || c.owned === null) continue; const spare = c.owned - lenOf(r) - 2 * pr.rules.slack; if (spare < COIL_FROM) continue; for (const set of spoolSets(pr, pack, c, spare).sets) { net.build(routes); const l = net.inlay(cables.get(id)!, r, set); if (!l) continue; routes.set(id, { ...r, spools: l }); if (net.build(routes)) break; routes.set(id, r); } } };
  inlay();
  // kabel, któremu zabrakło miejsca na szpule, dostaje pierwszeństwo, a pozostałe układają się od nowa
  const unspooled = (id: string) => { const r = routes.get(id), o = own.get(id)!; return !!r && !r.spools && extra(id) - 2 * pr.rules.slack >= COIL_FROM && spoolSets(pr, pack, o, extra(id) - 2 * pr.rules.slack).sets.length > 0; }, short = () => order.filter(unspooled);
  /** Ile punktów kosztuje zapas kabla, który został w luźnym zwoju. Liczą się milimetry, a nie tylko liczba kabli: dwa metry luzem to coś innego niż pół. */
  const loop = (id: string) => extra(id) * BARE + COILED, untidy = () => short().reduce((a, id) => a + loop(id), 0);
  if (fresh && pr.rules.hide && W === 1 && pack.spool) for (const id of short().slice(0, RETRY)) {
    if (routes.get(id)?.spools) continue; const save = new Map(routes), rate = () => (order.length - routes.size) * 1e9 + order.reduce((a, q) => a + lack(q, routes.get(q)), 0) * 1e6 + untidy(), was = rate();
    routes.clear(); for (const q of [...fixed, ...runLocks.keys()]) if (save.has(q)) routes.set(q, save.get(q)!);
    for (const q of [id, ...order.filter(q => q !== id)]) tryRoute(q); if (rate() >= was) { routes.clear(); save.forEach((v, k) => routes.set(k, v)); }
  }
  // kabel, który okrąża pół biurka albo wyszedł na blat, układamy przed pozostałymi: to one zagrodziły mu drogę. Kolejność się kumuluje, a zostaje najlepszy układ
  const atop = (id: string) => { const r = routes.get(id); return r ? (r.a.top ?? 0) + (r.b.top ?? 0) : 0; }, pain = (id: string) => detour(id) + atop(id) * 3;
  /** Z kim ten kabel nie może się przeciąć, bo najwyższy dozwolony kanał nie pomieści jednego nad drugim. Zakazać tego nie można, ale kosztuje tyle, co przejście przez cudzy kanał. */
  const fat = new Map([...cables.values()].map(c => [c.id, [...cables.values()].filter(q => q.id !== c.id && q.d + c.d > Hmax + 1e-6).map(q => q.id)]));
  const knots = (id: string) => { const r = routes.get(id); let k = 0; if (r) for (const q of fat.get(id)!) { const o = routes.get(q); if (o && net.crossed(r, o)) k++; } return k * WEIGHTS.tidy.over / 2; };
  const frets = () => { let k = 0; for (const [id, r] of routes) k += net.fret(r, WEIGHTS.tidy) + knots(id); return k; };
  const front = () => { let k = 0; for (const n of net.nodeCables.keys()) k += knee[n]; return k * W * g.p; }, /** pola kanałów, pod którymi płytka zostanie luźna */ frail = () => { let k = 0; for (const n of net.nodeCables.keys()) k += thin[n]; return k; };
  /** To samo, co plainOf, dla układu w trakcie. Szlif nie przekracza room, chyba że gotowy szkic już był dalej. */
  const plain = () => { let k = front() * W; for (const id of order) k += atop(id) + (atop(id) > STRAY ? ASTOP : 0); return k; }; net.build(routes); const wide = from ? Math.max(room, plain()) : Infinity;
  /** Milimetry kanałów, które dzielą kable z różnych stron biurka. */
  const blend = () => (sides ? mixing(sides, [...routes].map(([id, r]) => ({ id, nodes: r.nodes.map(cellOf) }))).mixed * W * g.p : 0);
  const rate = () => { net.build(routes); return (order.length - routes.size) * 1e6 + order.reduce((a, q) => a + lack(q, routes.get(q)), 0) * 1e4 + untidy() + order.reduce((a, q) => a + pain(q), 0) + front() * KNEES + frail() * THIN + blend() * MIXED + frets() + (from && plain() > wide ? 1e6 : 0); };
  let line = [...order], top1 = new Map(routes), low = rate();
  for (let t = 0; fresh && t < UNTANGLE; t++) {
    const far = order.filter(id => (!routes.has(id) || loops(id) || atop(id) > ATOP) && !runLocks.has(id) && !cables.get(id)!.via.length).sort((a, b) => pain(b) - pain(a)); if (!far.length) break;
    line = [...far, ...line.filter(q => !far.includes(q))]; routes.clear(); for (const q of [...fixed, ...runLocks.keys()]) if (top1.has(q)) routes.set(q, top1.get(q)!);
    for (const q of line) tryRoute(q); const now = rate(); if (now < low) { low = now; top1 = new Map(routes); }
  }
  // strony biurka układamy też po kolei: pierwsza dostaje wolną drogę, a następne kładą kanały obok, zamiast wciskać się w cudze
  routes.clear(); top1.forEach((v, k) => routes.set(k, v));
  if (sides && blend() > BLEND) {
    const at = (id: string) => { const q = sides.get(id); return q ? TURN.indexOf(q) : TURN.length; }, row = [...line].sort((a, b) => at(a) - at(b)); routes.clear(); for (const q of [...fixed, ...runLocks.keys()]) if (top1.has(q)) routes.set(q, top1.get(q)!);
    for (let k = 0; k < 2; k++) { for (const q of row) tryRoute(q); const now = rate(); if (now < low) { low = now; top1 = new Map(routes); } }
  }
  routes.clear(); top1.forEach((v, k) => routes.set(k, v)); net.build(routes);
  // na końcu szlif: kabel z najgorszym wejściem, objazdem albo drogą przy kolanach zdejmujemy razem z sąsiadami, układamy go pierwszego, a potem ich. Zostaje tylko to, co poprawia całość
  const reels = pr.rules.hide && W === 1 && !!pack.spool, spooling = reels && !moved, E = WEIGHTS.tidy, hurt = (id: string) => { const r = routes.get(id); return r ? detour(id) * AROUND + atop(id) * TOPSIDE + (atop(id) > STRAY ? ASTRAY : 0) + net.fret(r, E) + knots(id) + r.nodes.reduce((a, n) => a + toll[n], 0) + lack(id, r) * 1e4 + (spooling && unspooled(id) ? loop(id) : 0) : 1e6; };
  const total = () => { net.build(routes); let k = front() * KNEES + frail() * THIN + blend() * MIXED + net.nodeCables.size * W * g.p * CHANNEL; for (const n of net.nodeCables.keys()) if (net.exits[n]) k += E.gate; for (const id of order) { const r = routes.get(id); k += hurt(id); if (r) k += (hangs(r.a) + hangs(r.b)) * OPEN; } return k; };
  const ends = (id: string) => { const r = routes.get(id), c = cables.get(id)!; /* także tam, gdzie kabel wszedłby najchętniej: stoi tam ktoś, kto go stamtąd wypchnął */ return [c.starts[0].n, c.ends[0].n, ...(r ? [r.a.n, r.b.n] : [])].map(n => [n % lat.mx, (n / lat.mx) | 0]); };
  const gap = (a: string, b: string) => { let k = Infinity; for (const p of ends(a)) for (const q of ends(b)) k = Math.min(k, Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])); return k; };
  const movable = order.filter(id => !runLocks.has(id) && !cables.get(id)!.via.length), tries = new Map<string, number>(); let sum = total(), idle = 0;
  /** Czy te dwie trasy przeszkadzają sobie, choć kanały dałoby się złożyć: jedna wisi nad drugą albo dzielą pole wbrew zasadom. Prosto na krzyż wolno. */
  const clash = (a: string, r: Route, b: string, q: Route) => {
    const N = r.nodes, M = q.nodes, at = new Map(N.map((n, i) => [n, i])), line = (l: number[], i: number) => (i > 0 && i + 1 < l.length && l[i] - l[i - 1] === l[i + 1] - l[i] ? Math.abs(l[i] - l[i - 1]) : 0);
    if ([q.a, q.b].some(e => e.over.some(n => at.has(n)))) return true; const mine = new Set([...r.a.over, ...r.b.over]), ok = compat(a, b);
    return M.some((n, i) => { if (mine.has(n)) return true; const k = at.get(n); if (k === undefined || ok) return false; const u = line(N, k), v = line(M, i); return !u || !v || u === v; });
  };
  /** Kable, które zagradzają temu krótszą drogę: szukamy jej na biurku bez nich, a potem dokładamy je po kolei i patrzymy, który się już nie mieści. null: krótszej drogi nie ma albo stoi na niej za dużo kabli. */
  const blockers = (id: string): string[] | null => {
    const rest = movable.filter(q => q !== id && routes.has(q)), kept = [...routes].filter(([q]) => q !== id && !rest.includes(q)); net.build(kept);
    const r = seek(id, cables.get(id)!, brief), out: string[] = []; if (!r || lenOf(r) > lenOf(routes.get(id)!) - LOOP / 2) return null; kept.push([id, r]); if (!net.build(kept)) return null;
    for (const q of rest) { const v = routes.get(q)!; if (clash(id, r, q, v) || !net.build([...kept, [q, v]])) { if (out.push(q) > EVICT) return null; } else kept.push([q, v]); } return out;
  };
  /** Przejście luzem przez cudzy kanał często da się od razu poprawić, więc nie skreśla próby. */
  const hope = () => HOPE + ([...routes.values()].some(r => [r.a, r.b].some(e => e.over.some(n => net.nodeCables.has(n)))) ? E.over - 1000 : 0);
  brisk = true; for (let t = 0; t < (moved ? (sum > moved.bar + hope() ? 0 : SHIFT) : from ? FINISH : POLISH) && idle < STALL && movable.length > 1; t++) {
    const bad = movable.map(id => ({ id, k: hurt(id) })).filter(q => q.k >= NEAT).map(q => ({ id: q.id, k: q.k / (1 + (tries.get(q.id) ?? 0)) })).sort((a, b) => b.k - a.k)[0]; if (!bad) break; const n = tries.get(bad.id) ?? 0; tries.set(bad.id, n + 1);
    const winding = loops(bad.id) && !cables.get(bad.id)!.bonus, way = winding && n % 4 === 0 ? blockers(bad.id) : null;
    // najpierw kable, które stoją na krótszej drodze, a gdy to nie one, najbliżsi sąsiedzi
    const near = way ? (n ? way.map(id => ({ id, k: rand() })).sort((a, b) => a.k - b.k).map(q => q.id) : way) : movable.filter(id => id !== bad.id).map(id => ({ id, k: gap(bad.id, id) + rand() * (4 + n * 6) })).sort((a, b) => a.k - b.k).slice(0, 2 + n % 4).map(q => q.id), save = new Map(routes);
    const bare = spooling && unspooled(bad.id); for (const id of [bad.id, ...near]) routes.delete(id); for (const id of [bad.id, ...near]) { /* pełne szukanie szpuli tylko dla kabla, któremu jej brakuje */ brisk = !(bare && id === bad.id); tryRoute(id, winding && n % 2 === 0 && id === bad.id ? brief : w); }
    let now = total();
    // ruch, który wygrywa, gdyby nie zgubione szpule, dostaje pełne szukanie szpul; dla każdej próby byłoby za wolne
    if (spooling && now >= sum - 1) { const lost = [bad.id, ...near].filter(id => routes.has(id) && unspooled(id)); if (lost.length && now - lost.reduce((a, id) => a + loop(id), 0) < sum - 1) { brisk = false; for (const id of lost) tryRoute(id); now = total(); } }
    if (now < sum - 1 && (!from || plain() <= wide)) { sum = now; idle = 0; tries.set(bad.id, 0); } else { idle++; routes.clear(); save.forEach((v, k) => routes.set(k, v)); net.build(routes); }
  }
  // kabel, który został z nadmiarem, szuka jeszcze drogi przez szpulę
  brisk = false; for (const id of spooling ? short() : []) { if (runLocks.has(id)) continue; const save = new Map(routes); tryRoute(id); const now = total(); if (now < sum - 1 && (!from || plain() <= wide)) sum = now; else { routes.clear(); save.forEach((v, k) => routes.set(k, v)); } }
  net.build(routes);
  for (const id of order) if (!routes.has(id) && holes.has(id)) { cables.get(id)!.canCut = true; tryRoute(id); }
  // poza kanałem idzie tylko kabel, który pod blatem w ogóle nie sięga: najpierw po tylnej krawędzi, a po wierzchu dopiero, gdy i to za daleko
  for (const id of order) {
    const c = own.get(id)!, k = lack(id, routes.get(id)); if (k < 2 || runLocks.has(id) || c.via.length) continue;
    const path = [true, false].map(rim => freePath(pr, pl, c, rim)).find(l => l && shortage(c, polyLen(l), pr.rules.slack) < k); if (path) { direct.set(id, { path, why: 'short' }); routes.delete(id); cables.delete(id); }
  }
  for (const [id, d] of near) if (cables.has(id) && (!routes.has(id) || lack(id, routes.get(id)))) { direct.set(id, d); routes.delete(id); cables.delete(id); }
  // wysokości kanałów i zgięcia w pełnych wiązkach
  let heights = new Map<number, number>();
  for (let t = 0; t < 6; t++) {
    net.build(routes); const r = assignHeights(net, routes, cables, pack, pr, W);
    heights = r.heights; if (!r.bad.length) break;
    for (const id of r.bad) {
      const c = cables.get(id)!, next = curves.find(q => q > c.needR);
      if (next === undefined || fixed.has(id) || t === 5) { routes.delete(id); fail(pr.cables.find(q => q.id === id)!, bendIssue(pr.cables.find(q => q.id === id)!)); cables.delete(id); continue; }
      c.needR = next; routes.delete(id); tryRoute(id);
    }
  }
  unlone(routes, cables, id => runLocks.has(id)); net.build(routes); heights = assignHeights(net, routes, cables, pack, pr, W).heights;
  for (const id of order) if (!routes.has(id) && cables.has(id)) fail(pr.cables.find(c => c.id === id)!, runLocks.has(id) ? lockIssue(pr.cables.find(c => c.id === id)!) : explain(pr, net, routes, cables.get(id)!, w));
  const ch = makeChannels(net, g, pack, pr.printer, heights, new Set(), new Set());
  const around = order.reduce((a, id) => a + detour(id), 0), laid = [...net.nodeCables.keys()];
  const d: Draft = { placement: pl, mx: lat.mx, my: lat.my, avail, solid: net.solid, routes, direct, failed, heights, W, rough: { cableLength: 0, bends: 0, parts: 0, filament: 0, failed: 0, loose: 0, short: 0, tight: 0, over: 0, bare: 0, coiled: 0, homeless: 0, open: 0, untied: 0, nets: 0, cuts: 0, chan: 0, front: 0, thin: 0, around: 0, gates: 0, top: 0, fret: 0, stray: 0, mixed: 0 }, channels: ch.list, tooBig: ch.tooBig, sum };
  const rs = toRoutes(pr, d, pack);
  let loose = 0, top = 0; for (const r of routes.values()) { loose += r.a.cost + r.b.cost; top += (r.a.top ?? 0) + (r.b.top ?? 0); }
  let bare = 0, aside = 0, homeless = 0;
  if (pr.rules.hide) {
    aside = stow(pr, g, pack, d, rs, ch.list, undefined, true).reduce((a, s) => a + s.loose * ASIDE, 0); const under = new Set([...(pl.drops ?? []), ...(pl.bundles ?? []).filter(b => b.way === 'floor')].flatMap(q => q.cables));
    homeless = rs.filter(r => r.coil && !r.coil.at && !r.coil.spools.length).length;
    for (const r of rs) { if (r.coil) bare += r.coil.spools.length ? r.coil.left / 2 : r.coil.spare; if (!under.has(r.id)) [...r.startFree, ...r.endFree].forEach((q, i, l) => { if (i && q[0] === l[i - 1][0] && q[1] === l[i - 1][1] && Math.min(q[2], l[i - 1][2]) < -300) bare += Math.abs(q[2] - l[i - 1][2]); }); }
  }
  const open = rs.reduce((a, r) => a + openLength(pr, g, r, W), aside);
  const lacks = rs.map(r => ({ r, k: shortage(own.get(r.id)!, r.length, pr.rules.slack) })).filter(q => q.k);
  const ties = realBundles(rs, pl.bundles ?? []), untied = liveBundles(pr).reduce((a, b) => a + b.cables.filter(c => !bundleOf({ bundles: ties }, b.device, c.id)).length, 0);
  d.rough = { top, mixed: sides ? mixing(sides, rs).mixed * W * g.p : 0, fret: frets(), stray: order.filter(id => atop(id) > STRAY).length, chan: laid.length * W * g.p, front: laid.filter(knees).length * W * g.p, thin: frail(), around, coiled: (reels ? short().length : 0) + homeless, homeless, gates: laid.filter(n => net.exits[n]).length, bare, open, untied, short: lacks.filter(q => q.k === 2).length, tight: lacks.filter(q => q.k === 1).length, over: lacks.reduce((a, q) => a + q.r.needed - own.get(q.r.id)!.owned!, 0), cableLength: rs.reduce((a, r) => a + r.length, 0), bends: rs.reduce((a, r) => a + r.bends, 0), parts: ch.list.length, filament: ch.list.reduce((a, c) => a + c.mass, 0), loose, nets: netsOf(ch.list), cuts: ch.list.reduce((a, c) => a + (c.spec.cuts?.length ?? 0), 0), failed: failed.length + pl.issues.filter(i => i.level === 'error').length + (ch.tooBig ? 1 : 0) };
  return d;
}
/** Plecionki, przez które naprawdę idą co najmniej dwa kable. */
const realBundles = (rs: CableRoute[], l: BundleInst[]) => l.map(b => ({ ...b, cables: b.cables.filter(id => { const r = rs.find(q => q.id === id); return !!r && !r.direct && inBundle(b, [r.startFree, r.endFree]); }) })).filter(b => b.cables.length > 1).map((b, i) => ({ ...b, id: `W${i + 1}` }));
const lockIssue = (c: Cable): Issue => ({ level: 'error', code: 'lock-run', refs: [c.id], text: `“${c.name}” cannot be routed through the moved section: there is no room for corners, no free grid, or no channel capacity there.`, fix: 'Undo the move, pick another place, or remove the lock.' });
const bendIssue = (c: Cable): Issue => ({ level: 'error', code: 'bend', refs: [c.id], text: `“${c.name}” needs a ${c.minBend} mm bend radius and no corner in the catalog provides it.`, fix: 'Raise the channel height, or route this cable on its own.' });

function assignHeights(net: Net, routes: Map<string, Route>, cables: Map<string, RCable>, pack: SystemPack, pr: Project, W: number) {
  const comp = net.components(), area = new Map<number, number>(), dia = new Map<number, number>(), heights = new Map<number, number>(), bad = new Set<string>(), /** wysokość warstw kabli i przejść jednego nad drugim w najwyższym miejscu sieci */ stack = new Map<number, number>();
  const turns = new Map<number, { id: string; ar: number; needC: number }[]>(), lim = fillLimit(pr), inner = pack.channel.innerWidth(W), Hs = pack.channel.heights.filter(h => h <= maxHeight(pr, pack));
  for (const [id, r] of routes) {
    if (r.hop) continue; const c = cables.get(id)!, k = comp.get(r.nodes[0])!;
    dia.set(k, Math.max(dia.get(k) ?? 0, c.d)); area.set(k, Math.max(area.get(k) ?? 0, c.area));
    for (let i = 0; i + 1 < r.nodes.length; i++) {
      const d = net.dirOf(r.nodes[i], r.nodes[i + 1]), ar = net.edgeArea.get(net.edge(r.nodes[i], d))!; area.set(k, Math.max(area.get(k)!, ar));
      if (i) { const p = net.dirOf(r.nodes[i - 1], r.nodes[i]); if (p !== d) turns.set(k, [...(turns.get(k) ?? []), { id, ar: Math.max(ar, net.edgeArea.get(net.edge(r.nodes[i], opp(p)))!), needC: net.needC[r.nodes[i]] }]); }
    }
  }
  const need = (n: number, h: number) => { const k = comp.get(n)!; if (h > (stack.get(k) ?? 0)) stack.set(k, h); };
  for (const [e, l] of net.edgeCables) if (l.length > 1) need(e >> 1, net.pile(l));
  // kable, które się przecinają, leżą jeden na drugim: na skrzyżowaniu całe wiązki, poza nim każda taka para
  const over = new Map<number, [string[], string[]]>(); for (const [id, r] of routes) for (let i = 1; i + 1 < r.nodes.length; i++) { const n = r.nodes[i], d = net.dirOf(r.nodes[i - 1], n); if (net.mask[n] !== 15 || d !== net.dirOf(n, r.nodes[i + 1])) continue; const q = over.get(n) ?? [[], []]; q[d % 2].push(id); over.set(n, q); }
  for (const [n, [a, b]] of over) if (a.length && b.length) need(n, net.pile(a) + net.pile(b));
  for (const [n, l] of net.nodeCables) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const h = cables.get(l[i])!.d + cables.get(l[j])!.d; if (h > (stack.get(comp.get(n)!) ?? 0) && net.crossed(routes.get(l[i])!, routes.get(l[j])!)) need(n, h); }
  for (const [k, ar] of area) {
    const ok = Hs.filter(h => pack.channel.innerArea(W, h) * lim >= ar - 1e-6 && h >= dia.get(k)! + 1 && h >= (stack.get(k) ?? 0) - 1e-6), H = ok.length ? ok : [Hs[Hs.length - 1]];
    const tight = (h: number) => (turns.get(k) ?? []).filter(t => { const c = cables.get(t.id)!, oc = occupied(t.ar, h, c.d, inner); return (t.needC ? bendInC(pack.channel.curveRadius(W, t.needC), inner, oc, c.d) : bendInL(inner, oc, c.d)) < c.minBend; });
    const h = H.find(q => !tight(q).length);
    heights.set(k, h ?? H[H.length - 1]); if (h === undefined) tight(H[H.length - 1]).forEach(t => bad.add(t.id));
  }
  return { heights, bad: [...bad].sort() };
}

/** Szuka prawdziwego powodu porażki, luzując ograniczenia po kolei. */
function explain(pr: Project, net: Net, routes: Map<string, Route>, c: RCable, w: Weights): Issue {
  const cab = pr.cables.find(q => q.id === c.id)!, A = deviceName(pr, cab.from.device), B = deviceName(pr, cab.to.device), refs = [c.id];
  const reach = (avoid: boolean) => { const goal = new Set(c.ends.map(e => e.n)), st = c.starts.map(s => s.n), seen = new Set(st); while (st.length) { const n = st.pop()!; if (goal.has(n)) return true; for (let d = 0; d < 4; d++) { const m = net.step(n, d); if (m >= 0 && net.avail[m] && !seen.has(m) && !(avoid && c.avoid?.[m])) { seen.add(m); st.push(m); } } } return false; };
  if (!reach(false)) return { level: 'error', code: 'blocked', refs, text: `The grid does not connect “${A}” to “${B}”: obstacles, devices or removed cells break it.`, fix: 'Restore a passage at least one cell wide or move the obstacle.' };
  if (!reach(true)) return { level: 'error', code: 'avoid', refs, text: `An avoid area completely cuts off “${cab.name}”.`, fix: 'Shrink that area or turn it off for this cable.' };
  net.build([]); const alone = net.route(c, w); net.build(routes);
  if (alone) return { level: 'error', code: 'crowded', refs, text: `There is no room for “${cab.name}” next to the other cables under the current rules.`, fix: 'Allow cables to share channels, raise the channel height or fill, or add a grommet.' };
  return { level: 'error', code: 'geometry', refs, text: `Real corner parts do not fit between “${A}” and “${B}” (each needs a straight cell on both sides${cab.via.length ? ', and the route has forced points' : ''}).`, fix: 'Move the devices 2–3 cells apart or away from the obstacle.' };
}

function toRoutes(pr: Project, d: Draft, pack: SystemPack): CableRoute[] {
  const { mx, W } = d, P = W * pack.pitch;
  return pr.cables.flatMap((c): CableRoute[] => {
    const dp = d.direct.get(c.id);
    if (dp) { const l = polyLen(dp.path); return [{ id: c.id, direct: true, why: dp.why, coil: null, nodes: [], startFree: dp.path, endFree: [], exitA: null, exitB: null, length: l, channelLength: 0, bends: 0, needed: l + 2 * pr.rules.slack }]; }
    const r = d.routes.get(c.id); if (!r) return [];
    if (r.hop) { // bez kanału: oba końce spotykają się w połowie drogi, a gdy coś stoi na wprost, w polu znalezionym przez router
      const A = r.a.path.slice(0, -1), B = r.b.path.slice(0, -1).reverse(), p = A[A.length - 1], q = B[0], rest = [...d.placement.placed.values()].flatMap(at => { const o = pr.devices.find(v => v.id === at.id)!; const own = [c.from, c.to].find(e => e.device === o.id); /* własny sprzęt też zagradza drogę, chyba że gniazdo jest od spodu */ return o.zone === 'under' && (!own || o.ports.find(v => v.id === own.port)?.side !== 'bottom') ? [{ d: o, at }] : []; });
      const m = clearLine(pr, rest)(p[0], p[1], q[0], q[1]) ? p.map((v, k) => (v + q[k]) / 2) as P3 : r.a.path[A.length], s = [...A, m], e = [m, ...B], l = polyLen(s) + polyLen(e);
      return [{ id: c.id, direct: false, why: null, coil: null, nodes: [], startFree: s, endFree: e, exitA: null, exitB: null, length: l, channelLength: 0, bends: 0, needed: l + 2 * pr.rules.slack }];
    }
    let bends = 0; for (let i = 1; i + 1 < r.nodes.length; i++) if (r.nodes[i] - r.nodes[i - 1] !== r.nodes[i + 1] - r.nodes[i]) bends++;
    const cl = (r.nodes.length - 1) * P, l = cl + polyLen(r.a.path) + polyLen(r.b.path), org = (n: number): Cell => [(n % mx) * W, ((n / mx) | 0) * W];
    return [{ id: c.id, direct: false, why: null, coil: null, nodes: r.nodes.map(org), startFree: r.a.path, endFree: [...r.b.path].reverse(), exitA: org(r.nodes[0]), exitB: org(r.nodes[r.nodes.length - 1]), length: l, channelLength: cl, bends, needed: l + 2 * pr.rules.slack }];
  });
}

/** Zbiera szpule stojące na trasach, dostawia obok te, które się na trasie nie zmieściły, i nawija na nie nadmiar. Reszta zostaje w luźnym zwoju na opasce. */
function stow(pr: Project, g: Grid, pack: SystemPack, d: Pick<Draft, 'placement' | 'routes' | 'W'>, routes: CableRoute[], channels: ChannelInst[], allow?: (k: number) => boolean, /** szkic: jedna próba ustawienia szpul zamiast wielu kolejności */ quick = false): SpoolInst[] {
  const at = new Map(routes.map(r => [r.id, (d.routes.get(r.id)?.spools ?? []).map(p => laidSpool(pack, g, p, r.id))])), busy = busyCells(g, d.placement, [...channels, ...[...at.values()].flat()], allow), end = new Map<string, 'a' | 'b'>();
  const { spools: aside, why } = pr.rules.hide ? planSpools(pr, g, pack, d.placement, routes, channels, d.W, busy, new Map([...at].filter(q => q[1].length)), quick) : { spools: [], why: new Map<string, Coil['why']>() };
  for (const q of aside) { at.set(q.s.cable, [q.s]); end.set(q.s.cable, q.end); }
  const all = [...at.values()].flat(), cell = (c: Cell) => c[1] * g.nx + c[0]; [...all].sort((a, b) => b.at[1] - a.at[1] || b.at[0] - a.at[0]).forEach((s, i) => { s.id = `S${i + 1}`; });
  for (const s of all) if (s.inline) { const row = new Set(s.cells.slice(0, s.spec.n).map(cell)); s.pass = routes.filter(r => r.id !== s.cable && r.nodes.some(n => row.has(cell(n)))).map(r => r.id); }
  for (const r of routes) { const l = at.get(r.id)!, c = pr.cables.find(q => q.id === r.id)!; if (l.length) r.coil = windCoil(pr, pack, g, l, c, c.owned! - r.needed, end.get(r.id)); }
  // numery uchwytów są takie same jak w `finish`
  const hold = new Map<number, { id: string; cables: string[] }>(); if (!quick) { for (const c of channels) for (const q of c.cells) hold.set(cell(q), c); let n = 0; for (const p of d.placement.placed.values()) p.holder?.parts.forEach(({ rect }) => { n++; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (overlap(rect, cellRect(g, i, j), 0.5)) hold.set(j * g.nx + i, { id: `U${n}`, cables: [] }); }); }
  planCoils(pr, g, routes, busy, d.W, quick ? null : hold); for (const r of routes) if (r.coil && !r.coil.spools.length) r.coil.why = why.get(r.id) ?? null;
  return all.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

function finish(pr: Project, g: Grid, pack: SystemPack, d: Draft, pref: Preference, id: string, cache: Map<string, PlateInst[]>): Solution {
  pr = wired(pr, d.placement); const okCell = (k: number) => g.s[k] === OK;
  const holders: HolderInst[] = []; const placed = [...d.placement.placed.values()];
  for (const p of placed) p.holder?.parts.forEach(q => holders.push({ id: `U${holders.length + 1}`, device: p.id, spec: p.holder!.spec, pair: p.holder!.pair, rect: q.rect, closed: q.closed, snaps: q.holes.map(([x, y]) => [Math.round((x - g.ox) / g.p - 0.5), Math.round((y - g.oy) / g.p - 0.5)] as Cell), mass: pack.holder.mass(p.holder!.spec) }));
  const drops = (d.placement.drops ?? []).map(q => ({ ...q, cables: q.cables.filter(id => { const r = d.routes.get(id), x = q.rect.x + q.rect.w / 2, y = q.rect.y + q.rect.d / 2; return !!r && [...r.a.path, ...r.b.path].some(p => p[2] === q.foot && p[0] === x && p[1] === y); }) })).filter(q => q.cables.length).map((q, i) => ({ ...q, id: `Z${i + 1}` }));
  // szpule stoją obok kanałów, więc siatka musi sięgać także pod nie
  const early = stow(pr, g, pack, d, toRoutes(pr, d, pack), d.channels);
  let cells = new Set<number>(); for (let k = 0; k < g.s.length; k++) if (okCell(k)) cells.add(k);
  if (pr.rules.minimalGrid) {
    const need = new Set<number>(); d.channels.forEach(c => c.cells.forEach(([i, j]) => need.add(j * g.nx + i)));
    holders.forEach(h => h.snaps.forEach(([i, j]) => need.add(j * g.nx + i)));
    early.forEach(s => s.cells.forEach(([i, j]) => need.add(j * g.nx + i)));
    cells = minimalCells(g, need, okCell);
  }
  const cut = () => { const ck = [...cells].sort((a, b) => a - b).join(), p = cache.get(ck) ?? makePlates(g, (i, j) => cells.has(j * g.nx + i), pack, pr.printer); cache.set(ck, p); return p; };
  // skrawki, których nie da się przykręcić i które niczego nie trzymają, tylko by przeszkadzały
  const held = new Set<number>(); [...d.channels, ...holders].forEach(c => c.snaps.forEach(([i, j]) => held.add(j * g.nx + i))); [...d.channels, ...early].forEach(c => c.cells.forEach(([i, j]) => held.add(j * g.nx + i)));
  let plates = cut(), skipped = 0;
  // oszczędna siatka: samotna płytka 2 × 2 ma jeden otwór na wkręt, więc za małe płytki rosną, dopóki to pomaga
  if (pr.rules.minimalGrid) {
    const slim = thinCells(g, okCell), weak = () => plates.filter(p => p.screws.length < pack.plate.minScrews), /* w przejściu na jedno pole nie ma jak urosnąć */ grow = () => weak().filter(p => { for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) if (slim[(p.j + b) * g.nx + p.i + a]) return false; return true; }), first = { cells, plates }; let best = { ...first, n: weak().length };
    // najpierw płytka rośnie w wolne miejsce, a gdy to nie pomaga, kosztem sąsiadów
    for (const foreign of [4, 1, 0]) {
      if (!best.n) break; ({ cells, plates } = first);
      for (let t = 0; t < 8; t++) {
        const more = firmCells(g, cells, grow(), okCell, pack.plate.minScrews, foreign); if (more.size === cells.size) break;
        cells = more; plates = cut(); const n = weak().length; if (n < best.n) best = { cells, plates, n }; if (!n) break;
      }
    }
    cells = new Set(best.cells); plates = best.plates;
  }
  for (let t = 0; t < 4; t++) {
    const bad = plates.filter(p => { if (p.screws.length >= pack.plate.minScrews) return false; for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) if (held.has((p.j + b) * g.nx + p.i + a)) return false; return true; });
    if (!bad.length || bad.length === plates.length) break;
    for (const p of bad) for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) { cells.delete((p.j + b) * g.nx + p.i + a); skipped++; }
    plates = cut();
  }
  // łączenia kanałów omijają szwy pełnej siatki także w oszczędnej: obie pokazują ten sam układ z tych samych części
  const kept = cells; cells = new Set<number>(); for (let k = 0; k < g.s.length; k++) if (okCell(k)) cells.add(k); const whole = cut(); cells = kept;
  const own = new Map<string, string>(); whole.forEach(p => { for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) own.set(`${p.i + a},${p.j + b}`, p.id); });
  const sx = new Set<string>(), sy = new Set<string>(); for (const [k, v] of own) { const [i, j] = k.split(',').map(Number); if (own.get(`${i - 1},${j}`) !== v) sx.add(k); if (own.get(`${i},${j - 1}`) !== v) sy.add(k); }
  const ch = makeChannels(netOf(pr, pack, d), g, pack, pr.printer, d.heights, sx, sy), routes = toRoutes(pr, d, pack), spools = stow(pr, g, pack, d, routes, ch.list, k => cells.has(k));
  const bundles = realBundles(routes, d.placement.bundles ?? []), bom = makeBom(pack, plates, ch.list, holders, drops, spools, bundles, pr.desk.thickness);
  const issues: Issue[] = [...gridIssues(pr, g, pack), ...d.placement.issues, ...projectSafety(pr), ...resultSafety(pr, routes, plates, pack), ...bundleIssues(pr, bundles, d.placement.left as Map<string, Left> | undefined)];
  for (const c of ch.list) if (c.spec.cuts?.length) issues.push({ level: 'info', code: 'cut', refs: [c.id], text: `In ${c.id} a cable enters through a side cutout because a T does not fit there.`, fix: 'Move the device 2–3 cells away from that channel and route again.' });
  const stray = routes.filter(r => !r.direct).map(r => ({ c: pr.cables.find(c => c.id === r.id)!, ...astray(pr, r) })), above = stray.filter(q => q.top > TOP_SAY).map(q => q.c), rim = stray.filter(q => q.edge > TOP_SAY).map(q => q.c);
  if (above.length) issues.push({ level: 'info', code: 'on-desk', refs: above.map(c => c.id), text: `Partly on top of the desk: ${above.map(c => `“${c.name}”`).join(', ')}. There is no convenient way for them underneath.`, fix: 'Move the desk away from the wall, or add a grommet near the device.' });
  if (rim.length) issues.push({ level: 'info', code: 'behind-edge', refs: rim.map(c => c.id), text: `A longer stretch runs behind the edge of the desk, outside the channels: ${rim.map(c => `“${c.name}”`).join(', ')}. They do not lie on the desk, but underneath they are too short or have no way through.`, fix: 'Clip them to the edge. To hide them, use longer cables or move the strip and other gear away from the rear edge.' });
  const slung = [...d.routes].filter(([, r]) => Math.max(hangs(r.a), hangs(r.b)) > HANG_SAY).map(([id]) => pr.cables.find(c => c.id === id)!);
  if (slung.length) issues.push({ level: 'info', code: 'hanging', refs: slung.map(c => c.id), text: `A longer stretch hangs loose under the desk: ${slung.map(c => `“${c.name}”`).join(', ')}.`, fix: 'These cables are too short to follow a channel, or there is no room for them there. Use longer ones or move the devices closer.' });
  const aside = routes.filter(r => sideExit(pr, r)).map(r => pr.cables.find(c => c.id === r.id)!);
  if (aside.length) issues.push({ level: 'info', code: 'side-exit', refs: aside.map(c => c.id), text: `Leaving over the side edge of the desk: ${aside.map(c => `“${c.name}”`).join(', ')}.`, fix: 'If that side of the desk is against a wall, leave a gap the plug can pass through.' });
  // bez osłony zostają kable, których długość na nią nie pozwala
  const lone = !pr.rules.hide ? [] : routes.filter(r => { const c = pr.cables.find(q => q.id === r.id)!, off = [c.from, c.to].filter(e => { const z = pr.devices.find(q => q.id === e.device)?.zone; return z === 'floor' || z === 'wall'; }).length; return off === 1 && c.owned !== null && c.way !== 'free' && !drops.some(q => q.cables.includes(c.id)) && !bundles.some(q => q.way === 'floor' && q.cables.includes(c.id)) && [...r.startFree, ...r.endFree].some(p => p[2] < -300); }).map(r => pr.cables.find(c => c.id === r.id)!);
  if (lone.length) issues.push({ level: 'info', code: 'drop-short', refs: lone.map(c => c.id), text: `No sleeve down to the floor for: ${lone.map(c => `“${c.name}”`).join(', ')}. These cables are too short for a shared sleeve, or there is no room for one.`, fix: 'With a longer cable they can be hidden.' });
  if (skipped && !pr.rules.minimalGrid) issues.push({ level: 'info', code: 'skipped', text: `Skipped ${skipped} cells in narrow strips that cannot be screwed on.` });
  if (ch.tooBig) issues.push({ level: 'error', code: 'printer', text: `The printer is too small for “${ch.tooBig}”.`, fix: 'Check the bed size and margin, or pick a larger printer.' });
  if (!plates.length && cells.size) issues.push({ level: 'error', code: 'printer-plate', text: 'Not even the smallest plate fits this printer.' });
  for (const q of pr.rules.pairs) if (q.rule === 'together') {
    const a = routes.find(r => r.id === q.a), b = routes.find(r => r.id === q.b); if (!a || !b || a.direct || b.direct) continue;
    const s = new Set(a.nodes.map(String)), shared = b.nodes.filter(n => s.has(String(n))).length;
    if (shared < 2) issues.push({ level: 'warn', code: 'not-together', refs: [q.a, q.b], text: `“${pr.cables.find(c => c.id === q.a)?.name}” and “${pr.cables.find(c => c.id === q.b)?.name}” should run together but their routes do not overlap.`, fix: 'Add a shared waypoint to both cables.' });
  }
  const sys = pack.channel, longest = Math.max(0, ...ch.list.map(c => sys.outerHeight(c.spec.h)), ...spools.map(() => pack.spool!.height));
  if (longest) issues.push({ level: 'info', code: 'depth', text: `The lowest point of the cable parts is ${mm(pack.plate.thickness + sys.standoff + longest)} below the desktop.` });
  const metrics: Metrics = { cableLength: routes.reduce((s, r) => s + r.length, 0), bends: routes.reduce((s, r) => s + r.bends, 0), parts: plates.length + ch.list.length + holders.length + spools.length, filament: bom.reduce((s, r) => s + r.mass * r.qty, 0) };
  const nx = g.nx, ok = !d.failed.length && !issues.some(i => i.level === 'error' && ['device-pinned', 'device-place', 'holder-size', 'printer', 'printer-plate', 'grid-empty', 'too-short'].includes(i.code));
  return { id, lean: pr.rules.minimalGrid, twin: null, title: d.W > 1 ? 'Wide, flat channels' : PREF_TITLE[pref], preference: pref, width: d.W, ok, devices: placed, routes, channels: ch.list, plates, holders, spools, drops, bundles, cells: [...cells].sort((a, b) => a - b).map(k => [k % nx, (k / nx) | 0] as Cell), issues, failed: d.failed, metrics, warnings: issues.filter(i => i.level !== 'info').length, exposed: d.rough.top + d.rough.open, bom, ...(d.placement.ports ? { ports: d.placement.ports } : {}) };
}

export function solve(pr: Project, onProgress: (p: number) => void = () => {}, seeds = SEEDS): SolveResult {
  const pack = getSystem(pr.system);
  return solveWith(pr, pack, onProgress, seeds);
}
/** Ile milimetrów kabla i kanału jest na widoku: na blacie i przy kolanach. Kabel wypięty z plecionki liczy się jak zabłąkany. */
const plainOf = (d: Draft) => d.rough.top + d.rough.front * d.W + (d.rough.stray + d.rough.untied) * ASTOP;
/** Szkice z kompletem kabli, w których najmniej kabla leży na wierzchu i najmniej kanału jest przy kolanach. */
function tidyOnly(l: Draft[]): Draft[] {
  const lacking = (d: Draft) => d.rough.failed * 1000 + d.rough.short, fewest = Math.min(...l.map(lacking)), whole = l.filter(d => lacking(d) === fewest);
  const low = PLAIN_ROOM + Math.min(...whole.map(plainOf)); return whole.filter(d => plainOf(d) <= low);
}
/** Kilka wyraźnie różnych miejsc dla jednego urządzenia, gdy cała reszta stoi jak w układzie d. */
function places(pr: Project, g: Grid, pack: SystemPack, d: Draft, id: string): Place['p'][] {
  const now = d.placement.placed.get(id), area = pr.devices.find(q => q.id === id)!.area, rest = new Map([...d.placement.placed].filter(([k]) => k !== id)), seen: Place[] = []; placeDevices(pr, g, pack, 0, rest, seen);
  const top = g.oy + g.ny * g.p, out: Place['p'][] = now ? [now] : [], far = (a: Place['p'], b: Place['p']) => a.rot !== b.rot || Math.hypot(a.outer.x - b.outer.x, a.outer.y - b.outer.y) >= APART;
  // rejon wskazała osoba, więc sprzęt nigdy nie oddala się od niego bardziej niż teraz
  const off = (q: Place['p']) => (area && !inArea(pr, q.outer, area) ? areaGap(pr, q.outer, area) : 0), most = now ? off(now) : Infinity;
  // przy samej krawędzi próbujemy też tego samego miejsca odsuniętego o rząd i o dwa: tyle wystarczy, żeby kanały przeszły z tyłu
  if (now && top - now.outer.y - now.outer.d < 2 * g.p) for (const k of [1, 2]) { const q = seen.find(({ p }) => p.rot === now.rot && Math.abs(p.outer.x - now.outer.x) < g.p / 2 && Math.abs(p.outer.y + k * g.p - now.outer.y) < g.p / 2)?.p; if (q && off(q) <= most) out.push(q); }
  for (const { p } of seen.sort((a, b) => a.s - b.s)) { if (out.length > PLACES) break; if (off(p) <= most && out.every(q => far(p, q))) out.push(p); } return now ? out.slice(1) : out;
}
/** Zlecenie dla workera: szkic od zera, szlif gotowego szkicu albo układ po przestawieniu sprzętu. Szlif i przestawienie oddają szkic tylko wtedy, gdy ma mniej punktów niż `score`. */
export type Job = { t: 'sketch'; p: Preference; W: number; seed: number }
  | { t: 'polish'; p: Preference; W: number; seed: number; placement: Placement; routes: Map<string, Route>; room: number; score: number }
  | { t: 'shift'; p: Preference; W: number; seed: number; old: Old; score: number; placed: Placement['placed']; /** kable zostają w gniazdach z projektu */ stick: boolean; /** inne gniazda: układ zawsze najpierw szlifujemy */ fresh?: boolean; /** układ bez kompletu w plecionce: spięty na nowo najpierw szlifujemy */ slack?: Pick<Rough, 'untied' | 'failed' | 'short'>; /** więcej uwag do ustawienia od razu skreśla próbę */ most: number; way?: number };
export type Made = Draft | null;
/** Wykonuje zlecenia dla jednego projektu. Wynik zależy tylko od zlecenia, więc nieważne, gdzie i w jakiej kolejności powstał. */
export function workshop(pr: Project, pack: SystemPack): (j: Job) => Made {
  const g = buildGrid(pr, pack), placements: Placement[] = [];
  return j => {
    if (j.t === 'sketch') return draft(pr, g, pack, j.W, j.p, j.seed, placements[j.seed] ??= placeDevices(pr, g, pack, j.seed, undefined, undefined, j.seed % 2 === 1));
    const better = (d: Draft) => (scoreOf(j.p, d.rough) < j.score ? d : null);
    if (j.t === 'polish') return better(attempt(pr, g, pack, j.W, j.p, j.seed, j.placement, j.routes, j.room));
    const pl = placeDevices(pr, g, pack, 0, j.placed, undefined, j.stick); if (pl.issues.length > j.most) return null;
    const d = draft(pr, g, pack, j.W, j.p, j.seed, pl, j.old, j.way), m = j.slack;
    // układ po zmianie gniazd albo spięciu jest jeszcze surowy, a porównujemy go z dopracowanym, więc najpierw go szlifujemy
    if (j.fresh || (m && d.rough.untied < m.untied && d.rough.failed <= m.failed && d.rough.short <= m.short)) { const q = attempt(pr, g, pack, j.W, j.p, j.seed, d.placement, d.routes); q.shed = d.shed; q.ties = d.ties; if (scoreOf(j.p, q.rough) < scoreOf(j.p, d.rough)) return better(q); }
    return better(d);
  };
}
/** Przestawia sprzęt, któremu miejsce wybiera aplikacja, i przejścia plecionek, a ich kable układa od nowa. Zostaje tylko to, co poprawia cały układ.
 * Próby idą naprzód od tego samego układu, a liczy się pierwsza przyjęta: dalsze przepadają i zaczynają się od nowa już od niej. */
function* settle(pr: Project, g: Grid, pack: SystemPack, d: Draft, p: Preference, seed: number, limit: number, tick: (part: number) => void = () => {}): Stage<Job, Made, Draft> {
  type Try = { placed: Placement['placed']; most?: number; old?: Old; way?: number; stick?: boolean; slack?: Rough; fresh?: boolean; /** nie liczy się do limitu prób */ free?: boolean } | null; let best = d, shots = 0;
  const own = pr.devices.filter(q => q.zone === 'under' && !q.pinned && d.placement.placed.has(q.id) && pr.cables.some(c => c.from.device === q.id || c.to.device === q.id)), stay = () => best.placement.placed;
  /** Miejsca dla jednego urządzenia wybieramy raz, przy pierwszej z jego prób. */
  const gear = (id: string) => { let l: Place['p'][] = []; return (n: number): Try => { if (!n) l = places(pr, g, pack, best, id); return n < l.length ? { placed: new Map(stay()).set(id, l[n]), most: d.placement.issues.length } : null; }; };
  // gniazda listwy według kierunku kabli albo te z projektu: szacunek z ustawienia bywa gorszy, gdy kable zagradzają sobie drogę, więc rozstrzyga cały układ
  const flip = (n: number): Try => { const { ports, stick } = best.placement; return !n && (ports || placeDevices(pr, g, pack, 0, stay(), undefined, !stick).ports) ? { placed: stay(), stick: !stick, free: true } : null; };
  // plecionka zdjęta w szkicu mogła przegrać tylko z ustawieniem sprzętu, więc próbujemy spiąć ją z powrotem
  const retie = (v: number): Try => (v < WAYS && best.shed?.loose.size ? { placed: stay(), slack: best.rough, old: { routes: best.routes, sum: best.sum, ties: best.ties, shed: { skip: best.shed.skip, loose: new Set() } }, way: Array.from({ length: pr.bundles.length }, (_, k) => v * WAYS ** k).reduce((a, b) => a + b, 0) } : null);
  const reroute = (n: number): Try => { const k = Math.floor(n / (WAYS - 1)), v = 1 + n % (WAYS - 1); if (v === 1 && k >= (best.placement.bundles?.length ?? 0)) return null; const unit = WAYS ** k, now = best.ties ?? 0, digit = Math.floor(now / unit) % WAYS; return { placed: stay(), way: now + ((digit + v) % WAYS - digit) * unit }; };
  /** Rodzaje prób po kolei, plecionki przed sprzętem, bo wybrała je osoba, a prób jest ograniczona liczba: każdy daje n-tą próbę od obecnego układu albo null, gdy się skończyły. */
  const kinds = [flip, retie, ...own.map(q => gear(q.id)), reroute];
  for (;;) {
    const was = best; let at = { kind: 0, n: 0 }, hit = true;
    while (hit) {
      hit = false; const after: { kind: number; n: number; free?: boolean }[] = [], from = at;
      const jobs = function* (): Generator<Job> {
        for (let { kind, n } = from, left = limit - shots; kind < kinds.length && left > 0;) {
          const q = kinds[kind](n); if (!q) { kind++; n = 0; continue; } after.push({ kind, n: ++n, free: q.free }); if (!q.free) left--;
          yield { t: 'shift', p, W: d.W, seed, old: q.old ?? { routes: best.routes, sum: best.sum, shed: best.shed, ties: best.ties }, score: scoreOf(p, best.rough) - 1, placed: q.placed, stick: q.stick ?? best.placement.stick, fresh: q.fresh || q.stick !== undefined, slack: q.slack && { untied: q.slack.untied, failed: q.slack.failed, short: q.slack.short }, most: q.most ?? Infinity, way: q.way };
        }
      };
      yield { jobs: jobs(), take: (t: Made) => { const done = after.shift()!; at = done; if (!done.free) tick(++shots / limit); if (t) { best = t; hit = true; } return hit; } };
    }
    if (best === was || shots >= limit) return best;
  }
}
/** O tyle razy mniej części albo filamentu to już wyraźna różnica, a układ z oceną gorszą najwyżej tyle razy jest dla celu osoby podobny. */
const CLEAR = 0.9, ALIKE = 1.1;
/** Tyle najlepszych szkiców składamy do końca, żeby wybrać spośród nich pierwszy układ, o ile ocena jest gorsza najwyżej tyle razy. */
const PEEK = 8, CLOSE = 1.04;
/** Który z gotowych układów pokazać jako najlepszy. Pierwszy, ułożony pod cel osoby, zostaje, chyba że inny o podobnej albo lepszej ocenie `score` ma wyraźnie mniej ostrzeżeń, części lub filamentu, a żadnej z tych rzeczy ani widocznego kabla więcej. Liczą się obie siatki, bo ich przełączenie nie układa kabli od nowa, ale wyraźna różnica wystarczy w jednej: w pełnej siatce płytki przesłaniają każdą oszczędność na kanałach. */
export function firstOf(l: Solution[], score: number[]): number {
  const both = (s: Solution) => (s.twin ? [s, s.twin] : [s]), all = (a: Solution, b: Solution, f: (a: Solution, b: Solution) => boolean) => both(a).every((q, i) => f(q, both(b)[i] ?? b));
  let k = 0;
  for (let i = 1; i < l.length; i++) {
    const a = l[i], b = l[k]; if (a.failed.length > b.failed.length || Number(a.ok) < Number(b.ok) || !all(a, b, (p, q) => p.warnings <= q.warnings) || a.exposed > b.exposed * ALIKE + STRAY) continue;
    const less = all(a, b, (p, q) => p.metrics.parts <= q.metrics.parts && p.metrics.filament <= q.metrics.filament), clear = !all(a, b, (p, q) => p.warnings >= q.warnings && p.metrics.parts > q.metrics.parts * CLEAR && p.metrics.filament > q.metrics.filament * CLEAR);
    if (less && clear && score[i] <= score[k] * ALIKE) k = i;
  }
  return k;
}
/** Nazwa ma mówić, czym układ naprawdę różni się od pozostałych: najpierw jego własny cel, potem inna rzecz, w której jest najlepszy, także z drugą siatką. Nazwy się nie powtarzają. */
export function nameThem(l: Solution[]) {
  const taken = new Set<string>(), least = (v: Solution, p: Preference, by: number) => { const k = (s: Solution) => goalOf(p, s.metrics, netsOf(s.channels)); return l.every(o => o === v || (k(v) < k(o) + by && (!v.twin || !o.twin || k(v.twin) < k(o.twin) + by))); };
  for (const v of l) {
    const names = [...(v.width > 1 ? ['Wide, flat channels'] : least(v, v.preference, 0.5) ? [PREF_TITLE[v.preference]] : []), ...(['easy', 'shortest', 'bends', 'filament', 'tidy'] as const).filter(p => least(v, p, -0.5)).map(p => (p === 'easy' ? 'Fewest parts' : PREF_TITLE[p])), 'Balanced layout', 'Another layout', ...l.map((_, i) => `Another layout ${i + 2}`)];
    v.title = names.find(q => !taken.has(q))!; taken.add(v.title); if (v.twin) v.twin.title = v.title;
  }
}
export const solveWith = (pr: Project, pack: SystemPack, onProgress: (p: number) => void = () => {}, seeds = SEEDS): SolveResult => run(solveStages(pr, pack, onProgress, seeds), workshop(pr, pack));
/** Cały układ jako etapy ze zleceniami. Liczy je `run` po kolei albo `Pool` w kilku workerach naraz. */
export function* solveStages(pr: Project, pack: SystemPack, onProgress: (p: number) => void = () => {}, seeds = SEEDS): Stage<Job, Made, SolveResult> {
  const g = buildGrid(pr, pack), base = [...gridIssues(pr, g, pack), ...projectSafety(pr)];
  if (!g.s.some(v => v === OK)) return { solutions: [], issues: base };
  const first = pr.rules.preference, prefs = [first, ...(['tidy', 'shortest', 'filament', 'bends', 'easy'] as Preference[]).filter(p => p !== first)];
  const lockW = pr.locks[0]?.w;
  const plan = lockW ? prefs.slice(0, 3).map(p => ({ p, W: lockW })) : [...prefs.map(p => ({ p, W: 1 })), ...pack.channel.widths.filter(w => w > 1).slice(0, 1).map(W => ({ p: first, W }))];
  /** Pasek postępu: dana część etapu między `a` i `b`. Nigdy się nie cofa, choć próby policzone naprzód mogą przepaść. */
  let shownPart = 0; const bar = (a: number, b: number) => (part: number) => { const v = a + (b - a) * Math.min(1, part); if (v > shownPart) onProgress(shownPart = v); };
  const pool: Draft[] = [], plateCache = new Map<string, PlateInst[]>();
  const sketches = plan.flatMap(({ p, W }) => Array.from({ length: seeds }, (_, seed): Job => ({ t: 'sketch', p, W, seed }))), drawn = bar(0, 0.45);
  yield { jobs: sketches, take: (d: Draft) => { pool.push(d); }, tick: n => drawn(n / sketches.length) };
  const cellsOf = (d: Draft) => new Set(d.channels.flatMap(c => c.cells.map(String)));
  const same = (a: Set<string>, b: Set<string>) => { let k = 0; a.forEach(x => { if (b.has(x)) k++; }); return a.size + b.size === 0 ? 1 : k / (a.size + b.size - k); };
  // kilka najlepszych szkiców szlifujemy dłużej
  // tylko spośród tych, które przejdą przez sito poniżej: szlifowanie szkicu z kanałem przy kolanach idzie na marne
  const finest = tidyOnly(pool.filter(d => d.W === (lockW ?? 1))).sort((a, b) => scoreOf(first, a.rough) - scoreOf(first, b.rough)).slice(0, Math.min(BEST, Math.ceil(seeds / 2))), polished = new Set<Draft>();
  const room = PLAIN_ROOM + Math.min(...finest.map(plainOf));
  /** Szlif szkicu: lepszy szkic albo null. */
  const finer = function* (d: Draft, p: Preference, seed: number): Stage<Job, Made, Made> {
    polished.add(d); let q: Made = null; yield { jobs: [{ t: 'polish', p, W: d.W, seed, placement: d.placement, routes: d.routes, room, score: scoreOf(p, d.rough) }], take: (o: Made) => { q = o; } };
    if (q) { (q as Draft).shed = d.shed; (q as Draft).ties = d.ties; polished.add(q); } return q;
  };
  const low = (a: Draft, b: Draft) => scoreOf(first, a.rough) - scoreOf(first, b.rough), ripe: Draft[] = [], ground = bar(0.45, 0.5);
  yield { jobs: finest.map((d, i) => finer(d, first, seeds + i)), take: (q: Made, i) => { if (q) pool.push(q); ripe.push(q ?? finest[i]); }, tick: n => ground(n / finest.length) }; ripe.sort(low);
  // liczba prób zależy od zadanego nakładu pracy tak samo jak liczba szkiców
  const taste = Math.ceil(TASTE * Math.min(1, seeds / SEEDS)), shots = Math.ceil(SHOTS * Math.min(1, seeds / SEEDS));
  // sprzęt bez stałego miejsca przestawiamy razem z kablami: kilka szkiców dostaje krótką próbę, a najlepszy z nich resztę czasu
  /** Kolejne coraz lepsze szkice po przestawieniu sprzętu, od d; ostatni jest najlepszy. */
  const shift = function* (d: Draft, seed: number, limit: number, tick: (part: number) => void): Stage<Job, Made, Draft[]> { const q = yield* settle(pr, g, pack, d, first, seed, limit, tick); tick(1); if (q === d) return [d]; const f = yield* finer(q, first, seed); return f ? [d, q, f] : [d, q]; };
  const movers = ripe.slice(0, Math.min(MOVERS, seeds)), tried: Draft[] = [], parts = movers.map(() => 0), tasted = bar(0.5, 0.75);
  yield { jobs: movers.map((d, i) => shift(d, seeds + i, taste, part => { parts[i] = part; tasted(parts.reduce((a, b) => a + b, 0) / parts.length); })), take: (l: Draft[]) => { pool.push(...l.slice(1)); tried.push(l[l.length - 1]); } }; tried.sort(low);
  if (tried.length) { const l = yield* shift(tried[0], seeds + BEST, shots, bar(0.75, 0.9)); pool.push(...l.slice(1)); let d = l[l.length - 1]; for (let k = 1; k <= LAST; k++) { const q = yield* finer(d, first, seeds + BEST + k); if (q) pool.push(d = q); } } bar(0, 0.92)(1);
  // dla każdego celu najlepszy szkic ze wszystkich prób, wyraźnie inny od już pokazanych i nie gorszy od nich pod każdym względem
  // najpierw komplet kabli, potem jak najmniej takich, które nie sięgają
  const worst = (d: Draft) => d.rough.failed * 1000 + d.rough.short, fewest = Math.min(...pool.map(worst)), size = (d: Draft) => d.rough.chan * d.W + d.rough.around + d.rough.top, out: Solution[] = [], shown: { d: Draft; c: Set<string> }[] = [];
  // trasy nie zależą od siatki, więc ten sam układ od razu dostaje też drugą: pełną albo oszczędną
  const other: Project = { ...pr, rules: { ...pr.rules, minimalGrid: !pr.rules.minimalGrid } };
  const beaten = (d: Draft) => shown.some(o => (['cableLength', 'bends', 'parts', 'filament', 'nets', 'cuts'] as const).every(k => o.d.rough[k] <= d.rough[k] + 1e-6));
  /** Chowa zapas mniej więcej tak dobrze jak najlepszy układ. */
  const hides = (d: Draft) => d.rough.bare <= shown[0].d.rough.bare + COIL_FROM;
  // porównujemy tylko z układami, które chowają tyle samo: bez szpul łatwo o krótkie kanały
  const compact = () => SPARE_ROOM + SPRAWL * Math.min(...pool.filter(d => worst(d) === fewest && hides(d)).map(size));
  // kabel na blacie i kanał przy kolanach odpadają od razu, jeśli znamy układ bez nich
  const neat = new Set(tidyOnly(pool));
  /** Pokazuje szkic, jeśli wyraźnie różni się od pokazanych i nie jest od nich gorszy pod każdym względem. */
  const show = (d: Draft, p: Preference, strict: boolean) => {
    const c = cellsOf(d); if (shown.some(t => same(c, t.c) > 0.75) || (out.length && (!hides(d) || scoreOf(first, d.rough) > WORSE * scoreOf(first, shown[0].d.rough) || size(d) > compact())) || (strict && beaten(d))) return false;
    shown.push({ d, c }); const id = `v${out.length + 1}`; out.push({ ...finish(pr, g, pack, d, p, id, plateCache), twin: finish(other, g, pack, d, p, id, plateCache) }); return true;
  };
  // szkic nie zna płytek ani ostrzeżeń, więc spośród prawie równych najlepszemu bierzemy ten, który po złożeniu ma ich najmniej
  const lead = [...neat].filter(d => d.W === plan[0].W).sort(low), close = lead.filter(d => scoreOf(first, d.rough) <= scoreOf(first, lead[0].rough) * CLOSE && d.rough.nets <= lead[0].rough.nets && d.rough.around <= lead[0].rough.around + LOOP).slice(0, PEEK);
  if (close.length > 1) {
    const made = close.map(d => { const s = finish(pr, g, pack, d, first, 'v1', plateCache); return { d, w: s.warnings + (s.ok ? 0 : 1000), m: s.metrics }; }), base = made[0].m;
    show(made.reduce((a, b) => (b.w - a.w || (b.m.parts - a.m.parts) / Math.max(1, base.parts) + (b.m.filament - a.m.filament) / Math.max(1, base.filament)) < -1e-9 ? b : a).d, first, false);
  }
  for (const strict of [true, false]) for (const { p, W } of plan) {
    if (out.length >= (strict ? 3 : 2)) break; if (strict && out.length === 1 && p === first && W === plan[0].W) continue;
    for (const d of [...neat].filter(d => d.W === W).sort((a, b) => scoreOf(p, a.rough) - scoreOf(p, b.rough))) if (show(d, p, strict)) break;
  }
  // gdy najlepszy układ zostawił resztę daleko w tyle, dopracowujemy jeszcze kilka innych szkiców, żeby było z czego wybrać
  if (out.length === 1) {
    // szkice do poprawienia nie zależą od tego, co wyjdzie z poprzednich, więc mogą się liczyć naraz
    const picked: Draft[] = [], extra = function* (d: Draft, p: Preference, seed: number, tick: (part: number) => void): Stage<Job, Made, Draft[]> { const f = (yield* finer(d, p, seed)) ?? d, q = yield* settle(pr, g, pack, f, p, seed, taste, tick); polished.add(q); tick(1); return [d, f, q]; }, parts: number[] = [], last = bar(0.92, 1);
    const jobs = function* (): Generator<Stage<Job, Made, Draft[]>> {
      for (let t = 0; t < SECOND; t++) {
        const p = prefs[1 + t % (prefs.length - 1)], d = pool.filter(d => d.W === shown[0].d.W && worst(d) === fewest && !polished.has(d) && !picked.includes(d) && same(cellsOf(d), shown[0].c) <= 0.75).sort((a, b) => scoreOf(p, a.rough) - scoreOf(p, b.rough))[0]; if (!d) return;
        picked.push(d); yield extra(d, p, seeds + BEST + t, part => { parts[t] = part; last(parts.reduce((a, b) => a + b, 0) / SECOND); });
      }
    };
    yield { jobs: jobs(), take: ([d, f, q]: Draft[], t) => { if (f !== d) pool.push(f); if (q !== f) pool.push(q); if (tidyOnly(pool).includes(q)) show(q, prefs[1 + t % (prefs.length - 1)], false); return out.length > 1; } };
  }
  // nazwa celu tylko dla wariantu, który naprawdę jest w nim najlepszy z pokazanych
  // kolejność wariantów ustala szkic, który nie zna płytek ani ostrzeżeń, a szkice z ostatniej próby dochodzą na końcu, choć bywają lepsze od pierwszego
  const top = firstOf(out, shown.map(({ d: { rough: m } }) => scoreOf(first, m) - m.failed * 1e7 - m.short * 1e5)); if (top) { const [s] = out.splice(top, 1); out.unshift(s); out.forEach((v, i) => { v.id = v.twin!.id = `v${i + 1}`; }); }
  nameThem(out); mountAdvice(out);
  bar(0, 1)(1);
  return { solutions: out, issues: base };
}
