import type { SystemPack } from '../systems/types';
import { rearDoors, stopAt, wayAround, type Door } from './around';
import { clearLine, entry, plugRect, portWorld, topLead, type Placement } from './devices';
import { clamps, OBSTACLE, OFF, OK, type Grid } from './grid';
import { behindY, floorZ, isHigh, wallLead } from './heights';
import type { Cand } from './router';
import { beside } from './drops';
import { freePath } from './lengths';
import type { Cable, CableRoute, Cutout, End, Issue, P3, Plug, Project, Rect } from './types';
import { grow, mm, overlap, polyLen, segHits } from './util';
import { both, quo } from '../i18n/both';

export interface Lattice { mx: number; my: number; W: number; mid(n: number): [number, number] }
export const lattice = (g: Grid, W: number): Lattice => {
  const mx = Math.floor(g.nx / W), my = Math.floor(g.ny / W);
  return { mx, my, W, mid: n => [g.ox + ((n % mx) * W + W / 2) * g.p, g.oy + (((n / mx) | 0) * W + W / 2) * g.p] };
};
export const channelZ = (pack: SystemPack) => -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + 5);
export { floorZ };

export const plugFits = (p: Plug, c: Cutout) => c.round ? Math.hypot(p.w, p.h) <= Math.min(c.w, c.d) : (p.w <= c.w && p.h <= c.d) || (p.h <= c.w && p.w <= c.d);
/** A millimetre of cable hanging loose under the desktop or visible on the desk costs more than one in a channel. */
const LOOSE = 10, VISIBLE = 3.2;
/** A cable crosses the desktop edge right at the device. Going sideways outside a channel, behind the edge or over the desktop to a grommet, costs more than a new channel with its own mouth. It stays allowed for when there is no way through under the desktop. */
export const TOPSIDE = 14;
/** Up to this much further than the back edge, a grommet is still a good place to go down. */
const NEAR_HOLE = 200;
/** Leaving over the side edge: a fixed cost, because it is more visible than at the back, the longest path over the desktop to that edge and the distance of the cable from it. */
const SIDE = 150, SIDE_REACH = 400, SIDE_GAP = 10;
/** Extra charge per millimetre of the path over the desktop to the back edge when a side edge is closer. */
const FAR = 4;
/** On the desktop itself a cable strays sideways by at most this many millimetres. A longer stretch runs behind the edge, below the top surface, so it does not lie on the desk. */
export const SKEW = 60;
/** Tak daleko w bok od obrysu sprzętu szukamy wolnego zejścia za tylną krawędzią, zanim uznamy ją za zasłoniętą i pozwolimy na boczną (założenie). */
const REAR_REACH = 200;
const rearOk = (p: Plug, gap: number) => Math.min(p.w, p.h) + 2 <= gap;

/** Whether the cable crosses a side edge of the desktop. */
export const sideExit = (pr: Project, r: Pick<CableRoute, 'direct' | 'startFree' | 'endFree'>) => !r.direct && [r.startFree, r.endFree].some(l => l.some((p, i) => i > 0 && (p[0] < 0 || p[0] > pr.desk.width) && p[2] < 0 && l.some(q => q[2] > 0 && q[0] === p[0] && q[1] === p[1])));

/** How many millimetres the cable runs sideways outside a channel: on the desktop itself and behind its edge, below the top surface. A short deviation at the device does not count. */
export function astray(pr: Project, r: Pick<CableRoute, 'startFree' | 'endFree'>): { top: number; edge: number } {
  const t = pr.desk.thickness, D = pr.desk.depth, W = pr.desk.width, beyond = (p: P3) => p[1] > D || p[0] < 0 || p[0] > W; let top = 0, edge = 0;
  for (const l of [r.startFree, r.endFree]) l.forEach((q, i) => { if (!i) return; const p = l[i - 1], run = Math.hypot(p[0] - q[0], p[1] - q[1]); if (p[2] === t + 5 && q[2] === t + 5) top += Math.max(0, run - Math.max(0, D - Math.min(p[1], q[1]))); else if (beyond(p) && beyond(q) && Math.max(p[2], q[2]) < 0 && Math.min(p[2], q[2]) > -120) edge += run; });
  return { top, edge };
}
export function deviceName(pr: Project, id: string) { return pr.devices.find(d => d.id === id)?.name ?? id; }

