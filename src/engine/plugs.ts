import { placedNow, portWorld } from './devices';
import { floorZ } from './heights';
import { cosSin, monitorParts, toDesk } from './shape';
import type { BundleInst, Cable, Device, End, P3, PlacedDevice, Plug, Port, Project, Solution } from './types';

/**
 * Końce kabli tak, jak je widać: gniazdo na obudowie, wtyczka w nim i kabel, który wychodzi z jej końca.
 * Z tych samych miejsc korzysta model sprzętu, wtyczki i linia kabla. Trasy, długości i koszty liczy silnik, tu nic się w nich nie zmienia.
 */
export interface Socket { /** środek gniazda na ściance */ p: P3; /** kierunek, w którym wystaje wtyczka */ u: P3; /** oś szerokości wtyczki */ w: P3 }
export interface Fit extends Socket { /** koniec wtyczki, z którego wychodzi kabel */ tip: P3; len: number }

/** Zwykłe gniazdo sieciowe, do którego wchodzi wtyczka 230 V. */
export const isOutlet = (d: Pick<Device, 'strip' | 'template'>, p: Pick<Port, 'kind' | 'dir'>) => p.kind === 'power' && p.dir === 'out' && (d.strip || ['strip', 'wall-power', 'ups'].includes(d.template));
/** O tyle od obudowy monitora wystaje listwa z gniazdami skierowanymi w dół. */
export const LEDGE = 16;
const isScreen = (d: Device) => d.template === 'monitor' && d.zone === 'top';
/** Wtyczka w gnieździe skierowanym w dół: tyle jej wystaje pod sprzętem. Tę samą liczbę bierze silnik (`rawCands`). */
const LOW = 30;
/** Spód siatki liczony przez silnik; model podaje dokładną wysokość z pakietu. */
const HUNG = -6;

