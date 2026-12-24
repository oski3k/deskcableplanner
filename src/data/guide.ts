import type { Text } from '../systems/types';
import type { Cable, Device, Project } from '../engine/types';
import { addDevice, cableTemplate, connect, followNames, freeOutlets, guessCable, isMains, withOutlets, withStrip } from './connect';
import { autowire } from './autowire';
import { CABLES } from './presets';
import { emptyProject } from './sample';

type Lang = 'pl' | 'en';
const T = (pl: string, en: string): Text => ({ pl, en });
const supplies = (d: Device) => d.ports.some(o => o.kind === 'power' && o.dir === 'out');

/** Nowe biurko na start: sama listwa i gniazdko, żeby sprzęt miał skąd brać prąd. */
export const freshProject = (lang: Lang): Project => ({ ...withStrip(emptyProject(), lang).project, name: lang === 'pl' ? 'Moje biurko' : 'My desk' });
/** Sprzęt, który dodał użytkownik. Listwa i gniazdka mają osobne miejsce w kroku Sprzęt. */
export const ownGear = (p: Project) => p.devices.filter(d => !isMains(d));

export interface Added { project: Project; id: string; notes: Text[] }
/** Dodaje urządzenie razem z typowymi kablami. O wszystkim, czego użytkownik sam nie wybrał, mówi w notes. */
export function addWired(p0: Project, lang: Lang, template: string): Added {
  // liczy się wolne źródło, a nie samo urządzenie: jeden zasilacz nie obsłuży dwóch laptopów
  const spare = (t: string, f: (d: Device) => boolean) => p0.devices.some(d => d.template === t && f(d)), idle = (d: Device) => freeOutlets(p0, d).length > 0 && !p0.cables.some(c => c.from.device === d.id), dockFree = (d: Device) => d.ports.some(o => o.kind === 'data' && o.dir !== 'in' && /laptop/i.test(o.name) && !p0.cables.some(c => [c.from, c.to].some(e => e.device === d.id && e.port === o.id)));
  const first = addDevice(p0, lang, template), ids = [first.id], notes: Text[] = []; let p = first.project;
  if (template === 'laptop' && !spare('dock', dockFree) && !spare('psu', idle) && !spare('charger', idle)) {
    const r = addDevice(p, lang, 'psu'), base = lang === 'pl' ? 'Zasilacz laptopa' : 'Laptop charger', same = p.devices.filter(d => d.name.startsWith(base)).length; ids.push(r.id); p = { ...r.project, devices: r.project.devices.map(d => (d.id === r.id ? { ...d, name: base + (same ? ` ${same + 1}` : '') } : d)) };
    notes.push(T('Dodano też zasilacz laptopa. Jeśli go nie masz, usuń go z listy.', 'A laptop charger was added too. Delete it from the list if you do not have one.'));
  }
  if (template === 'tablet' && !spare('charger', d => freeOutlets(p0, d).length > 0)) { const r = addDevice(p, lang, 'charger'); ids.push(r.id); p = r.project; notes.push(T('Dodano też ładowarkę do tabletu. Jeśli jej nie masz, usuń ją z listy.', 'A charger for the tablet was added too. Delete it from the list if you do not have one.')); }
  // stacja ładuje laptopa, więc zasilacz dodany wcześniej przez aplikację jest zbędny, o ile nikt nie wpisał długości jego kabli
  if (template === 'dock') {
    const psu = p.devices.find(d => d.template === 'psu' && (d.name === 'Zasilacz laptopa' || d.name === 'Laptop charger')), own = p.cables.filter(c => psu && [c.from.device, c.to.device].includes(psu.id));
    if (psu && p.devices.some(d => d.template === 'laptop') && own.every(c => c.owned === null)) { const off = new Set(own.map(c => c.id)); p = { ...p, devices: p.devices.filter(d => d.id !== psu.id), cables: p.cables.filter(c => !off.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => off.has(c))) }; notes.push(T('Stacja ładuje laptopa, więc jego zasilacz zniknął z listy. Jeśli masz osobny, dodaj „Zasilacz”.', 'The dock charges the laptop, so its charger was taken off the list. If you have a separate one, add “Power brick”.')); }
  }
  // nowa stacja przejmuje monitory od laptopa, ale tylko kable, których nikt jeszcze nie opisał
  if (template === 'dock') { const lap = new Set(p.devices.filter(d => d.template === 'laptop').map(d => d.id)), gone = new Set(p.cables.filter(c => c.kind === 'video' && lap.has(c.from.device) && c.owned === null).map(c => c.id)); p = { ...p, cables: p.cables.filter(c => !gone.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => gone.has(c))) }; }
  // listwa bierze prąd tylko ze ściany, cała reszta najpierw z listwy
  if (template === 'strip' && !p.devices.some(d => isMains(d) && !d.strip)) { p = addDevice(p, lang, 'wall-power').project; notes.push(T('Dodano gniazdko w ścianie. Wpisz jego prawdziwe miejsce.', 'A wall outlet was added. Enter its real position.')); }
  const from = p.devices.filter(d => isMains(d) && !(template === 'strip' && d.strip)), mains = from.find(d => d.strip) ?? from[0], need = ids.map(id => p.devices.find(d => d.id === id)!).filter(d => d.ports.some(o => o.kind === 'power' && o.dir === 'in') && !['laptop', 'tablet'].includes(d.template)).length;
  if (mains && from.reduce((n, d) => n + freeOutlets(p, d).length, 0) < need) {
    const n = mains.ports.filter(o => o.kind === 'power' && o.dir === 'out').length + need, q = { ...mains, w: mains.strip ? Math.max(mains.w, 80 + n * 50) : mains.w };
    p = { ...p, devices: p.devices.map(d => (d.id === mains.id ? withOutlets(p, q, n, lang) : d)) };
    notes.push(T(`Zabrakło gniazd, więc „${mains.name}” ma ich teraz ${n}. Popraw, jeśli Twoja ma inaczej.`, `Sockets ran out, so “${mains.name}” now has ${n}. Correct this if yours differs.`));
  }
  // stacja czekała na laptopa: teraz dostaje prąd i monitory, zanim te trafią prosto do laptopa
  if (template === 'laptop') ids.unshift(...p.devices.filter(d => d.template === 'dock').map(d => d.id));
  for (const id of ids) p = autowire(p, lang, id).project;
  // gdy nowe urządzenie dostało wolny monitor od stacji, reszta monitorów wraca tam, skąd je zabrano
  if (template === 'dock') for (const m of p.devices.filter(d => d.template === 'monitor')) if (!p.cables.some(c => c.kind === 'video' && c.to.device === m.id)) p = autowire(p, lang, m.id).project;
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

