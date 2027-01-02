import { bundleable, liveBundles } from '../engine/bundles';

import { buildGrid, OFF } from '../engine/grid';
import type { Cable, Device, End, Lock, Port, Project } from '../engine/types';
import { getSystem } from '../systems';
import { place, wallY } from '../engine/arrange';
import { CABLES, DEVICES, newCable, type CableTemplate } from './presets';
import { both, quo } from '../i18n/both';


export const fresh = (pre: string, taken: { id: string }[]) => { let n = taken.length + 1; while (taken.some(q => q.id === `${pre}${n}`)) n++; return `${pre}${n}`; };
/** A 230 V source: a power strip or a wall outlet. */
export const isMains = (d: Device) => d.strip || (d.zone === 'wall' && d.ports.some(p => p.kind === 'power' && p.dir === 'out'));
/** A wall outlet, unlike a power strip screwed to the wall. */
export const isOutletWall = (d: Device) => d.zone === 'wall' && !d.strip && isMains(d);
const outs = (d: Device) => d.ports.filter(p => p.kind === 'power' && p.dir === 'out');
const taken = (p: Project, d: string, o: string) => p.cables.some(c => (c.from.device === d && c.from.port === o) || (c.to.device === d && c.to.port === o));
export const freeOutlets = (p: Project, d: Device) => outs(d).filter(o => !taken(p, d.id, o.id));
/** The template a cable was made from, or null once the user has changed its dimensions. */
export const cableTemplate = (c: Cable): CableTemplate | null => CABLES.find(t => t.kind === c.kind && t.diameter === c.diameter && t.plugA.w === c.plugA.w && t.plugB.w === c.plugB.w && t.plugA.l === c.plugA.l) ?? null;

/** Suggests a cable for a pair of devices. The user sees it in the form and can change it. */
export function guessCable(a: Device, b: Device): CableTemplate['id'] {
  const is = (d: Device, ...t: string[]) => t.includes(d.template), any = (...t: string[]) => is(a, ...t) || is(b, ...t), has = (d: Device, k: Port['kind']) => d.ports.some(p => p.kind === k);
  if (isMains(a) || isMains(b)) { const o = isMains(a) ? b : a; return isMains(a) && isMains(b) ? 'strip-lead' : is(o, 'monitor', 'pc-floor') || o.watts > 120 ? 'c13' : 'flat'; }
  if (any('charger') && any('laptop', 'tablet')) return 'usbc';
  if (any('psu', 'charger')) return 'dc';
  if (any('wall-lan', 'router', 'switch', 'nas')) return 'lan';
  if (any('monitor') && (has(a, 'video') && has(b, 'video'))) { const s = is(a, 'monitor') ? b : a; return s.ports.some(p => p.kind === 'video' && !/HDMI/i.test(p.name)) ? 'dp' : 'hdmi'; }
  if (any('speaker', 'soundbar', 'subwoofer', 'headphones')) return 'audio';
  if (any('dock') && any('laptop')) return 'usbc';
  return 'usba';
}
/** Suggests a cable for two given ports. */
export function guessPorts(a: Device, ap: Port, b: Device, bp: Port): CableTemplate['id'] {
  const n = `${a.name} ${ap.name} ${b.name} ${bp.name}`;
  if (ap.kind === 'power' && bp.kind === 'power') return isMains(a) || isMains(b) ? guessCable(a, b) : 'dc';
  if (ap.kind === 'video' || bp.kind === 'video') return /HDMI/i.test(ap.name + bp.name) ? 'hdmi' : 'dp';
  if (ap.kind === 'audio' && bp.kind === 'audio') return 'audio';
  return /LAN|WAN/i.test(ap.name + bp.name) ? 'lan' : /USB-C|Laptop/i.test(n) ? 'usbc' : 'usba';
}

