import type { SystemPack } from '../systems/types';
import { bodyPoly, portWorld, plugRect, type Placement, type PortAt } from './devices';
import { clamps, type Grid } from './grid';
import type { Cand } from './router';
import type { Cable, Cutout, Device, End, Issue, P3, Plug, Project, Rect } from './types';
import { monitorParts, outline, segPoly } from './shape';
import { mm, polyLen, segHits, T } from './util';

export interface Lattice { mx: number; my: number; W: number; mid(n: number): [number, number] }
export const lattice = (g: Grid, W: number): Lattice => {
  const mx = Math.floor(g.nx / W), my = Math.floor(g.ny / W);
  return { mx, my, W, mid: n => [g.ox + ((n % mx) * W + W / 2) * g.p, g.oy + (((n / mx) | 0) * W + W / 2) * g.p] };
};
export const channelZ = (pack: SystemPack) => -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + 5);
export const floorZ = (pr: Project) => -((pr.desk.sitStand ? pr.desk.heightMax : pr.desk.heightMin) - pr.desk.thickness);

export const plugFits = (p: Plug, c: Cutout) => c.round ? Math.hypot(p.w, p.h) <= Math.min(c.w, c.d) : (p.w <= c.w && p.h <= c.d) || (p.h <= c.w && p.w <= c.d);
/** Milimetr kabla luzem pod blatem albo widoczny na biurku kosztuje więcej niż w kanale. */
const LOOSE = 3, VISIBLE = 3.2;
const rearOk = (p: Plug, gap: number) => Math.min(p.w, p.h) + 2 <= gap;

export function deviceName(pr: Project, id: string) { return pr.devices.find(d => d.id === id)?.name ?? id; }

