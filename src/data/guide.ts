
import type { Cable, Device, Project, Zone } from '../engine/types';
import { addDevice, cableTemplate, connect, followNames, freeOutlets, guessCable, isMains, withStrip } from './connect';
import { autowire, SOUND, USB } from './autowire';
import { CABLES, DEVICES, STAND } from './presets';
import { hang, keepCentre, onMonitor, settle } from '../engine/arrange';
import { flush } from '../engine/heights';
import { emptyProject } from './sample';
import { both, quo } from '../i18n/both';


const supplies = (d: Device) => d.ports.some(o => o.kind === 'power' && o.dir === 'out');

/** The new desk to start from: just a power strip and a wall outlet, so that devices have a source of power. */
export const freshProject = (): Project => ({ ...withStrip(emptyProject()).project, name: 'My desk' });
/** Devices added by the user. The strip and the outlets have their own place in the Devices step. */
export const ownGear = (p: Project) => p.devices.filter(d => !isMains(d));

/** Whether there is anything to lay out. The strip and its lead, which a new desk starts with, are not enough. */
export const routable = (p: Project) => p.cables.length > 0 && ownGear(p).length > 0;

export interface Added { project: Project; id: string; notes: string[] }
/** Adds a device together with its typical cables. Everything the user did not choose is reported in notes. */
export function addWired(p0: Project, preset: string): Added {
  // several presets are the same kind of device, such as a laptop open or in a stand
  const template = DEVICES.find(d => d.id === preset)!.make().template;
  // what counts is a free source, not the device itself: one power brick cannot serve two laptops
  const spare = (t: string, f: (d: Device) => boolean) => p0.devices.some(d => d.template === t && f(d)), idle = (d: Device) => freeOutlets(p0, d).length > 0 && !p0.cables.some(c => c.from.device === d.id), dockFree = (d: Device) => d.ports.some(o => o.kind === 'data' && o.dir !== 'in' && /laptop/i.test(o.name) && !p0.cables.some(c => [c.from, c.to].some(e => e.device === d.id && e.port === o.id)));
  const first = addDevice(p0, preset), ids = [first.id], notes: string[] = []; let p = first.project;
  if (preset === 'monitor-49') notes.push(both('This monitor gets one video cable. If it shows two pictures side by side, choose two video cables under “More”.', 'Ten monitor dostaje jeden kabel wideo. Jeśli pokazuje dwa obrazy obok siebie, wybierz dwa kable wideo w sekcji „Więcej”.'));
  if (template === 'laptop' && !spare('dock', dockFree) && !spare('psu', idle) && !spare('charger', idle)) {
    const r = addDevice(p, 'psu'), base = 'Laptop charger', same = p.devices.filter(d => d.name.startsWith(base)).length; ids.push(r.id); p = { ...r.project, devices: r.project.devices.map(d => (d.id === r.id ? { ...d, name: base + (same ? ` ${same + 1}` : '') } : d)) };
    notes.push(both('A laptop charger was added too. Delete it from the list if you do not have one.', 'Dodano też zasilacz laptopa. Usuń go z listy, jeśli go nie masz.'));
  }
  if (template === 'tablet' && !spare('charger', d => freeOutlets(p0, d).length > 0)) { const r = addDevice(p, 'charger'); ids.push(r.id); p = r.project; notes.push(both('A charger for the tablet was added too. Delete it from the list if you do not have one.', 'Dodano też ładowarkę do tabletu. Usuń ją z listy, jeśli jej nie masz.')); }
  // the dock charges the laptop, so a power brick added earlier by the app is redundant, unless someone entered the length of its cables
  if (template === 'dock') {
    const psu = p.devices.find(d => d.template === 'psu' && d.name === 'Laptop charger'), own = p.cables.filter(c => psu && [c.from.device, c.to.device].includes(psu.id));
    if (psu && p.devices.some(d => d.template === 'laptop') && own.every(c => c.owned === null)) { const off = new Set(own.map(c => c.id)); p = { ...p, devices: p.devices.filter(d => d.id !== psu.id), cables: p.cables.filter(c => !off.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => off.has(c))) }; notes.push(both('The dock charges the laptop, so its charger was taken off the list. If you have a separate one, add “Power brick”.', 'Stacja ładuje laptop, więc jego zasilacz zniknął z listy. Jeśli masz osobny, dodaj „Zasilacz”.')); }
  }
  // a new dock takes over monitors, audio and USB from the laptop, but only cables nobody has described yet
  let moved: string[] = [];
  if (template === 'dock') {
    const lap = new Set(p.devices.filter(d => d.template === 'laptop').map(d => d.id)), kind = (id: string) => p.devices.find(d => d.id === id)!.template;
    const gone = p.cables.filter(c => lap.has(c.from.device) && c.owned === null && (c.kind === 'video' || (c.kind === 'audio' && SOUND.includes(kind(c.to.device))) || (c.kind === 'data' && [...USB, 'hub'].includes(kind(c.to.device))))), off = new Set(gone.map(c => c.id));
    moved = gone.map(c => c.to.device); p = { ...p, cables: p.cables.filter(c => !off.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => off.has(c))) };
  }
  // a strip takes power only from the wall, everything else from a strip first
  if (template === 'strip' && !p.devices.some(d => isMains(d) && !d.strip)) { p = addDevice(p, 'wall-power').project; notes.push(both('A wall outlet was added. Enter its real position.', 'Dodano gniazdko w ścianie. Podaj jego prawdziwe położenie.')); }
  // the dock was waiting for a laptop: now it gets power and the monitors, before they go straight to the laptop
  if (template === 'laptop') ids.unshift(...p.devices.filter(d => d.template === 'dock').map(d => d.id));
  for (const id of ids) p = autowire(p, id).project;
  // whatever did not fit into the dock goes back to where it came from
  if (template === 'dock') for (const m of [...p.devices.filter(d => d.template === 'monitor').map(d => d.id), ...moved]) p = autowire(p, m).project;
  // an enlarged strip is mentioned once, with the final number of sockets
  const sockets = (d: Device) => d.ports.filter(o => o.kind === 'power' && o.dir === 'out').length;
  for (const d of p.devices.filter(isMains)) { const was = first.project.devices.find(o => o.id === d.id); if (was && sockets(d) > sockets(was)) notes.push(both(`Sockets ran out, so ${quo(d.name)} now has ${sockets(d)}. Correct this if yours differs.`, `Zabrakło gniazd, więc ${quo(d.name)} ma ich teraz ${sockets(d)}. Popraw to, jeśli u Ciebie jest inaczej.`)); }
  return { project: p, id: first.id, notes };
}

