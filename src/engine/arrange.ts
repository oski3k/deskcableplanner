import { bodyPoly, footprint, placedNow } from './devices';
import { clamps, notchRect } from './grid';
import { flush, standoff } from './heights';
import { bounds, depth, frontEnds, inside, isUpright, monitorParts, norm, outline, placedSolids, rectPoly, rotOf, toDesk, type Pt, type Solid } from './shape';
import type { Device, Issue, Project, Rect } from './types';
import { both, quo } from '../i18n/both';

/** Arranging devices: rotation, snapping, free places and collisions beyond the underside of the desktop. No DOM, so that it can be tested. */
const r2 = (v: number) => Math.round(v * 100) / 100;
const rectOf = (d: Device): Rect => ({ x: d.x, y: d.y, ...footprint(d) });
const centre = (d: Device): Pt => { const f = footprint(d); return [d.x + f.w / 2, d.y + f.d / 2]; };
/** A device no taller than this (a mat) can lie under another one. */
const FLAT = 8;
/** Allowed overlap, so that touching is not an error. */
const TOUCH = 1.5;

/** Rotation about the centre: the device stays in place. */
export function turned(d: Device, rot: number): Pick<Device, 'x' | 'y' | 'rot'> {
  const [cx, cy] = centre(d), n = rotOf({ ...d, rot: norm(rot) }), f = footprint({ ...d, rot: n }); return { rot: n, x: r2(cx - f.w / 2), y: r2(cy - f.d / 2) };
}
/** Changes dimensions, zone or mounting without moving the centre. */
export function keepCentre(d: Device, q: Partial<Device>): Partial<Device> { const [cx, cy] = centre(d), n = { ...d, ...q }, rot = rotOf(n), f = footprint({ ...n, rot }); return { ...q, rot, x: r2(cx - f.w / 2), y: r2(cy - f.d / 2) }; }

/** Head position. The default of 250 mm in front of the desktop is an assumption, which is why it is shown in the drawing and can be moved. */
export function seatOf(pr: Project): { x: number; y: number } {
  if (pr.desk.seat) return pr.desk.seat; const n = notchRect(pr); return n ? { x: n.x + n.w / 2, y: n.d - 250 } : { x: pr.desk.width / 2, y: -250 };
}
/** The angle at which the front of a device faces the person at the desk. */
export function facing(pr: Project, d: Device): number {
  const s = seatOf(pr), [cx, cy] = centre(d), x = s.x - cx, y = s.y - cy; return Math.hypot(x, y) < 1 ? norm(d.rot) : norm(Math.round(Math.atan2(x, -y) * 180 / Math.PI));
}

/** A device attached to the top edge of a monitor, such as a light. The monitor holds it, so it needs no stand. */
export const onMonitor = (pr: Project, d: Device) => d.zone === 'top' && pr.devices.some(o => o.id !== d.id && o.zone === 'top' && o.template === 'monitor' && Math.abs(o.lift + o.h - d.lift) < 15 && inside(outline(o, rectOf(o), rotOf(o), 30), ...centre(d)));

