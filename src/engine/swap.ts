import type { Cable, CableRoute, Device, Project } from './types';

/** Whether a cable can be moved to another place: the strip lead is part of the strip, and power brick outputs have different voltages. */
const movable = (dev: Map<string, Device>, c: Cable) => c.kind !== 'power' || [c.from, c.to].every(e => {
  const d = dev.get(e.device), o = d?.ports.find(q => q.id === e.port), inlet = !!d?.ports.some(q => q.kind === 'power' && q.dir === 'in');
  return !!d && !!o && !(d.strip && o.dir === 'in') && !(!d.strip && o.dir === 'out' && inlet);
});
const same = (a: Cable, b: Cable) => a.kind === b.kind && a.diameter === b.diameter && JSON.stringify([a.plugA, a.plugB]) === JSON.stringify([b.plugA, b.plugB]);
/** Which owned cables to swap so that both reach: one that is too short (first) or only just reaches, and its partner. Each cable is in at most one pair, so all the advice can be followed at once. Used by the engine advice and the shopping list. */
export function cableSwaps(pr: Project, routes: Pick<CableRoute, 'id' | 'length' | 'needed'>[]): Map<string, Cable> {
  const out = new Map<string, Cable>(), taken = new Set<string>(), need = new Map(routes.map(r => [r.id, r])), dev = new Map(pr.devices.map(d => [d.id, d]));
  const lack = pr.cables.filter(c => { const r = need.get(c.id); return !!r && c.owned !== null && c.owned < r.needed && movable(dev, c); }), dead = (c: Cable) => Number(c.owned! < need.get(c.id)!.length);
  for (const c of [...lack].sort((a, b) => dead(b) - dead(a))) {
    const mine = need.get(c.id)!, fit = pr.cables.filter(o => { const q = need.get(o.id); return o.id !== c.id && !!q && !taken.has(o.id) && o.owned !== null && same(o, c) && movable(dev, o) && o.owned >= mine.needed && c.owned! >= q.needed; });
    // the shortest one that is enough: a longer one may be useful for another cable
    const best = fit.sort((a, b) => a.owned! - b.owned!)[0]; if (best && !taken.has(c.id)) { out.set(c.id, best); taken.add(c.id).add(best.id); }
  }
  return out;
}