/** The arcs depend only on the plug and the mouth, and the same pairs come back in every draft, so they are computed once per project. */
const ARCS = new WeakMap<Project, Map<string, Float64Array>>();
const arcsFor = (pr: Project, tip: NonNullable<Cand['tip']>, c: P3, half: number) => {
  let m = ARCS.get(pr); if (!m) ARCS.set(pr, m = new Map()); const k = `${tip.p} ${tip.u} ${tip.r} ${c} ${half}`; let a = m.get(k); if (!a) m.set(k, a = new Float64Array(8).fill(-1)); return a;
};
/** Places where a cable can enter a channel on the side of one device. */
export function endCands(pr: Project, g: Grid, pack: SystemPack, pl: Placement, lat: Lattice, avail: Uint8Array, c: Cable, e: End): { cands: Omit<Cand, 'over'>[]; issue?: Issue } {
  const r = rawCands(pr, g, pack, pl, lat, avail, c, e);
  return { issue: r.issue, cands: r.cands.map(q => { const a = q.path[q.path.length - 2], b = q.path[q.path.length - 1], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy); return { ...q, dir: l < 1 ? [0, 0] : [dx / l, dy / l], ...(q.tip ? { face: { c: b, half: lat.W * g.p / 2 }, arcs: arcsFor(pr, q.tip, b, lat.W * g.p / 2) } : {}) }; }) };
}
/** Dlaczego kabel z blatu nie zejdzie pod spód. Szpara za biurkiem, zasłonięta krawędź i usunięta siatka to różne kłopoty i różne rady. */
function noPass(pr: Project, g: Grid, W: number, pl: Placement, c: Cable, refs: string[], hole: 'small' | 'full' | null, rear: boolean): Issue {
  const D = pr.desk.depth, need = mm(Math.min(c.plugA.w, c.plugA.h, c.plugB.w, c.plugB.h) + 2), by = new Map<string, number>(); let gone = 0, rest = 0;
  let why = both(`the gap behind the desk is only ${mm(pr.desk.wallGap)}`, `szpara za biurkiem ma tylko ${mm(pr.desk.wallGap)}`), fix = both(`Add a ${hole === 'small' ? 'larger ' : ''}grommet or move the desk at least ${need} away from the wall.`, `Dodaj ${hole === 'small' ? 'większą ' : ''}przelotkę albo odsuń biurko co najmniej ${need} od ściany.`);
  if (rear) {
    // w każdej kolumnie przy krawędzi liczy się to, co kabel spotyka najpierw; głębokość ta sama, na jakiej `rawCands` szuka wejścia
    const solid = [...pr.obstacles.map(o => ({ key: o.id, r: grow(o, o.margin) })), ...clamps(pr).map(o => ({ key: `!${o.id}`, r: o as Rect })), ...pr.devices.flatMap(d => { const q = pl.placed.get(d.id); return d.zone === 'under' && q ? [{ key: d.id, r: q.outer }] : []; })];
    for (let i = 0; i < g.nx; i++) for (let j = g.ny - 1; ; j--) {
      if (j < Math.max(0, g.ny - 4 * W)) { rest++; break; }
      const x = g.ox + (i + 0.5) * g.p, y = g.oy + j * g.p, s = g.s[j * g.nx + i], o = solid.find(q => segHits(x, D, x, y + g.p / 2, q.r) || (s === OBSTACLE && overlap({ x: g.ox + i * g.p, y, w: g.p, d: g.p }, q.r)));
      if (o) { by.set(o.key, (by.get(o.key) ?? 0) + 1); break; } if (s !== OK && s !== OFF) { gone++; break; }
    }
    const [key, n] = [...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0] ?? ['', 0], ob = pr.obstacles.find(o => o.id === key), dv = pr.devices.find(d => d.id === key.replace(/^!/, ''));
    if (n && n >= gone && n >= rest) {
      const who = `${quo((ob ?? dv)!.name)}`; why = ob ? both(`${who} covers the rear edge`, `${who} zasłania tylną krawędź`) : key[0] === '!' ? both(`the arm clamp of ${who} takes up the rear edge`, `zacisk ramienia ${who} zajmuje tylną krawędź`) : both(`${who} takes up the rear edge`, `${who} zajmuje tylną krawędź`);
      fix = ob ? both(`Add a grommet away from ${who}, or correct its size if part of the rear edge is free.`, `Dodaj przelotkę z dala od ${who} albo popraw rozmiar tej przeszkody, jeśli część tylnej krawędzi jest wolna.`) : both(`Move ${key[0] === '!' ? 'the clamp' : who} to free part of the rear edge, or add a grommet.`, `Przesuń ${key[0] === '!' ? 'zacisk' : who}, żeby zwolnić część tylnej krawędzi, albo dodaj przelotkę.`);
    } else if (gone && gone >= rest) { why = both('there is no grid along the rear edge', 'wzdłuż tylnej krawędzi nie ma siatki'); fix = both('Restore some grid cells at the rear edge, or add a grommet with grid around it.', 'Przywróć kilka pól siatki przy tylnej krawędzi albo dodaj przelotkę otoczoną siatką.'); }
    else { why = both('there is no free grid at the rear edge', 'przy tylnej krawędzi nie ma wolnej siatki'); fix = both('Free some space under the rear edge, or add a grommet.', 'Zwolnij trochę miejsca pod tylną krawędzią albo dodaj przelotkę.'); }
  }
  return { level: 'error', code: 'no-pass', refs, text: hole ? `${hole === 'small' ? both(`The plug of ${quo(c.name)} does not fit any grommet`, `Wtyczka ${quo(c.name)} nie mieści się w żadnej przelotce`) : both(`There is no clear way through a grommet for ${quo(c.name)}`, `${quo(c.name)} nie ma wolnej drogi przez przelotkę`)}${both(', and ', ', a ')}${why}.` : both(`${quo(c.name)} cannot get below the desktop: ${why}.`, `${quo(c.name)} nie może zejść pod blat: ${why}.`), fix };
}
type Raw = Omit<Cand, 'dir' | 'over'>;
function rawCands(pr: Project, g: Grid, pack: SystemPack, pl: Placement, lat: Lattice, avail: Uint8Array, c: Cable, e: End): { cands: Raw[]; issue?: Issue } {
  const dv = pr.devices.find(d => d.id === e.device), port = dv?.ports.find(p => p.id === e.port), at = dv && pl.placed.get(dv.id);
  const refs = [c.id, e.device];
  if (!dv || !port) return { cands: [], issue: { level: 'error', code: 'no-port', refs, text: both(`Cable ${quo(c.name)} has no device or port selected.`, `Kabel ${quo(c.name)} nie ma wybranego urządzenia lub portu.`), fix: both('Choose both cable ends.', 'Wybierz oba końce kabla.') } };
  if (!at) return { cands: [], issue: { level: 'error', code: 'no-device', refs, text: both(`${quo(dv.name)} has no place under the desk, so ${quo(c.name)} has nowhere to go.`, `${quo(dv.name)} nie ma miejsca pod biurkiem, więc ${quo(c.name)} nie ma dokąd prowadzić.`) } };
  const w = portWorld(dv, port, at.rect, at.rot), plug = c.from === e || (c.from.device === e.device && c.from.port === e.port) ? c.plugA : c.plugB;
  const zc = channelZ(pack), out: Raw[] = [], N = lat.mx * lat.my, half = lat.W * g.p / 2;
  const free = clearLine(pr, [...pl.placed.values()].flatMap(q => { const d = pr.devices.find(o => o.id === q.id)!; return d.zone === 'under' && d.id !== dv.id ? [{ d, at: q }] : []; }));

  // tied cables take one path and spread out only under the desktop
  const tie = pl.bundles?.find(b => b.device === e.device && b.cables.includes(c.id));
  if (tie) {
    const m = tie.path[tie.path.length - 1], p0: P3 = dv.zone === 'top' ? topLead(pr, dv, w)[0] : [w.x, w.y, floorZ(pr) + w.z], run = polyLen([p0, ...tie.path]);
    for (let n = 0; n < N; n++) { if (!avail[n]) continue; const [x, y] = lat.mid(n), f = Math.hypot(x - m[0], y - m[1]); if (f <= tie.reach && free(m[0], m[1], x, y)) out.push({ n, cost: run + f * LOOSE, path: [p0, ...tie.path, [x, y, zc]] }); }
    if (out.length) return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
  }
  if (dv.zone === 'under') {
    for (let n = 0; n < N; n++) {
      if (!avail[n]) continue;
      const [x, y] = lat.mid(n), tip = entry(w, plug.l, x, y, half, g.p, dv, at, free); if (!tip) continue; const low = Math.min(plug.l, 30);
      out.push(w.u ? { n, cost: plug.l + Math.hypot(x - tip[0], y - tip[1]) * LOOSE, u: w.u, tip: { p: [tip[0], tip[1], w.z], u: [w.u[0], w.u[1], 0], r: c.minBend }, path: [[w.x, w.y, w.z], [tip[0], tip[1], w.z], [x, y, zc]] }
        : { n, cost: Math.hypot(x - w.x, y - w.y) * LOOSE + plug.l, tip: { p: [w.x, w.y, w.z - low], u: [0, 0, -1], r: c.minBend }, path: [[w.x, w.y, w.z], [w.x, w.y, w.z - low], [x, y, zc]] });
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-start', refs, text: both(`Near port ${quo(port.name)} of ${quo(dv.name)} there is no free cell to start a channel (the plug needs ${mm(plug.l)}).`, `Przy porcie ${quo(port.name)} w ${quo(dv.name)} nie ma wolnego pola, od którego mógłby się zacząć kanał (wtyczka potrzebuje ${mm(plug.l)}).`), fix: both('Move the device away from obstacles, rotate it, or restore the grid next to the port.', 'Odsuń urządzenie od przeszkód, obróć je albo przywróć siatkę przy porcie.') } };
  } else if (dv.zone === 'top') {
    const head = topLead(pr, dv, w), [sx, sy] = head[head.length - 1], along = dv.arm ? polyLen(head) : 0;
    const t = pr.desk.thickness, either = (f: (p: Plug) => boolean) => f(c.plugA) || f(c.plugB);
    let tooSmall = false, any = false; const start = stopAt(dv, w, head, c, plug), P = (l: readonly (readonly [number, number])[]) => l.map(([x, y]): P3 => [x, y, t + 5]);
    // droga na wprost przez sprzęt, którego nie da się obejść: tylko gdy bez niej kabel nie miałby żadnego zejścia
    const jam: Raw[] = [];
    for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
      any = true;
      if (!either(p => plugFits(p, q))) { tooSmall = true; continue; }
      const m: [number, number] = [q.x + q.w / 2, q.y + q.d / 2], way = wayAround(pr, start, { p: m }), run = way?.len ?? Math.hypot(m[0] - sx, m[1] - sy), top = Math.max(0, run - Math.max(0, pr.desk.depth - sy) - NEAR_HOLE), mid = P(way?.pts ?? []);
      for (let n = 0; n < N; n++) {
        if (!avail[n]) continue;
        const [x, y] = lat.mid(n), f = Math.hypot(x - m[0], y - m[1]);
        if (f > Math.max(q.w, q.d) / 2 + 110 || !free(m[0], m[1], x, y)) continue;
        (way ? out : jam).push({ n, cost: along + run * VISIBLE + top * TOPSIDE + t + f * LOOSE, top, path: [...head, ...mid, [m[0], m[1], t + 5], [m[0], m[1], zc], [x, y, zc]] });
      }
    }
    // a device at the front near a side: the cable comes out from under the desktop over the side edge right next to it instead of returning over the top from the back
    const D = pr.desk.depth, back = Math.max(0, D - sy), yb = behindY(pr, sy), doors = rearDoors(pr, start, yb), rear = either(p => rearOk(p, pr.desk.wallGap)); let beside = false;
    /** A cell at the back edge that can be entered straight from outside the desktop. */
    const back4 = (i: number) => { const l: number[] = []; for (let j = lat.my - 1, k = 0; j >= 0 && k < 4; j--, k++) { const n = j * lat.mx + i; if (!avail[n]) continue; const [x, y] = lat.mid(n); if (!free(x, D, x, y)) break; l.push(n); } return l; }, cols = rear ? Array.from({ length: lat.mx }, (_, i) => back4(i)) : [];
    // boczna krawędź dalej niż tylna wchodzi w grę dopiero, gdy na szerokości sprzętu i kawałek obok nie ma żadnego zejścia z tyłu
    const shut = !doors.length || cols.flat().every(n => { const x = lat.mid(n)[0]; return x < Math.min(sx, at.rect.x) - REAR_REACH || x > Math.max(sx, at.rect.x + at.rect.w) + REAR_REACH; });
    if (!dv.arm) for (const right of [false, true]) {
      const edge = right ? pr.desk.width : 0, run = Math.abs(edge - sx), xb = edge + (right ? SIDE_GAP : -SIDE_GAP); if ((run >= back && !shut) || run > SIDE_REACH) continue;
      for (let j = 0; j < lat.my; j++) for (let k = 0; k < 4 && k < lat.mx; k++) {
        const n = j * lat.mx + (right ? lat.mx - 1 - k : k); if (!avail[n]) continue;
        const [x, y] = lat.mid(n), off = Math.abs(y - sy); if (off > NEAR_HOLE || !free(edge, y, x, y)) break; const ye = off > SKEW ? sy : y, way = wayAround(pr, start, { p: [xb, ye] }); if (!way) break; const aside = off + Math.max(0, way.len - Math.hypot(xb - sx, ye - sy) - SKEW);
        beside = true; out.push({ n, cost: along + run * 1.2 + aside * TOPSIDE + t + SIDE + Math.abs(edge - x) * LOOSE, top: aside, path: [...head, ...P(way.pts), [xb, ye, t + 5], [xb, ye, zc], ...(ye === y ? [] : [[xb, y, zc] as P3]), [x, y, zc]] });
      }
    }
    const far = beside ? Math.max(0, back - NEAR_HOLE) * FAR : 0;
    const sb = Math.min(pr.desk.width, Math.max(0, sx)), plain: Door = { x: sb, pts: [], len: back, open: () => true };
    cols.forEach((l, i) => { if (!l.length) return; const x = lat.mid(i)[0];
      // z lewego i prawego obejścia kolumna bierze to, z którego ma bliżej; krótkie odchylenie przy sprzęcie się nie liczy
      const ways = (doors.length ? doors : [plain]).map(d => ({ d, off: Math.max(0, d.len - Math.hypot(d.x - sx, yb - sy) - SKEW) + (d.pts.length ? Math.abs(d.x - sx) : 0) + Math.abs(x - (d.pts.length ? d.x : sx)) })), { d, off } = ways.reduce((a, b) => (b.off < a.off ? b : a)), xe = Math.abs(x - d.x) <= SKEW && d.open(x) ? x : d.x;
      for (const n of l) { const y = lat.mid(n)[1]; (doors.length ? out : jam).push({ n, cost: along + back * 1.2 + far + off * TOPSIDE + t + (D - y) * LOOSE, top: off, path: [...head, ...P(d.pts), [xe, yb, t + 5], [xe, yb, zc], ...(xe === x ? [] : [[x, yb, zc] as P3]), [x, y, zc]] }); }
    });
    if (!out.length) out.push(...jam);
    if (!out.length) return { cands: [], issue: noPass(pr, g, lat.W, pl, c, refs, any ? (tooSmall ? 'small' : 'full') : null, rear) };
  } else {
    const high = isHigh(pr, dv);
    if (high && ![c.plugA, c.plugB].some(p => rearOk(p, pr.desk.wallGap))) {
      // no gap behind the desk: the cable comes down in front of the edge and goes through a grommet
      const t = pr.desk.thickness, x0 = Math.min(pr.desk.width - 15, Math.max(15, w.x)), y0 = Math.min(pr.desk.depth - 15, w.y), z = floorZ(pr) + dv.z + w.z; let any: 'small' | 'full' | null = null;
      for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
        if (![c.plugA, c.plugB].some(p => plugFits(p, q))) { any ??= 'small'; continue; } any = 'full'; const m: [number, number] = [q.x + q.w / 2, q.y + q.d / 2], way = wayAround(pr, { p: [x0, y0] }, { p: m }); if (!way) continue;
        for (let n = 0; n < N; n++) { if (!avail[n]) continue; const [x, y] = lat.mid(n), f = Math.hypot(x - m[0], y - m[1]); if (f > Math.max(q.w, q.d) / 2 + 110 || !free(m[0], m[1], x, y)) continue; out.push({ n, cost: way.len * VISIBLE + Math.abs(z) * 0.3 + f * LOOSE, top: Math.max(0, way.len - NEAR_HOLE), path: [[w.x, w.y, z], [x0, y0, t + 5], ...way.pts.map(([a, b]): P3 => [a, b, t + 5]), [m[0], m[1], t + 5], [m[0], m[1], zc], [x, y, zc]] }); }
      }
      return out.length ? { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) } : { cands: [], issue: noPass(pr, g, lat.W, pl, c, refs, any, false) };
    }
    const lead = high ? wallLead(pr, dv, w) : null, wy = lead ? lead[lead.length - 1][1] : w.y;
    const fz = floorZ(pr) + (dv.zone === 'wall' ? dv.z : 0) + w.z, drop = Math.abs(fz - zc);
    const dr = pl.drops?.find(q => q.cables.includes(c.id));
    if (dr) {
      const bx = dr.rect.x + dr.rect.w / 2, by = dr.rect.y + dr.rect.d / 2, s = lat.W * g.p;
      for (let n = 0; n < N; n++) { const [x, y] = lat.mid(n); if (avail[n] && beside(dr.rect, { x: x - s / 2, y: y - s / 2, w: s, d: s }, g.p)) out.push({ n, cost: Math.hypot(x - bx, y - by) * LOOSE, path: [[w.x, w.y, fz], [w.x, w.y, dr.foot], [bx, by, dr.foot], [bx, by, zc], [x, y, zc]] }); }
      if (out.length) return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
    }
    let rows = new Set<number>();
    if (dv.zone === 'wall') { for (let j = lat.my - 1; j >= 0 && rows.size < 4; j--) for (let i = 0; i < lat.mx; i++) if (avail[j * lat.mx + i]) { rows.add(j); break; } } else rows = new Set(Array.from({ length: lat.my }, (_, j) => j));
    for (let n = 0; n < N; n++) {
      if (!avail[n] || !rows.has((n / lat.mx) | 0)) continue;
      const [x, y] = lat.mid(n), h = Math.hypot(x - w.x, y - w.y);
      if (dv.zone === 'wall') {
        if (!free(x, y, w.x, wy)) continue;
        out.push({ n, cost: Math.abs(x - w.x) * LOOSE + Math.abs(y - wy) * 2 + drop * 0.3, path: [...(lead ?? [[w.x, w.y, fz]]), [w.x, wy, zc], [x, y, zc]] });
      } else out.push({ n, cost: h * 2.2 + drop * 0.3, path: [[w.x, w.y, fz], [x, y, fz], [x, y, zc]] });
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-start', refs, text: both(`There is no free cell under the desk from which ${quo(c.name)} could drop to ${quo(dv.name)}.`, `Pod biurkiem nie ma wolnego pola, z którego ${quo(c.name)} mógłby zejść do ${quo(dv.name)}.`), fix: both('Restore the grid near the back edge.', 'Przywróć siatkę przy tylnej krawędzi.') } };
  }
  return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
}