/** Pairs that occupy the same place at the same height. */
export function clash(a: Device, b: Device): boolean {
  if (a.zone !== b.zone || a.zone === 'under' || flush(a) || flush(b)) return false; if (a.zone === 'top' && (a.h <= FLAT || b.h <= FLAT)) return false;
  return meet(above(a), above(b));
}
/** Solids with the height of a device on the wall, measured from the floor, or from the desktop or floor it stands on. */
const above = (d: Device, by = d.zone === 'wall' ? d.z : 0): Solid[] => placedSolids(d, rectOf(d), rotOf(d)).map(s => ({ ...s, z0: s.z0 + by, z1: s.z1 + by }));
const meet = (A: Solid[], B: Solid[]) => A.some(p => B.some(q => Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) > 1 && depth(p.p, q.p) > TOUCH));
/** Height of the top of the desktop above the floor; a standing desk is drawn in its highest position. */
const deskTop = (pr: Project) => (pr.desk.sitStand ? pr.desk.heightMax : pr.desk.heightMin);
/** Solids measured from the floor, so that a device on the wall can be compared with what stands on the desk. */
const fromFloor = (pr: Project, d: Device) => above(d, d.zone === 'wall' ? d.z : d.zone === 'top' ? deskTop(pr) : 0);
/** Collisions within one zone and between the wall and the desktop. */
const hits = (pr: Project, a: Device, b: Device) => clash(a, b) || ([a, b].some(d => d.zone === 'wall' && !flush(d)) && [a, b].some(d => d.zone === 'top') && meet(fromFloor(pr, a), fromFloor(pr, b)));
/** Where a device on the wall belongs: an outlet in the wall, anything else in front of it. */
export const wallY = (pr: Project, d: Device) => r2(pr.desk.depth + pr.desk.wallGap - (flush(d) ? 0 : footprint(d).d + standoff(d)));
/** Typical heights above the floor: outlets and a power strip below the desktop, a screen just above the desk, a shelf higher. Assumptions for the user to correct. */
const wallZ = (pr: Project, d: Device) => (flush(d) ? 300 : d.strip ? 450 : deskTop(pr) + (d.template === 'monitor' ? 120 : 300));
/** Hangs a device on the wall: straight, at a typical height, in the nearest place where it covers nothing. A power strip goes beside an outlet, not above it, to leave room for the plugs. */
export function hang(pr: Project, d0: Device): Device {
  const d: Device = { ...d0, zone: 'wall', pinned: true, rot: 0, lift: 0, arm: null }, q: Device = { ...d, z: wallZ(pr, d), y: wallY(pr, d) }, W = pr.desk.width, l = pr.devices.filter(o => o.id !== d.id);
  const ok = (v: Device) => !l.some(o => (o.zone === 'wall' && v.x < o.x + footprint(o).w + 10 && o.x < v.x + v.w + 10 && ((v.strip && flush(o)) || (v.z < o.z + o.h + 10 && o.z < v.z + v.h + 10))) || hits(pr, v, o));
  for (let up = 0; up <= 600; up += 50) for (let k = 0; k <= W; k += 10) for (const x of [q.x - k, q.x + k]) { const v = { ...q, x, z: q.z + up }; if (x >= 0 && x + d.w <= Math.max(W, d.w) && ok(v)) return v; }
  return q;
}
/** Outlines of the parts that overlap, for every device in a collision. */
export function clashParts(pr: Project): Map<string, Pt[][]> {
  const out = new Map<string, Pt[][]>(), add = (id: string, p: Pt[]) => { const l = out.get(id) ?? []; if (!l.includes(p)) l.push(p); out.set(id, l); }, S = new Map(pr.devices.map(d => [d.id, fromFloor(pr, d)]));
  pr.devices.forEach((a, i) => pr.devices.slice(i + 1).forEach(b => { if (hits(pr, a, b)) for (const p of S.get(a.id)!) for (const q of S.get(b.id)!) if (Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) > 1 && depth(p.p, q.p) > TOUCH) { add(a.id, p.p); add(b.id, q.p); } }));
  return out;
}
/** The parts a device stands on. */
const feet = (d: Device) => (d.zone !== 'top' || d.lift > 0 ? [] : placedSolids(d, rectOf(d), rotOf(d)).filter(s => s.z0 < 5));
const offEdge = (pr: Project, d: Device) => { const n = notchRect(pr), t = 5; return feet(d).some(s => s.p.some(([x, y]) => x < -t || y < -t || x > pr.desk.width + t || y > pr.desk.depth + t) || (n && depth(s.p, rectPoly(n)) > t)); };
const covers = (pr: Project, d: Device) => pr.desk.cutouts.filter(q => q.kind === 'grommet' && feet(d).some(s => inside(s.p, q.x + q.w / 2, q.y + q.d / 2)));

