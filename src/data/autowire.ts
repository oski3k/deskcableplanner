
import type { Cable, Device, Port, Project } from '../engine/types';
import { cableTemplate, connect, freeOutlets, guessCable, isMains, withOutlets } from './connect';


/** Od czego najpierw prowadzić obraz, dźwięk i USB. Stacja przed laptopem, bo to ona ma wyjścia na biurko. */
export const SOURCES = ['pc-floor', 'pc-desk', 'pc-under', 'dock', 'laptop'];
/** Klawiatur, myszy i słuchawek tu nie ma: często są bezprzewodowe, więc aplikacja nie zakłada kabla. */
export const USB = ['webcam', 'mic', 'printer'], SOUND = ['speaker', 'soundbar', 'subwoofer'];
const joins = (c: Cable, a: string, b: string) => (c.from.device === a && c.to.device === b) || (c.from.device === b && c.to.device === a);

/** Powiększa listwę (albo gniazdko) o jedno gniazdo. */
function grown(p: Project, d: Device): Project {
  const n = d.ports.filter(o => o.kind === 'power' && o.dir === 'out').length + 1, q = { ...d, w: d.strip ? Math.max(d.w, 80 + n * 50) : d.w };
  return { ...p, devices: p.devices.map(o => (o.id === d.id ? withOutlets(p, q, n) : o)) };
}