export interface Direct { path: P3[]; why: NonNullable<CableRoute['why']> }
/** Connections that need no channel: neighbouring devices under the desktop, both ends away from the desk, or the user's wish. */
export function directPath(pr: Project, pl: Placement, c: Cable): Direct | null {
  const a = pr.devices.find(d => d.id === c.from.device), b = pr.devices.find(d => d.id === c.to.device);
  const pa = a?.ports.find(p => p.id === c.from.port), pb = b?.ports.find(p => p.id === c.to.port), A = a && pl.placed.get(a.id), B = b && pl.placed.get(b.id);
  if (!a || !b || !pa || !pb || !A || !B || c.via.length) return null;
  const u = portWorld(a, pa, A.rect, A.rot), v = portWorld(b, pb, B.rect, B.rot), both = a.zone !== 'top' && b.zone !== 'top';
  if (c.way === 'free' || both) { const path = freePath(pr, pl, c); if (path) return { path, why: both ? 'off' : 'chosen' }; }
  if (a.zone !== 'under' || b.zone !== 'under') return null;
  const tip = (w: typeof u, l: number): [number, number] => w.u ? [w.x + w.u[0] * l, w.y + w.u[1] * l] : [w.x, w.y];
  const s = tip(u, c.plugA.l), e = tip(v, c.plugB.l);
  if (Math.hypot(s[0] - e[0], s[1] - e[1]) > 90) return null;
  // ani przez któryś z nich, ani przez trzeci sprzęt między nimi
  if (!clearLine(pr, pr.devices.flatMap(d => { const at = pl.placed.get(d.id); return d.zone === 'under' && at ? [{ d, at }] : []; }))(s[0], s[1], e[0], e[1])) return null;
  return { path: [[u.x, u.y, u.z], [s[0], s[1], u.z], [e[0], e[1], v.z], [v.x, v.y, v.z]], why: 'near' };
}
export { plugRect };