export function arrangeIssues(pr: Project): Issue[] {
  const out: Issue[] = [], l = pr.devices, W = pr.desk.width, D = pr.desk.depth, wall = D + pr.desk.wallGap, n = notchRect(pr);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (hits(pr, l[i], l[j])) out.push({ level: 'warn', code: 'clash', refs: [l[i].id, l[j].id], text: both(`${quo(l[i].name)} and ${quo(l[j].name)} take up the same space.`, `${quo(l[i].name)} i ${quo(l[j].name)} zajmują to samo miejsce.`), fix: both('Move one of them, rotate it, or change its height above the desk.', 'Przesuń lub obróć jedno z nich albo zmień jego wysokość nad blatem.') });
  for (const d of l) {
    if (d.zone === 'floor') { const own = placedSolids(d, rectOf(d), rotOf(d))[0], o = pr.obstacles.find(q => q.kind === 'leg' && depth(own.p, rectPoly(q)) > TOUCH); if (o) out.push({ level: 'warn', code: 'clash', refs: [d.id, o.id], text: both(`${quo(d.name)} and ${quo(o.name)} take up the same space.`, `${quo(d.name)} i ${quo(o.name)} zajmują to samo miejsce.`), fix: both('Move the device away from the desk leg.', 'Odsuń urządzenie od nogi biurka.') }); continue; }
    if (d.zone === 'wall' && !flush(d)) {
      // a standing desk sweeps the whole range of its heights
      const lo = pr.desk.heightMin - pr.desk.thickness, hi = deskTop(pr), slab: Solid[] = [{ p: rectPoly({ x: 0, y: 0, w: W, d: D }), z0: lo, z1: hi }];
      if (meet(fromFloor(pr, d), slab)) out.push({ level: 'warn', code: 'clash', refs: [d.id], text: pr.desk.sitStand ? both(`${quo(d.name)} on the wall is in the way of the desk as it moves up and down.`, `${quo(d.name)} na ścianie przeszkadza biurku w ruchu góra–dół.`) : both(`${quo(d.name)} on the wall runs into the desktop.`, `${quo(d.name)} na ścianie wchodzi w blat.`), fix: both('Hang it higher, or move it past the side of the desk.', 'Powieś wyżej albo przesuń poza bok biurka.') });
    }
    if (d.zone !== 'top') continue; const [x, y] = centre(d), away = x < 0 || y < 0 || x > W || y > D || !!n && x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.d;
    if (d.arm) {
      const c = clamps(pr).find(q => q.id === d.id)!, hit = c.x < 0 || c.x + c.w > W, o = [...pr.obstacles, ...pr.desk.cutouts].find(q => depth(rectPoly(c), rectPoly(q)) > TOUCH);
      if (hit) out.push({ level: 'warn', code: 'clamp', refs: [d.id], text: both(`The arm clamp of ${quo(d.name)} hangs off the desk.`, `Zacisk ramienia ${quo(d.name)} wystaje poza biurko.`), fix: both('Move the clamp along the rear edge.', 'Przesuń zacisk wzdłuż tylnej krawędzi.') });
      else if (o) out.push({ level: 'warn', code: 'clamp', refs: [d.id, o.id], text: both(`The arm clamp of ${quo(d.name)} hits ${quo(o.name)}.`, `Zacisk ramienia ${quo(d.name)} koliduje z ${quo(o.name)}.`), fix: both('Move the clamp along the rear edge.', 'Przesuń zacisk wzdłuż tylnej krawędzi.') });
    } else if (away) out.push({ level: 'warn', code: 'off-desk', refs: [d.id], text: both(`${quo(d.name)} lies outside the desk.`, `${quo(d.name)} leży poza biurkiem.`), fix: both('Move it onto the desk or delete it.', 'Przesuń na biurko albo usuń.') });
    else if (offEdge(pr, d)) out.push({ level: 'warn', code: 'edge', refs: [d.id], text: both(`The base of ${quo(d.name)} hangs over the edge of the desk.`, `Podstawa ${quo(d.name)} wystaje poza krawędź biurka.`), fix: both('Move it away from the edge.', 'Odsuń od krawędzi.') });
    if (placedSolids(d, rectOf(d), rotOf(d)).some(s => s.p.some(p => p[1] > wall + 1))) out.push({ level: 'warn', code: 'wall', refs: [d.id], text: both(`${quo(d.name)} runs into the wall behind the desk.`, `${quo(d.name)} wchodzi w ścianę za biurkiem.`), fix: both('Pull it closer, reduce the angle, or move the desk away from the wall.', 'Przysuń bliżej siebie, zmniejsz kąt albo odsuń biurko od ściany.') });
    for (const q of covers(pr, d)) out.push({ level: 'warn', code: 'covered', refs: [d.id, q.id], text: both(`${quo(d.name)} covers ${quo(q.name)}.`, `${quo(d.name)} zasłania ${quo(q.name)}.`), fix: both('Move the device so cables can pass there.', 'Przesuń urządzenie, żeby kable mogły tamtędy przejść.') });
  }
  return out;
}

