import type { SystemPack } from '../systems/types';
import { usedPorts } from './devices';
import { notchRect } from './grid';
import { plugFits } from './ends';
import type { CableRoute, Issue, PlateInst, Project } from './types';
import { mm, T } from './util';

/** Od tej masy prosimy o dodatkowe zabezpieczenie. To nasza ostrożność, nie nośność z dokumentacji. */
export const HEAVY_G = 1000;

export function projectSafety(pr: Project): Issue[] {
  const out: Issue[] = [], dev = new Map(pr.devices.map(d => [d.id, d])), n = notchRect(pr);
  const off = (r: { x: number; y: number; w: number; d: number }) => { const x = r.x + r.w / 2, y = r.y + r.d / 2; return x < 0 || y < 0 || x > pr.desk.width || y > pr.desk.depth || !!n && x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.d; };
  for (const o of [...pr.obstacles, ...pr.desk.cutouts, ...pr.devices.filter(d => d.zone === 'top').map(d => (d.rot % 180 ? { ...d, w: d.d, d: d.w } : d))]) if (off(o)) out.push({ level: 'warn', code: 'off-desk', refs: [o.id], text: T(`„${o.name}” leży poza blatem.`, `“${o.name}” lies outside the desk.`), fix: T('Przesuń na blat albo usuń.', 'Move it onto the desk or delete it.') });
  const feeds = new Map<string, string[]>(); // listwa/zasilacz -> co z niej czerpie
  for (const c of pr.cables) if (c.kind === 'power') {
    const a = dev.get(c.from.device), b = dev.get(c.to.device); if (!a || !b) continue;
    const pa = a.ports.find(p => p.id === c.from.port), pb = b.ports.find(p => p.id === c.to.port);
    const src = pa?.dir === 'out' ? a : pb?.dir === 'out' ? b : null; if (!src) continue;
    const dst = src === a ? b : a; feeds.set(src.id, [...(feeds.get(src.id) ?? []), dst.id]);
    if (src.strip && dst.strip) out.push({ level: 'error', code: 'daisy-chain', refs: [src.id, dst.id, c.id], text: T(`Listwa „${dst.name}” jest wpięta w listwę „${src.name}”. Łączenie szeregowe grozi przegrzaniem.`, `Power strip “${dst.name}” is plugged into strip “${src.name}”. Chaining strips can overheat them.`), fix: T('Podłącz każdą listwę do osobnego gniazda w ścianie.', 'Plug each strip into its own wall outlet.') });
  }
  const load = (id: string, seen: Set<string>): number => { if (seen.has(id)) return 0; seen.add(id); return (feeds.get(id) ?? []).reduce((s, q) => s + (dev.get(q)!.strip ? load(q, seen) : /* zasilacz tylko przekazuje moc dalej */ Math.max(dev.get(q)!.watts, load(q, seen))), 0); };
  for (const d of pr.devices) if (d.strip) {
    const l = load(d.id, new Set());
    if (d.stripMax && l > d.stripMax) out.push({ level: 'error', code: 'overload', refs: [d.id], text: T(`„${d.name}” jest przeciążona: ${l} W przy limicie ${d.stripMax} W.`, `“${d.name}” is overloaded: ${l} W with a ${d.stripMax} W limit.`), fix: T('Przenieś część urządzeń do innego gniazda.', 'Move some devices to another outlet.') });
    else if (d.stripMax && l > d.stripMax * 0.8) out.push({ level: 'warn', code: 'load-high', refs: [d.id], text: T(`„${d.name}” pracuje blisko limitu: ${l} z ${d.stripMax} W.`, `“${d.name}” runs close to its limit: ${l} of ${d.stripMax} W.`) });
    if (!d.stripMax) out.push({ level: 'warn', code: 'no-limit', refs: [d.id], text: T(`Nie podano limitu mocy „${d.name}”, więc obciążenia nie da się sprawdzić.`, `No power limit is set for “${d.name}”, so its load cannot be checked.`), fix: T('Przepisz moc z etykiety listwy.', 'Copy the rating from the strip label.') });
    if (l === 0 && usedPorts(pr, d.id).size > 1) out.push({ level: 'info', code: 'no-watts', refs: [d.id], text: T(`Urządzenia w „${d.name}” nie mają podanego poboru mocy.`, `Devices on “${d.name}” have no power draw set.`) });
  }
  for (const d of pr.devices) if (d.zone === 'under') {
    if (d.strip || d.weight >= HEAVY_G) out.push({ level: 'warn', code: 'heavy', refs: [d.id], text: T(`„${d.name}” (${(d.weight / 1000).toFixed(1).replace('.', ',')} kg) wisi pod blatem. Autorzy części nie podają nośności w dół.`, `“${d.name}” (${(d.weight / 1000).toFixed(1)} kg) hangs under the desk. The part authors publish no downward load rating.`), fix: T('Dodaj zabezpieczenie przykręcone wprost do blatu, np. opaskę lub kątownik, i sprawdź mocowanie po dobie.', 'Add a backup screwed straight into the desk, such as a strap or bracket, and check it after a day.') });
  }
  return out;
}

