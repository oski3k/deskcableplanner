import { duplicate } from '../engine/arrange';
import { footprint } from '../engine/devices';
import type { AvoidZone, Cutout, Device, Obstacle, Project, Rect } from '../engine/types';
import { fresh } from './connect';

/** The item remembered by Ctrl+C. It is a snapshot, so it can be pasted after the original is removed or on another desk. */
export type Clip = { t: 'device'; o: Device } | { t: 'obstacle'; o: Obstacle } | { t: 'cutout'; o: Cutout } | { t: 'avoid'; o: AvoidZone };
/** Cables are not copied: their ends already occupy their ports. */
export function grab(p: Project, sel: { t: string; id?: string } | null): Clip | null {
  const at = <T extends { id: string }>(l: T[]) => l.find(o => o.id === sel?.id);
  if (sel?.t === 'device') { const o = at(p.devices); return o ? { t: 'device', o } : null; }
  if (sel?.t === 'obstacle') { const o = at(p.obstacles); return o ? { t: 'obstacle', o } : null; }
  if (sel?.t === 'cutout') { const o = at(p.desk.cutouts); return o ? { t: 'cutout', o } : null; }
  if (sel?.t === 'avoid') { const o = at(p.avoid); return o ? { t: 'avoid', o } : null; }
  return null;
}
const nextName = (l: { name: string }[], name: string) => { const stem = name.replace(/ \d+$/, ''); let n = 2; while (l.some(o => o.name === `${stem} ${n}`)) n++; return `${stem} ${n}`; };
/** The nearest free place next to it: right, left, front, back. null when there is none on the desktop. */
function beside(r: Rect, busy: Rect[], W: number, D: number, gap: number): { x: number; y: number } | null {
  for (let k = 1; k <= 40; k++) for (const [i, j] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
    const x = r.x + i * k * (r.w + gap), y = r.y + j * k * (r.d + gap); if (x < 0 || y < 0 || x + r.w > W || y + r.d > D) continue;
    if (!busy.some(b => x < b.x + b.w && b.x < x + r.w && y < b.y + b.d && b.y < y + r.d)) return { x, y };
  }
  return null;
}
const rect = (d: Device): Rect => ({ x: d.x, y: d.y, ...footprint(d) });

/** Pastes a copy next to the original. The device comes without cables, the same as after “Duplicate”. */
export function paste(p: Project, c: Clip): { project: Project; id: string } {
  const W = p.desk.width, D = p.desk.depth;
  if (c.t === 'device') {
    const d = c.o, id = fresh('d', p.devices); let q = duplicate(p, d, id, nextName(p.devices, d.name));
    // something with a fixed place under the desktop gets the place right next to it; if there is none, the app looks for one
    if (d.zone === 'under' && d.pinned) { const at = beside(rect(d), [...p.devices.filter(o => o.zone === 'under' && o.pinned).map(rect), ...p.obstacles, ...p.desk.cutouts], W, D, 30); if (at) q = { ...q, pinned: true, ...at }; }
    if (d.zone === 'wall') { const flat = (o: Device): Rect => ({ x: o.x, y: 0, w: footprint(o).w, d: 1 }), at = beside(flat(d), p.devices.filter(o => o.zone === 'wall').map(flat), W, 1, 10); if (at) q = { ...q, x: at.x }; }
    return { id, project: { ...p, devices: [...p.devices, q] } };
  }
  const put = <T extends Rect & { id: string; name: string }>(o: T, l: T[], pre: string, busy: Rect[]): T => ({ ...o, id: fresh(pre, l), name: nextName(l, o.name), ...(beside(o, busy, W, D, 20) ?? { x: o.x + 20, y: o.y + 20 }) });
  const under = [...p.obstacles, ...p.desk.cutouts];
  if (c.t === 'obstacle') { const o = put(c.o, p.obstacles, 'o', under); return { id: o.id, project: { ...p, obstacles: [...p.obstacles, o] } }; }
  if (c.t === 'cutout') { const o = put(c.o, p.desk.cutouts, 'g', under); return { id: o.id, project: { ...p, desk: { ...p.desk, cutouts: [...p.desk.cutouts, o] } } }; }
  // the copied area may have applied to cables that this desk does not have; an empty list means “all cables”
  const o = put(c.o, p.avoid, 'z', p.avoid); return { id: o.id, project: { ...p, avoid: [...p.avoid, { ...o, cables: o.cables.filter(k => p.cables.some(x => x.id === k)) }] } };
}
