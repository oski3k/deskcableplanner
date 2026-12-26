import { footprint } from './devices';
import type { Cable, CableRoute, Device, Project } from './types';

/** The side of the desk a cable belongs to, as seen by the person at the desk. */
export type Side3 = 'left' | 'center' | 'right';
const middle = (d: Device) => d.x + footprint(d).w / 2;

/**
 * Divides the cables into those of the left, centre and right side of the desk. What counts is the device on the desktop that the cable serves, not the strip or computer it comes from.
 * A power brick or hub under the desktop belongs where the devices it serves are. A cable that serves nothing on the desktop follows its end at the wall, on the floor or fixed for good,
 * and when there is no such end either, it belongs nowhere and may run with any cable.
 */
export function cableGroups(pr: Project): Map<string, Side3> {
  const dev = new Map(pr.devices.map(d => [d.id, d])), at = new Map<string, string[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) at.set(e.device, [...(at.get(e.device) ?? []), c.id]);
  const W = pr.desk.width, side = (x: number): Side3 => (x < W / 3 ? 'left' : x > W * 2 / 3 ? 'right' : 'center'), cab = new Map(pr.cables.map(c => [c.id, c]));
  const far = (c: Cable, id: string) => (c.from.device === id ? c.to.device : c.from.device), degree = (id: string) => at.get(id)?.length ?? 0;
  /** The side where all the devices on the desktop served by a device under it stand. A computer or a strip serves different sides, so nothing follows from it here. */
  const served = (id: string, but: string) => { const l = new Set((at.get(id) ?? []).filter(k => k !== but).map(k => dev.get(far(cab.get(k)!, id))).filter((d): d is Device => d?.zone === 'top').map(d => side(middle(d)))); return l.size === 1 ? [...l][0] : null; };
  const out = new Map<string, Side3>();
  for (const c of pr.cables) {
    const a = dev.get(c.from.device), b = dev.get(c.to.device); if (!a || !b) continue;
    // of two devices on the desktop, the cable serves the one with fewer cables, and in a tie the one it ends at
    const tops = [b, a].filter(d => d.zone === 'top').sort((p, q) => degree(p.id) - degree(q.id)); if (tops.length) { out.set(c.id, side(middle(tops[0]))); continue; }
    // the splitter with the most cables is the source, so look at the other end
    const ends = [b, a].sort((p, q) => degree(p.id) - degree(q.id)), s = ends.filter(d => d.zone === 'under' && !d.strip).map(d => served(d.id, c.id)).find(v => v !== null), still = ends.find(d => d.zone !== 'under' || d.pinned);
    if (s) out.set(c.id, s); else if (still) out.set(c.id, side(middle(still)));
  }
  return out;
}
/** How many channel cells are shared by cables from different sides of the desk, and how many cells hold more than one cable. */
export function mixing(groups: Map<string, Side3>, routes: Pick<CableRoute, 'id' | 'nodes'>[]) {
  const edges = new Map<string, string[]>(); for (const r of routes) r.nodes.forEach((n, i) => { if (!i) return; const k = [String(r.nodes[i - 1]), String(n)].sort().join(' '); edges.set(k, [...(edges.get(k) ?? []), r.id]); });
  let mixed = 0, shared = 0; for (const l of edges.values()) { if (l.length > 1) shared++; if (new Set(l.flatMap(id => groups.get(id) ?? [])).size > 1) mixed++; }
  return { mixed, shared, all: edges.size };
}