/** Dokąd może iść kabel danego rodzaju z tego urządzenia. */
export function targets(p: Project, d: Device, power: boolean): Device[] {
  return p.devices.filter(o => o.id !== d.id && o.template !== 'mat' && (power ? supplies(o) || (supplies(d) && o.zone !== 'wall') : !isMains(o)));
}

export type Changed = { ok: true; project: Project; notes: Text[] } | { ok: false; text: Text };
/** Zmienia drugi koniec kabla, a z `cable` także jego rodzaj, i sam dobiera porty. Bez `cable` wymiary wpisane przez użytkownika zostają. */
export function rewire(p: Project, lang: Lang, id: string, device: string, q: { to: string; cable?: string }): Changed {
  const old = p.cables.find(c => c.id === id)!, a = p.devices.find(d => d.id === device)!, b = p.devices.find(d => d.id === q.to)!, hint = guessCable(a, b);
  const cable = q.cable ?? cableTemplate(old)?.id ?? (CABLES.find(x => x.id === hint && x.kind === old.kind) ?? CABLES.find(x => x.kind === old.kind)!).id;
  const r = connect({ ...p, cables: p.cables.filter(c => c.id !== id) }, lang, { from: device, to: q.to, cable, owned: old.owned });
  if (!r.ok) return r;
  const n = r.project.cables.find(c => c.id === r.id)!, ends = { from: n.from, to: n.to }; let next: Cable;
  if (q.cable) { next = { ...old, ...ends, kind: n.kind, diameter: n.diameter, minBend: n.minBend, plugA: n.plugA, plugB: n.plugB, color: n.kind === old.kind ? old.color : n.color }; delete next.bendKnown; }
  // wtyczki idą za swoim końcem, gdy kabel zmienia kierunek
  else { const turned = (old.from.device === device) !== (n.from.device === device); next = { ...old, ...ends, ...(turned ? { plugA: old.plugB, plugB: old.plugA } : {}) }; }
  const project = { ...r.project, cables: p.cables.map(c => (c.id === id ? next : c)), locks: p.locks.filter(l => !l.cables.includes(id)) };
  return { ok: true, notes: r.notes, project: followNames(p, project) };
}