/** The nearest free place for a device. If there is none, it stays where it was meant to go. */
/** Penalty for a bad place: a device on the keyboard mat or something tall in front of a screen. */
function awkward(pr: Project, d: Device): number {
  if (d.zone !== 'top' || d.h <= FLAT || d.lift > 0) return 0; const f = footprint(d), [cx, cy] = centre(d), low = ['keyboard', 'mouse', 'laptop', 'tablet'].includes(d.template) && !isUpright(d);
  return pr.devices.reduce((s, o) => { if (o.id === d.id || o.zone !== 'top') return s; const r = rectOf(o); if (o.h <= FLAT) return s + (!low && depth(rectPoly({ x: d.x, y: d.y, ...f }), rectPoly(r)) > TOUCH ? 400 : 0); return s + (o.template === 'monitor' && !low && d.template !== 'monitor' && d.h > 90 && cy < r.y + r.d / 2 && cx > r.x - f.w / 2 && cx < r.x + r.w + f.w / 2 ? 400 : 0); }, 0);
}
export function freeSpot(pr: Project, d: Device): Device {
  const others = pr.devices.filter(o => o.id !== d.id && o.zone === d.zone), f = footprint(d), cost = (q: Device) => (others.some(o => clash(q, o)) || offEdge(pr, q) ? Infinity : Math.hypot(q.x - d.x, q.y - d.y) + covers(pr, q).length * 300 + awkward(pr, q));
  let best = d, bs = cost(d); if (!bs) return d;
  for (let y = 0; y + f.d <= pr.desk.depth; y += 20) for (let x = 0; x + f.w <= pr.desk.width; x += 20) { const q = { ...d, x: r2(x), y: r2(y) }; if (Math.hypot(q.x - d.x, q.y - d.y) >= bs) continue; const s = cost(q); if (s < bs) { bs = s; best = q; } }
  return best;
}
/** The next monitor: touches its neighbour with a front corner and faces the person at the desk. */
export function besideMonitor(pr: Project, d: Device): Device | null {
  const l = pr.devices.filter(o => o.id !== d.id && o.zone === 'top' && o.template === 'monitor'); if (!l.length) return null;
  const by = [...l].sort((a, b) => centre(a)[0] - centre(b)[0]), left = by[0], right = by[by.length - 1], corner = (o: Device, k: 0 | 1) => toDesk(o, rectOf(o), rotOf(o), ...frontEnds(o)[k]), room = [corner(left, 0)[0], pr.desk.width - corner(right, 1)[0]];
  for (const side of room[0] >= room[1] ? [0, 1] as const : [1, 0] as const) {
    const a = corner(side ? right : left, side), to: Pt = [a[0] + (side ? 3 : -3), a[1]]; let q: Device = { ...d, rot: rotOf(side ? right : left) };
    for (let n = 0; n < 12; n++) { const c = corner(q, side ? 0 : 1); q = { ...q, x: r2(q.x + to[0] - c[0]), y: r2(q.y + to[1] - c[1]) }; const rot = facing(pr, q); if (rot === q.rot) break; if (n < 11) q = { ...q, ...turned(q, rot) }; }
    if (!pr.devices.some(o => o.id !== d.id && clash(q, o)) && !arrangeIssues({ ...pr, devices: [...pr.devices.filter(o => o.id !== d.id), q] }).some(i => i.refs?.includes(d.id) && (i.code === 'edge' || i.code === 'off-desk' || i.code === 'wall'))) return q;
  }
  return null;
}
/** The arm clamp as close to x as possible, away from legs, grommets and other clamps. */
export function clampAt(pr: Project, d: Device, x: number): Device {
  if (!d.arm) return d; const { w, d: D } = d.arm, block: Rect[] = [...pr.obstacles, ...pr.desk.cutouts, ...clamps(pr).filter(q => q.id !== d.id)], ok = (v: number) => v >= w / 2 && v <= pr.desk.width - w / 2 && !block.some(q => depth(rectPoly({ x: v - w / 2, y: pr.desk.depth - D, w, d: D }), rectPoly(q)) > TOUCH), at = Math.round(x / 5) * 5;
  for (let k = 0; k <= pr.desk.width; k += 5) for (const v of [at - k, at + k]) if (ok(v)) return { ...d, arm: { ...d.arm, x: v } };
  return { ...d, arm: { ...d.arm, x: Math.min(pr.desk.width - w / 2, Math.max(w / 2, at)) } };
}
/** A camera on the top edge of a monitor that hangs on the wall. */
function onScreen(pr: Project, d: Device, m: Device): Device {
  const p = monitorParts(m), q: Device = { ...d, rot: 0, z: r2(m.z + m.h), x: r2(m.x + (footprint(m).w - d.w) / 2), out: r2(Math.max(0, standoff(m) + m.d - p.back - d.d * 0.6)) }; return { ...q, y: wallY(pr, q) };
}
/** A place for a device just added: where such things usually stand, without overlapping others. */
export function settle(pr: Project, d: Device): Device {
  const W = pr.desk.width, D = pr.desk.depth, f = footprint(d), mid = r2((W - f.w) / 2), five = (v: number) => Math.round(v / 5) * 5, back = Math.max(0, five(D - f.d - 30));
  if (d.zone === 'wall' && !flush(d)) return hang(pr, { ...d, x: d.x || five(mid) });
  if (d.zone === 'wall') { let x = five(mid); const l = pr.devices.filter(o => o.zone === 'wall'); while (x + f.w < W && l.some(o => x < o.x + o.w + 10 && o.x < x + f.w + 10)) x += 10; return { ...d, x, y: D + pr.desk.wallGap }; }
  if (d.zone === 'under') return { ...d, x: five(mid), y: back };
  if (d.zone === 'floor') return freeSpot(pr, { ...d, x: five(W * 0.75), y: five(D * 0.3) });
  if (d.template === 'monitor') { const q = besideMonitor(pr, d) ?? freeSpot(pr, { ...d, x: five(mid), y: back }); return clampAt(pr, q, centre(q)[0]); }
  if (d.template === 'webcam') { const m = pr.devices.find(o => o.zone === 'top' && o.template === 'monitor'); if (m) { const q = { ...d, rot: rotOf(m), lift: r2(m.lift + m.h) }, g = footprint(q), [cx, cy] = centre(m); return { ...q, x: r2(cx - g.w / 2), y: r2(cy - g.d / 2) }; } }
  // a camera without a monitor on the desk goes onto the one on the wall
  if (d.template === 'webcam') { const m = pr.devices.find(o => o.zone === 'wall' && o.template === 'monitor'); if (m) return onScreen(pr, { ...d, zone: 'wall', pinned: true }, m); }
  const at: Record<string, [number, number]> = { keyboard: [mid, 70], mat: [mid, 20], mouse: [W / 2 + 270, 90], tablet: [W * 0.12, 90], laptop: isUpright(d) ? /* room for the plugs behind it */ [30, D - f.d - 70] : [mid, 60], mic: [W * 0.25, D * 0.4], 'pc-desk': [W - f.w - 30, back], 'pc-floor': [W - f.w - 30, back], headphones: [W * 0.86, D * 0.45], lamp: [W - f.w - 20, back], printer: [W - f.w - 30, back] }, p = at[d.template];
  const twin = d.template === 'speaker' ? pr.devices.filter(o => o.template === 'speaker' && o.zone === 'top') : [];
  const want = p ?? (d.template === 'speaker' ? (twin.length % 2 ? [W - twin[twin.length - 1].x - footprint(twin[twin.length - 1]).w, twin[twin.length - 1].y] : [20, back]) : [mid, back]);
  const q = { ...d, x: five(Math.max(0, want[0])), y: five(Math.max(0, Math.min(want[1], D - f.d))) }; return d.h <= FLAT ? q : freeSpot(pr, q);
}