const NAMED: Record<string, RegExp> = { hdmi: /HDMI/i, dp: /DisplayPort|\bDP\b/i, usbc: /USB-?C|laptop/i, usba: /USB|computer/i, lan: /LAN|WAN|Ethernet/i };
const LABEL: Record<string, string> = { hdmi: 'HDMI', dp: 'DisplayPort', usbc: 'USB-C', usba: 'USB', lan: 'LAN', audio: 'Audio' };
const AUTO = 'auto';
/** Adds a port in the widest gap on the back panel. */
function withPort(d: Device, tp: CableTemplate, dir: Port['dir']): { d: Device; port: Port } {
  const len = d.w, at = [0, ...d.ports.filter(p => p.side === 'back').map(p => p.offset).sort((a, b) => a - b), len]; let best = 0; for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > at[best + 1] - at[best]) best = i - 1;
  const base = tp.kind === 'power' ? 'Power' : (LABEL[tp.id] ?? tp.name), n = d.ports.filter(p => p.name.startsWith(base)).length;
  // the “auto” prefix marks a port added by the app: it disappears with its last cable (dropRefs)
  const port: Port = { id: fresh(AUTO, d.ports), name: n ? `${base} ${n + 1}` : base, kind: tp.kind, dir, side: 'back', offset: Math.round((at[best] + at[best + 1]) / 2) };
  return { d: { ...d, ports: [...d.ports, port] }, port };
}
export type Joined = { ok: true; project: Project; id: string; notes: string[] } | { ok: false; text: string };
/** Connects two devices with the chosen cable: picks free ports, adds a missing one and says so. */
export function connect(p: Project, q: { from: string; to: string; cable: string; owned: number | null }): Joined {
  const tp = CABLES.find(c => c.id === q.cable)!, notes: string[] = []; let a = p.devices.find(d => d.id === q.from), b = p.devices.find(d => d.id === q.to);
  if (!a || !b) return { ok: false, text: both('Choose both cable ends.', 'Wybierz oba końce kabla.') };
  if (a === b) return { ok: false, text: both('A cable must join two different devices.', 'Kabel musi łączyć dwa różne urządzenia.') };
  let A: Port | undefined, B: Port | undefined;
  if (tp.kind === 'power') {
    // power flows from the outlet through the strip to the devices, so the order of selection does not matter
    const rank = (d: Device) => (d.strip ? 2 : !outs(d).length ? 0 : d.zone === 'wall' ? 3 : 1); if (rank(b) > rank(a)) [a, b] = [b, a];
    if (!outs(a).length) return { ok: false, text: both(`Neither ${quo(a.name)} nor ${quo(b.name)} supplies power. Plug the device into a strip, an outlet or a power brick.`, `Ani ${quo(a.name)}, ani ${quo(b.name)} nie daje zasilania. Podłącz urządzenie do listwy, gniazdka lub zasilacza.`) };
    A = freeOutlets(p, a)[0];
    if (!A) return { ok: false, text: isMains(a) ? both(`${quo(a.name)} has no free socket. Correct the number of sockets in the Devices step, or add another strip or outlet.`, `${quo(a.name)} nie ma wolnego gniazda. Popraw liczbę gniazd w kroku Urządzenia albo dodaj drugą listwę lub gniazdko.`) : both(`The power output of ${quo(a.name)} is already in use.`, `Wyjście zasilania w ${quo(a.name)} jest już zajęte.`) };
    const ins = b.ports.filter(o => o.kind === 'power' && o.dir !== 'out'); B = ins.find(o => !taken(p, b!.id, o.id));
    if (!B && ins.length) return { ok: false, text: both(`${quo(b.name)} already has a power cable. Change or delete that one.`, `${quo(b.name)} ma już kabel zasilający. Zmień go lub usuń.`) };
    if (!B) { const r = withPort(b, tp, 'in'); b = r.d; B = r.port; notes.push(added(b, B)); }
  } else {
    const re = NAMED[tp.id], fit = (d: Device, dir: 'in' | 'out') => {
      const l = d.ports.filter(o => !taken(p, d.id, o.id) && (re ? re.test(o.name) : o.kind === tp.kind) && (o.kind === tp.kind || tp.id === 'usbc')), ok = (o: Port) => o.dir === dir || o.dir === 'both'; return l.find(o => ok(o) && o.dir === dir) ?? l.find(ok);
    };
    // the signal goes from the computer to the monitor: swap the ends if only that way fits
    const there = [fit(a, 'out'), fit(b, 'in')], back = [fit(b, 'out'), fit(a, 'in')], n = (l: unknown[]) => l.filter(Boolean).length, source = (d: Device) => ['pc-floor', 'pc-under', 'laptop', 'dock', 'hub'].indexOf(d.template);
    if (n(back) > n(there) || (n(back) === n(there) && n(back) < 2 && source(b) >= 0 && source(a) < 0)) { [a, b] = [b, a]; [A, B] = back; } else [A, B] = there;
    if (!A) { const r = withPort(a, tp, 'out'); a = r.d; A = r.port; notes.push(added(a, A)); }
    if (!B) { const r = withPort(b, tp, 'in'); b = r.d; B = r.port; notes.push(added(b, B)); }
  }
  const id = fresh('k', p.cables), n = p.cables.filter(c => c.kind === tp.kind).length, base = `${a.name} → ${b.name}`, name = p.cables.some(c => c.name === base) ? `${base}, ${tp.name}` : base;
  const c: Cable = { ...newCable(tp, id, n), name, owned: q.owned, from: { device: a.id, port: A.id }, to: { device: b.id, port: B.id } };
  return { ok: true, id, notes, project: { ...p, devices: p.devices.map(d => (d.id === a!.id ? a! : d.id === b!.id ? b! : d)), cables: [...p.cables, c] } };
}
const added = (d: Device, o: Port) => both(`${quo(d.name)} got a ${o.name} port in the middle of the free part of its back. If it sits elsewhere, correct it in the Devices step.`, `${quo(d.name)} ma teraz port ${quo(o.name)} pośrodku wolnej części tylnej ścianki. Jeśli jest gdzie indziej, popraw to w kroku Urządzenia.`);