/** Gniazdo w układzie urządzenia: lewy przedni róg, z = 0 na powierzchni mocowania (pod blatem bryła schodzi w dół). Wysokość jest założeniem, jak w `portWorld`. */
export function socketOn(d: Device, port: Port): Socket {
  const { w, d: D, h, template: tp } = d, o = port.offset, s = port.side, top = d.zone === 'top';
  if (isScreen(d) && s === 'back') { const m = monitorParts(d); return { p: [Math.min(w * 0.83, Math.max(w * 0.17, o)), m.housing + LEDGE / 2, h * 0.44], u: [0, 0, -1], w: [1, 0, 0] }; }
  if (s === 'bottom') return { p: [o, D / 2, d.zone === 'under' ? -h : 0], u: [0, 0, -1], w: [1, 0, 0] };
  const low = top && ['mic', 'lamp', 'headphones'].includes(tp), z = d.zone === 'under' ? -h / 2 : !top ? h / 2 : low ? 6 : tp === 'laptop' ? 9 : ['console', 'keyboard', 'mouse'].includes(tp) ? h * 0.3 : tp === 'webcam' ? h * 0.67 : tp === 'tablet' && s !== 'back' && s !== 'front' ? Math.min(h - 15, Math.max(15, 5 + (o - D * 0.2) * 2.7)) : Math.min(h / 2, 60);
  const along = s === 'front' || s === 'back', k = s === 'front' || s === 'left' ? -1 : 1, u: P3 = along ? [0, k, 0] : [k, 0, 0], c = along ? w / 2 : D / 2, half = along ? D / 2 : w / 2; let far = half;
  // okrągła podstawa: gniazdo leży na jej obwodzie, a nie na boku prostokąta
  if (low || d.round) { const R = low ? Math.min(w, D) / 2 - (tp === 'lamp' ? 6 : 0) : half, a = low ? R : c, q = Math.min(0.95, Math.abs(o - c) / a); far = R * Math.sqrt(1 - q * q); }
  else if (tp === 'webcam' && s === 'back') far = D * 0.18;
  const m = half + k * far; return { p: along ? [o, m, z] : [m, o, z], u, w: along ? [1, 0, 0] : [0, 1, 0] };
}
/** Wysokość powierzchni, na której stoi albo wisi urządzenie. */
export const baseZ = (pr: Project, d: Device, hung = HUNG) => (d.zone === 'under' ? hung : d.zone === 'top' ? pr.desk.thickness + d.lift : d.zone === 'wall' ? Math.min(-40, floorZ(pr) + d.z) : floorZ(pr));
/** Wtyczka kabla w gnieździe, we współrzędnych blatu. */
export function plugFit(pr: Project, d: Device, port: Port, at: PlacedDevice, plug: Plug, hung = HUNG): Fit {
  const s = socketOn(d, port), z = baseZ(pr, d, hung), [c, n] = cosSin(at.rot), turn = (v: P3): P3 => [v[0] * c - v[1] * n, v[0] * n + v[1] * c, v[2]], [x, y] = toDesk(d, at.rect, at.rot, s.p[0], s.p[1]);
  const p: P3 = [x, y, z + s.p[2]], u = turn(s.u), len = d.zone === 'under' && port.side === 'bottom' ? Math.min(plug.l, LOW) + hung - HUNG : plug.l;
  return { p, u, w: turn(s.w), len, tip: p.map((v, k) => v + u[k] * len) as P3 };
}
/** Miejsce sprzętu tak, jak je widać. Uchwyt trafia tylko w pola siatki, więc przypięty sprzęt wisi najwyżej pół pola od wpisanego miejsca, a kable idą do niego, nie do wpisanych liczb. */
export function drawnAt(d: Device, sol: Pick<Solution, 'devices'> | null, pitch: number): PlacedDevice | null {
  const a = placedNow(d, sol), b = d.zone === 'under' && d.pinned ? sol?.devices.find(q => q.id === d.id) : null, m = pitch / 2 + 0.5;
  return a && b && a.rot === b.rot && Math.abs(a.rect.x - b.rect.x) <= m && Math.abs(a.rect.y - b.rect.y) <= m ? b : a;
}
const find = (pr: Project, e: End) => { const d = pr.devices.find(q => q.id === e.device), port = d?.ports.find(q => q.id === e.port); return d && port ? { d, port } : null; };
const same = (a: P3, b: P3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1;
/** Z której strony blatu leży punkt: 0 to nad blatem albo pod nim. */
const beyond = (pr: Project, x: number, y: number, m = 0) => (y > pr.desk.depth - m ? 1 : x < m ? 2 : x > pr.desk.width - m ? 3 : 0);
const reach = (c: Cable) => Math.min(26, Math.max(12, c.minBend));
/** Miejsce, w którym kabel po wyjściu z wtyczki skręca. Za tylną krawędzią nie wchodzi w ścianę. */
function turnAt(pr: Project, f: Fit, c: Cable): [number, number] {
  const R = reach(c), D = pr.desk.depth; let x = f.tip[0] + f.u[0] * R, y = f.tip[1] + f.u[1] * R;
  if (y > D && f.p[1] <= D) y = Math.max(D + 8, Math.min(y, Math.max(f.tip[1] + 4, D + pr.desk.wallGap - 5))); return [x, y];
}
/** Droga plecionki tak, jak ją widać: zaczyna się dopiero za wtyczkami, a nie pod sprzętem ani w powietrzu za ekranem. */
export function tieLine(pr: Project, s: Pick<Solution, 'devices'>, b: BundleInst): P3[] {
  const d = pr.devices.find(q => q.id === b.device), at = s.devices.find(q => q.id === b.device), P = b.path; if (!d || !at || P.length < 3) return P;
  if (isScreen(d)) { if (!d.arm) return same(P[0], P[1]) ? P.slice(1) : P; const [c, n] = cosSin(at.rot + 90), m = LEDGE / 2; return [[P[1][0] + c * m, P[1][1] + n * m, P[2][2]], ...P.slice(2)]; }
  const V = pr.cables.flatMap(c => { if (!b.cables.includes(c.id)) return []; const a = c.from.device === d.id, q = find(pr, a ? c.from : c.to); return q ? [turnAt(pr, plugFit(pr, d, q.port, at, a ? c.plugA : c.plugB), c)] : []; }); if (!V.length) return P;
  const x = V.reduce((q, v) => q + v[0], 0) / V.length, y = V.reduce((q, v) => q + v[1], 0) / V.length; if (d.zone !== 'top') return [[x, y, P[0][2]], ...P.slice(1)];
  const up = same(P[0], P[1]) ? 2 : 1, out = beyond(pr, x, y, 5); if (!out) return [...P.slice(0, up).map((p): P3 => [x, y, p[2]]), ...P.slice(up)];
  // sprzęt stoi przy krawędzi: pęk zbiera się już za nią
  const e = P[up]; return beyond(pr, e[0], e[1]) === out ? [[e[0], e[1], pr.desk.thickness / 2], ...P.slice(up + 1)] : P;
}
/** Początek kabla: środek gniazda, koniec wtyczki, kierunek wyjścia, pierwsze punkty za nią i liczba punktów drogi silnika, które zastępują. */
export interface Head { p: P3; tip: P3; u: P3; k: P3[]; n: number }
/**
 * Zamienia początek drogi z silnika (od portu na zewnątrz) na to, co widać: wtyczkę w gnieździe i miejsce, w którym kabel opada na blat albo podłogę.
 * r: promień kabla, R: promień łuku, floor: wysokość kabla leżącego na podłodze.
 */
export function plugged(pr: Project, s: Pick<Solution, 'devices'>, l: P3[], e: End, plug: Plug, r: number, R: number, floor: number, hung = HUNG): Head | null {
  const q = find(pr, e), at = s.devices.find(o => o.id === e.device); if (!q || !at || l.length < 2) return null;
  const { d, port } = q, f = plugFit(pr, d, port, at, plug, hung), { tip, u } = f, h = (k: P3[], n: number): Head => ({ p: f.p, tip, u, k, n }); if (d.zone === 'under') return h([], 2);
  const x = tip[0] + u[0] * R, y = tip[1] + u[1] * R, /** punkt w stronę q, na wysokości z, tym dalej, im wyżej kabel zaczyna */ down = (q: P3, z: number, most: number): P3[] => { const far = Math.hypot(q[0] - x, q[1] - y), k = Math.min(far * most, Math.max(R, (tip[2] - z) * 0.5)); return far < 25 ? [] : [[x + (q[0] - x) * k / far, y + (q[1] - y) * k / far, z]]; };
  if (d.zone !== 'top') {
    if (!same(l[0], l[1])) return h(d.zone === 'floor' ? down(l[1], floor, 0.45) : [], 1);
    // od razu w górę, pod blat, albo po podłodze
    return l[1][2] > l[0][2] ? h([[x, y, l[1][2]]], 2) : h(l[2] ? down(l[2], floor, 0.45) : [], 2);
  }
  const lie = pr.desk.thickness + r + 0.3;
  if (d.arm) { let n = 2; const z = Math.min(l[1][2], tip[2] - 5); while (l[n] && Math.abs(l[n][2] - l[1][2]) < 0.5 && Math.hypot(l[n][0] - f.p[0], l[n][1] - f.p[1]) < 14) n++; return h([u[2] ? [f.p[0], f.p[1], z] : [x, y, z]], n); }
  // pod gniazdem stoi inny sprzęt: kabel opada dopiero za nim
  if (!same(l[0], l[1])) return l[2] && same(l[1], l[2]) ? h([[l[1][0], l[1][1], u[2] ? Math.min(l[1][2], tip[2] - 5) : tip[2]], [l[1][0], l[1][1], lie]], 3) : h([], 1);
  if (u[2]) return h([[f.p[0], f.p[1], lie]], 2);
  const next = l[2] as P3 | undefined, out = beyond(pr, x, y); if (!next) return h([], 2);
  // wtyczka sięga za krawędź blatu: kabel opada od razu za nią, zamiast wracać na blat
  if (out && l[3] && beyond(pr, next[0], next[1]) === out && next[2] > pr.desk.thickness) return h([], 3);
  return h(tip[2] - lie < 3 ? [] : down(next, lie, 0.45), 2);
}
/** Prosty odcinek od gniazda do kanału bez policzonego układu: z gniazda w dół kabel obchodzi sprzęt, zamiast przechodzić przez niego. */
export function sketchUnder(pr: Project, d: Device, port: Port, at: PlacedDevice, plug: Plug, z: number): P3[] {
  const f = plugFit(pr, d, port, at, plug), w = portWorld(d, port, at.rect, at.rot); if (w.u) return [f.p, f.tip, [f.tip[0] + w.u[0] * 18, f.tip[1] + w.u[1] * 18, z]];
  const r = at.outer, back = r.y + r.d + 15 < pr.desk.depth, y = back ? r.y + r.d + 15 : r.y - 15; return [f.p, f.tip, [f.tip[0], y, f.tip[2] + 4], [f.tip[0], y, z]];
}
