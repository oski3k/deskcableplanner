import type { SystemPack } from '../systems/types';
import { warm } from './spools';
import { liveBundles, tieKey, type Left } from './bundles';
import { arrangeIssues } from './arrange';
import { usedPorts } from './devices';
import { buildGrid, cellRect, notchRect, OK } from './grid';
import { thinCells } from './plates';
import { screwFor, STICK, tooLong } from './screws';
import { plugFits } from './ends';
import { lengthIssues } from './lengths';
import type { BundleInst, CableRoute, DropInst, Issue, PlateInst, Project, Rect, Solution } from './types';
import { grow, mm, overlap } from './util';

export function projectSafety(pr: Project): Issue[] {
  const out: Issue[] = [], dev = new Map(pr.devices.map(d => [d.id, d])), n = notchRect(pr);
  const off = (r: { x: number; y: number; w: number; d: number }) => { const x = r.x + r.w / 2, y = r.y + r.d / 2; return x < 0 || y < 0 || x > pr.desk.width || y > pr.desk.depth || !!n && x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.d; };
  for (const o of [...pr.obstacles, ...pr.desk.cutouts]) if (off(o)) out.push({ level: 'warn', code: 'off-desk', refs: [o.id], text: `“${o.name}” lies outside the desk.`, fix: 'Move it onto the desk or delete it.' });
  out.push(...arrangeIssues(pr));
  const feeds = new Map<string, string[]>(); // strip/power brick -> what draws from it
  for (const c of pr.cables) if (c.kind === 'power') {
    const a = dev.get(c.from.device), b = dev.get(c.to.device); if (!a || !b) continue;
    const pa = a.ports.find(p => p.id === c.from.port), pb = b.ports.find(p => p.id === c.to.port);
    const src = pa?.dir === 'out' ? a : pb?.dir === 'out' ? b : null; if (!src) continue;
    const dst = src === a ? b : a; feeds.set(src.id, [...(feeds.get(src.id) ?? []), dst.id]);
    if (src.strip && dst.strip) out.push({ level: 'error', code: 'daisy-chain', refs: [src.id, dst.id, c.id], text: `Power strip “${dst.name}” is plugged into strip “${src.name}”. Chaining strips can overheat them.`, fix: 'Plug each strip into its own wall outlet.' });
  }
  // connections that cannot be made in reality
  const plugged = new Map<string, string[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) plugged.set(`${e.device}|${e.port}`, [...(plugged.get(`${e.device}|${e.port}`) ?? []), c.id]);
  for (const [k, ids] of plugged) if (ids.length > 1) { const [d, p] = k.split('|'), q = dev.get(d), o = q?.ports.find(x => x.id === p); if (q && o) out.push({ level: 'warn', code: 'port-busy', refs: [ids[1], ...ids], text: `${ids.length} cables share one socket: “${q.name}”, ${o.name}.`, fix: q.strip || q.zone === 'wall' ? 'Pick another outlet, correct the number of outlets, or add a second strip or wall outlet.' : 'Pick another port for one of these cables.' }); }
  for (const c of pr.cables) {
    const a = dev.get(c.from.device), b = dev.get(c.to.device), pa = a?.ports.find(p => p.id === c.from.port), pb = b?.ports.find(p => p.id === c.to.port); if (!a || !b || !pa || !pb) continue;
    if (a === b) out.push({ level: 'error', code: 'self-cable', refs: [c.id], text: `“${c.name}” starts and ends at the same device.`, fix: 'Choose a different device at one end.' });
    else if (pa.dir !== 'both' && pa.dir === pb.dir) out.push({ level: 'warn', code: 'port-dir', refs: [c.id], text: pa.dir === 'in' ? `“${c.name}” joins two inputs.` : `“${c.name}” joins two outputs.`, fix: 'Check the ports at both ends.' });
    else if ((pa.kind === 'power') !== (pb.kind === 'power') && /* USB-C charges and carries data */ c.kind !== 'data') out.push({ level: 'warn', code: 'port-kind', refs: [c.id], text: `“${c.name}” joins power to a different kind of port.`, fix: 'Check the ports at both ends.' });
  }
  const fed = (d: Project['devices'][number]) => d.ports.some(p => p.kind === 'power' && p.dir === 'in' && plugged.has(`${d.id}|${p.id}`)), bare = pr.cables.length ? pr.devices.filter(d => d.ports.some(p => p.kind === 'power' && p.dir === 'in') && !fed(d)) : [];
  for (const d of bare) if (d.strip) out.push({ level: 'warn', code: 'strip-lead', refs: [d.id], text: `“${d.name}” has no lead to a wall outlet.`, fix: 'Add a cable from the wall outlet to the strip and enter its length.' });
  const idle = bare.filter(d => !d.strip); if (idle.length) out.push({ level: 'info', code: 'no-power', refs: [idle[0].id], text: `Without a power cable: ${idle.map(d => `“${d.name}”`).join(', ')}.`, fix: 'Add a cable if the device needs power.' });
  const load = (id: string, seen: Set<string>): number => { if (seen.has(id)) return 0; seen.add(id); return (feeds.get(id) ?? []).reduce((s, q) => s + (dev.get(q)!.strip ? load(q, seen) : /* a power brick only passes the power on */ Math.max(dev.get(q)!.watts, load(q, seen))), 0); };
  for (const d of pr.devices) if (d.strip) {
    const l = load(d.id, new Set());
    if (d.stripMax && l > d.stripMax) out.push({ level: 'error', code: 'overload', refs: [d.id], text: `“${d.name}” is overloaded: ${l} W with a ${d.stripMax} W limit.`, fix: 'Move some devices to another outlet.' });
    else if (d.stripMax && l > d.stripMax * 0.8) out.push({ level: 'warn', code: 'load-high', refs: [d.id], text: `“${d.name}” runs close to its limit: ${l} of ${d.stripMax} W.` });
    if (!d.stripMax) out.push({ level: 'warn', code: 'no-limit', refs: [d.id], text: `No power limit is set for “${d.name}”, so its load cannot be checked.`, fix: 'Copy the rating from the strip label.' });
    if (l === 0 && usedPorts(pr, d.id).size > 1) out.push({ level: 'info', code: 'no-watts', refs: [d.id], text: `Devices on “${d.name}” have no power draw set.` });
  }
  return out;
}

