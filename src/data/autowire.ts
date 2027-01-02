
import type { Cable, Device, Port, Project } from '../engine/types';
import { cableTemplate, connect, freeOutlets, guessCable, isMains, isOutletWall, withOutlets } from './connect';
import { both, quo } from '../i18n/both';


/** Where video, audio and USB should come from first. The dock goes before the laptop, because its outputs are the ones meant for the desk. */
export const SOURCES = ['pc-floor', 'pc-desk', 'pc-under', 'dock', 'laptop'];
/** Keyboards, mice and headphones are not here: they are often wireless, so the app does not assume a cable. */
export const USB = ['webcam', 'mic', 'printer'], SOUND = ['speaker', 'soundbar', 'subwoofer'];
const joins = (c: Cable, a: string, b: string) => (c.from.device === a && c.to.device === b) || (c.from.device === b && c.to.device === a);

/** Adds one socket to a power strip (or a wall outlet). */
function grown(p: Project, d: Device): Project {
  const n = d.ports.filter(o => o.kind === 'power' && o.dir === 'out').length + 1;
  return { ...p, devices: p.devices.map(o => (o.id === d.id ? withOutlets(p, d, n) : o)) };
}

/** added: new cables; moved: how many of them replaced cables from a dock without a computer; notes: what the app assumed or could not find */
export interface Wired { project: Project; added: string[]; moved: number; notes: string[] }
/**
 * Connects whatever can be worked out from the device list: power, video, a dock with its laptop, audio, USB devices and network.
 * `only` limits the work to the cables of one device. Lengths stay unknown until the user enters them.
 */