const autoName = (p: Project, c: Cable) => { const n = (id: string) => p.devices.find(d => d.id === id)?.name; return `${n(c.from.device)} → ${n(c.to.device)}`; };
/** Cable names built from device names follow a change of the device name or of the cable end. Names typed by hand stay. */
export function followNames(old: Project, p: Project): Project {
  if (old.devices === p.devices && old.cables === p.cables) return p; const was = new Map(old.cables.map(c => [c.id, c])); let hit = false;
  const cables = p.cables.map(c => { const o = was.get(c.id); if (!o || o.name !== c.name) return c; const a = autoName(old, o), b = autoName(p, c); if (a === b || !(c.name === a || c.name.startsWith(`${a}, `))) return c; hit = true; return { ...c, name: b + c.name.slice(a.length) }; });
  return hit ? { ...p, cables } : p;
}

/** Outlets and devices on the wall stay on the wall, also when the desktop depth or the gap behind it changes. */
export const onWall = (p: Project): Project => { const off = (d: Device) => d.zone === 'wall' && d.y !== wallY(p, d); return p.devices.some(off) ? { ...p, devices: p.devices.map(d => (off(d) ? { ...d, y: wallY(p, d) } : d)) } : p; };

/** Removes ports added by the app that have just lost their last cable. */
function unadd(old: Project, p: Project): Project {
  if (old.cables === p.cables) return p; const ends = (q: Project) => new Set(q.cables.flatMap(c => [c.from, c.to].map(e => `${e.device}.${e.port}`))), was = ends(old), now = ends(p);
  const dead = (d: Device, o: Port) => new RegExp(`^${AUTO}\\d+$`).test(o.id) && was.has(`${d.id}.${o.id}`) && !now.has(`${d.id}.${o.id}`);
  return p.devices.some(d => d.ports.some(o => dead(d, o))) ? { ...p, devices: p.devices.map(d => (d.ports.some(o => dead(d, o)) ? { ...d, ports: d.ports.filter(o => !dead(d, o)) } : d)) } : p;
}
/** After a cable or device is removed, cleans up whatever pointed at it: route locks, pair rules, bundles and areas meant only for that cable. A new cable may get the freed number and must not inherit them. */
export function dropRefs(old: Project, p0: Project): Project {
  const p = unadd(old, p0);
  const lost = <T extends { id: string }>(a: T[], b: T[]) => { if (a === b) return new Set<string>(); const now = new Set(b.map(o => o.id)); return new Set(a.filter(o => !now.has(o.id)).map(o => o.id)); };
  const gone = lost(old.cables, p.cables), dev = lost(old.devices, p.devices); if (!gone.size && !dev.size) return p;
  const q = freed(p, gone), left = (l: string[]) => l.filter(c => !gone.has(c));
  return { ...q, rules: { ...q.rules, pairs: q.rules.pairs.filter(r => !gone.has(r.a) && !gone.has(r.b)) }, bundles: q.bundles.filter(b => !dev.has(b.device)).map(b => ({ ...b, cables: left(b.cables) })).filter(b => b.cables.length > 1),
    avoid: q.avoid.map(z => ({ ...z, cables: left(z.cables), was: z.cables.length })).filter(z => !z.was || z.cables.length).map(({ was: _, ...z }) => z) };
}