export function resultSafety(pr: Project, routes: CableRoute[], plates: PlateInst[], pack: SystemPack, drops: DropInst[] = []): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c]));
  out.push(...lengthIssues(pr, routes));
  const hot = routes.filter(r => r.coil?.spools.length && warm(pr, pack, cab.get(r.id)!));
  if (hot.length) out.push({ level: 'warn', code: 'hot-coil', refs: hot.map(r => r.id), text: `A lead that warms up under a heavy load is wound on spools: ${hot.map(r => `“${cab.get(r.id)!.name}”`).join(', ')}.`, fix: 'The amount per spool is limited by our heat estimate, not by a measurement. A shorter lead is best. If you keep this one, do not plug a heater or kettle into the strip, print the spools in PETG and check after an hour of use that they are not warm.' });
  if (drops.some(q => q.kind === 'chain')) out.push({ level: 'info', code: 'chain-check', text: 'The chain link dimensions come from the model description, not from a measurement.', fix: 'Print 2 links and the top base first. Check that the plugs pass through.' });
  const tip = screwFor(pack.drop.chain.screw, pr.desk.thickness);
  if (!tip.safe && drops.some(q => q.kind === 'chain')) out.push({ level: 'warn', code: 'chain-screw', text: `Do not screw the top chain base to this ${pr.desk.thickness} mm desktop: ${tooLong(pack.drop.chain.screw, pr.desk.thickness)}.`, fix: STICK });
  for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
    const m = [q.x + q.w / 2, q.y + q.d / 2], through = routes.filter(r => [...r.startFree, ...r.endFree].some(p => Math.abs(p[0] - m[0]) < 0.01 && Math.abs(p[1] - m[1]) < 0.01)).map(r => cab.get(r.id)!);
    const a = through.reduce((s, c) => s + Math.PI * c.diameter ** 2 / 4, 0), A = q.round ? Math.PI * Math.min(q.w, q.d) ** 2 / 4 : q.w * q.d;
    if (a > A * 0.5) out.push({ level: 'warn', code: 'grommet-full', refs: [q.id], text: `Grommet “${q.name}” will be tight: ${through.length} cables.`, fix: 'Feed the plugs one by one or use a second grommet.' });
    if (through.length && !through.every(c => plugFits(c.plugA, q) || plugFits(c.plugB, q))) out.push({ level: 'error', code: 'grommet-plug', refs: [q.id], text: `Not every plug fits through “${q.name}”.` });
  }
  const loose = plates.filter(p => p.screws.length < pack.plate.minScrews);
  if (loose.length) {
    // what left room there for only one cell
    const g = buildGrid(pr, pack), slim = thinCells(g, k => g.s[k] === OK), tight = loose.some(p => { for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) if (slim[(p.j + b) * g.nx + p.i + a]) return true; return false; }), near = (r: Rect, m = 0) => loose.some(p => overlap(grow(r, m), grow({ x: g.ox + p.i * g.p, y: g.oy + p.j * g.p, w: p.spec.nx * g.p, d: p.spec.ny * g.p }, g.p), 1)), list = (l: { name: string }[]) => l.map(o => `“${o.name}”`).join(', ');
    const holes = pr.desk.cutouts.filter(o => near(o)), walls = pr.obstacles.filter(o => near(o, o.margin)), gone = pr.removed.some(k => { const [i, j] = k.split(',').map(Number); return near(cellRect(g, i, j)); });
    const ways = [...(gone ? ['restore the removed grid cells next to them'] : []), ...(walls.length ? [`move ${list(walls)} away or reduce its margin`] : []), ...(holes.length ? [`check the position and size of ${list(holes)}`] : []), 'move the gear whose cables pass there'], say = ways.join(', or ');
    out.push({ level: 'warn', code: 'plate-mount', refs: loose.map(p => p.id), text: `These plates cannot be screwed on firmly (too few holes): ${loose.map(p => p.id).join(', ')}.`/* without certain advice we do not guess: `mountAdvice` adds the rest */, ...(tight ? { fix: `The free passage there is too narrow for a screw hole: it needs two cells. You can ${say}.` } : {}) });
  }
  if (pr.desk.sitStand && routes.some(r => [...r.startFree, ...r.endFree].some(p => p[2] < -150))) out.push({ level: 'info', code: 'sit-stand', text: `Floor and wall cables are sized for the highest desk position (${mm(pr.desk.heightMax)}). Leave them loose and test the full travel.` });
  return out;
}
/** Advice for loose plates, checked on finished layouts: the other grid or another variant that really does not have this note. */
export function mountAdvice(l: Solution[]) {
  const bad = (s: Solution | null) => !s || s.issues.some(i => i.code === 'plate-mount'), of = (o: Solution, lean: boolean) => (o.lean === lean ? o : o.twin);
  for (const v of l) for (const s of [v, v.twin]) for (const i of s?.issues ?? []) if (i.code === 'plate-mount') {
    const o = l.find(q => q !== v && !bad(of(q, s!.lean))), ways = [...(bad(of(v, !s!.lean)) ? [] : [`Turn ${s!.lean ? 'off' : 'on'} “Only the grid that is needed”: this layout then does not have this problem.`]), ...(o ? [`The variant “${o.title}” does not have it.`] : [])];
    i.fix = [i.fix, ...ways].filter(Boolean).join(' ') || `No variant or grid setting here avoids it. ${STICK}`;
  }
}
/** What we say about bundles: who was left out of them, and that power lies in them next to signal. */
export function bundleIssues(pr: Project, bundles: BundleInst[], left: Map<string, Left> = new Map()): Issue[] {
  const out: Issue[] = [], name = (id: string) => pr.devices.find(d => d.id === id)?.name ?? id;
  const FIX: Record<Left, string> = {
    apart: 'They have an “always apart” rule. Remove it in the routing rules to tie them.',
    pass: 'Together they do not fit through any grommet or behind the desk. Add a larger grommet or move the desk away from the wall.',
    short: 'They are too short for the shared path. A longer cable would help.',
    route: 'There is no good way under the desk for them from the shared spot. Move the device or restore the grid next to the opening.',
  };
  for (const b of liveBundles(pr)) {
    const got = bundles.find(q => q.device === b.device), miss = b.cables.filter(c => !got?.cables.includes(c.id)), by = new Map<Left, typeof miss>(); for (const c of miss) { const w = left.get(tieKey(b.device, c.id)) ?? 'route'; by.set(w, [...(by.get(w) ?? []), c]); }
    for (const [w, l] of by) out.push({ level: 'warn', code: 'bundle-left', refs: l.map(c => c.id), text: `Not in the “${name(b.device)}” braid: ${l.map(c => `“${c.name}”`).join(', ')}.`, fix: FIX[w] });
  }
  const mixed = bundles.filter(b => new Set(b.cables.map(id => pr.cables.find(c => c.id === id)!.kind === 'power')).size > 1);
  if (mixed.length && pr.rules.separatePower) out.push({ level: 'info', code: 'bundle-mixed', refs: [mixed[0].cables[0]], text: `In braid ${mixed.map(b => b.id).join(', ')} power lies next to data or video.`, fix: 'Under the desk they run apart again. If you notice interference in picture or sound, take the power lead out of the braid.' });
  return out;
}
