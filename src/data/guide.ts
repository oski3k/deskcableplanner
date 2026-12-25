
import type { Cable, Device, Project } from '../engine/types';
import { addDevice, cableTemplate, connect, followNames, freeOutlets, guessCable, isMains, withStrip } from './connect';
import { arrangeIssues } from '../engine/arrange';
import { autowire, SOUND, USB } from './autowire';
import { CABLES } from './presets';
import { emptyProject } from './sample';


const supplies = (d: Device) => d.ports.some(o => o.kind === 'power' && o.dir === 'out');

/** Nowe biurko na start: sama listwa i gniazdko, żeby sprzęt miał skąd brać prąd. */
export const freshProject = (): Project => ({ ...withStrip(emptyProject()).project, name: 'My desk' });
/** Sprzęt, który dodał użytkownik. Listwa i gniazdka mają osobne miejsce w kroku Sprzęt. */
export const ownGear = (p: Project) => p.devices.filter(d => !isMains(d));

export interface Added { project: Project; id: string; notes: string[] }
/** Dodaje urządzenie razem z typowymi kablami. O wszystkim, czego użytkownik sam nie wybrał, mówi w notes. */
export function addWired(p0: Project, template: string): Added {
  // liczy się wolne źródło, a nie samo urządzenie: jeden zasilacz nie obsłuży dwóch laptopów
  const spare = (t: string, f: (d: Device) => boolean) => p0.devices.some(d => d.template === t && f(d)), idle = (d: Device) => freeOutlets(p0, d).length > 0 && !p0.cables.some(c => c.from.device === d.id), dockFree = (d: Device) => d.ports.some(o => o.kind === 'data' && o.dir !== 'in' && /laptop/i.test(o.name) && !p0.cables.some(c => [c.from, c.to].some(e => e.device === d.id && e.port === o.id)));
  const first = addDevice(p0, template), ids = [first.id], notes: string[] = []; let p = first.project;
  if (template === 'laptop' && !spare('dock', dockFree) && !spare('psu', idle) && !spare('charger', idle)) {
    const r = addDevice(p, 'psu'), base = 'Laptop charger', same = p.devices.filter(d => d.name.startsWith(base)).length; ids.push(r.id); p = { ...r.project, devices: r.project.devices.map(d => (d.id === r.id ? { ...d, name: base + (same ? ` ${same + 1}` : '') } : d)) };
    notes.push('A laptop charger was added too. Delete it from the list if you do not have one.');
  }
  if (template === 'tablet' && !spare('charger', d => freeOutlets(p0, d).length > 0)) { const r = addDevice(p, 'charger'); ids.push(r.id); p = r.project; notes.push('A charger for the tablet was added too. Delete it from the list if you do not have one.'); }
  // stacja ładuje laptopa, więc zasilacz dodany wcześniej przez aplikację jest zbędny, o ile nikt nie wpisał długości jego kabli
  if (template === 'dock') {
    const psu = p.devices.find(d => d.template === 'psu' && d.name === 'Laptop charger'), own = p.cables.filter(c => psu && [c.from.device, c.to.device].includes(psu.id));
    if (psu && p.devices.some(d => d.template === 'laptop') && own.every(c => c.owned === null)) { const off = new Set(own.map(c => c.id)); p = { ...p, devices: p.devices.filter(d => d.id !== psu.id), cables: p.cables.filter(c => !off.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => off.has(c))) }; notes.push('The dock charges the laptop, so its charger was taken off the list. If you have a separate one, add “Power brick”.'); }
  }
  // nowa stacja przejmuje od laptopa monitory, dźwięk i USB, ale tylko kable, których nikt jeszcze nie opisał
  let moved: string[] = [];
  if (template === 'dock') {
    const lap = new Set(p.devices.filter(d => d.template === 'laptop').map(d => d.id)), kind = (id: string) => p.devices.find(d => d.id === id)!.template;
    const gone = p.cables.filter(c => lap.has(c.from.device) && c.owned === null && (c.kind === 'video' || (c.kind === 'audio' && SOUND.includes(kind(c.to.device))) || (c.kind === 'data' && [...USB, 'hub'].includes(kind(c.to.device))))), off = new Set(gone.map(c => c.id));
    moved = gone.map(c => c.to.device); p = { ...p, cables: p.cables.filter(c => !off.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => off.has(c))) };
  }
  // listwa bierze prąd tylko ze ściany, cała reszta najpierw z listwy
  if (template === 'strip' && !p.devices.some(d => isMains(d) && !d.strip)) { p = addDevice(p, 'wall-power').project; notes.push('A wall outlet was added. Enter its real position.'); }
  // stacja czekała na laptopa: teraz dostaje prąd i monitory, zanim te trafią prosto do laptopa
  if (template === 'laptop') ids.unshift(...p.devices.filter(d => d.template === 'dock').map(d => d.id));
  for (const id of ids) p = autowire(p, id).project;
  // to, co nie zmieściło się w stacji, wraca tam, skąd je zabrano
  if (template === 'dock') for (const m of [...p.devices.filter(d => d.template === 'monitor').map(d => d.id), ...moved]) p = autowire(p, m).project;
  // o powiększonej listwie mówimy raz, z końcową liczbą gniazd
  const sockets = (d: Device) => d.ports.filter(o => o.kind === 'power' && o.dir === 'out').length;
  for (const d of p.devices.filter(isMains)) { const was = first.project.devices.find(o => o.id === d.id); if (was && sockets(d) > sockets(was)) notes.push(`Sockets ran out, so “${d.name}” now has ${sockets(d)}. Correct this if yours differs.`); }
  const clashes = arrangeIssues(p).filter(i => ['clash', 'off-desk', 'edge'].includes(i.code)), monitors = new Set(p.devices.filter(d => d.template === 'monitor').map(d => d.id));
  if (template.startsWith('monitor') && clashes.some(i => i.refs?.some(r => monitors.has(r)))) notes.push('There is not enough room on this desk for the monitors without overlapping. Move them by hand, enter your real sizes or use an arm.');
  else if (clashes.some(i => i.refs?.includes(first.id))) notes.push(`There was no free spot for “${p.devices.find(d => d.id === first.id)!.name}”, so it overlaps something. Move it by hand.`);
  return { project: p, id: first.id, notes };
}