/** After a desk change, removes waypoints and locks that fell outside its grid. was: the project before a whole series of changes in one field, because “130” on the way to “1300” must not delete anything for good. note: what to tell the person, empty when nothing was removed. */
export function fitDesk(p0: Project, was?: Project): { project: Project; note: string } {
  const old = was && new Map(was.cables.map(c => [c.id, c.via])), p = was ? { ...p0, locks: was.locks, cables: p0.cables.map(c => ({ ...c, via: old!.get(c.id) ?? c.via })) } : p0;
  if (!p.locks.length && !p.cables.some(c => c.via.length)) return { project: p0, note: '' };
  const g = buildGrid(p, getSystem(p.system)), on = (i: number, j: number) => i >= 0 && j >= 0 && i < g.nx && j < g.ny && g.s[j * g.nx + i] !== OFF, block = (l: Lock) => l.cells.every(([i, j]) => on(i, j) && on(i + l.w - 1, j + l.w - 1));
  const cut = p.cables.filter(c => !c.via.every(([i, j]) => on(i, j))), gone = p.locks.filter(l => !block(l)); if (!cut.length && !gone.length) return { project: was ? p : p0, note: '' };
  const n = cut.reduce((a, c) => a + c.via.filter(([i, j]) => !on(i, j)).length, 0), names = (ids: string[]) => { const l = [...new Set(ids)].map(id => `${quo(p.cables.find(c => c.id === id)?.name ?? id)}`); return `${l.slice(0, 3).join(', ')}${l.length > 3 ? '…' : ''}`; };
  const what = [...(n ? [both(`${n} ${n === 1 ? 'waypoint' : 'waypoints'} of ${names(cut.map(c => c.id))}`, `punkty pośrednie (${n}) kabli ${names(cut.map(c => c.id))}`)] : []), ...(gone.length ? [both(`${gone.length} locked ${gone.length === 1 ? 'route' : 'routes'} of ${names(gone.flatMap(l => l.cables))}`, `zablokowane trasy (${gone.length}) kabli ${names(gone.flatMap(l => l.cables))}`)] : [])].join(both(' and ', ' i '));
  return { project: { ...p, locks: p.locks.filter(block), cables: p.cables.map(c => (cut.includes(c) ? { ...c, via: c.via.filter(([i, j]) => on(i, j)) } : c)) }, note: both(`Removed ${what}: ${n + gone.length === 1 ? 'it was' : 'they were'} outside the changed desk.`, `Po zmianie biurka usunięto to, co znalazło się poza nim: ${what}.`) };
}