/** Opens a laptop or closes it in a vertical stand. The laptop keeps its size, and its ports move to the edge that faces the back, where the plugs usually are. */
export function stood(d: Device, up: boolean): Device {
  if (up === (d.upright === true)) return d;
  if (up) return { ...d, ...keepCentre(d, { w: STAND, d: d.w, h: d.d + 10 }), upright: true, ports: d.ports.map((o, i) => ({ ...o, side: 'back', offset: Math.round((i + 1) * STAND / (d.ports.length + 1)) })) };
  const { upright: _, ...flat } = d, tp = DEVICES.find(t => t.id === 'laptop')!.make(), w = d.d, depth = Math.max(5, d.h - 10);
  return { ...flat, ...keepCentre(flat, { w, d: depth, h: tp.h }), ports: d.ports.map(o => { const t = tp.ports.find(q => q.id === o.id); return t ? { ...o, side: t.side, offset: Math.round(t.offset * depth / tp.d) } : { ...o, offset: Math.round(w / 2) }; }) };
}
/** From this weight on, a device under the desktop gets its own mounting instead of a printed holder. A cautious assumption: nobody has tested the load. */
const HEAVY = 3000;
/** Moves a device to another place: the wall hangs it above the desk, and under the desktop a heavy one is screwed on by the user. Says what the app chose by itself. */
export function moveTo(p: Project, d0: Device, zone: Zone): { project: Project; notes: string[] } {
  if (zone === d0.zone) return { project: p, notes: [] }; const d = zone === 'top' ? d0 : stood(d0, false), notes: string[] = [], { out: _, ...flat } = d, was = d.zone === 'wall'; let q: Device = { ...flat, zone, pinned: zone !== 'under' || d.pinned, z: 0, lift: 0, arm: null };
  if (zone === 'wall') {
    const held = d.template === 'webcam' ? p.devices.filter(o => o.zone === 'wall' && o.template === 'monitor') : [];
    q = held.length ? settle({ ...p, devices: held }, q) : hang(p, { ...q, ...keepCentre(d, { rot: 0, zone }) }); if (d.template === 'monitor') notes.push(both('The monitor now hangs on a wall arm. Check its height above the floor.', 'Monitor wisi teraz na ramieniu ściennym. Sprawdź jego wysokość nad podłogą.'));
  } else {
    if (zone === 'under') { if (d.weight >= HEAVY && !d.strip) { q = { ...q, mount: 'own' }; notes.push(both(`${quo(d.name)} is heavy, so instead of a printed holder it has your own mounting, for example metal brackets.`, `${quo(d.name)} jest ciężki, dlatego zamiast drukowanego uchwytu ma własne mocowanie, na przykład metalowe wsporniki.`)); } if (d.watts > 0 && !d.airGap && d.template !== 'strip') q = { ...q, airGap: 25 }; }
    q = was || zone === 'top' ? settle(p, q) : { ...q, ...keepCentre(d, { zone, mount: q.mount }) };
  }
  // a camera on the edge of the screen goes with it
  const rides = (o: Device) => d0.template === 'monitor' && o.template === 'webcam' && (d0.zone === 'top' ? onMonitor({ ...p, devices: [d0] }, o) : o.zone === 'wall' && Math.abs(d0.z + d0.h - o.z) < 15 && o.x + o.w > d0.x && o.x < d0.x + d0.w);
  const ride = (o: Device): Device => { const { out: __, ...c } = o; return settle({ ...p, devices: [q] }, { ...c, zone: 'top', z: 0, lift: 0 }); };
  return { project: { ...p, devices: p.devices.map(o => (o.id === d.id ? q : rides(o) ? ride(o) : o)) }, notes };
}
/** One video cable to a monitor, or two when it shows two pictures side by side. Adds the missing cable or removes the spare one. */
export function setFeeds(p: Project, id: string, n: 1 | 2): { project: Project; notes: string[] } {
  const q = { ...p, devices: p.devices.map(d => { if (d.id !== id) return d; const { feeds: _, ...one } = d; return n === 2 ? { ...one, feeds: 2 as const } : one; }) };
  if (n === 2) { const r = autowire(q, id); return { project: r.project, notes: r.notes }; }
  const off = new Set(q.cables.filter(c => c.kind === 'video' && [c.from.device, c.to.device].includes(id)).slice(1).map(c => c.id)); if (!off.size) return { project: q, notes: [] };
  return { project: { ...q, cables: q.cables.filter(c => !off.has(c.id)), locks: q.locks.filter(l => !l.cables.some(c => off.has(c))) }, notes: [both('The second video cable was removed.', 'Drugi kabel wideo został usunięty.')] };
}