/** Kable widoczne przy urządzeniu. Listwa pokazuje tylko swój przewód, bo resztę widać przy sprzęcie, który zasila. */
export const cablesOf = (p: Project, d: Device): Cable[] => p.cables.filter(c => (c.to.device === d.id || (c.from.device === d.id && !d.strip)));
/** Urządzenia, przy których pytamy o kable. Gniazdko w ścianie tylko wtedy, gdy kabla nie widać przy drugim końcu. */
export const wiredGear = (p: Project) => {
  const zone = new Map(p.devices.map(d => [d.id, d.zone])), l = p.devices.filter(d => (d.zone === 'wall' ? p.cables.some(c => [c.from, c.to].some(e => e.device === d.id) && [c.from, c.to].every(e => zone.get(e.device) === 'wall')) : d.ports.length > 0 || p.cables.some(c => c.to.device === d.id || c.from.device === d.id)));
  return [...l.filter(d => !d.strip), ...l.filter(d => d.strip)];
};
export const otherEnd = (c: Cable, d: string) => (c.from.device === d ? c.to.device : c.from.device);

/** Czy te dwa urządzenia mają złącza, które ten kabel łączy. */
function takes(a: Device, b: Device, cable: string): boolean {
  if (a.template === 'custom' || b.template === 'custom') return true;
  const has = (d: Device, kind: string, dir: 'in' | 'out', name?: RegExp) => d.ports.some(o => o.kind === kind && (o.dir === dir || o.dir === 'both') && (!name || name.test(o.name)));
  const either = (kind: string, name?: RegExp) => (has(a, kind, 'out', name) && has(b, kind, 'in', name)) || (has(b, kind, 'out', name) && has(a, kind, 'in', name));
  if (cable === 'hdmi' || cable === 'dp') return either('video');
  if (cable === 'audio') return either('audio');
  if (cable === 'lan') return either('data', /LAN|WAN|Ethernet/i);
  // USB-C niesie też obraz, więc pasuje do monitora
  if (cable === 'usbc') return [a, b].every(d => ['laptop', 'dock', 'monitor', 'tablet'].includes(d.template) || d.ports.some(o => /USB-?C|laptop/i.test(o.name)));
  return either('data', /USB|computer|laptop/i);
}
/** Cele kabla: najpierw te, do których pasuje, reszta osobno. Przy zasilaniu wystarcza `targets`. */
export function fitting(a: Device, list: Device[], cable: string): [Device[], Device[]] {
  if (CABLES.find(c => c.id === cable)?.kind === 'power') return [list, []];
  return [list.filter(o => takes(a, o, cable)), list.filter(o => !takes(a, o, cable))];
}

/** Dokąd może iść kabel danego rodzaju z tego urządzenia. */
export function targets(p: Project, d: Device, power: boolean): Device[] {
  return p.devices.filter(o => o.id !== d.id && o.template !== 'mat' && (power ? supplies(o) || (supplies(d) && o.zone !== 'wall') : !isMains(o)));
}

export type Changed = { ok: true; project: Project; notes: string[] } | { ok: false; text: string };
/** Zmienia drugi koniec kabla, a z `cable` także jego rodzaj, i sam dobiera porty. Bez `cable` wymiary wpisane przez użytkownika zostają. */
export function rewire(p: Project, id: string, device: string, q: { to: string; cable?: string }): Changed {
  const old = p.cables.find(c => c.id === id)!, a = p.devices.find(d => d.id === device)!, b = p.devices.find(d => d.id === q.to)!, hint = guessCable(a, b);
  const cable = q.cable ?? cableTemplate(old)?.id ?? (CABLES.find(x => x.id === hint && x.kind === old.kind) ?? CABLES.find(x => x.kind === old.kind)!).id;
  const r = connect({ ...p, cables: p.cables.filter(c => c.id !== id) }, { from: device, to: q.to, cable, owned: old.owned });
  if (!r.ok) return r;
  const n = r.project.cables.find(c => c.id === r.id)!, ends = { from: n.from, to: n.to }; let next: Cable;
  if (q.cable) { next = { ...old, ...ends, kind: n.kind, diameter: n.diameter, minBend: n.minBend, plugA: n.plugA, plugB: n.plugB, color: n.kind === old.kind ? old.color : n.color }; delete next.bendKnown; }
  // wtyczki idą za swoim końcem, gdy kabel zmienia kierunek
  else { const turned = (old.from.device === device) !== (n.from.device === device); next = { ...old, ...ends, ...(turned ? { plugA: old.plugB, plugB: old.plugA } : {}) }; }
  const project = { ...r.project, cables: p.cables.map(c => (c.id === id ? next : c)), locks: p.locks.filter(l => !l.cables.includes(id)) };
  return { ok: true, notes: r.notes, project: followNames(p, project) };
}