/** added: nowe kable; moved: ile z nich zastąpiło kable od stacji bez komputera; notes: co aplikacja założyła albo czego zabrakło */
export interface Wired { project: Project; added: string[]; moved: number; notes: string[] }
/**
 * Podpina to, co da się ustalić z listy sprzętu: zasilanie, obraz, stację z laptopem, dźwięk, urządzenia USB i sieć.
 * `only` ogranicza pracę do kabli jednego urządzenia. Długości zostają nieznane, wpisuje je użytkownik.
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

  // laptop ze stacją, zanim stacja zacznie uchodzić za niepodłączoną
  for (const l of all(d => d.template === 'laptop')) for (const s of all(d => d.template === 'dock')) if (ours(l, s) && !p.cables.some(c => joins(c, l, s)) && free(s, 'data', 'out', /laptop/i).length && free(l, 'data', 'in', /USB-?C/i).length) join(s, l);

  // obraz: każdy monitor bez kabla dostaje pierwsze wolne wyjście
  const laptops = all(d => d.template === 'laptop'), idle = (id: string) => dev(id).template === 'dock' && !laptops.length && free(id, 'data', 'out', /laptop/i).length > 0;
  const feeds = all(d => has(d, 'video', 'out')).filter(id => !idle(id)).sort((a, b) => rank(a) - rank(b));
  for (const m of all(d => has(d, 'video', 'in'))) {
    const old = p.cables.filter(c => c.kind === 'video' && (c.to.device === m || c.from.device === m)), dead = old.filter(c => idle(c.from.device === m ? c.to.device : c.from.device)); if (old.length > dead.length) continue;
    const s = feeds.find(id => id !== m && ours(id, m) && free(id, 'video', 'out').length);
    if (!s) { if (!old.length && ours(m, ...feeds)) say(feeds.length ? `“${dev(m).name}” gets no picture because no device has a free video output left.` : `“${dev(m).name}” has no video source. Add a computer.`); continue; }
    const kind = guessCable(dev(s), dev(m)), was = dead[0], gone = new Set(dead.map(c => c.id)), dock = was && dev(was.from.device === m ? was.to.device : was.from.device), back = p;
    p = { ...p, cables: p.cables.filter(c => !gone.has(c.id)), locks: p.locks.filter(l => !l.cables.some(c => gone.has(c))) };
    if (!join(s, m, kind, was && cableTemplate(was)?.id === kind ? was.owned : null)) { p = back; continue; }
    if (dock) { moved++; say(`No laptop is connected to “${dock.name}”, so the monitors now go straight to “${dev(s).name}”. Delete the dock if you no longer need it.`); }
  }

  // stacja przed laptopem; stacja bez laptopa niczego nie obsłuży
  const host = (kind: Port['kind'], dir: 'in' | 'out', name?: RegExp) => all(d => SOURCES.includes(d.template)).filter(id => !idle(id) && free(id, kind, dir, name).length).sort((a, b) => rank(a) - rank(b));
  // gdy sprzęt ma zwykłe USB, jego USB-C zostaje dla stacji i monitorów
  const usb = () => host('data', 'out', /USB/i).filter(id => free(id, 'data', 'out', /USB(?!-?C)/i).length || !dev(id).ports.some(o => o.kind === 'data' && o.dir !== 'in' && /USB(?!-?C)/i.test(o.name)));
  for (const h of all(d => d.template === 'hub')) { const s = usb().find(id => ours(id, h)); if (s && free(h, 'data', 'in').length) join(s, h); }
  for (const u of all(d => USB.includes(d.template))) if (free(u, 'data', 'in').length) { const s = [...usb(), ...all(d => d.template === 'hub').filter(id => free(id, 'data', 'out').length)].find(id => ours(id, u)); if (s) join(s, u); }
  // dźwięk: głośnik z dźwiękiem z komputera podaje go drugiemu, więc para ma jeden kabel od komputera i jeden między sobą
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

  // prąd na końcu: listwa ze ściany, laptop z zasilacza, reszta z wolnych gniazd, najpierw na listwie
  const fed = (id: string) => p.cables.some(c => (c.kind === 'power' && c.to.device === id) || (dev(id).template === 'laptop' && ['charger', 'dock', 'psu'].some(k => all(d => d.template === k).some(s => joins(c, id, s)))));
  const lacks = (id: string) => !fed(id) && free(id, 'power', 'in').length > 0;
  for (const s of all(d => d.strip)) if (lacks(s)) {
    const walls = all(d => d.zone === 'wall' && isMains(d)), w = walls.find(id => freeOutlets(p, dev(id)).length);
    if (w) { if (ours(s, w)) join(w, s); } else if (walls.length && ours(s, walls[0])) { p = grown(p, dev(walls[0])); say(`Sockets ran out, so “${dev(walls[0]).name}” now has one more. Correct this if your wall differs.`); join(walls[0], s); } else if (ours(s)) say(`“${dev(s).name}” has no wall outlet. Add one in the Devices step.`);
  }
  for (const l of laptops) if (lacks(l)) {
    const s = all(d => d.template === 'psu' || d.template === 'charger').find(id => free(id, 'power', 'out').length && !p.cables.some(c => c.from.device === id));
    if (s) { if (ours(l, s)) join(s, l); } else if (ours(l)) say(`“${dev(l).name}” needs a power brick. Add one in the Devices step, then connect the cables again.`);
  }
  for (const l of all(d => d.template === 'tablet')) if (lacks(l)) {
    const s = all(d => d.template === 'charger').find(id => free(id, 'power', 'out').length);
    if (s) { if (ours(l, s)) join(s, l); } else if (ours(l)) say(`“${dev(l).name}” needs a USB charger. Add one in the Devices step, then connect the cables again.`);
  }
  // stacja, do której nic nie jest podłączone, nie potrzebuje prądu
  for (const d of all(q => !q.strip && q.template !== 'laptop' && q.template !== 'tablet' && !isMains(q))) if (lacks(d) && !idle(d)) {
    // jedna zasada: gdy jest listwa, sprzęt idzie w nią, a pełna listwa rośnie; gniazdko w ścianie tylko bez listwy
    const strips = all(q => q.strip), mains = strips.length ? strips : all(q => isMains(q)), s = mains.find(id => freeOutlets(p, dev(id)).length), t = s ?? mains[0];
    if (!t) { if (ours(d)) say('There is no power strip or outlet, so there is nowhere to take power from.'); continue; }
    if (!ours(d, t)) continue;
    if (!s) { p = grown(p, dev(t)); say(`Sockets ran out, so “${dev(t).name}” now has ${dev(t).ports.filter(o => o.kind === 'power' && o.dir === 'out').length}. Correct this if yours differs.`); }
    join(t, d);
  }
  return { project: p, added, moved, notes };
}