/** Cables shown with a device. The strip shows only its own lead, because the rest are listed with the devices it powers. */
export const cablesOf = (p: Project, d: Device): Cable[] => p.cables.filter(c => (c.to.device === d.id || (c.from.device === d.id && !d.strip)));
/** Devices we ask about cables for. A wall outlet only when its cable is not listed with the other end. */
export const wiredGear = (p: Project) => {
  const set = new Map(p.devices.map(d => [d.id, flush(d)])), l = p.devices.filter(d => (flush(d) ? p.cables.some(c => [c.from, c.to].some(e => e.device === d.id) && [c.from, c.to].every(e => set.get(e.device) === true)) : d.ports.length > 0 || p.cables.some(c => c.to.device === d.id || c.from.device === d.id)));
  return [...l.filter(d => !d.strip), ...l.filter(d => d.strip)];
};
export const otherEnd = (c: Cable, d: string) => (c.from.device === d ? c.to.device : c.from.device);

/** Whether these two devices have the connectors this cable joins. */
function takes(a: Device, b: Device, cable: string): boolean {
  if (a.template === 'custom' || b.template === 'custom') return true;
  const has = (d: Device, kind: string, dir: 'in' | 'out', name?: RegExp) => d.ports.some(o => o.kind === kind && (o.dir === dir || o.dir === 'both') && (!name || name.test(o.name)));
  const either = (kind: string, name?: RegExp) => (has(a, kind, 'out', name) && has(b, kind, 'in', name)) || (has(b, kind, 'out', name) && has(a, kind, 'in', name));
  if (cable === 'hdmi' || cable === 'dp') return either('video');
  if (cable === 'audio') return either('audio');
  if (cable === 'lan') return either('data', /LAN|WAN|Ethernet/i);
  // USB-C also carries video, so it fits a monitor
  if (cable === 'usbc') return [a, b].every(d => ['laptop', 'dock', 'monitor', 'tablet'].includes(d.template) || d.ports.some(o => /USB-?C|laptop/i.test(o.name)));
  return either('data', /USB|computer|laptop/i);
}
/** Targets for a cable: the ones it fits first, the rest separately. For power, `targets` is enough. */
export function fitting(a: Device, list: Device[], cable: string): [Device[], Device[]] {
  if (CABLES.find(c => c.id === cable)?.kind === 'power') return [list, []];
  return [list.filter(o => takes(a, o, cable)), list.filter(o => !takes(a, o, cable))];
}