export function resultSafety(pr: Project, routes: CableRoute[], plates: PlateInst[], pack: SystemPack): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c])), long: string[] = [];
  for (const r of routes) {
    const c = cab.get(r.id)!;
    if (c.owned !== null && c.owned < r.needed) out.push({ level: 'warn', code: 'too-short', refs: [c.id], text: T(`„${c.name}” jest za krótki o ${mm(r.needed - c.owned)}: masz ${mm(c.owned)}, potrzeba ${mm(r.needed)} z zapasem.`, `“${c.name}” is ${mm(r.needed - c.owned)} too short: you have ${mm(c.owned)}, it needs ${mm(r.needed)} including slack.`), fix: T('Kup dłuższy kabel albo przysuń urządzenie.', 'Get a longer cable or move the device closer.') });
    else if (c.owned !== null && c.owned > r.needed + 600) long.push(c.id);
  }
  if (long.length) out.push({ level: 'info', code: 'too-long', refs: long.slice(0, 1), text: T(`Ponad ${mm(600)} nadmiaru: ${long.map(i => `„${cab.get(i)!.name}”`).join(', ')}.`, `More than ${mm(600)} to spare: ${long.map(i => `“${cab.get(i)!.name}”`).join(', ')}.`), fix: T('Zwiń nadmiar luźno poza kanałem albo użyj krótszych kabli.', 'Coil it loosely outside the channel or use shorter cables.') });
  for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
    const m = [q.x + q.w / 2, q.y + q.d / 2], through = routes.filter(r => [...r.startFree, ...r.endFree].some(p => Math.abs(p[0] - m[0]) < 0.01 && Math.abs(p[1] - m[1]) < 0.01)).map(r => cab.get(r.id)!);
    const a = through.reduce((s, c) => s + Math.PI * c.diameter ** 2 / 4, 0), A = q.round ? Math.PI * Math.min(q.w, q.d) ** 2 / 4 : q.w * q.d;
    if (a > A * 0.5) out.push({ level: 'warn', code: 'grommet-full', refs: [q.id], text: T(`Przelotka „${q.name}” będzie ciasna: ${through.length} kabli.`, `Grommet “${q.name}” will be tight: ${through.length} cables.`), fix: T('Przełóż wtyczki po kolei albo użyj drugiej przelotki.', 'Feed the plugs one by one or use a second grommet.') });
    if (through.length && !through.every(c => plugFits(c.plugA, q) || plugFits(c.plugB, q))) out.push({ level: 'error', code: 'grommet-plug', refs: [q.id], text: T(`Nie każda wtyczka przejdzie przez „${q.name}”.`, `Not every plug fits through “${q.name}”.`) });
  }
  const loose = plates.filter(p => p.screws.length < pack.plate.minScrews);
  if (loose.length) out.push({ level: 'warn', code: 'plate-mount', refs: loose.map(p => p.id), text: T(`Tych płytek nie da się pewnie przykręcić (za mało otworów): ${loose.map(p => p.id).join(', ')}.`, `These plates cannot be screwed on firmly (too few holes): ${loose.map(p => p.id).join(', ')}.`), fix: T('Usuń te wąskie skrawki siatki albo przywróć pola obok.', 'Remove these narrow strips or restore the cells next to them.') });
  if (pr.desk.sitStand && routes.some(r => [...r.startFree, ...r.endFree].some(p => p[2] < -150))) out.push({ level: 'info', code: 'sit-stand', text: T(`Kable do podłogi i ściany są policzone dla najwyższego położenia biurka (${mm(pr.desk.heightMax)}). Zostaw je luźno i sprawdź ruch w całym zakresie.`, `Floor and wall cables are sized for the highest desk position (${mm(pr.desk.heightMax)}). Leave them loose and test the full travel.`) });
  return out;
}