/** Adds a device next to the others. If a second monitor would stick out past the desktop, moves the first one away, as long as it still stands where the app put it. */
export function place(pr: Project, d: Device): Device[] {
  const q = settle(pr, d), W = pr.desk.width, over = (o: Device) => { const f = footprint(o); return Math.max(0, -o.x, o.x + f.w - W); }, all = [...pr.devices, q];
  const mates = pr.devices.filter(o => o.zone === 'top' && o.template === 'monitor'), a = mates[0]; if (d.template !== 'monitor' || d.zone !== 'top' || d.arm || !over(q) || mates.length !== 1 || a.fixed || a.arm || a.lift || pr.devices.some(o => o.template === 'webcam')) return all;
  const home = settle({ ...pr, devices: [] }, a); if (a.rot || Math.abs(home.x - a.x) > 0.5 || Math.abs(home.y - a.y) > 0.5) return all;
  const dir = centre(q)[0] < centre(a)[0] ? 1 : -1;
  for (let k = 10; k <= W; k += 10) {
    const b = { ...a, x: a.x + dir * k }; if (over(b)) break; const devices = pr.devices.map(o => (o === a ? b : o)); if (pr.devices.some(o => o !== a && clash(b, o))) break;
    const r = settle({ ...pr, devices }, d); if (!over(r) && !devices.some(o => clash(r, o))) return [...devices, r];
  }
  return all;
}

