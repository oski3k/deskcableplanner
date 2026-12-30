
import type { Cable, Device, Project } from '../engine/types';
import { addDevice, cableTemplate, connect, followNames, freeOutlets, guessCable, isMains, withStrip } from './connect';
import { autowire, SOUND, USB } from './autowire';
import { CABLES } from './presets';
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
export function addWired(p0: Project, template: string): Added {
  // what counts is a free source, not the device itself: one power brick cannot serve two laptops
  const spare = (t: string, f: (d: Device) => boolean) => p0.devices.some(d => d.template === t && f(d)), idle = (d: Device) => freeOutlets(p0, d).length > 0 && !p0.cables.some(c => c.from.device === d.id), dockFree = (d: Device) => d.ports.some(o => o.kind === 'data' && o.dir !== 'in' && /laptop/i.test(o.name) && !p0.cables.some(c => [c.from, c.to].some(e => e.device === d.id && e.port === o.id)));
  const first = addDevice(p0, template), ids = [first.id], notes: string[] = []; let p = first.project;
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

/** Cables shown with a device. The strip shows only its own lead, because the rest are listed with the devices it powers. */
export const cablesOf = (p: Project, d: Device): Cable[] => p.cables.filter(c => (c.to.device === d.id || (c.from.device === d.id && !d.strip)));
/** Devices we ask about cables for. A wall outlet only when its cable is not listed with the other end. */
export const wiredGear = (p: Project) => {
  const zone = new Map(p.devices.map(d => [d.id, d.zone])), l = p.devices.filter(d => (d.zone === 'wall' ? p.cables.some(c => [c.from, c.to].some(e => e.device === d.id) && [c.from, c.to].every(e => zone.get(e.device) === 'wall')) : d.ports.length > 0 || p.cables.some(c => c.to.device === d.id || c.from.device === d.id)));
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
  return p.devices.filter(o => o.id !== d.id && o.template !== 'mat' && (power ? supplies(o) || (supplies(d) && o.zone !== 'wall') : !isMains(o)));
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