/** A new device in the first free place, from the middle outwards. */
export function addDevice(p: Project, template: string): { project: Project; id: string } {
  const tp = DEVICES.find(d => d.id === template)!, id = fresh('d', p.devices), base = tp.name, same = p.devices.filter(d => d.name === base || (d.name.startsWith(`${base} `) && /^\d+$/.test(d.name.slice(base.length + 1)))).length;
  return { id, project: { ...p, devices: place(p, { ...tp.make(), id, name: base + (same ? ` ${same + 1}` : ''), x: 0, y: 0 }) } };
}

/** Typical width of a power strip or wall outlet with n sockets. */
const typicalWidth = (d: Device, n: number) => (d.strip ? 80 + n * 50 : Math.max(80, n * 40));
/** The width follows the number of sockets both ways. A typical width stays typical, and a width typed by hand grows or shrinks by the space the sockets take. */
function widthFor(d: Device, was: number, n: number): number {
  if (was === n) return d.w; for (let k = 1; k <= 20; k++) if (d.w === typicalWidth(d, k)) return typicalWidth(d, n);
  return Math.max(n * 30, d.w + typicalWidth(d, n) - typicalWidth(d, was));
}
/** Spreads n sockets evenly and adjusts the width. Sockets in use are not removed, so the result may have more of them than was entered. */
export function withOutlets(p: Project, d: Device, n: number): Device {
  const own = outs(d), busy = own.filter(o => taken(p, d.id, o.id)), keep = own.filter(o => busy.includes(o)), rest = own.filter(o => !busy.includes(o)).slice(0, Math.max(0, n - busy.length)), list = own.filter(o => keep.includes(o) || rest.includes(o)), pre = own[0]?.id.replace(/\d+$/, '') || 'out', side = own[0]?.side ?? 'front';
  while (list.length < n) list.push({ id: fresh(pre, [...d.ports, ...list]), name: '', kind: 'power', dir: 'out', side, offset: 0 });
  const w = widthFor(d, own.length, list.length), from = d.strip ? Math.min(60, w * 0.2) : w / list.length / 2, step = list.length > 1 ? (d.strip ? Math.min(50, (w - from - 30) / (list.length - 1)) : w / list.length) : 0, name = (i: number) => `Outlet ${i + 1}`;
  // names given by the user stay
  const auto = (s: string) => !s || /^Outlet \d+$/.test(s);
  return { ...d, w, ports: [...d.ports.filter(o => !own.includes(o)), ...list.map((o, i) => ({ ...o, name: auto(o.name) ? name(i) : o.name, offset: Math.round(from + i * step) }))] };
}

