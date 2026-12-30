import type { Screw, SystemPack } from '../systems/types';
import { straps } from './bom';
import { buildGrid } from './grid';
import { sideExit } from './ends';
import { isHop, onRim } from './lengths';
import { crossed } from './mouths';
import { floorZ } from './heights';
import { wired } from './outlets';
import { screwFor, screwNote } from './screws';
import type { Coil, PlateInst, Project, Rect, Solution, SpoolInst } from './types';
import { mm } from './util';
import { both, quo, nom, plural } from '../i18n/both';

export interface Step { id: string; phase: 'prepare' | 'plates' | 'devices' | 'bases' | 'cables' | 'lids' | 'hide' | 'check'; title: string; lines: string[]; ids: string[]; cables: string[] }

const list = (ids: string[]) => ids.length > 8 ? `${ids.slice(0, 8).join(', ')}…` : ids.join(', ');
/**
 * Positions are always measured from the desk edges, and sides are named as seen by the seated person.
 * The drawing may be mirrored and rotated, so the text does not say where something is in the picture: the edges are labelled there.
 */
export function where(pr: Project, x: number, y: number): string {
  const left = x <= pr.desk.width / 2, d = left ? x : pr.desk.width - x;
  return both(`${mm(d)} from the ${left ? 'left' : 'right'} desk edge and ${mm(y)} from the front edge`, `${mm(d)} od ${left ? 'lewej' : 'prawej'} krawędzi biurka i ${mm(y)} od przedniej`);
}
const join = (a: string, b: string, c: string = ''): string => (a + b + c);

/** Whether a cable outside a channel goes down from the desktop over the back edge. */
const over = (pr: Project, c: Project['cables'][number]) => { const z = [c.from, c.to].map(e => pr.devices.find(d => d.id === e.device)?.zone); return z.filter(q => q === 'top').length === 1; };
const coilLine = (pr: Project, k: Coil, power: boolean): string => {
  if (k.spools.length) { const l = k.spools, left = k.left >= 20;
    const wind = l.map(q => both(`${q.id} (${q.loops} loose ${q.loops === 1 ? 'loop' : 'loops'})`, `${q.id} (${q.loops} ${plural(q.loops, 'luźny zwój', 'luźne zwoje', 'luźnych zwojów')})`)).join(both(', then ', ', potem ')); return `${both(`Wind the spare length, about ${mm(k.spare - k.left)}, onto spool ${wind}: enter one end of the straight side, wrap the cable around the core and leave through the other end. `, `Nawiń nadmiar, około ${mm(k.spare - k.left)}, na szpulę ${wind}: wejdź jednym końcem prostego boku, owiń kabel wokół rdzenia i wyjdź drugim końcem. `)}${l.some(q => q.under) ? both('Lay the cables that only pass straight through on the floor first, below the coil. ', 'Najpierw ułóż na dnie, pod zwojem, kable, które tylko przechodzą na wprost. ') : ''}${left ? both(`Leave the other ${mm(k.left)} as slack at the plugs. `, `Pozostałe ${mm(k.left)} zostaw jako zapas przy wtyczkach. `) : ''}${both('Then fit the spool lids.', 'Potem załóż pokrywy szpul.')}`; }
  const a = both(`${mm(k.spare)} will be left over. `, `Zostanie ${mm(k.spare)} nadmiaru. `), b = k.at ? join(`${both(`Coil it loosely (${k.loops} ${k.loops === 1 ? 'loop' : 'loops'}) and `, `Zwiń go luźno (${k.loops} ${plural(k.loops, 'zwój', 'zwoje', 'zwojów')}) i `)}${k.tie ? both(`strap it to ${k.tie.startsWith('U') ? 'holder' : 'channel'} ${k.tie}, with the strap passed behind it`, `przypnij opaską do ${k.tie.startsWith('U') ? 'uchwytu' : 'kanału'} ${k.tie}, przekładając ją za nim`) : both('hold it with a strap on an adhesive cable clip, because no channel or holder is next to it', 'przymocuj opaską do samoprzylepnego uchwytu na kable, bo obok nie ma kanału ani uchwytu')}${both('. Coil centre: ', '. Środek zwoju: ')}`, where(pr, ...k.at), '.') : both('There is no room for it under the desk, so coil it elsewhere.', 'Pod biurkiem nie ma na niego miejsca, więc zwiń go gdzie indziej.');
  return join(a, b, power ? both(' Do not coil a power lead tightly, it can heat up.', ' Nie zwijaj ciasno przewodu zasilającego, bo może się nagrzewać.') : '');
};