export function autowire(p0: Project, only?: string): Wired {
  let p = p0, moved = 0; const added: string[] = [], notes: string[] = [], say = (n: string) => { if (!notes.some(q => q === n)) notes.push(n); };
  const all = (f: (d: Device) => boolean) => p.devices.filter(f).map(d => d.id), dev = (id: string) => p.devices.find(d => d.id === id)!, ours = (...ids: string[]) => !only || ids.includes(only);
  const busy = (d: string, o: Port) => p.cables.some(c => [c.from, c.to].some(e => e.device === d && e.port === o.id));
  const free = (id: string, kind: Port['kind'], dir: 'in' | 'out', name?: RegExp) => dev(id).ports.filter(o => o.kind === kind && (o.dir === dir || o.dir === 'both') && (!name || name.test(o.name)) && !busy(id, o));
  const has = (d: Device, kind: Port['kind'], dir: Port['dir']) => d.ports.some(o => o.kind === kind && o.dir === dir);
  const join = (from: string, to: string, cable: string = guessCable(dev(from), dev(to)), owned: number | null = null) => {
    const r = connect(p, { from, to, cable, owned }); if (!r.ok) { say(r.text); return false; }
    p = r.project; added.push(r.id); r.notes.forEach(say); return true;
  };
  const rank = (id: string) => { const i = SOURCES.indexOf(dev(id).template); return i < 0 ? SOURCES.length : i; };

  // a laptop with a dock, before the dock starts to count as unconnected
  for (const l of all(d => d.template === 'laptop')) for (const s of all(d => d.template === 'dock')) if (ours(l, s) && !p.cables.some(c => joins(c, l, s)) && free(s, 'data', 'out', /laptop/i).length && free(l, 'data', 'in', /USB-?C/i).length) join(s, l);

  // video: every monitor without a cable gets the first free output
  const laptops = all(d => d.template === 'laptop'), idle = (id: string) => dev(id).template === 'dock' && !laptops.length && free(id, 'data', 'out', /laptop/i).length > 0;
  const feeds = all(d => has(d, 'video', 'out')).filter(id => !idle(id)).sort((a, b) => rank(a) - rank(b));
  // a monitor with two inputs in use gets its second cable only after every monitor has its first one
  const screens = all(d => has(d, 'video', 'in')), viaUsb = (m: string) => p.cables.filter(c => c.kind === 'data' && [c.from, c.to].some(e => e.device === m) && [c.from, c.to].some(e => e.device !== m && SOURCES.includes(dev(e.device).template) && /USB-?C/i.test(dev(e.device).ports.find(o => o.id === e.port)?.name ?? ''))).length;
  for (const [m, second] of [...screens.map(m => [m, false] as const), ...screens.filter(m => dev(m).feeds === 2).map(m => [m, true] as const)]) {
    const two = dev(m).feeds === 2, old = p.cables.filter(c => c.kind === 'video' && (c.to.device === m || c.from.device === m)), dead = old.filter(c => idle(c.from.device === m ? c.to.device : c.from.device)); const live = old.length - dead.length; if (second ? live + viaUsb(m) > 1 || !live && !viaUsb(m) : live) continue;
    const s = feeds.find(id => id !== m && ours(id, m) && free(id, 'video', 'out').length);
    if (!s && second) { if (!dead.length && ours(m, ...feeds)) say(both(`${quo(dev(m).name)} has only one of its two video cables because no device has a free video output left.`, `${quo(dev(m).name)} ma tylko jeden z dwóch kabli wideo, bo żadne urządzenie nie ma już wolnego wyjścia wideo.`)); continue; }
    if (!s) { if (!old.length && ours(m, ...feeds)) say(feeds.length ? both(`${quo(dev(m).name)} gets no picture because no device has a free video output left.`, `${quo(dev(m).name)} nie ma obrazu, bo żadne urządzenie nie ma już wolnego wyjścia wideo.`) : both(`${quo(dev(m).name)} has no video source. Add a computer.`, `${quo(dev(m).name)} nie ma źródła obrazu. Dodaj komputer.`)); continue; }
    const kind = guessCable(dev(s), dev(m)), was = dead[0], gone = new Set((two && !second ? dead.slice(0, 1) : dead).map(c => c.id)), dock = was && dev(was.from.device === m ? was.to.device : was.from.device), back = p;
    p = { ...p, cables: p.cables.filter(c => !gone.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => gone.has(c))) };
    if (!join(s, m, kind, was && cableTemplate(was)?.id === kind ? was.owned : null)) { p = back; continue; }
    if (dock) { moved++; say(both(`No laptop is connected to ${quo(dock.name)}, so the monitors now go straight to ${quo(dev(s).name)}. Delete the dock if you no longer need it.`, `Do ${quo(dock.name)} nie jest podłączony żaden laptop, więc monitory są teraz wpięte prosto w ${quo(dev(s).name)}. Usuń stację, jeśli nie jest już potrzebna.`)); }
  }

  // the dock before the laptop; a dock without a laptop cannot drive anything
  const host = (kind: Port['kind'], dir: 'in' | 'out', name?: RegExp) => all(d => SOURCES.includes(d.template)).filter(id => !idle(id) && free(id, kind, dir, name).length).sort((a, b) => rank(a) - rank(b));
  // when a device has plain USB, its USB-C stays free for docks and monitors
  const usb = () => host('data', 'out', /USB/i).filter(id => free(id, 'data', 'out', /USB(?!-?C)/i).length || !dev(id).ports.some(o => o.kind === 'data' && o.dir !== 'in' && /USB(?!-?C)/i.test(o.name)));
  for (const h of all(d => d.template === 'hub')) { const s = usb().find(id => ours(id, h)); if (s && free(h, 'data', 'in').length) join(s, h); }
  for (const u of all(d => USB.includes(d.template))) if (free(u, 'data', 'in').length) { const s = [...usb(), ...all(d => d.template === 'hub').filter(id => free(id, 'data', 'out').length)].find(id => ours(id, u)); if (s) join(s, u); }
  // audio: a speaker that gets sound from the computer passes it to the other one, so a pair has one cable from the computer and one between the speakers
  const heard = (id: string) => p.cables.some(c => c.kind === 'audio' && c.to.device === id), pair = (id: string) => p.cables.some(c => c.kind === 'audio' && [c.from.device, c.to.device].includes(id) && [c.from.device, c.to.device].every(e => dev(e).template === 'speaker'));
  const feeding = (id: string) => p.cables.some(c => c.kind === 'audio' && c.from.device === id);
  for (const h of SOUND.flatMap(k => all(d => d.template === k)).sort((a, b) => Number(feeding(b)) - Number(feeding(a)))) {
    if (heard(h) || !free(h, 'audio', 'in').length || p.cables.some(c => c.kind === 'data' && [c.from.device, c.to.device].includes(h))) continue;
    const main = dev(h).template === 'speaker' && !pair(h) ? all(d => d.template === 'speaker').find(id => id !== h && !pair(id) && heard(id) && free(id, 'audio', 'out').length) : undefined;
    const from = main && p.cables.find(c => c.kind === 'audio' && c.to.device === main)?.from.device;
    if (main) { if (ours(main, h, from!)) join(main, h); continue; }
    const s = host('audio', 'out').find(id => ours(id, h)); if (s) join(s, h);
  }
  const nets = (o: RegExp) => [...all(d => d.template === 'switch'), ...all(d => d.template === 'router'), ...all(d => d.template === 'wall-lan')].filter(id => free(id, 'data', 'out', o).length);
  for (const r of all(d => d.template === 'router')) { const w = all(d => d.template === 'wall-lan').find(id => ours(id, r) && free(id, 'data', 'out').length); if (w && free(r, 'data', 'in', /WAN/i).length) join(w, r); }
  for (const s of all(d => d.template === 'switch')) if (!p.cables.some(c => ['router', 'wall-lan'].some(k => all(d => d.template === k).some(o => joins(c, o, s))))) { const n = nets(/^LAN/i).find(id => dev(id).template !== 'switch' && ours(id, s)); if (n && free(s, 'data', 'in').length) join(n, s); }
  const wired = (id: string) => p.cables.some(c => [c.from, c.to].some(e => e.device === id && /LAN|WAN/i.test(dev(id).ports.find(o => o.id === e.port)?.name ?? '')));
  for (const c of [...host('data', 'in', /LAN/i), ...all(d => d.template === 'nas' || d.template === 'console').filter(id => free(id, 'data', 'in', /LAN/i).length)]) { if (wired(c)) continue; const n = nets(/^LAN/i).find(id => ours(id, c)); if (n) join(n, c); }

  // power last: the strip from the wall, the laptop from its power brick, the rest from free sockets, the strip first
  const fed = (id: string) => p.cables.some(c => (c.kind === 'power' && c.to.device === id) || (dev(id).template === 'laptop' && ['charger', 'dock', 'psu'].some(k => all(d => d.template === k).some(s => joins(c, id, s)))));
  const lacks = (id: string) => !fed(id) && free(id, 'power', 'in').length > 0;
  for (const s of all(d => d.strip)) if (lacks(s)) {
    const walls = all(isOutletWall), w = walls.find(id => freeOutlets(p, dev(id)).length);
    if (w) { if (ours(s, w)) join(w, s); } else if (walls.length && ours(s, walls[0])) { p = grown(p, dev(walls[0])); say(both(`Sockets ran out, so ${quo(dev(walls[0]).name)} now has one more. Correct this if your wall differs.`, `Zabrakło gniazd, więc ${quo(dev(walls[0]).name)} ma teraz o jedno więcej. Popraw to, jeśli u Ciebie jest inaczej.`)); join(walls[0], s); } else if (ours(s)) say(both(`${quo(dev(s).name)} has no wall outlet. Add one in the Devices step.`, `${quo(dev(s).name)} nie ma gniazdka w ścianie. Dodaj je w kroku Urządzenia.`));
  }
  for (const l of laptops) if (lacks(l)) {
    const s = all(d => d.template === 'psu' || d.template === 'charger').find(id => free(id, 'power', 'out').length && !p.cables.some(c => c.from.device === id));
    if (s) { if (ours(l, s)) join(s, l); } else if (ours(l)) say(both(`${quo(dev(l).name)} needs a power brick. Add one in the Devices step, then connect the cables again.`, `${quo(dev(l).name)} potrzebuje zasilacza. Dodaj go w kroku Urządzenia i jeszcze raz podłącz kable.`));
  }
  for (const l of all(d => d.template === 'tablet')) if (lacks(l)) {
    const s = all(d => d.template === 'charger').find(id => free(id, 'power', 'out').length);
    if (s) { if (ours(l, s)) join(s, l); } else if (ours(l)) say(both(`${quo(dev(l).name)} needs a USB charger. Add one in the Devices step, then connect the cables again.`, `${quo(dev(l).name)} potrzebuje ładowarki USB. Dodaj ją w kroku Urządzenia i jeszcze raz podłącz kable.`));
  }
  // a dock with nothing connected to it needs no power
  for (const d of all(q => !q.strip && q.template !== 'laptop' && q.template !== 'tablet' && !isMains(q))) if (lacks(d) && !idle(d)) {
    // one rule: if there is a strip, devices plug into it, and a full strip grows; a wall outlet is used only when there is no strip
    const strips = all(q => q.strip), mains = strips.length ? strips : all(q => isMains(q)), s = mains.find(id => freeOutlets(p, dev(id)).length), t = s ?? mains[0];
    if (!t) { if (ours(d)) say(both('There is no power strip or outlet, so there is nowhere to take power from.', 'Nie ma listwy ani gniazdka, więc nie ma skąd wziąć zasilania.')); continue; }
    if (!ours(d, t)) continue;
    if (!s) { p = grown(p, dev(t)); say(both(`Sockets ran out, so ${quo(dev(t).name)} now has ${dev(t).ports.filter(o => o.kind === 'power' && o.dir === 'out').length}. Correct this if yours differs.`, `Zabrakło gniazd, więc ${quo(dev(t).name)} ma ich teraz ${dev(t).ports.filter(o => o.kind === 'power' && o.dir === 'out').length}. Popraw to, jeśli u Ciebie jest inaczej.`)); }
    join(t, d);
  }
  return { project: p, added, moved, notes };
}
