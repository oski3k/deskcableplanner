import type { SystemPack } from '../systems/types';
import { warm } from './spools';
import { liveBundles, tieKey, type Left } from './bundles';
import { arrangeIssues } from './arrange';
import { usedPorts } from './devices';
import { buildGrid, cellRect, notchRect, OK } from './grid';
import { thinCells } from './plates';
import { plugFits } from './ends';
import { lengthIssues } from './lengths';
import type { BundleInst, CableRoute, Issue, PlateInst, Project, Rect, Solution } from './types';
import { STICK } from './screws';
import { grow, mm, overlap } from './util';
import { both, quo, nom, plural } from '../i18n/both';

export function projectSafety(pr: Project): Issue[] {
  const out: Issue[] = [], dev = new Map(pr.devices.map(d => [d.id, d])), n = notchRect(pr);
  const off = (r: { x: number; y: number; w: number; d: number }) => { const x = r.x + r.w / 2, y = r.y + r.d / 2; return x < 0 || y < 0 || x > pr.desk.width || y > pr.desk.depth || !!n && x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.d; };
  for (const o of [...pr.obstacles, ...pr.desk.cutouts]) if (off(o)) out.push({ level: 'warn', code: 'off-desk', refs: [o.id], text: both(`${quo(o.name)} lies outside the desk.`, `${quo(o.name)} leży poza biurkiem.`), fix: both('Move it onto the desk or delete it.', 'Przesuń na biurko albo usuń.') });
  out.push(...arrangeIssues(pr));
  const feeds = new Map<string, string[]>(); // strip/power brick -> what draws from it
  for (const c of pr.cables) if (c.kind === 'power') {
    const a = dev.get(c.from.device), b = dev.get(c.to.device); if (!a || !b) continue;
    const pa = a.ports.find(p => p.id === c.from.port), pb = b.ports.find(p => p.id === c.to.port);
    const src = pa?.dir === 'out' ? a : pb?.dir === 'out' ? b : null; if (!src) continue;
    const dst = src === a ? b : a; feeds.set(src.id, [...(feeds.get(src.id) ?? []), dst.id]);
    if (src.strip && dst.strip) out.push({ level: 'error', code: 'daisy-chain', refs: [src.id, dst.id, c.id], text: both(`Power strip ${quo(dst.name)} is plugged into strip ${quo(src.name)}. Chaining strips can overheat them.`, `Listwa ${quo(dst.name)} jest wpięta w listwę ${quo(src.name)}. Listwy połączone jedna za drugą mogą się przegrzać.`), fix: both('Plug each strip into its own wall outlet.', 'Podłącz każdą listwę do osobnego gniazdka w ścianie.') });
  }
  // connections that cannot be made in reality
  const plugged = new Map<string, string[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) plugged.set(`${e.device}|${e.port}`, [...(plugged.get(`${e.device}|${e.port}`) ?? []), c.id]);
  for (const [k, ids] of plugged) if (ids.length > 1) { const [d, p] = k.split('|'), q = dev.get(d), o = q?.ports.find(x => x.id === p); if (q && o) out.push({ level: 'warn', code: 'port-busy', refs: [ids[1], ...ids], text: both(`${ids.length} cables share one socket: ${quo(q.name)}, ${o.name}.`, `${ids.length} ${plural(ids.length, 'kabel', 'kable', 'kabli')} w jednym gnieździe: ${quo(q.name)}, ${nom(o.name)}.`), fix: q.strip || q.zone === 'wall' ? both('Pick another outlet, correct the number of outlets, or add a second strip or wall outlet.', 'Wybierz inne gniazdo, popraw liczbę gniazd albo dodaj drugą listwę lub gniazdko.') : both('Pick another port for one of these cables.', 'Wybierz inny port dla jednego z tych kabli.') }); }
  for (const c of pr.cables) {
    const a = dev.get(c.from.device), b = dev.get(c.to.device), pa = a?.ports.find(p => p.id === c.from.port), pb = b?.ports.find(p => p.id === c.to.port); if (!a || !b || !pa || !pb) continue;
    if (a === b) out.push({ level: 'error', code: 'self-cable', refs: [c.id], text: both(`${quo(c.name)} starts and ends at the same device.`, `${quo(c.name)} zaczyna się i kończy w tym samym urządzeniu.`), fix: both('Choose a different device at one end.', 'Wybierz inne urządzenie na jednym z końców.') });
    else if (pa.dir !== 'both' && pa.dir === pb.dir) out.push({ level: 'warn', code: 'port-dir', refs: [c.id], text: pa.dir === 'in' ? both(`${quo(c.name)} joins two inputs.`, `${quo(c.name)} łączy dwa wejścia.`) : both(`${quo(c.name)} joins two outputs.`, `${quo(c.name)} łączy dwa wyjścia.`), fix: both('Check the ports at both ends.', 'Sprawdź porty na obu końcach.') });
    else if ((pa.kind === 'power') !== (pb.kind === 'power') && /* USB-C charges and carries data */ c.kind !== 'data') out.push({ level: 'warn', code: 'port-kind', refs: [c.id], text: both(`${quo(c.name)} joins power to a different kind of port.`, `${quo(c.name)} łączy zasilanie z portem innego rodzaju.`), fix: both('Check the ports at both ends.', 'Sprawdź porty na obu końcach.') });
  }
  const fed = (d: Project['devices'][number]) => d.ports.some(p => p.kind === 'power' && p.dir === 'in' && plugged.has(`${d.id}|${p.id}`)), bare = pr.cables.length ? pr.devices.filter(d => d.ports.some(p => p.kind === 'power' && p.dir === 'in') && !fed(d)) : [];
  for (const d of bare) if (d.strip) out.push({ level: 'warn', code: 'strip-lead', refs: [d.id], text: both(`${quo(d.name)} has no lead to a wall outlet.`, `${quo(d.name)} nie ma przewodu do gniazdka.`), fix: both('Add a cable from the wall outlet to the strip and enter its length.', 'Dodaj kabel z gniazdka do listwy i wpisz jego długość.') });
  const idle = bare.filter(d => !d.strip); if (idle.length) out.push({ level: 'info', code: 'no-power', refs: [idle[0].id], text: both(`Without a power cable: ${idle.map(d => `${quo(d.name)}`).join(', ')}.`, `Bez kabla zasilającego: ${idle.map(d => `${quo(d.name)}`).join(', ')}.`), fix: both('Add a cable if the device needs power.', 'Dodaj kabel, jeśli urządzenie potrzebuje zasilania.') });
  const load = (id: string, seen: Set<string>): number => { if (seen.has(id)) return 0; seen.add(id); return (feeds.get(id) ?? []).reduce((s, q) => s + (dev.get(q)!.strip ? load(q, seen) : /* a power brick only passes the power on */ Math.max(dev.get(q)!.watts, load(q, seen))), 0); };
  for (const d of pr.devices) if (d.strip) {
    const l = load(d.id, new Set());
    if (d.stripMax && l > d.stripMax) out.push({ level: 'error', code: 'overload', refs: [d.id], text: both(`${quo(d.name)} is overloaded: ${l} W with a ${d.stripMax} W limit.`, `${quo(d.name)} jest przeciążona: ${l} W przy limicie ${d.stripMax} W.`), fix: both('Move some devices to another outlet.', 'Przepnij część urządzeń do innego gniazdka.') });
    else if (d.stripMax && l > d.stripMax * 0.8) out.push({ level: 'warn', code: 'load-high', refs: [d.id], text: both(`${quo(d.name)} runs close to its limit: ${l} of ${d.stripMax} W.`, `${quo(d.name)} pracuje blisko limitu: ${l} z ${d.stripMax} W.`) });
    if (!d.stripMax) out.push({ level: 'warn', code: 'no-limit', refs: [d.id], text: both(`No power limit is set for ${quo(d.name)}, so its load cannot be checked.`, `${quo(d.name)} nie ma podanego limitu mocy, więc nie da się sprawdzić obciążenia.`), fix: both('Copy the rating from the strip label.', 'Przepisz wartość z tabliczki na listwie.') });
    if (l === 0 && usedPorts(pr, d.id).size > 1) out.push({ level: 'info', code: 'no-watts', refs: [d.id], text: both(`Devices on ${quo(d.name)} have no power draw set.`, `Urządzenia wpięte w ${quo(d.name)} nie mają podanego poboru mocy.`) });
  }
  return out;
}

