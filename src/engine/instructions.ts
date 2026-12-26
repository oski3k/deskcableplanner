import type { Screw, SystemPack } from '../systems/types';
import { straps } from './bom';
import { buildGrid } from './grid';
import { sideExit } from './ends';
import { onRim } from './lengths';
import { floorZ } from './heights';
import { wired } from './outlets';
import { screwFor, screwNote } from './screws';
import type { Coil, PlateInst, Project, Rect, Solution, SpoolInst } from './types';
import { mm } from './util';

export interface Step { id: string; phase: 'prepare' | 'plates' | 'devices' | 'bases' | 'cables' | 'lids' | 'hide' | 'check'; title: string; lines: string[]; ids: string[]; cables: string[] }

const list = (ids: string[]) => ids.length > 8 ? `${ids.slice(0, 8).join(', ')}…` : ids.join(', ');
/**
 * Positions are always measured from the desk edges, and sides are named as seen by the seated person.
 * The drawing may be mirrored and rotated, so the text does not say where something is in the picture: the edges are labelled there.
 */
export function where(pr: Project, x: number, y: number): string {
  const left = x <= pr.desk.width / 2, d = left ? x : pr.desk.width - x;
  return `${mm(d)} from the ${left ? 'left' : 'right'} desk edge and ${mm(y)} from the front edge`;
}
const join = (a: string, b: string, c: string = ''): string => (a + b + c);

/** Whether a cable outside a channel goes down from the desktop over the back edge. */
const over = (pr: Project, c: Project['cables'][number]) => { const z = [c.from, c.to].map(e => pr.devices.find(d => d.id === e.device)?.zone); return z.filter(q => q === 'top').length === 1; };
const coilLine = (pr: Project, k: Coil, power: boolean): string => {
  if (k.spools.length) { const l = k.spools, left = k.left >= 20;
    return `Wind the spare length, about ${mm(k.spare - k.left)}, onto spool ${l.map(q => `${q.id} (${q.loops} loose ${q.loops === 1 ? 'loop' : 'loops'})`).join(', then ')}: enter one end of the straight side, wrap the cable around the core and leave through the other end. ${l.some(q => q.under) ? 'Lay the cables that only pass straight through on the floor first, below the coil. ' : ''}${left ? `Leave the other ${mm(k.left)} as slack at the plugs. ` : ''}Then fit the spool lids.`; }
  const a = `${mm(k.spare)} will be left over. `, b = k.at ? join(`Coil it loosely (${k.loops} ${k.loops === 1 ? 'loop' : 'loops'}) and ${k.tie ? `strap it to ${k.tie.startsWith('U') ? 'holder' : 'channel'} ${k.tie}, with the strap passed behind it` : 'hold it with a strap on an adhesive cable clip, because no channel or holder is next to it'}. Coil centre: `, where(pr, ...k.at), '.') : 'There is no room for it under the desk, so coil it elsewhere.';
  return join(a, b, power ? ' Do not coil a power lead tightly, it can heat up.' : '');
};

