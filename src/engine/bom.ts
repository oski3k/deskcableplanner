import type { ChannelSpec, Screw, SystemPack } from '../systems/types';
import { screwFor, screwNote } from './screws';
import type { BomRow, BundleInst, ChannelInst, DropInst, HolderInst, PlateInst, Solution, SpoolInst } from './types';

const cutKey = (s: ChannelSpec) => s.cuts?.length ? JSON.stringify([s.cuts[s.cuts.length - 1] - s.cuts[0], s.cuts[0] + s.cuts[s.cuts.length - 1]]) : '';
export const channelKey = (s: ChannelSpec) => `K:${s.kind}:${s.w}:${s.h}:${s.len ?? ''}:${s.lx ?? ''}x${s.ly ?? ''}:${s.r ?? ''}:${cutKey(s)}`;
export const plateKey = (p: PlateInst) => `P:${p.spec.nx}x${p.spec.ny}:${Object.values(p.spec.borders).map(Number).join('')}${p.spec.custom ? ':' + p.teeth.map(t => `${t[0] - p.i}.${t[1] - p.j}`).join('_') : ''}`;
export const holderKey = (h: HolderInst) => `U:${h.pair ? 'p' : 's'}:${JSON.stringify(h.spec)}`;

export const spoolKey = (s: Pick<SpoolInst, 'spec'>) => `S:${s.spec.n}`;
/** What one drop is made of: the item key and the number of pieces. */
export const dropParts = (q: DropInst, pack: SystemPack): [string, number][] => q.kind === 'sleeve' ? [[`Z:sleeve:${q.d}:${q.length}`, 1]] : [['Z:link', q.links], ['Z:top', 1], ['Z:foot', 1], ['Z:screw', pack.drop.chain.screws]];

export const bundleKey = (b: BundleInst) => `W:braid:${b.d}:${b.length}`;
/** Hook-and-loop straps: one for every coil without a spool and one for each end of a bundle. */
export const straps = (s: Pick<Solution, 'routes' | 'bundles'>) => s.routes.filter(q => q.coil && !q.coil.spools.length).length + 2 * s.bundles.length;

/** The list is made from the same instances the 3D model is drawn from. */
export function makeBom(pack: SystemPack, plates: PlateInst[], channels: ChannelInst[], holders: HolderInst[], drops: DropInst[] = [], spools: SpoolInst[] = [], bundles: BundleInst[] = [], /** desktop thickness: the screw length depends on it */ thickness = Infinity): BomRow[] {
  const rows = new Map<string, BomRow>();
  const add = (key: string, id: string, mk: () => Omit<BomRow, 'key' | 'qty' | 'ids'>) => { const r = rows.get(key); if (r) { r.qty++; r.ids.push(id); } else rows.set(key, { key, qty: 1, ids: [id], ...mk() }); };
  const one = 'Part', drill = (q: Screw) => { const { length, safe } = screwFor(q, thickness), info = q.info(length), more = screwNote(q, thickness); return { group: 'buy' as const, info: !safe ? { ...info, print: `Do not buy these for this desk. ${more}` } : more ? { ...info, print: `${info.print} ${more}` } : info, mass: 0, prints: [], thumb: { screw: length }, ...(safe ? {} : { avoid: true as const }) }; };
  for (const p of plates) add(plateKey(p), p.id, () => ({ group: 'plates', info: pack.plate.info(p.spec), mass: p.mass, prints: [{ label: one, size: pack.plate.size(p.spec) }], thumb: { plate: p.spec } }));
  for (const c of channels) add(channelKey(c.spec), c.id, () => { const q = pack.channel.prints(c.spec); return { group: c.spec.kind === 'I' ? 'straight' : 'joints', info: pack.channel.info(c.spec), mass: c.mass, prints: [{ label: 'Base', size: q.base }, { label: 'Lid', size: q.lid }], thumb: { channel: c.spec } }; });
  for (const h of holders) add(holderKey(h), h.id, () => ({ group: 'holders', info: pack.holder.info(h.spec, h.pair), mass: h.mass, prints: [{ label: one, size: pack.holder.size(h.spec) }], thumb: { holder: h.spec } }));
  for (const s of spools) add(spoolKey(s), s.id, () => { const q = pack.spool!.prints(s.spec); return { group: 'spools', info: pack.spool!.info(s.spec), mass: s.mass, prints: [{ label: 'Base', size: q.base }, { label: 'Lid', size: q.lid }], thumb: { spool: s.spec } }; });
  const C = pack.drop.chain, what: Record<string, (q: DropInst) => Omit<BomRow, 'key' | 'qty' | 'ids'>> = {
    link: () => ({ group: 'holders', info: C.link.info, mass: C.link.mass, prints: [{ label: one, size: C.link.size }], thumb: { drop: 'link' } }),
    top: () => ({ group: 'holders', info: C.top.info, mass: C.top.mass, prints: [{ label: one, size: C.top.size }], thumb: { drop: 'top' } }),
    foot: () => ({ group: 'holders', info: C.foot.info, mass: C.foot.mass, prints: [{ label: one, size: C.foot.size }], thumb: { drop: 'foot' } }),
    screw: () => drill(C.screw),
    sleeve: q => ({ group: 'buy', info: pack.drop.sleeve(q.d, q.length), mass: 0, prints: [], thumb: { drop: 'sleeve' } }),
  };
  for (const q of drops) for (const [key, n] of dropParts(q, pack)) for (let i = 0; i < n; i++) add(key, q.id, () => what[key.split(':')[1]](q));
  for (const b of bundles) add(bundleKey(b), b.id, () => ({ group: 'buy', info: pack.drop.braid(b.d, b.length), mass: 0, prints: [], thumb: { drop: 'braid' } }));
  const snaps = [...channels, ...holders, ...spools].reduce((s, c) => s + c.snaps.length, 0), screws = plates.reduce((s, p) => s + p.screws.length, 0);
  if (snaps) rows.set('snap', { key: 'snap', group: 'mounts', info: pack.snap.info, qty: snaps, ids: [], mass: pack.snap.mass, prints: [{ label: one, size: pack.snap.size }], thumb: { snap: true } });
  if (screws) rows.set('screw', { key: 'screw', qty: screws, ids: [], ...drill(pack.screw) });
  const order = ['plates', 'mounts', 'straight', 'joints', 'spools', 'holders', 'buy'];
  return [...rows.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.qty * b.mass - a.qty * a.mass || (a.key < b.key ? -1 : 1));
}