/** Miejsca, w których kabel może wejść do kanału po stronie jednego urządzenia. */
export function endCands(pr: Project, g: Grid, pack: SystemPack, pl: Placement, lat: Lattice, avail: Uint8Array, c: Cable, e: End): { cands: Cand[]; issue?: Issue } {
  const r = rawCands(pr, g, pack, pl, lat, avail, c, e);
  return { issue: r.issue, cands: r.cands.map(q => { const a = q.path[q.path.length - 2], b = q.path[q.path.length - 1], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy); return { ...q, dir: l < 1 ? [0, 0] : [dx / l, dy / l] }; }) };
}
/** Kabel monitora na ramieniu idzie wzdłuż ramienia do zacisku i dopiero tam schodzi na blat. */
export function armLead(pr: Project, d: Device, w: PortAt): P3[] | null {
  if (!d.arm || d.zone !== 'top') return null; const z = pr.desk.thickness + d.lift + d.h * 0.44, y = pr.desk.depth - 30, k = w.u && d.template === 'monitor' ? d.d - monitorParts(d).housing : 0;
  return [[w.x - (w.u?.[0] ?? 0) * k, w.y - (w.u?.[1] ?? 0) * k, z], [d.arm.x, y, z], [d.arm.x, y, pr.desk.thickness + 5]];
}
type Raw = Omit<Cand, 'dir'>;
function rawCands(pr: Project, g: Grid, pack: SystemPack, pl: Placement, lat: Lattice, avail: Uint8Array, c: Cable, e: End): { cands: Raw[]; issue?: Issue } {
  const dv = pr.devices.find(d => d.id === e.device), port = dv?.ports.find(p => p.id === e.port), at = dv && pl.placed.get(dv.id);
  const refs = [c.id, e.device];
  if (!dv || !port) return { cands: [], issue: { level: 'error', code: 'no-port', refs, text: T(`Kabel „${c.name}” nie ma wybranego urządzenia lub portu.`, `Cable “${c.name}” has no device or port selected.`), fix: T('Wskaż oba końce kabla.', 'Choose both cable ends.') } };
  if (!at) return { cands: [], issue: { level: 'error', code: 'no-device', refs, text: T(`„${dv.name}” nie ma miejsca pod biurkiem, więc „${c.name}” nie ma dokąd iść.`, `“${dv.name}” has no place under the desk, so “${c.name}” has nowhere to go.`) } };
  const w = portWorld(dv, port, at.rect, at.rot), plug = c.from === e || (c.from.device === e.device && c.from.port === e.port) ? c.plugA : c.plugB;
  const zc = channelZ(pack), out: Raw[] = [], N = lat.mx * lat.my, half = lat.W * g.p / 2;
  const near = [...pl.placed.values()].filter(q => q.id !== dv.id && pr.devices.find(d => d.id === q.id)!.zone === 'under'), tilted = near.filter(q => q.rot % 90).map(q => bodyPoly(pr.devices.find(d => d.id === q.id)!, q));
  const walls: Rect[] = [...pr.obstacles, ...clamps(pr), ...near.filter(q => !(q.rot % 90)).map(q => q.rect)];
  const free = (x1: number, y1: number, x2: number, y2: number) => !walls.some(r => segHits(x1, y1, x2, y2, r)) && !tilted.some(p => segPoly(x1, y1, x2, y2, p));
  const self = (x1: number, y1: number, x2: number, y2: number) => (at.rot % 90 ? segPoly(x1, y1, x2, y2, outline(dv, at.rect, at.rot)) : segHits(x1, y1, x2, y2, at.rect));

  if (dv.zone === 'under') {
    for (let n = 0; n < N; n++) {
      if (!avail[n]) continue;
      const [x, y] = lat.mid(n), dx = x - w.x, dy = y - w.y;
      if (w.u) {
        const along = dx * w.u[0] + dy * w.u[1], side = Math.abs(dx * w.u[1] - dy * w.u[0]);
        if (along < plug.l + half - g.p * 0.5 || along > plug.l + half + 130 || side > 130) continue;
        const px = w.x + w.u[0] * plug.l, py = w.y + w.u[1] * plug.l;
        if (!free(px, py, x, y) || self(px, py, x, y)) continue;
        out.push({ n, cost: plug.l + Math.hypot(x - px, y - py) * LOOSE, path: [[w.x, w.y, w.z], [px, py, w.z], [x, y, zc]] });
      } else {
        const r = at.outer, ox = Math.max(r.x - x, 0, x - r.x - r.w), oy = Math.max(r.y - y, 0, y - r.y - r.d), o = Math.hypot(ox, oy);
        if (o > 140 || o < half - 1 || !free(w.x, w.y, x, y)) continue;
        out.push({ n, cost: Math.hypot(dx, dy) * LOOSE + plug.l, path: [[w.x, w.y, w.z], [w.x, w.y, w.z - Math.min(plug.l, 30)], [x, y, zc]] });
      }
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-start', refs, text: T(`Przy porcie „${port.name}” urządzenia „${dv.name}” nie ma wolnego pola siatki na początek kanału (wtyczka potrzebuje ${mm(plug.l)}).`, `Near port “${port.name}” of “${dv.name}” there is no free cell to start a channel (the plug needs ${mm(plug.l)}).`), fix: T('Odsuń urządzenie od przeszkód, obróć je albo przywróć siatkę obok portu.', 'Move the device away from obstacles, rotate it, or restore the grid next to the port.') } };
  } else if (dv.zone === 'top') {
    const s = armLead(pr, dv, w), [sx, sy] = s ? s[s.length - 1] : [w.x, w.y], head: P3[] = s ?? [[w.x, w.y, pr.desk.thickness + 5]], along = s ? polyLen(s) : 0;
    const t = pr.desk.thickness, either = (f: (p: Plug) => boolean) => f(c.plugA) || f(c.plugB);
    let tooSmall = false, any = false;
    for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
      any = true;
      if (!either(p => plugFits(p, q))) { tooSmall = true; continue; }
      const m: [number, number] = [q.x + q.w / 2, q.y + q.d / 2], run = Math.hypot(m[0] - sx, m[1] - sy);
      for (let n = 0; n < N; n++) {
        if (!avail[n]) continue;
        const [x, y] = lat.mid(n), f = Math.hypot(x - m[0], y - m[1]);
        if (f > Math.max(q.w, q.d) / 2 + 110 || !free(m[0], m[1], x, y)) continue;
        out.push({ n, cost: along + run * VISIBLE + t + f * LOOSE, path: [...head, [m[0], m[1], t + 5], [m[0], m[1], zc], [x, y, zc]] });
      }
    }
    if (either(p => rearOk(p, pr.desk.wallGap))) for (let i = 0; i < lat.mx; i++) for (let j = lat.my - 1, k = 0; j >= 0 && k < 4; j--, k++) {
      const n = j * lat.mx + i; if (!avail[n]) continue;
      const [x, y] = lat.mid(n), D = pr.desk.depth, yb = D + Math.min(pr.desk.wallGap / 2, 10);
      if (!free(x, D, x, y)) break;
      out.push({ n, cost: along + Math.max(0, D - sy) * 1.2 + Math.abs(x - sx) * VISIBLE + t + (D - y) * LOOSE, path: [...head, [x, yb, t + 5], [x, yb, zc], [x, y, zc]] });
      break;
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-pass', refs, text: tooSmall ? T(`Wtyczka kabla „${c.name}” nie przejdzie przez żadną przelotkę, a za blatem jest za mało miejsca (${mm(pr.desk.wallGap)}).`, `The plug of “${c.name}” does not fit any grommet, and the gap behind the desk is too small (${mm(pr.desk.wallGap)}).`) : any ? T(`Przy przelotce nie ma wolnej siatki dla kabla „${c.name}”.`, `There is no free grid near the grommet for “${c.name}”.`) : T(`Kabel „${c.name}” nie ma jak zejść z blatu: brakuje przelotki, a szczelina za biurkiem ma ${mm(pr.desk.wallGap)}.`, `“${c.name}” cannot get below the desktop: there is no grommet and the gap behind the desk is ${mm(pr.desk.wallGap)}.`), fix: T(`Dodaj przelotkę albo odsuń biurko od ściany o co najmniej ${mm(Math.min(c.plugA.w, c.plugA.h, c.plugB.w, c.plugB.h) + 2)}.`, `Add a grommet or move the desk at least ${mm(Math.min(c.plugA.w, c.plugA.h, c.plugB.w, c.plugB.h) + 2)} away from the wall.`) } };
  } else {
    const fz = floorZ(pr) + (dv.zone === 'wall' ? dv.z : 0) + dv.h / 2, drop = Math.abs(fz - zc);
    let rows = new Set<number>();
    if (dv.zone === 'wall') { for (let j = lat.my - 1; j >= 0 && rows.size < 4; j--) for (let i = 0; i < lat.mx; i++) if (avail[j * lat.mx + i]) { rows.add(j); break; } } else rows = new Set(Array.from({ length: lat.my }, (_, j) => j));
    for (let n = 0; n < N; n++) {
      if (!avail[n] || !rows.has((n / lat.mx) | 0)) continue;
      const [x, y] = lat.mid(n), h = Math.hypot(x - w.x, y - w.y);
      if (dv.zone === 'wall') {
        if (!free(x, y, w.x, w.y)) continue;
        out.push({ n, cost: Math.abs(x - w.x) * LOOSE + Math.abs(y - w.y) * 2 + drop * 0.3, path: [[w.x, w.y, fz], [w.x, w.y, zc], [x, y, zc]] });
      } else out.push({ n, cost: h * 2.2 + drop * 0.3, path: [[w.x, w.y, fz], [x, y, fz], [x, y, zc]] });
    }
    if (!out.length) return { cands: [], issue: { level: 'error', code: 'no-start', refs, text: T(`Pod blatem nie ma wolnego pola, z którego „${c.name}” mógłby zejść do „${dv.name}”.`, `There is no free cell under the desk from which “${c.name}” could drop to “${dv.name}”.`), fix: T('Przywróć siatkę przy tylnej krawędzi.', 'Restore the grid near the back edge.') } };
  }
  return { cands: out.sort((a, b) => a.cost - b.cost || a.n - b.n) };
}

/** Połączenia, które nie potrzebują kanału: sąsiednie urządzenia pod blatem albo oba końce poza biurkiem. */
export function directPath(pr: Project, pl: Placement, c: Cable): P3[] | null {
  const a = pr.devices.find(d => d.id === c.from.device), b = pr.devices.find(d => d.id === c.to.device);
  const pa = a?.ports.find(p => p.id === c.from.port), pb = b?.ports.find(p => p.id === c.to.port), A = a && pl.placed.get(a.id), B = b && pl.placed.get(b.id);
  if (!a || !b || !pa || !pb || !A || !B || c.via.length) return null;
  const u = portWorld(a, pa, A.rect, A.rot), v = portWorld(b, pb, B.rect, B.rot), off = (z: string) => z === 'wall' || z === 'floor';
  if (off(a.zone) && off(b.zone)) {
    const z = (d: typeof a) => floorZ(pr) + (d.zone === 'wall' ? d.z : 0) + d.h / 2, f = floorZ(pr) + 5;
    return [[u.x, u.y, z(a)], [u.x, u.y, f], [v.x, v.y, f], [v.x, v.y, z(b)]];
  }
  if (a.zone !== 'under' || b.zone !== 'under') return null;
  const tip = (w: typeof u, l: number): [number, number] => w.u ? [w.x + w.u[0] * l, w.y + w.u[1] * l] : [w.x, w.y];
  const s = tip(u, c.plugA.l), e = tip(v, c.plugB.l);
  if (Math.hypot(s[0] - e[0], s[1] - e[1]) > 90) return null;
  if ([...pr.obstacles, ...clamps(pr), ...[A, B].filter(q => !(q.rot % 90)).map(q => q.rect)].some(r => segHits(s[0], s[1], e[0], e[1], r))) return null;
  if (([[a, A], [b, B]] as const).some(([d, q]) => q.rot % 90 && segPoly(s[0], s[1], e[0], e[1], outline(d, q.rect, q.rot)))) return null;
  return [[u.x, u.y, u.z], [s[0], s[1], u.z], [e[0], e[1], v.z], [v.x, v.y, v.z]];
}
export { plugRect };