/** Explains the letters, only for parts used in this layout. */
const letters = (s: Solution) => { const l: [unknown[], string][] = [[s.plates, both('P plates', 'P płytki')], [s.channels, both('K channels', 'K kanały')], [s.holders, both('U holders', 'U uchwyty')], [s.spools, both('S spools', 'S szpule')], [s.bundles, both('W braided sleeves', 'W oploty')], [s.drops, both('Z cable drops to the floor or wall', 'Z zejścia kabli do podłogi lub ściany')]]; return l.filter(q => q[0].length).map(q => q[1]).join(', '); };
/** Whether two plates share a piece of an edge. */
export const touch = (a: PlateInst, b: PlateInst) => { const x = Math.min(a.i + a.spec.nx, b.i + b.spec.nx) - Math.max(a.i, b.i), y = Math.min(a.j + a.spec.ny, b.j + b.spec.ny) - Math.max(a.j, b.j); return (x > 0 && y === 0) || (y > 0 && x === 0); };
export function instructions(pr: Project, s: Solution, pack: SystemPack): Step[] {
  pr = wired(pr, s); const out: Step[] = [], g = buildGrid(pr, pack), dev = new Map(pr.devices.map(d => [d.id, d])), port = (d: string, p: string) => dev.get(d)?.ports.find(q => q.id === p)?.name ?? p;
  const corner = (r: Rect) => where(pr, r.x + r.w / 2, r.y + r.d / 2);
  out.push({ id: 'prep', phase: 'prepare', ids: [], cables: [], title: both('Prepare the parts and the space', 'Przygotuj części i miejsce'), lines: [
    both('Print the parts under “Print these first” in the part list before the rest. Check that they fit together.', 'Zacznij od części z listy „Wydrukuj najpierw”. Sprawdź, czy do siebie pasują.'),
    both('Unplug everything. Clear the desk and, if you can, lay it upside down.', 'Odłącz wszystko od prądu. Opróżnij biurko i, jeśli możesz, połóż je blatem do dołu.'),
    both('The drawings show the desk from below, with its edges named. Left and right always mean your left and right when you sit at the desk.', 'Rysunki pokazują biurko od spodu i mają podpisane krawędzie. Lewo i prawo to zawsze Twoja lewa i prawa strona, gdy siedzisz przy biurku.'),
    both(`Label the parts with the numbers from the list: ${letters(s)}.`, `Oznacz części numerami z listy: ${letters(s)}.`)] });
  const ties = straps(s);
  if (ties) out[0].lines.push(both(`Have ${ties} hook-and-loop ${ties === 1 ? 'strap' : 'straps'} ready.`, `Przygotuj opaski rzepowe: ${ties} szt.`));
  let first = true; const drive = (q: Screw) => { const n = screwNote(q, pr.desk.thickness); const { length, safe } = screwFor(q, pr.desk.thickness); return { safe, say: n && (safe ? both(`Screw length: ${length} mm. ${n}`, `Długość wkrętu: ${length} mm. ${n}`) : n) }; }, thin = drive(pack.screw);
  for (let k = 0; k < s.plates.length; k += 6) {
    const part = s.plates.slice(k, k + 6), p = part[0], x0 = g.ox + p.i * g.p, y1 = g.oy + (p.j + p.spec.ny) * g.p, n = part.reduce((a, q) => a + q.screws.length, 0);
    const lines: string[] = [];
    if (first) lines.push(both(`Start with ${p.id}. Its left rear corner sits ${mm(x0)} from the left and ${mm(pr.desk.depth - y1)} from the rear desk edge. Draw a pencil reference line.`, `Zacznij od ${p.id}. Jej lewy tylny róg leży ${mm(x0)} od lewej i ${mm(pr.desk.depth - y1)} od tylnej krawędzi biurka. Narysuj ołówkiem linię pomocniczą.`));
    lines.push(both(`Hold ${list(part.map(q => q.id))} in the positions shown. The teeth lock into the next plate.`, `Przyłóż ${list(part.map(q => q.id))} ${part.length > 1 ? 'w pokazanych miejscach' : 'w pokazanym miejscu'}. Zęby zaczepiają się o sąsiednią płytkę.`));
    // a plate that touches no plate already screwed down has nothing to rest against, so it has to be measured out
    const alone = part.filter((q, i) => k + i > 0 && !s.plates.slice(0, k + i).some(o => touch(o, q)));
    if (alone.length) { const at = (q: PlateInst) => [mm(g.ox + q.i * g.p), mm(pr.desk.depth - g.oy - (q.j + q.spec.ny) * g.p)]; lines.push(both(`These plates stand apart, so measure their left rear corner from the left and from the rear desk edge: ${alone.map(q => `${q.id} ${at(q).join(' and ')}`).join('; ')}.`, `Te płytki nie stykają się z innymi, więc odmierz ich lewy tylny róg od lewej i od tylnej krawędzi biurka: ${alone.map(q => `${q.id} ${at(q).join(' i ')}`).join('; ')}.`)); }
    if (thin.safe) lines.push(both(`Drill shallow pilot holes and drive ${n} ${n === 1 ? 'screw' : 'screws'} into the marked small holes. Do not overtighten.`, `Nawierć płytkie otwory prowadzące i wkręć ${n} ${plural(n, 'wkręt', 'wkręty', 'wkrętów')} w zaznaczone małe otwory. Nie dokręcaj zbyt mocno.`));
    if (thin.say) lines.push(thin.say);
    out.push({ id: `plates-${k}`, phase: 'plates', ids: part.map(q => q.id), cables: [], title: both(`${thin.safe ? 'Screw on' : 'Fix'} ${part.length > 1 ? `plates ${part[0].id}–${part[part.length - 1].id}` : `plate ${part[0].id}`}`, `${thin.safe ? 'Przykręć' : 'Przymocuj'} ${part.length > 1 ? `płytki ${part[0].id}–${part[part.length - 1].id}` : `płytkę ${part[0].id}`}`), lines }); first = false;
  }
  for (const d of s.devices) {
    const q = dev.get(d.id)!; if (q.zone !== 'under') continue;
    const hs = s.holders.filter(h => h.device === d.id), n = hs.reduce((a, h) => a + h.snaps.length, 0), ids = [d.id, ...hs.map(h => h.id)], lines: string[] = [];
    lines.push(join(both('Device centre: ', 'Środek urządzenia: '), corner(d.rect), '.'));
    if (hs.length) {
      lines.push(both(`Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the back of the holder (${hs.map(h => h.id).join(', ')}).`, `Wkręć ${n} ${plural(n, 'zatrzask', 'zatrzaski', 'zatrzasków')} w tył uchwytu (${hs.map(h => h.id).join(', ')}).`));
      lines.push(hs.length > 1 ? both('Slip both halves over the ends of the device and press the assembly into the grid until it clicks.', 'Nasuń obie połówki na końce urządzenia i wciśnij całość w siatkę, aż kliknie.') : both('Press the holder into the grid until it clicks and slide the device in.', 'Wciśnij uchwyt w siatkę, aż kliknie, i wsuń urządzenie.'));
    } else lines.push(both('Mount it your own way, exactly in this place.', 'Zamocuj po swojemu, dokładnie w tym miejscu.'));
    if (q.airGap) lines.push(both(`Leave ${mm(q.airGap)} of free space around it for cooling.`, `Zostaw wokół ${mm(q.airGap)} wolnego miejsca na chłodzenie.`));
    out.push({ id: `dev-${d.id}`, phase: 'devices', ids, cables: [], title: both(`Mount: ${nom(q.name)}`, `Zamocuj: ${nom(q.name)}`), lines });
  }
  const comps = new Map<number, typeof s.channels>(); for (const c of s.channels) comps.set(c.comp, [...(comps.get(c.comp) ?? []), c]);
  const cable = (id: string) => pr.cables.find(c => c.id === id)?.name ?? id, cname = (id: string) => nom(cable(id));
  let k = 0;
  for (const cs of comps.values()) {
    k++; const n = cs.reduce((a, c) => a + c.snaps.length, 0), ids = cs.map(c => c.id), names = [...new Set(cs.flatMap(c => c.cables))].map(cname), a = cs[0].at;
    out.push({ id: `base-${ids[0]}`, phase: 'bases', ids, cables: [], title: both(`Press in the channel bases, run ${k}`, `Wciśnij podstawy kanałów, ciąg ${k}`), lines: [
      both(`Parts: ${ids.join(', ')}. Cables inside: ${names.join(', ')}.`, `Części: ${ids.join(', ')}. Kable w środku: ${names.join(', ')}.`),
      join(both(`First cell of part ${ids[0]}: `, `Pierwsze pole części ${ids[0]}: `), where(pr, g.ox + (a[0] + 0.5) * g.p, g.oy + (a[1] + 0.5) * g.p), '.'),
      both(`Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the bases (marked with circles) and press the parts in one by one. Keep the lids for later.`, `Wkręć ${n} ${plural(n, 'zatrzask', 'zatrzaski', 'zatrzasków')} w podstawy (miejsca zaznaczone kółkami) i wciskaj części po kolei. Pokrywy zostaw na później.`)] });
  }
  if (s.spools.length) {
    const n = s.spools.reduce((a, q) => a + q.snaps.length, 0), side = (q: SpoolInst) => [both('right edge', 'prawej krawędzi'), both('rear edge', 'tylnej krawędzi'), both('left edge', 'lewej krawędzi'), both('front edge', 'przedniej krawędzi')][(q.dir + 1) & 3], mid = (q: SpoolInst): [number, number] => { const x = q.cells.map(v => v[0]), y = q.cells.map(v => v[1]); return [g.ox + (Math.min(...x) + Math.max(...x) + 1) / 2 * g.p, g.oy + (Math.min(...y) + Math.max(...y) + 1) / 2 * g.p]; };
    out.push({ id: 'spools', phase: 'bases', ids: s.spools.map(q => q.id), cables: [], title: both('Press in the spool bases', 'Wciśnij podstawy szpul'), lines: [
      ...s.spools.map(q => join(both(`${q.id} for the cable ${quo(cable(q.cable))}, drum towards the ${side(q)} of the desk${q.inline ? ', in the gap between the channels' : ''}. Centre: `, `${q.id} na kabel ${quo(cable(q.cable))}, bębnem w stronę ${side(q)} biurka${q.inline ? ', w przerwie między kanałami' : ''}. Środek: `), where(pr, ...mid(q)), '.')),
      both(`Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the places marked with circles and press the bases into the grid. The straight side of the spool lines up with the cable.`, `Wkręć ${n} ${plural(n, 'zatrzask', 'zatrzaski', 'zatrzasków')} w miejsca zaznaczone kółkami i wciśnij podstawy w siatkę. Prosty bok szpuli ma leżeć w linii kabla.`),
      both('Test-fit the lids before mounting: reviews say they can be tight or loose.', 'Przed montażem przymierz pokrywy: według opinii bywają ciasne albo luźne.')] });
  }
  const order = [...s.routes].sort((a, b) => Number(a.direct) - Number(b.direct) || b.length - a.length);
  for (const r of order) {
    const c = pr.cables.find(q => q.id === r.id)!, parts: string[] = [], on = crossed(g, r, s);
    for (const n of r.nodes) { const h = [...s.channels, ...s.spools].find(q => q.cells.some(x => x[0] === n[0] && x[1] === n[1])); if (h && parts[parts.length - 1] !== h.id) parts.push(h.id); }
    const A = `${nom(dev.get(c.from.device)!.name)} (${nom(port(c.from.device, c.from.port))})`, B = `${nom(dev.get(c.to.device)!.name)} (${nom(port(c.to.device, c.to.port))})`;
    out.push({ id: `cable-${c.id}`, phase: 'cables', ids: [...new Set([...parts, ...(r.coil?.spools ?? []).map(q => q.id)])], cables: [c.id], title: both(`Lay the cable ${quo(c.name)}`, `Ułóż kabel ${quo(c.name)}`), lines: [
      both(`From: ${A}. To: ${B}.`, `Od: ${A}. Do: ${B}.`),
      r.direct ? r.why === 'near' ? both('The devices sit side by side, so this cable runs directly, without a channel.', 'Urządzenia stoją obok siebie, więc ten kabel biegnie bezpośrednio, bez kanału.') : onRim(pr, r) ? both('This cable is too short to go under the desk. Right behind the device, take it over the rear edge and clip it to the edge every 20–30 cm.', 'Ten kabel jest za krótki, by przejść pod biurkiem. Tuż za urządzeniem przełóż go przez tylną krawędź i przypinaj do niej co 20–30 cm.') : over(pr, c) ? both('This cable does not go under the desk. Run it on the desktop and then behind the rear edge.', 'Ten kabel nie idzie pod biurkiem. Poprowadź go po blacie, a potem za tylną krawędzią.') : both('This cable does not go under the desk. Run it straight between the devices.', 'Ten kabel nie idzie pod biurkiem. Poprowadź go prosto między urządzeniami.') : isHop(r) ? both('It is only a short way under the desk, so this cable runs directly, without a channel.', 'Pod biurkiem to tylko krótki odcinek, więc ten kabel biegnie bezpośrednio, bez kanału.') : both(`Lay it in the bases: ${parts.join(' → ')}.`, `Ułóż go w podstawach: ${parts.join(' → ')}.`),
      ...(on.length ? [both(`On the way it passes over ${list(on)}. Fit ${on.length === 1 ? 'that lid' : 'those lids'} first and lead the cable across on top.`, `Po drodze przechodzi nad ${list(on)}. Najpierw załóż ${on.length === 1 ? 'tę pokrywę' : 'te pokrywy'}, a kabel przeprowadź po wierzchu.`)] : []),
      ...(sideExit(pr, r) ? [both('Bring it onto the desktop over the side edge, right next to the device.', 'Wyprowadź go na blat przez boczną krawędź, tuż przy urządzeniu.')] : []),
      both(`Length needed including slack: ${mm(r.needed)}. Leave ${mm(pr.rules.slack)} loose at each plug and do not bend tighter than ${mm(c.minBend)}${r.coil?.spools.length && r.coil.r < c.minBend ? ` (on the spool it will be ${mm(r.coil.r)})` : ''}.`, `Potrzebna długość z zapasem: ${mm(r.needed)}. Zostaw ${mm(pr.rules.slack)} luzu przy każdej wtyczce i nie zginaj ciaśniej niż na promień ${mm(c.minBend)}${r.coil?.spools.length && r.coil.r < c.minBend ? ` (na szpuli będzie to ${mm(r.coil.r)})` : ''}.`),
      ...(r.coil ? [coilLine(pr, r.coil, c.kind === 'power')] : [])] });
  }
  if (s.channels.length || s.spools.length) out.push({ id: 'lids', phase: 'lids', ids: [...s.channels, ...s.spools].map(c => c.id), cables: [], title: both('Fit the lids', 'Załóż pokrywy'), lines: [both('Check that no cable sticks out and press the lids onto the bases with the same numbers.', 'Sprawdź, czy żaden kabel nie wystaje, i wciśnij pokrywy na podstawy o tych samych numerach.')] });
  for (const b of s.bundles) {
    /* for a slanted crossing what counts is where the bunch passes the edge, not where it ends under the desktop */ const e = (b.way === 'rear' ? b.path.filter(q => q[2] > 0).at(-1) : null) ?? b.path[b.path.length - 1], name = nom(dev.get(b.device)!.name), hole = pr.desk.cutouts.find(q => q.id === b.hole)?.name;
    out.push({ id: `bundle-${b.id}`, phase: 'hide', ids: [b.id], cables: [], title: both(`Braid the cables in ${b.id}: ${name}`, `Zbierz kable w oplocie ${b.id}: ${name}`), lines: [
      both(`Inside: ${b.cables.map(cname).join(', ')}.`, `W środku: ${b.cables.map(cname).join(', ')}.`),
      both(`Cut the split ⌀${b.d} mm sleeve to ${mm(b.length)}. Slip it on from the side, starting just behind the device, so the plugs stay outside.`, `Utnij rozcięty oplot ⌀${b.d} mm na długość ${mm(b.length)}. Nałóż go z boku, zaczynając tuż za urządzeniem, tak żeby wtyczki zostały na zewnątrz.`),
      b.way === 'grommet' ? both(`The whole bundle goes through one grommet: ${quo(hole ?? '')}.`, `Cała wiązka przechodzi przez jedną przelotkę: ${quo(hole ?? '')}.`) : join(b.way === 'rear' ? both('The whole bundle drops behind the rear edge in one place: ', 'Cała wiązka schodzi za tylną krawędź w jednym miejscu: ') : both('The whole bundle rises from the floor to the desk in one place: ', 'Cała wiązka wchodzi z podłogi na biurko w jednym miejscu: '), where(pr, e[0], Math.min(e[1], pr.desk.depth)), '.'),
      both('The sleeve ends under the desk where the cables split into the channels. Strap both ends so they do not fray.', 'Oplot kończy się pod biurkiem tam, gdzie kable rozchodzą się do kanałów. Zepnij oba końce opaskami, żeby się nie strzępiły.'),
      ...(pr.desk.sitStand && b.way !== 'grommet' ? [both('Leave a loose bend so the desk can rise.', 'Zostaw luźny łuk, żeby biurko mogło się podnieść.')] : [])] });
  }
  for (const q of s.drops) {
    const at = where(pr, q.rect.x + q.rect.w / 2, q.rect.y + q.rect.d / 2), names = q.cables.map(cname).join(', '), up = mm(q.foot - floorZ(pr));
    out.push({ id: `drop-${q.id}`, phase: 'hide', ids: [q.id], cables: [], title: both(`Close the cable sleeve ${q.id}`, `Zamknij osłonę kabli ${q.id}`), lines: [both(`Inside: ${names}.`, `W środku: ${names}.`), join(both('Place under the desk: ', 'Miejsce pod biurkiem: '), at, '.'),
      both(`Gather the cables into one bundle, wrap the ⌀${q.d} mm sleeve around it and close it from the channel exit down to ${up} above the floor (${mm(q.length)}).`, `Zbierz kable w jedną wiązkę, owiń ją osłoną ⌀${q.d} mm i zapnij od wyjścia z kanału do wysokości ${up} nad podłogą (${mm(q.length)}).`), pr.desk.sitStand ? both('Leave a loose bend so the desk can rise.', 'Zostaw luźny łuk, żeby biurko mogło się podnieść.') : both('Halfway down, strap the bundle to the desk leg if one is near.', 'W połowie wysokości przypnij wiązkę do nogi biurka, jeśli jest blisko.')] });
  }
  const last: string[] = [both('Pull each part down gently. Check again after a day.', 'Delikatnie pociągnij każdą część w dół. Sprawdź ponownie po jednym dniu.')];
  if (pr.desk.sitStand) last.push(both('Move the desk slowly through its full travel. No cable may tighten or snag.', 'Powoli przestaw biurko przez cały zakres wysokości. Żaden kabel nie może się napiąć ani zaczepić.'));
  last.push(pr.devices.some(d => d.strip) ? both('Finally, plug the power strip into the wall outlet.', 'Na koniec podłącz listwę do gniazdka.') : both('Finally, plug everything into the wall outlet.', 'Na koniec podłącz wszystko do gniazdka.'));
  out.push({ id: 'check', phase: 'check', ids: [], cables: [], title: both('Check and power up', 'Sprawdź i włącz zasilanie'), lines: last });
  return out;
}