/** Explains the letters, only for parts used in this layout. */
const letters = (s: Solution) => { const l: [unknown[], string][] = [[s.plates, 'P plates'], [s.channels, 'K channels'], [s.holders, 'U holders'], [s.spools, 'S spools'], [s.bundles, 'W braided sleeves'], [s.drops, 'Z cable drops to the floor or wall']]; return l.filter(q => q[0].length).map(q => q[1]).join(', '); };
/** Whether two plates share a piece of an edge. */
export const touch = (a: PlateInst, b: PlateInst) => { const x = Math.min(a.i + a.spec.nx, b.i + b.spec.nx) - Math.max(a.i, b.i), y = Math.min(a.j + a.spec.ny, b.j + b.spec.ny) - Math.max(a.j, b.j); return (x > 0 && y === 0) || (y > 0 && x === 0); };
export function instructions(pr: Project, s: Solution, pack: SystemPack): Step[] {
  pr = wired(pr, s); const out: Step[] = [], g = buildGrid(pr, pack), dev = new Map(pr.devices.map(d => [d.id, d])), port = (d: string, p: string) => dev.get(d)?.ports.find(q => q.id === p)?.name ?? p;
  const corner = (r: Rect) => where(pr, r.x + r.w / 2, r.y + r.d / 2);
  out.push({ id: 'prep', phase: 'prepare', ids: [], cables: [], title: 'Prepare the parts and the space', lines: [
    'Print the parts under “Print these first” in the part list before the rest. Check that they fit together.',
    'Unplug everything. Clear the desk and, if you can, lay it upside down.',
    'The drawings show the desk from below, with its edges named. Left and right always mean your left and right when you sit at the desk.',
    `Label the parts with the numbers from the list: ${letters(s)}.`] });
  const ties = straps(s);
  if (ties) out[0].lines.push(`Have ${ties} hook-and-loop ${ties === 1 ? 'strap' : 'straps'} ready.`);
  let first = true; const drive = (q: Screw) => { const n = screwNote(q, pr.desk.thickness); const { length, safe } = screwFor(q, pr.desk.thickness); return { safe, say: n && (safe ? `Screw length: ${length} mm. ${n}` : n) }; }, thin = drive(pack.screw), deep = drive(pack.drop.chain.screw);
  for (let k = 0; k < s.plates.length; k += 6) {
    const part = s.plates.slice(k, k + 6), p = part[0], x0 = g.ox + p.i * g.p, y1 = g.oy + (p.j + p.spec.ny) * g.p, n = part.reduce((a, q) => a + q.screws.length, 0);
    const lines: string[] = [];
    if (first) lines.push(`Start with ${p.id}. Its left rear corner sits ${mm(x0)} from the left and ${mm(pr.desk.depth - y1)} from the rear desk edge. Draw a pencil reference line.`);
    lines.push(`Hold ${list(part.map(q => q.id))} in the positions shown. The teeth lock into the next plate.`);
    // a plate that touches no plate already screwed down has nothing to rest against, so it has to be measured out
    const alone = part.filter((q, i) => k + i > 0 && !s.plates.slice(0, k + i).some(o => touch(o, q)));
    if (alone.length) { const at = (q: PlateInst) => [mm(g.ox + q.i * g.p), mm(pr.desk.depth - g.oy - (q.j + q.spec.ny) * g.p)]; lines.push(`These plates stand apart, so measure their left rear corner from the left and from the rear desk edge: ${alone.map(q => `${q.id} ${at(q).join(' and ')}`).join('; ')}.`); }
    if (thin.safe) lines.push(`Drill shallow pilot holes and drive ${n} ${n === 1 ? 'screw' : 'screws'} into the marked small holes. Do not overtighten.`);
    if (thin.say) lines.push(thin.say);
    out.push({ id: `plates-${k}`, phase: 'plates', ids: part.map(q => q.id), cables: [], title: `${thin.safe ? 'Screw on' : 'Fix'} ${part.length > 1 ? `plates ${part[0].id}–${part[part.length - 1].id}` : `plate ${part[0].id}`}`, lines }); first = false;
  }
  for (const d of s.devices) {
    const q = dev.get(d.id)!; if (q.zone !== 'under') continue;
    const hs = s.holders.filter(h => h.device === d.id), n = hs.reduce((a, h) => a + h.snaps.length, 0), ids = [d.id, ...hs.map(h => h.id)], lines: string[] = [];
    lines.push(join('Device centre: ', corner(d.rect), '.'));
    if (hs.length) {
      lines.push(`Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the back of the holder (${hs.map(h => h.id).join(', ')}).`);
      lines.push(hs.length > 1 ? 'Slip both halves over the ends of the device and press the assembly into the grid until it clicks.' : 'Press the holder into the grid until it clicks and slide the device in.');
    } else lines.push('Mount it your own way, exactly in this place.');
    if (q.airGap) lines.push(`Leave ${mm(q.airGap)} of free space around it for cooling.`);
    out.push({ id: `dev-${d.id}`, phase: 'devices', ids, cables: [], title: `Mount: ${q.name}`, lines });
  }
  const comps = new Map<number, typeof s.channels>(); for (const c of s.channels) comps.set(c.comp, [...(comps.get(c.comp) ?? []), c]);
  const cname = (id: string) => pr.cables.find(c => c.id === id)?.name ?? id;
  let k = 0;
  for (const cs of comps.values()) {
    k++; const n = cs.reduce((a, c) => a + c.snaps.length, 0), ids = cs.map(c => c.id), names = [...new Set(cs.flatMap(c => c.cables))].map(cname), a = cs[0].at;
    out.push({ id: `base-${ids[0]}`, phase: 'bases', ids, cables: [], title: `Press in the channel bases, run ${k}`, lines: [
      `Parts: ${ids.join(', ')}. Cables inside: ${names.join(', ')}.`,
      join(`First cell of part ${ids[0]}: `, where(pr, g.ox + (a[0] + 0.5) * g.p, g.oy + (a[1] + 0.5) * g.p), '.'),
      `Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the bases (marked with circles) and press the parts in one by one. Keep the lids for later.`] });
  }
  if (s.spools.length) {
    const n = s.spools.reduce((a, q) => a + q.snaps.length, 0), side = (q: SpoolInst) => ['right edge', 'rear edge', 'left edge', 'front edge'][(q.dir + 1) & 3], mid = (q: SpoolInst): [number, number] => { const x = q.cells.map(v => v[0]), y = q.cells.map(v => v[1]); return [g.ox + (Math.min(...x) + Math.max(...x) + 1) / 2 * g.p, g.oy + (Math.min(...y) + Math.max(...y) + 1) / 2 * g.p]; };
    out.push({ id: 'spools', phase: 'bases', ids: s.spools.map(q => q.id), cables: [], title: 'Press in the spool bases', lines: [
      ...s.spools.map(q => join(`${q.id} for the cable “${cname(q.cable)}”, drum towards the ${side(q)} of the desk${q.inline ? ', in the gap between the channels' : ''}. Centre: `, where(pr, ...mid(q)), '.')),
      `Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the places marked with circles and press the bases into the grid. The straight side of the spool lines up with the cable.`,
      'Test-fit the lids before mounting: reviews say they can be tight or loose.'] });
  }
  const order = [...s.routes].sort((a, b) => Number(a.direct) - Number(b.direct) || b.length - a.length);
  for (const r of order) {
    const c = pr.cables.find(q => q.id === r.id)!, parts: string[] = [];
    for (const n of r.nodes) { const h = [...s.channels, ...s.spools].find(q => q.cells.some(x => x[0] === n[0] && x[1] === n[1])); if (h && parts[parts.length - 1] !== h.id) parts.push(h.id); }
    const A = `${dev.get(c.from.device)!.name} (${port(c.from.device, c.from.port)})`, B = `${dev.get(c.to.device)!.name} (${port(c.to.device, c.to.port)})`;
    out.push({ id: `cable-${c.id}`, phase: 'cables', ids: [...new Set([...parts, ...(r.coil?.spools ?? []).map(q => q.id)])], cables: [c.id], title: `Lay the cable “${c.name}”`, lines: [
      `From: ${A}. To: ${B}.`,
      r.direct ? r.why === 'near' ? 'The devices sit side by side, so this cable runs directly, without a channel.' : onRim(pr, r) ? 'This cable is too short to go under the desk. Right behind the device, take it over the rear edge and clip it to the edge every 20–30 cm.' : over(pr, c) ? 'This cable does not go under the desk. Run it on the desktop and then behind the rear edge.' : 'This cable does not go under the desk. Run it straight between the devices.' : `Lay it in the bases: ${parts.join(' → ')}.`,
      ...(sideExit(pr, r) ? ['Bring it onto the desktop over the side edge, right next to the device.'] : []),
      `Length needed including slack: ${mm(r.needed)}. Leave ${mm(pr.rules.slack)} loose at each plug and do not bend tighter than ${mm(c.minBend)}${r.coil?.spools.length && r.coil.r < c.minBend ? ` (on the spool it will be ${mm(r.coil.r)})` : ''}.`,
      ...(r.coil ? [coilLine(pr, r.coil, c.kind === 'power')] : [])] });
  }
  if (s.channels.length || s.spools.length) out.push({ id: 'lids', phase: 'lids', ids: [...s.channels, ...s.spools].map(c => c.id), cables: [], title: 'Fit the lids', lines: ['Check that no cable sticks out and press the lids onto the bases with the same numbers.'] });
  for (const b of s.bundles) {
    /* for a slanted crossing what counts is where the bunch passes the edge, not where it ends under the desktop */ const e = (b.way === 'rear' ? b.path.filter(q => q[2] > 0).at(-1) : null) ?? b.path[b.path.length - 1], name = dev.get(b.device)!.name, hole = pr.desk.cutouts.find(q => q.id === b.hole)?.name;
    out.push({ id: `bundle-${b.id}`, phase: 'hide', ids: [b.id], cables: [], title: `Braid the cables in ${b.id}: ${name}`, lines: [
      `Inside: ${b.cables.map(cname).join(', ')}.`,
      `Cut the split ⌀${b.d} mm sleeve to ${mm(b.length)}. Slip it on from the side, starting just behind the device, so the plugs stay outside.`,
      b.way === 'grommet' ? `The whole bundle goes through one grommet: “${hole}”.` : join(b.way === 'rear' ? 'The whole bundle drops behind the rear edge in one place: ' : 'The whole bundle rises from the floor to the desk in one place: ', where(pr, e[0], Math.min(e[1], pr.desk.depth)), '.'),
      'The sleeve ends under the desk where the cables split into the channels. Strap both ends so they do not fray.',
      ...(pr.desk.sitStand && b.way !== 'grommet' ? ['Leave a loose bend so the desk can rise.'] : [])] });
  }
  for (const q of s.drops) {
    const at = where(pr, q.rect.x + q.rect.w / 2, q.rect.y + q.rect.d / 2), names = q.cables.map(cname).join(', '), up = mm(q.foot - floorZ(pr));
    out.push({ id: `drop-${q.id}`, phase: 'hide', ids: [q.id], cables: [], title: q.kind === 'chain' ? `Fit the cable chain ${q.id}` : `Close the cable sleeve ${q.id}`, lines: [`Inside: ${names}.`, join('Place under the desk: ', at, '.'),
      ...(q.kind === 'chain' ? [`Join ${q.links} links and thread the cables, smaller plug first.`, `${deep.safe ? `Screw the top base into the desk with ${pack.drop.chain.screws} screws through the grid openings.` : 'Hold the top base in the place shown.'} Tape the bottom base to the desk leg, ${up} above the floor.`, ...(deep.say ? [deep.say] : [])]
        : [`Gather the cables into one bundle, wrap the ⌀${q.d} mm sleeve around it and close it from the channel exit down to ${up} above the floor (${mm(q.length)}).`, pr.desk.sitStand ? 'Leave a loose bend so the desk can rise.' : 'Halfway down, strap the bundle to the desk leg if one is near.'])] });
  }
  const last: string[] = ['Pull each part down gently. Check again after a day.'];
  if (pr.desk.sitStand) last.push('Move the desk slowly through its full travel. No cable may tighten or snag.');
  last.push(pr.devices.some(d => d.strip) ? 'Finally, plug the power strip into the wall outlet.' : 'Finally, plug everything into the wall outlet.');
  out.push({ id: 'check', phase: 'check', ids: [], cables: [], title: 'Check and power up', lines: last });
  return out;
}