export interface Rewired { project: Project; notes: string[] }
const freed = (p: Project, ids: Set<string>): Project => ({ ...p, locks: p.locks.filter(l => !l.cables.some(c => ids.has(c))) });
/** Removes the strips and plugs their cables straight into wall outlets. Adds missing sockets and says so. */
export function withoutStrip(p0: Project): Rewired {
  const strips = new Set(p0.devices.filter(d => d.strip).map(d => d.id)), notes: string[] = []; let p = { ...p0, cables: p0.cables.filter(c => !strips.has(c.to.device) && !(strips.has(c.from.device) && strips.has(c.to.device))) };
  const moved = p.cables.filter(c => strips.has(c.from.device)), ids = new Set(moved.map(c => c.id)), gone = p0.cables.filter(c => !p.cables.includes(c));
  p = { ...p, devices: p.devices.filter(d => !strips.has(d.id)) };
  if (!p.devices.some(isMains)) { const r = addDevice(p, 'wall-power'); p = r.project; notes.push(both('A wall outlet was added. Enter its real position.', 'Dodano gniazdko w ścianie. Podaj jego prawdziwe położenie.')); }
  p = { ...p, cables: p.cables.filter(c => !ids.has(c.id)) };
  const need = moved.length, room = p.devices.filter(isMains).reduce((a, d) => a + freeOutlets(p, d).length, 0);
  if (need > room) { const w = p.devices.find(isMains)!, n = outs(w).length + need - room; p = { ...p, devices: p.devices.map(d => (d.id === w.id ? withOutlets(p, d, n) : d)) }; notes.push(both(`More sockets are needed, so ${quo(w.name)} now has ${n}. Correct this if your wall differs.`, `Potrzeba więcej gniazd, więc ${quo(w.name)} ma ich teraz ${n}. Popraw to, jeśli u Ciebie jest inaczej.`)); }
  for (const c of moved) { const w = p.devices.find(d => isMains(d) && freeOutlets(p, d).length)!, end: End = { device: w.id, port: freeOutlets(p, w)[0].id }; p = { ...p, cables: [...p.cables, { ...c, from: end }] }; }
  const order = new Map(p0.cables.map((c, i) => [c.id, i])); p = { ...p, cables: [...p.cables].sort((a, b) => order.get(a.id)! - order.get(b.id)!) };
  return { project: freed(p, new Set([...ids, ...gone.map(c => c.id)])), notes };
}
/** Adds a strip, moves the cables from the wall outlets to it and adds a strip lead of unknown length. */
export function withStrip(p0: Project): Rewired {
  const wall = new Set(p0.devices.filter(isOutletWall).map(d => d.id)), moved = p0.cables.filter(c => c.kind === 'power' && wall.has(c.from.device)), ids = new Set(moved.map(c => c.id)), notes: string[] = [];
  let r = addDevice(p0, 'strip'), p: Project = { ...r.project, cables: p0.cables.filter(c => !ids.has(c.id)) }; const strip = r.id;
  if (!wall.size) { r = addDevice(p, 'wall-power'); p = r.project; notes.push(both('A wall outlet was added. Enter its real position.', 'Dodano gniazdko w ścianie. Podaj jego prawdziwe położenie.')); }
  const have = outs(p.devices.find(d => d.id === strip)!).length;
  if (moved.length > have) { p = { ...p, devices: p.devices.map(d => (d.id === strip ? withOutlets(p, d, moved.length) : d)) }; notes.push(both(`The strip has ${moved.length} sockets because that many cables were in the wall. Correct the count and size if yours differs.`, `Listwa ma tyle gniazd, ile kabli było w ścianie: ${moved.length}. Popraw ich liczbę i wymiary, jeśli Twoja jest inna.`)); }
  for (const c of moved) { const d = p.devices.find(q => q.id === strip)!; p = { ...p, cables: [...p.cables, { ...c, from: { device: strip, port: freeOutlets(p, d)[0].id } }] }; }
  const order = new Map(p0.cables.map((c, i) => [c.id, i])); p = { ...p, cables: [...p.cables].sort((a, b) => order.get(a.id)! - order.get(b.id)!) };
  const from = p.devices.find(isOutletWall)!.id, j = connect(p, { from, to: strip, cable: 'strip-lead', owned: null });
  if (j.ok) { p = j.project; notes.push(both('A lead for the strip was added. Enter its length in the Cables step.', 'Dodano przewód listwy. Wpisz jego długość w kroku Kable.')); }
  return { project: freed(p, ids), notes };
}

/** Sets which cables of a device are tied into a bundle. Fewer than two cables means no bundle. */
export function tie(pr: Project, device: string, cables: string[]): Project {
  const l = bundleable(pr, device).map(c => c.id).filter(id => cables.includes(id)), rest = pr.bundles.filter(b => b.device !== device);
  return { ...pr, bundles: l.length > 1 ? [...rest, { device, cables: l }] : rest };
}
/** Devices with at least two cables that can be tied together, and what is already tied. */
export const tieOffers = (pr: Project) => pr.devices.flatMap(d => { const all = bundleable(pr, d.id), on = liveBundles(pr).find(b => b.device === d.id)?.cables.map(c => c.id) ?? []; return all.length > 1 ? [{ device: d, all, on }] : []; });