export function resultSafety(pr: Project, routes: CableRoute[], plates: PlateInst[], pack: SystemPack): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c]));
  out.push(...lengthIssues(pr, routes));
  const hot = routes.filter(r => r.coil?.spools.length && warm(pr, pack, cab.get(r.id)!));
  if (hot.length) out.push({ level: 'warn', code: 'hot-coil', refs: hot.map(r => r.id), text: both(`A lead that warms up under a heavy load is wound on spools: ${hot.map(r => `${quo(cab.get(r.id)!.name)}`).join(', ')}.`, `Na szpulach jest przewód, który grzeje się przy dużym obciążeniu: ${hot.map(r => `${quo(cab.get(r.id)!.name)}`).join(', ')}.`), fix: both('The amount per spool is limited by our heat estimate, not by a measurement. A shorter lead is best. If you keep this one, do not plug a heater or kettle into the strip, print the spools in PETG and check after an hour of use that they are not warm.', 'Ilość przewodu na szpuli ogranicza nasz szacunek ciepła, a nie pomiar. Najlepszy będzie krótszy przewód. Jeśli zostajesz przy tym, nie podłączaj do listwy grzejnika ani czajnika, wydrukuj szpule z PETG i po godzinie pracy sprawdź, czy nie są ciepłe.') });
  for (const q of pr.desk.cutouts) if (q.kind === 'grommet') {
    const m = [q.x + q.w / 2, q.y + q.d / 2], through = routes.filter(r => [...r.startFree, ...r.endFree].some(p => Math.abs(p[0] - m[0]) < 0.01 && Math.abs(p[1] - m[1]) < 0.01)).map(r => cab.get(r.id)!);
    const a = through.reduce((s, c) => s + Math.PI * c.diameter ** 2 / 4, 0), A = q.round ? Math.PI * Math.min(q.w, q.d) ** 2 / 4 : q.w * q.d;
    if (a > A * 0.5) out.push({ level: 'warn', code: 'grommet-full', refs: [q.id], text: both(`Grommet ${quo(q.name)} will be tight: ${through.length} cables.`, `W przelotce ${quo(q.name)} będzie ciasno. Liczba kabli: ${through.length}.`), fix: both('Feed the plugs one by one or use a second grommet.', 'Przekładaj wtyczki po kolei albo użyj drugiej przelotki.') });
    if (through.length && !through.every(c => plugFits(c.plugA, q) || plugFits(c.plugB, q))) out.push({ level: 'error', code: 'grommet-plug', refs: [q.id], text: both(`Not every plug fits through ${quo(q.name)}.`, `Nie każda wtyczka przejdzie przez ${quo(q.name)}.`) });
  }
  const loose = plates.filter(p => p.screws.length < pack.plate.minScrews);
  if (loose.length) {
    // what left room there for only one cell
    const g = buildGrid(pr, pack), slim = thinCells(g, k => g.s[k] === OK), tight = loose.some(p => { for (let b = 0; b < p.spec.ny; b++) for (let a = 0; a < p.spec.nx; a++) if (slim[(p.j + b) * g.nx + p.i + a]) return true; return false; }), near = (r: Rect, m = 0) => loose.some(p => overlap(grow(r, m), grow({ x: g.ox + p.i * g.p, y: g.oy + p.j * g.p, w: p.spec.nx * g.p, d: p.spec.ny * g.p }, g.p), 1)), list = (l: { name: string }[]) => l.map(o => `${quo(o.name)}`).join(', ');
    const holes = pr.desk.cutouts.filter(o => near(o)), walls = pr.obstacles.filter(o => near(o, o.margin)), gone = pr.removed.some(k => { const [i, j] = k.split(',').map(Number); return near(cellRect(g, i, j)); });
    const ways = [...(gone ? [both('restore the removed grid cells next to them', 'przywrócić usunięte obok pola siatki')] : []), ...(walls.length ? [both(`move ${list(walls)} away or reduce its margin`, `odsunąć ${list(walls)} lub zmniejszyć margines`)] : []), ...(holes.length ? [both(`check the position and size of ${list(holes)}`, `sprawdzić położenie i rozmiar ${list(holes)}`)] : []), both('move the gear whose cables pass there', 'przesunąć sprzęt, którego kable tamtędy biegną')], say = ways.join(both(', or ', ' albo '));
    out.push({ level: 'warn', code: 'plate-mount', refs: loose.map(p => p.id), text: both(`These plates cannot be screwed on firmly (too few holes): ${loose.map(p => p.id).join(', ')}.`, `Tych płytek nie da się solidnie przykręcić (za mało otworów): ${loose.map(p => p.id).join(', ')}.`)/* without certain advice we do not guess: `mountAdvice` adds the rest */, ...(tight ? { fix: both(`The free passage there is too narrow for a screw hole: it needs two cells. You can ${say}.`, `Wolne przejście jest tam za wąskie na otwór pod wkręt: potrzeba dwóch pól. Możesz ${say}.`) } : {}) });
  }
  if (pr.desk.sitStand && routes.some(r => [...r.startFree, ...r.endFree].some(p => p[2] < -150))) out.push({ level: 'info', code: 'sit-stand', text: both(`Floor and wall cables are sized for the highest desk position (${mm(pr.desk.heightMax)}). Leave them loose and test the full travel.`, `Długość kabli do podłogi i ściany jest dobrana do najwyższej pozycji biurka (${mm(pr.desk.heightMax)}). Zostaw im luz i sprawdź cały zakres ruchu.`) });
  return out;
}
/** Advice for loose plates, checked on finished layouts: the other grid or another variant that really does not have this note. */
export function mountAdvice(l: Solution[]) {
  const bad = (s: Solution | null) => !s || s.issues.some(i => i.code === 'plate-mount'), of = (o: Solution, lean: boolean) => (o.lean === lean ? o : o.twin);
  for (const v of l) for (const s of [v, v.twin]) for (const i of s?.issues ?? []) if (i.code === 'plate-mount') {
    const o = l.find(q => q !== v && !bad(of(q, s!.lean))), ways = [...(bad(of(v, !s!.lean)) ? [] : [both(`Turn ${s!.lean ? 'off' : 'on'} “Only the grid that is needed”: this layout then does not have this problem.`, `${s!.lean ? 'Wyłącz' : 'Włącz'} opcję „Tylko potrzebna siatka”: wtedy ten układ nie ma tego problemu.`)]), ...(o ? [both(`The variant ${quo(o.title)} does not have it.`, `Wariant ${quo(o.title)} go nie ma.`)] : [])];
    i.fix = [i.fix, ...ways].filter(Boolean).join(' ') || both(`No variant or grid setting here avoids it. ${STICK}`, `Żaden wariant ani ustawienie siatki tego nie rozwiązuje. ${STICK}`);
  }
}
/** What we say about bundles: who was left out of them, and that power lies in them next to signal. */
export function bundleIssues(pr: Project, bundles: BundleInst[], left: Map<string, Left> = new Map()): Issue[] {
  const out: Issue[] = [], name = (id: string) => pr.devices.find(d => d.id === id)?.name ?? id;
  const FIX: Record<Left, string> = {
    apart: both('They have an “always apart” rule. Remove it in the routing rules to tie them.', 'Obowiązuje je zasada „nigdy razem”. Żeby je spiąć, usuń ją w zasadach prowadzenia.'),
    pass: both('Together they do not fit through any grommet or behind the desk. Add a larger grommet or move the desk away from the wall.', 'Razem nie mieszczą się w żadnej przelotce ani za biurkiem. Dodaj większą przelotkę albo odsuń biurko od ściany.'),
    short: both('They are too short for the shared path. A longer cable would help.', 'Są za krótkie na wspólną drogę. Pomoże dłuższy kabel.'),
    route: both('There is no good way under the desk for them from the shared spot. Move the device or restore the grid next to the opening.', 'Ze wspólnego miejsca nie mają dobrej drogi pod biurko. Przesuń urządzenie albo przywróć siatkę przy otworze.'),
  };
  for (const b of liveBundles(pr)) {
    const got = bundles.find(q => q.device === b.device), miss = b.cables.filter(c => !got?.cables.includes(c.id)), by = new Map<Left, typeof miss>(); for (const c of miss) { const w = left.get(tieKey(b.device, c.id)) ?? 'route'; by.set(w, [...(by.get(w) ?? []), c]); }
    for (const [w, l] of by) out.push({ level: 'warn', code: 'bundle-left', refs: l.map(c => c.id), text: both(`Not in the ${quo(name(b.device))} braid: ${l.map(c => `${quo(c.name)}`).join(', ')}.`, `Poza wiązką ${quo(name(b.device))}: ${l.map(c => `${quo(c.name)}`).join(', ')}.`), fix: FIX[w] });
  }
  const mixed = bundles.filter(b => new Set(b.cables.map(id => pr.cables.find(c => c.id === id)!.kind === 'power')).size > 1);
  if (mixed.length && pr.rules.separatePower) out.push({ level: 'info', code: 'bundle-mixed', refs: [mixed[0].cables[0]], text: both(`In braid ${mixed.map(b => b.id).join(', ')} power lies next to data or video.`, `W wiązce ${mixed.map(b => b.id).join(', ')} zasilanie biegnie obok danych lub obrazu.`), fix: both('Under the desk they run apart again. If you notice interference in picture or sound, take the power lead out of the braid.', 'Pod biurkiem znów biegną osobno. Jeśli zauważysz zakłócenia obrazu lub dźwięku, wyjmij z wiązki przewód zasilający.') });
  return out;
}