/** Where a cable of the given kind can go from this device. */
export function targets(p: Project, d: Device, power: boolean): Device[] {
  return p.devices.filter(o => o.id !== d.id && o.template !== 'mat' && (power ? supplies(o) || (supplies(d) && !flush(o)) : !isMains(o)));
}

export type Changed = { ok: true; project: Project; notes: string[] } | { ok: false; text: string };
/** Changes the other end of a cable and, with `cable`, also its kind, and picks the ports itself. Without `cable`, dimensions entered by the user stay. */
export function rewire(p: Project, id: string, device: string, q: { to: string; cable?: string }): Changed {
  const old = p.cables.find(c => c.id === id)!, a = p.devices.find(d => d.id === device)!, b = p.devices.find(d => d.id === q.to)!, hint = guessCable(a, b);
  const cable = q.cable ?? cableTemplate(old)?.id ?? (CABLES.find(x => x.id === hint && x.kind === old.kind) ?? CABLES.find(x => x.kind === old.kind)!).id;
  const r = connect({ ...p, cables: p.cables.filter(c => c.id !== id) }, { from: device, to: q.to, cable, owned: old.owned });
  if (!r.ok) return r;
  const n = r.project.cables.find(c => c.id === r.id)!, ends = { from: n.from, to: n.to }; let next: Cable;
  if (q.cable) { next = { ...old, ...ends, kind: n.kind, diameter: n.diameter, minBend: n.minBend, plugA: n.plugA, plugB: n.plugB, color: n.kind === old.kind ? old.color : n.color }; delete next.bendKnown; }
  // the plugs follow their ends when the cable changes direction
  else { const turned = (old.from.device === device) !== (n.from.device === device); next = { ...old, ...ends, ...(turned ? { plugA: old.plugB, plugB: old.plugA } : {}) }; }
  const project = { ...r.project, cables: p.cables.map(c => (c.id === id ? next : c)), locks: p.locks.filter(l => !l.cables.includes(id)) };
  return { ok: true, notes: r.notes, project: followNames(p, project) };
}
