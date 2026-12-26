import type { Cable, Device, Port, Project } from '../engine/types';
import { SOUND, SOURCES } from './autowire';
import { freeOutlets, isMains } from './connect';

/** What a device still lacks to work the way it usually does. Things that are often wireless get a gentle sentence or nothing. */
export function gaps(p: Project): { device: string; text: string }[] {
  const out: { device: string; text: string }[] = [], dev = new Map(p.devices.map(d => [d.id, d]));
  const cables = (d: Device) => p.cables.filter(c => c.from.device === d.id || c.to.device === d.id);
  const peer = (c: Cable, d: Device) => dev.get(c.from.device === d.id ? c.to.device : c.from.device)!;
  const port = (c: Cable, d: Device): Port | undefined => d.ports.find(o => o.id === (c.from.device === d.id ? c.from.port : c.to.port));
  const has = (d: Device, kind: Port['kind'], dir: 'in' | 'out') => d.ports.some(o => o.kind === kind && (o.dir === dir || o.dir === 'both'));
  const of = (...t: string[]) => p.devices.filter(d => t.includes(d.template));
  const computers = of(...SOURCES.filter(t => t !== 'dock'), 'console'), sources = of(...SOURCES, 'console'), nets = of('router', 'switch', 'wall-lan');
  const toComputer = (d: Device) => cables(d).some(c => c.kind === 'data' && (SOURCES.includes(peer(c, d).template) || ['hub', 'console'].includes(peer(c, d).template)));
  const lan = (d: Device) => cables(d).some(c => c.kind === 'data' && /LAN|WAN|Ethernet/i.test(port(c, d)?.name ?? ''));
  // audio may come through the other speaker, so follow the cables to the source
  const heard = (d: Device, seen: Set<string> = new Set()): boolean => { seen.add(d.id); return cables(d).some(c => (c.kind === 'audio' || c.kind === 'data') && !seen.has(peer(c, d).id) && (sources.includes(peer(c, d)) || (c.kind === 'audio' && heard(peer(c, d), seen)))); };
  for (const d of p.devices) {
    const say = (text: string) => out.push({ device: d.id, text }), n = `“${d.name}”`;
    // video: a video or USB-C cable from a computer or a dock
    if (d.template === 'monitor' || (d.template !== 'custom' && has(d, 'video', 'in') && !has(d, 'video', 'out'))) {
      if (!cables(d).some(c => c.kind === 'video' || (c.kind === 'data' && sources.includes(peer(c, d)) && /USB-?C|laptop/i.test(port(c, peer(c, d))?.name ?? '')))) {
        const free = sources.some(s => s.ports.some(o => o.kind === 'video' && o.dir !== 'in' && !cables(s).some(c => port(c, s)?.id === o.id)));
        if (!sources.length) say(`${n} has no picture: there is no computer to connect it to. Add a computer or a laptop.`);
        else if (free) say(`${n} gets no picture: it has no video cable. Add one from your computer.`);
        else if (of('laptop').length && !of('dock').length) say(`${n} gets no picture: every video output is taken. Add a docking station, or use USB-C if the laptop and monitor support it.`);
        else say(`${n} gets no picture: every video output is taken. Use USB-C if both ends support it, or add an adapter or another video output.`);
      }
    }
    if (['pc-floor', 'pc-desk', 'pc-under'].includes(d.template) && !of('monitor').length && !cables(d).some(c => c.kind === 'video')) say(`${n} has no screen. Add a monitor.`);
    if (SOUND.includes(d.template) && !heard(d)) say(`${n} has no sound cable. Connect it to a computer, or leave it if it plays over Bluetooth.`);
    if (d.template === 'webcam' && !toComputer(d)) say(`${n} is not plugged into a computer. Add a USB cable.`);
    if (d.template === 'mic' && !toComputer(d)) say(`${n} has no USB cable. Fine if it is wireless.`);
    if (d.template === 'printer' && !toComputer(d) && !lan(d)) say(`${n} has no cable to a computer. Fine if it prints over Wi-Fi.`);
    if (d.template === 'hub' && !toComputer(d)) say(`${n} is not connected to a computer. Add a USB cable to one.`);
    if (d.template === 'dock' && !cables(d).some(c => c.kind === 'data' && computers.includes(peer(c, d)))) say(of('laptop').length ? `${n} is not connected to the laptop. Add a USB-C cable between them.` : `${n} has no laptop to serve. Add a laptop, or delete the dock.`);
    if ((d.template === 'nas' || d.template === 'switch') && !lan(d)) say(`${n} has no network cable. Connect it to a router or a network wall jack.`);
    if (['pc-floor', 'pc-desk', 'pc-under', 'console', 'dock'].includes(d.template) && nets.length && d.ports.some(o => /LAN/i.test(o.name)) && !lan(d)) say(`${n} has no network cable. Fine if it uses Wi-Fi.`);
    if (d.template === 'router' && d.zone !== 'wall' && !lan(d)) say(`${n} has no network cable to anything. Fine if everything uses Wi-Fi.`);
    // power
    if (!d.ports.some(o => o.kind === 'power' && o.dir === 'in') || cables(d).some(c => c.kind === 'power' && c.to.device === d.id)) continue;
    if (d.template === 'laptop') { if (!cables(d).some(c => ['dock', 'psu', 'charger'].includes(peer(c, d).template))) say(`${n} has no charger. Add a power brick or a docking station.`); }
    else if (d.template === 'tablet') say(`${n} has no power. Add a USB charger.`);
    else if (d.strip) say(`${n} is not plugged into the wall. Add a wall outlet and connect its lead.`);
    else say(`${n} has no power cable. ${p.devices.some(q => isMains(q) && freeOutlets(p, q).length) ? 'Plug it into the strip or an outlet.' : 'Add sockets or a power strip.'}`);
  }
  return out;
}
