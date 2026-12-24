import type { SystemPack } from '../systems/types';
import { warm } from './spools';
import { liveBundles, tieKey, type Left } from './bundles';
import { arrangeIssues } from './arrange';
import { usedPorts } from './devices';
import { notchRect } from './grid';
import { plugFits } from './ends';
import { lengthIssues } from './lengths';
import type { BundleInst, CableRoute, DropInst, Issue, PlateInst, Project } from './types';
import { mm, T } from './util';

/** Od tej masy prosimy o dodatkowe zabezpieczenie. To nasza ostrożność, nie nośność z dokumentacji. */
export const HEAVY_G = 1000;

export function projectSafety(pr: Project): Issue[] {
  const out: Issue[] = [], dev = new Map(pr.devices.map(d => [d.id, d])), n = notchRect(pr);
  const off = (r: { x: number; y: number; w: number; d: number }) => { const x = r.x + r.w / 2, y = r.y + r.d / 2; return x < 0 || y < 0 || x > pr.desk.width || y > pr.desk.depth || !!n && x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.d; };
  for (const o of [...pr.obstacles, ...pr.desk.cutouts]) if (off(o)) out.push({ level: 'warn', code: 'off-desk', refs: [o.id], text: T(`„${o.name}” leży poza blatem.`, `“${o.name}” lies outside the desk.`), fix: T('Przesuń na blat albo usuń.', 'Move it onto the desk or delete it.') });
  out.push(...arrangeIssues(pr));
  const feeds = new Map<string, string[]>(); // listwa/zasilacz -> co z niej czerpie
  for (const c of pr.cables) if (c.kind === 'power') {
    const a = dev.get(c.from.device), b = dev.get(c.to.device); if (!a || !b) continue;
    const pa = a.ports.find(p => p.id === c.from.port), pb = b.ports.find(p => p.id === c.to.port);
    const src = pa?.dir === 'out' ? a : pb?.dir === 'out' ? b : null; if (!src) continue;
    const dst = src === a ? b : a; feeds.set(src.id, [...(feeds.get(src.id) ?? []), dst.id]);
    if (src.strip && dst.strip) out.push({ level: 'error', code: 'daisy-chain', refs: [src.id, dst.id, c.id], text: T(`Listwa „${dst.name}” jest wpięta w listwę „${src.name}”. Łączenie szeregowe grozi przegrzaniem.`, `Power strip “${dst.name}” is plugged into strip “${src.name}”. Chaining strips can overheat them.`), fix: T('Podłącz każdą listwę do osobnego gniazda w ścianie.', 'Plug each strip into its own wall outlet.') });
  }
  // podłączenia, których nie da się zrobić naprawdę
  const plugged = new Map<string, string[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) plugged.set(`${e.device}|${e.port}`, [...(plugged.get(`${e.device}|${e.port}`) ?? []), c.id]);
  for (const [k, ids] of plugged) if (ids.length > 1) { const [d, p] = k.split('|'), q = dev.get(d), o = q?.ports.find(x => x.id === p); if (q && o) out.push({ level: 'warn', code: 'port-busy', refs: [ids[1], ...ids], text: T(`W jedno gniazdo wpięto ${ids.length} kable: „${q.name}”, ${o.name}.`, `${ids.length} cables share one socket: “${q.name}”, ${o.name}.`), fix: q.strip || q.zone === 'wall' ? T('Wybierz inne gniazdo, popraw liczbę gniazd albo dodaj drugą listwę lub gniazdko.', 'Pick another outlet, correct the number of outlets, or add a second strip or wall outlet.') : T('Wybierz inny port jednego z tych kabli.', 'Pick another port for one of these cables.') }); }
  for (const c of pr.cables) {
    const a = dev.get(c.from.device), b = dev.get(c.to.device), pa = a?.ports.find(p => p.id === c.from.port), pb = b?.ports.find(p => p.id === c.to.port); if (!a || !b || !pa || !pb) continue;
    if (a === b) out.push({ level: 'error', code: 'self-cable', refs: [c.id], text: T(`„${c.name}” zaczyna się i kończy w tym samym urządzeniu.`, `“${c.name}” starts and ends at the same device.`), fix: T('Wybierz inne urządzenie na jednym z końców.', 'Choose a different device at one end.') });
    else if (pa.dir !== 'both' && pa.dir === pb.dir) out.push({ level: 'warn', code: 'port-dir', refs: [c.id], text: pa.dir === 'in' ? T(`„${c.name}” łączy dwa wejścia.`, `“${c.name}” joins two inputs.`) : T(`„${c.name}” łączy dwa wyjścia.`, `“${c.name}” joins two outputs.`), fix: T('Sprawdź porty na obu końcach kabla.', 'Check the ports at both ends.') });
    else if ((pa.kind === 'power') !== (pb.kind === 'power') && /* USB-C ładuje i przesyła dane */ c.kind !== 'data') out.push({ level: 'warn', code: 'port-kind', refs: [c.id], text: T(`„${c.name}” łączy zasilanie z portem innego rodzaju.`, `“${c.name}” joins power to a different kind of port.`), fix: T('Sprawdź porty na obu końcach kabla.', 'Check the ports at both ends.') });
  }
  const fed = (d: Project['devices'][number]) => d.ports.some(p => p.kind === 'power' && p.dir === 'in' && plugged.has(`${d.id}|${p.id}`)), bare = pr.cables.length ? pr.devices.filter(d => d.ports.some(p => p.kind === 'power' && p.dir === 'in') && !fed(d)) : [];
  for (const d of bare) if (d.strip) out.push({ level: 'warn', code: 'strip-lead', refs: [d.id], text: T(`„${d.name}” nie ma przewodu do gniazdka.`, `“${d.name}” has no lead to a wall outlet.`), fix: T('Dodaj kabel od gniazdka w ścianie do listwy i wpisz jego długość.', 'Add a cable from the wall outlet to the strip and enter its length.') });
  const idle = bare.filter(d => !d.strip); if (idle.length) out.push({ level: 'info', code: 'no-power', refs: [idle[0].id], text: T(`Bez kabla zasilającego: ${idle.map(d => `„${d.name}”`).join(', ')}.`, `Without a power cable: ${idle.map(d => `“${d.name}”`).join(', ')}.`), fix: T('Dodaj kabel, jeśli to urządzenie bierze prąd.', 'Add a cable if the device needs power.') });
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

export function resultSafety(pr: Project, routes: CableRoute[], plates: PlateInst[], pack: SystemPack, drops: DropInst[] = []): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c]));
  out.push(...lengthIssues(pr, routes));
  const hot = routes.filter(r => r.coil?.spools.length && warm(pr, pack, cab.get(r.id)!));
  if (hot.length) out.push({ level: 'warn', code: 'hot-coil', refs: hot.map(r => r.id), text: T(`Na szpulach leży zwinięty przewód, który pod dużym obciążeniem się grzeje: ${hot.map(r => `„${cab.get(r.id)!.name}”`).join(', ')}.`, `A lead that warms up under a heavy load is wound on spools: ${hot.map(r => `“${cab.get(r.id)!.name}”`).join(', ')}.`), fix: T('Ilość na szpuli jest ograniczona naszym szacunkiem ciepła, nie pomiarem. Najlepiej kup krótszy przewód. Jeśli zostajesz przy tym, nie podłączaj do listwy grzejnika ani czajnika, wydrukuj szpule z PETG i po godzinie pracy sprawdź, czy nie są ciepłe.', 'The amount per spool is limited by our heat estimate, not by a measurement. A shorter lead is best. If you keep this one, do not plug a heater or kettle into the strip, print the spools in PETG and check after an hour of use that they are not warm.') });
  if (drops.some(q => q.kind === 'chain')) out.push({ level: 'info', code: 'chain-check', text: T('Wymiary ogniw łańcucha pochodzą z opisu modelu, nie z pomiaru.', 'The chain link dimensions come from the model description, not from a measurement.'), fix: T('Wydrukuj najpierw 2 ogniwa i górną podstawę. Sprawdź, czy wtyczki przechodzą.', 'Print 2 links and the top base first. Check that the plugs pass through.') });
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
/** Co mówimy o plecionkach: kto do nich nie trafił i że prąd leży w nich obok sygnału. */
export function bundleIssues(pr: Project, bundles: BundleInst[], left: Map<string, Left> = new Map()): Issue[] {
  const out: Issue[] = [], name = (id: string) => pr.devices.find(d => d.id === id)?.name ?? id;
  const FIX: Record<Left, [string, string]> = {
    apart: ['Mają zasadę „zawsze osobno”. Usuń ją w zasadach układania, jeśli chcesz je spiąć.', 'They have an “always apart” rule. Remove it in the routing rules to tie them.'],
    pass: ['Razem nie przejdą przez żadną przelotkę ani za blatem. Dodaj większą przelotkę albo odsuń biurko od ściany.', 'Together they do not fit through any grommet or behind the desk. Add a larger grommet or move the desk away from the wall.'],
    short: ['Są za krótkie na wspólną drogę. Pomoże dłuższy kabel.', 'They are too short for the shared path. A longer cable would help.'],
    route: ['Ze wspólnego miejsca nie ma dla nich dobrej drogi pod blatem. Przesuń sprzęt albo przywróć siatkę obok przejścia.', 'There is no good way under the desk for them from the shared spot. Move the device or restore the grid next to the opening.'],
  };
  for (const b of liveBundles(pr)) {
    const got = bundles.find(q => q.device === b.device), miss = b.cables.filter(c => !got?.cables.includes(c.id)), by = new Map<Left, typeof miss>(); for (const c of miss) { const w = left.get(tieKey(b.device, c.id)) ?? 'route'; by.set(w, [...(by.get(w) ?? []), c]); }
    for (const [w, l] of by) out.push({ level: 'warn', code: 'bundle-left', refs: l.map(c => c.id), text: T(`Poza plecionką „${name(b.device)}”: ${l.map(c => `„${c.name}”`).join(', ')}.`, `Not in the “${name(b.device)}” braid: ${l.map(c => `“${c.name}”`).join(', ')}.`), fix: T(...FIX[w]) });
  }
  const mixed = bundles.filter(b => new Set(b.cables.map(id => pr.cables.find(c => c.id === id)!.kind === 'power')).size > 1);
  if (mixed.length && pr.rules.separatePower) out.push({ level: 'info', code: 'bundle-mixed', refs: [mixed[0].cables[0]], text: T(`W plecionce ${mixed.map(b => b.id).join(', ')} zasilanie leży obok danych lub obrazu.`, `In braid ${mixed.map(b => b.id).join(', ')} power lies next to data or video.`), fix: T('Pod blatem znów idą osobno. Gdyby obraz lub dźwięk miał zakłócenia, wyjmij z plecionki przewód zasilający.', 'Under the desk they run apart again. If you notice interference in picture or sound, take the power lead out of the braid.') });
  return out;
}