export interface Snap { x: number; y: number; /** guides on the desktop */ guides: [Pt, Pt][] }
/** Snaps a device to the corners and edges of its neighbours, to the desktop edges and to its axis. */
export function magnet(pr: Project, d: Device, x: number, y: number, tol: number): Snap {
  const q = { ...d, x, y }, f = footprint(q), W = pr.desk.width, D = pr.desk.depth, near = pr.devices.flatMap(o => { if (o.id === d.id || o.zone !== d.zone) return []; const a = placedNow(o, null); return a ? [{ o, a }] : []; });
  if (d.zone === 'top' || d.zone === 'floor') {
    let best: { dx: number; dy: number; at: Pt } | null = null, bd = tol; const own = frontEnds(q).map(p => toDesk(q, { x, y, ...f }, rotOf(q), ...p));
    for (const { o, a } of near) if (o.template === d.template) for (const p of frontEnds(o).map(v => toDesk(o, a.rect, a.rot, ...v))) for (const c of own) { const l = Math.hypot(p[0] - c[0], p[1] - c[1]); if (l < bd) { bd = l; best = { dx: p[0] - c[0], dy: p[1] - c[1], at: p }; } }
    if (best) { const [px, py] = best.at, s = tol * 1.5; return { x: r2(x + best.dx), y: r2(y + best.dy), guides: [[[px - s, py], [px + s, py]], [[px, py - s], [px, py + s]]] }; }
  }
  const guides: [Pt, Pt][] = [], one = (lo: number, len: number, all: number, ax: 0 | 1) => {
    let best = 0, bd = tol, line: [Pt, Pt] | null = null; const cross = ax ? x : y, clen = ax ? f.w : f.d;
    const test = (own: number, to: number, a: number, b: number) => { const v = Math.abs(to - own); if (v < bd) { bd = v; best = to - own; const u = Math.min(a, cross), w = Math.max(b, cross + clen); line = ax ? [[u, to], [w, to]] : [[to, u], [to, w]]; } }, L = ax ? W : D;
    if (d.zone !== 'wall') { test(lo, 0, 0, L); test(lo + len, all, 0, L); } test(lo + len / 2, all / 2, 0, L);
    for (const { o, a } of near) { const b = bounds(bodyPoly(o, a)), s = ax ? b.y : b.x, e = s + (ax ? b.d : b.w), m = ax ? b.x : b.y, n = m + (ax ? b.w : b.d); for (const own of [lo, lo + len]) for (const to of [s, e]) test(own, to, m, n); test(lo + len / 2, (s + e) / 2, m, n); }
    if (line) guides.push(line); return r2(lo + best);
  };
  const X = one(x, f.w, W, 0), Y = d.zone === 'wall' ? y : one(y, f.d, D, 1); return { x: X, y: Y, guides };
}
/** A copy next to the original, without cables. */
export function duplicate(pr: Project, d: Device, id: string, name: string): Device {
  const q: Device = { ...d, id, name, fixed: false, ports: d.ports.map(p => ({ ...p })) };
  if (d.zone === 'under') return { ...q, pinned: false }; if (d.template === 'monitor' && d.zone === 'top') return settle(pr, q);
  const f = footprint(d); return d.zone === 'wall' ? settle(pr, q) : freeSpot(pr, { ...q, x: r2(d.x + f.w + 10 + f.w > pr.desk.width ? d.x - f.w - 10 : d.x + f.w + 10) });
}
