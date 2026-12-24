import type { SystemPack, Text } from '../systems/types';
import { buildGrid } from './grid';
import { sideExit } from './ends';
import { onRim } from './lengths';
import { floorZ } from './heights';
import type { Coil, PlateInst, Project, Rect, Solution, SpoolInst } from './types';
import { mm, T } from './util';

export interface Step { id: string; phase: 'prepare' | 'plates' | 'devices' | 'bases' | 'cables' | 'lids' | 'hide' | 'check'; title: Text; lines: Text[]; ids: string[]; cables: string[] }

const list = (ids: string[]) => ids.length > 8 ? `${ids.slice(0, 8).join(', ')}…` : ids.join(', ');
/**
 * Strony biurka zawsze nazywamy oczami osoby siedzącej i dopowiadamy, gdzie to jest na rysunku od spodu.
 * Dzięki temu lewa i prawa nie zamieniają się po położeniu się pod biurkiem.
 */
export function where(pr: Project, x: number, y: number): Text {
  const left = x <= pr.desk.width / 2, d = left ? x : pr.desk.width - x;
  return T(`${mm(d)} od ${left ? 'lewej' : 'prawej'} krawędzi biurka i ${mm(y)} od przedniej (na rysunku od spodu: po ${left ? 'prawej' : 'lewej'})`, `${mm(d)} from the ${left ? 'left' : 'right'} desk edge and ${mm(y)} from the front (on the bottom-view drawing: on the ${left ? 'right' : 'left'})`);
}
const join = (a: Text, b: Text, c: Text = T('', '')): Text => T(a.pl + b.pl + c.pl, a.en + b.en + c.en);

/** Czy kabel poza kanałem schodzi z blatu za tylną krawędź. */
const over = (pr: Project, c: Project['cables'][number]) => { const z = [c.from, c.to].map(e => pr.devices.find(d => d.id === e.device)?.zone); return z.filter(q => q === 'top').length === 1; };
const coilLine = (pr: Project, k: Coil, power: boolean, near: string): Text => {
  if (k.spools.length) { const l = k.spools, left = k.left >= 20;
    return T(`Nadmiar, około ${mm(k.spare - k.left)}, nawiń na ${l.length > 1 ? 'szpule' : 'szpulę'} ${l.map(q => `${q.id} (${form(q.loops, 'luźna pętla', 'luźne pętle', 'luźnych pętli')})`).join(', potem ')}: wejdź jednym końcem prostego boku, owiń kabel wokół rdzenia i wyjdź drugim końcem. ${l.some(q => q.under) ? 'Kable, które tylko przechodzą prosto, połóż wcześniej na dnie, pod zwojem. ' : ''}${left ? `Pozostałe ${mm(k.left)} zostaw jako luz przy wtyczkach. ` : ''}Potem załóż pokrywy szpul.`,
      `Wind the spare length, about ${mm(k.spare - k.left)}, onto spool ${l.map(q => `${q.id} (${q.loops} loose ${q.loops === 1 ? 'loop' : 'loops'})`).join(', then ')}: enter one end of the straight side, wrap the cable around the core and leave through the other end. ${l.some(q => q.under) ? 'Lay the cables that only pass straight through on the floor first, below the coil. ' : ''}${left ? `Leave the other ${mm(k.left)} as slack at the plugs. ` : ''}Then fit the spool lids.`); }
  const a = T(`Zostanie ${mm(k.spare)} nadmiaru. `, `${mm(k.spare)} will be left over. `), b = k.at ? join(T(`Zwiń go luźno (${form(k.loops, 'pętla', 'pętle', 'pętli')}) i zepnij opaską przy „${near}”: `, `Coil it loosely (${k.loops} ${k.loops === 1 ? 'loop' : 'loops'}) and strap it near “${near}”: `), where(pr, ...k.at), T('.', '.')) : T('Pod blatem nie ma na niego miejsca, więc zwiń go poza biurkiem.', 'There is no room for it under the desk, so coil it elsewhere.');
  return join(a, b, power ? T(' Przewodu zasilającego nie zwijaj ciasno, bo może się grzać.', ' Do not coil a power lead tightly, it can heat up.') : T('', ''));
};

/** Polska odmiana liczebnika: 1 snap, 3 snapy, 12 snapów. */
const form = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
/** Czy płytki mają wspólny kawałek krawędzi. */
const touch = (a: PlateInst, b: PlateInst) => { const x = Math.min(a.i + a.spec.nx, b.i + b.spec.nx) - Math.max(a.i, b.i), y = Math.min(a.j + a.spec.ny, b.j + b.spec.ny) - Math.max(a.j, b.j); return (x > 0 && y === 0) || (y > 0 && x === 0); };
export function instructions(pr: Project, s: Solution, pack: SystemPack): Step[] {
  const out: Step[] = [], g = buildGrid(pr, pack), dev = new Map(pr.devices.map(d => [d.id, d])), port = (d: string, p: string) => dev.get(d)?.ports.find(q => q.id === p)?.name ?? p;
  const corner = (r: Rect) => where(pr, r.x + r.w / 2, r.y + r.d / 2);
  const screws = s.plates.reduce((a, p) => a + p.screws.length, 0);
  out.push({ id: 'prep', phase: 'prepare', ids: [], cables: [], title: T('Przygotuj części i miejsce', 'Prepare the parts and the space'), lines: [
    T('Najpierw wydrukuj zestaw próbny: dwie małe płytki, dwa snapy i krótki kanał. Sprawdź, czy wszystko się łączy.', 'Print the test set first: two small plates, two snaps and a short channel. Check that everything fits together.'),
    T('Odłącz wszystko od prądu. Zdejmij rzeczy z blatu, a jeśli możesz, połóż biurko blatem w dół.', 'Unplug everything. Clear the desk and, if you can, lay it upside down.'),
    T('Rysunki pokazują biurko od spodu: przednia krawędź jest na dole, a lewa strona biurka po prawej stronie rysunku.', 'The drawings show the desk from below: the front edge is at the bottom and the left side of the desk is on the right of the drawing.'),
    T('Podpisz wydruki numerami z listy: P to płytki, K kanały, U uchwyty, S szpule. W to plecionka z oplotu.', 'Label the prints with the numbers from the list: P plates, K channels, U holders, S spools. W is a braided sleeve.')] });
  const coils = s.routes.filter(q => q.coil && !q.coil.spools.length).length;
  if (coils) out[0].lines.push(T(`Przygotuj ${form(coils, 'opaskę rzepową', 'opaski rzepowe', 'opasek rzepowych')} na nadmiar kabli.`, `Have ${coils} hook-and-loop ${coils === 1 ? 'strap' : 'straps'} ready for the spare cable.`));
  let first = true;
  for (let k = 0; k < s.plates.length; k += 6) {
    const part = s.plates.slice(k, k + 6), p = part[0], x0 = g.ox + p.i * g.p, y1 = g.oy + (p.j + p.spec.ny) * g.p, n = part.reduce((a, q) => a + q.screws.length, 0);
    const lines: Text[] = [];
    if (first) lines.push(T(`Zacznij od ${p.id}. Jej lewy tylny róg wypada ${mm(x0)} od lewej i ${mm(pr.desk.depth - y1)} od tylnej krawędzi biurka. Narysuj ołówkiem linię bazową.`, `Start with ${p.id}. Its left rear corner sits ${mm(x0)} from the left and ${mm(pr.desk.depth - y1)} from the rear desk edge. Draw a pencil reference line.`));
    lines.push(T(`Przyłóż ${list(part.map(q => q.id))} w miejscach z rysunku. Zaczepy wchodzą w sąsiednią płytkę.`, `Hold ${list(part.map(q => q.id))} in the positions shown. The teeth lock into the next plate.`));
    // płytka, która nie styka się z żadną przykręconą, nie ma się o co oprzeć, więc trzeba ją odmierzyć
    const alone = part.filter((q, i) => k + i > 0 && !s.plates.slice(0, k + i).some(o => touch(o, q)));
    if (alone.length) { const at = (q: PlateInst) => [mm(g.ox + q.i * g.p), mm(pr.desk.depth - g.oy - (q.j + q.spec.ny) * g.p)]; lines.push(T(`Te płytki stoją osobno, więc odmierz ich lewy tylny róg od lewej i od tylnej krawędzi biurka: ${alone.map(q => `${q.id} ${at(q).join(' i ')}`).join('; ')}.`, `These plates stand apart, so measure their left rear corner from the left and from the rear desk edge: ${alone.map(q => `${q.id} ${at(q).join(' and ')}`).join('; ')}.`)); }
    lines.push(T(`Nawierć płytko i wkręć ${form(n, 'wkręt', 'wkręty', 'wkrętów')} w zaznaczone małe otwory. Nie dokręcaj na siłę.`, `Drill shallow pilot holes and drive ${n} ${n === 1 ? 'screw' : 'screws'} into the marked small holes. Do not overtighten.`));
    out.push({ id: `plates-${k}`, phase: 'plates', ids: part.map(q => q.id), cables: [], title: part.length > 1 ? T(`Przykręć płytki ${part[0].id}–${part[part.length - 1].id}`, `Screw on plates ${part[0].id}–${part[part.length - 1].id}`) : T(`Przykręć płytkę ${part[0].id}`, `Screw on plate ${part[0].id}`), lines }); first = false;
  }
  for (const d of s.devices) {
    const q = dev.get(d.id)!; if (q.zone !== 'under') continue;
    const hs = s.holders.filter(h => h.device === d.id), n = hs.reduce((a, h) => a + h.snaps.length, 0), ids = [d.id, ...hs.map(h => h.id)], lines: Text[] = [];
    lines.push(join(T('Środek urządzenia: ', 'Device centre: '), corner(d.rect), T('.', '.')));
    if (hs.length) {
      lines.push(T(`Wkręć ${form(n, 'snap', 'snapy', 'snapów')} w tył uchwytu (${hs.map(h => h.id).join(', ')}).`, `Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the back of the holder (${hs.map(h => h.id).join(', ')}).`));
      lines.push(hs.length > 1 ? T('Załóż obie połówki na końce urządzenia i wciśnij całość w siatkę, aż kliknie.', 'Slip both halves over the ends of the device and press the assembly into the grid until it clicks.') : T('Wciśnij uchwyt w siatkę, aż kliknie, i wsuń urządzenie.', 'Press the holder into the grid until it clicks and slide the device in.'));
    } else lines.push(T('Zamocuj po swojemu, dokładnie w tym miejscu.', 'Mount it your own way, exactly in this place.'));
    if (q.strip || q.weight >= 1000) lines.push(T('Dodaj drugie zabezpieczenie przykręcone wprost do blatu: opaskę albo kątownik.', 'Add a second safeguard screwed straight into the desk: a strap or a bracket.'));
    if (q.airGap) lines.push(T(`Zostaw wokół ${mm(q.airGap)} wolnego miejsca na chłodzenie.`, `Leave ${mm(q.airGap)} of free space around it for cooling.`));
    out.push({ id: `dev-${d.id}`, phase: 'devices', ids, cables: [], title: T(`Zamocuj: ${q.name}`, `Mount: ${q.name}`), lines });
  }
  const comps = new Map<number, typeof s.channels>(); for (const c of s.channels) comps.set(c.comp, [...(comps.get(c.comp) ?? []), c]);
  const cname = (id: string) => pr.cables.find(c => c.id === id)?.name ?? id;
  let k = 0;
  for (const cs of comps.values()) {
    k++; const n = cs.reduce((a, c) => a + c.snaps.length, 0), ids = cs.map(c => c.id), names = [...new Set(cs.flatMap(c => c.cables))].map(cname), a = cs[0].at;
    out.push({ id: `base-${ids[0]}`, phase: 'bases', ids, cables: [], title: T(`Wciśnij podstawy kanałów, trasa ${k}`, `Press in the channel bases, run ${k}`), lines: [
      T(`Elementy: ${ids.join(', ')}. Kable w środku: ${names.join(', ')}.`, `Parts: ${ids.join(', ')}. Cables inside: ${names.join(', ')}.`),
      join(T(`Pole początkowe elementu ${ids[0]}: `, `First cell of part ${ids[0]}: `), where(pr, g.ox + (a[0] + 0.5) * g.p, g.oy + (a[1] + 0.5) * g.p), T('.', '.')),
      T(`Wkręć ${form(n, 'snap', 'snapy', 'snapów')} w podstawy (miejsca zaznaczone kółkami) i wciskaj element po elemencie. Pokrywy odłóż na później.`, `Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the bases (marked with circles) and press the parts in one by one. Keep the lids for later.`)] });
  }
  if (s.spools.length) {
    const n = s.spools.reduce((a, q) => a + q.snaps.length, 0), side = (q: SpoolInst) => [T('prawej krawędzi', 'right edge'), T('tylnej krawędzi', 'rear edge'), T('lewej krawędzi', 'left edge'), T('przedniej krawędzi', 'front edge')][(q.dir + 1) & 3], mid = (q: SpoolInst): [number, number] => { const x = q.cells.map(v => v[0]), y = q.cells.map(v => v[1]); return [g.ox + (Math.min(...x) + Math.max(...x) + 1) / 2 * g.p, g.oy + (Math.min(...y) + Math.max(...y) + 1) / 2 * g.p]; };
    out.push({ id: 'spools', phase: 'bases', ids: s.spools.map(q => q.id), cables: [], title: T('Wciśnij podstawy szpul', 'Press in the spool bases'), lines: [
      ...s.spools.map(q => join(T(`${q.id} na kabel „${cname(q.cable)}”, bębnem w stronę ${side(q).pl} biurka${q.inline ? ', w przerwie między kanałami' : ''}. Środek: `, `${q.id} for the cable “${cname(q.cable)}”, drum towards the ${side(q).en} of the desk${q.inline ? ', in the gap between the channels' : ''}. Centre: `), where(pr, ...mid(q)), T('.', '.'))),
      T(`Wkręć ${form(n, 'snap', 'snapy', 'snapów')} w miejsca zaznaczone kółkami i wciśnij podstawy w siatkę. Prosty bok szpuli leży w jednej linii z kablem.`, `Screw ${n} ${n === 1 ? 'snap' : 'snaps'} into the places marked with circles and press the bases into the grid. The straight side of the spool lines up with the cable.`),
      T('Przed montażem załóż na próbę pokrywy: w opiniach bywają ciasne albo luźne.', 'Test-fit the lids before mounting: reviews say they can be tight or loose.')] });
  }
  const order = [...s.routes].sort((a, b) => Number(a.direct) - Number(b.direct) || b.length - a.length);
  for (const r of order) {
    const c = pr.cables.find(q => q.id === r.id)!, parts: string[] = [];
    for (const n of r.nodes) { const h = [...s.channels, ...s.spools].find(q => q.cells.some(x => x[0] === n[0] && x[1] === n[1])); if (h && parts[parts.length - 1] !== h.id) parts.push(h.id); }
    const A = `${dev.get(c.from.device)!.name} (${port(c.from.device, c.from.port)})`, B = `${dev.get(c.to.device)!.name} (${port(c.to.device, c.to.port)})`;
    out.push({ id: `cable-${c.id}`, phase: 'cables', ids: [...new Set([...parts, ...(r.coil?.spools ?? []).map(q => q.id)])], cables: [c.id], title: T(`Połóż kabel „${c.name}”`, `Lay the cable “${c.name}”`), lines: [
      T(`Od: ${A}. Do: ${B}.`, `From: ${A}. To: ${B}.`),
      r.direct ? r.why === 'near' ? T('Urządzenia są obok siebie, więc ten kabel idzie wprost, bez kanału.', 'The devices sit side by side, so this cable runs directly, without a channel.') : onRim(pr, r) ? T('Ten kabel jest za krótki na drogę pod blatem. Zaraz za sprzętem przełóż go przez tylną krawędź i przypnij do niej klipsami co 20–30 cm.', 'This cable is too short to go under the desk. Right behind the device, take it over the rear edge and clip it to the edge every 20–30 cm.') : over(pr, c) ? T('Ten kabel nie wchodzi pod blat. Poprowadź go po blacie, a potem za tylną krawędzią.', 'This cable does not go under the desk. Run it on the desktop and then behind the rear edge.') : T('Ten kabel nie wchodzi pod blat. Poprowadź go wprost między urządzeniami.', 'This cable does not go under the desk. Run it straight between the devices.') : T(`Połóż go w podstawach: ${parts.join(' → ')}.`, `Lay it in the bases: ${parts.join(' → ')}.`),
      ...(sideExit(pr, r) ? [T('Wyprowadź go na blat boczną krawędzią, tuż przy sprzęcie.', 'Bring it onto the desktop over the side edge, right next to the device.')] : []),
      T(`Potrzebna długość z zapasem: ${mm(r.needed)}. Zostaw ${mm(pr.rules.slack)} luzu przy każdej wtyczce i nie zginaj ciaśniej niż ${mm(c.minBend)}${r.coil?.spools.length && r.coil.r < c.minBend ? ` (na szpuli wyjdzie ${mm(r.coil.r)})` : ''}.`, `Length needed including slack: ${mm(r.needed)}. Leave ${mm(pr.rules.slack)} loose at each plug and do not bend tighter than ${mm(c.minBend)}${r.coil?.spools.length && r.coil.r < c.minBend ? ` (on the spool it will be ${mm(r.coil.r)})` : ''}.`),
      ...(r.coil ? [coilLine(pr, r.coil, c.kind === 'power', dev.get((r.coil.end === 'a' ? c.from : c.to).device)!.name)] : [])] });
  }
  if (s.channels.length || s.spools.length) out.push({ id: 'lids', phase: 'lids', ids: [...s.channels, ...s.spools].map(c => c.id), cables: [], title: T('Załóż pokrywy', 'Fit the lids'), lines: [T('Sprawdź, czy żaden kabel nie wystaje, i wciśnij pokrywy na podstawy o tych samych numerach.', 'Check that no cable sticks out and press the lids onto the bases with the same numbers.')] });
  for (const b of s.bundles) {
    const e = b.path[b.path.length - 1], name = dev.get(b.device)!.name, hole = pr.desk.cutouts.find(q => q.id === b.hole)?.name;
    out.push({ id: `bundle-${b.id}`, phase: 'hide', ids: [b.id], cables: [], title: T(`Spleć kable w ${b.id}: ${name}`, `Braid the cables in ${b.id}: ${name}`), lines: [
      T(`W środku: ${b.cables.map(cname).join(', ')}.`, `Inside: ${b.cables.map(cname).join(', ')}.`),
      T(`Utnij rozcinany oplot ⌀${b.d} mm na ${mm(b.length)}. Załóż go z boku, zaczynając tuż za sprzętem, żeby wtyczki zostały na wierzchu.`, `Cut the split ⌀${b.d} mm sleeve to ${mm(b.length)}. Slip it on from the side, starting just behind the device, so the plugs stay outside.`),
      b.way === 'grommet' ? T(`Cały pęk przechodzi przez jedną przelotkę: „${hole}”.`, `The whole bundle goes through one grommet: “${hole}”.`) : join(b.way === 'rear' ? T('Cały pęk schodzi za tylną krawędzią w jednym miejscu: ', 'The whole bundle drops behind the rear edge in one place: ') : T('Cały pęk dochodzi z podłogi pod blat w jednym miejscu: ', 'The whole bundle rises from the floor to the desk in one place: '), where(pr, e[0], Math.min(e[1], pr.desk.depth)), T('.', '.')),
      T('Oplot kończy się pod blatem, tam gdzie kable rozchodzą się do kanałów. Końce zepnij opaskami, żeby się nie strzępiły.', 'The sleeve ends under the desk where the cables split into the channels. Strap both ends so they do not fray.'),
      ...(pr.desk.sitStand && b.way !== 'grommet' ? [T('Zostaw łuk luzu, żeby biurko mogło się podnosić.', 'Leave a loose bend so the desk can rise.')] : [])] });
  }
  for (const q of s.drops) {
    const at = where(pr, q.rect.x + q.rect.w / 2, q.rect.y + q.rect.d / 2), names = q.cables.map(cname).join(', '), up = mm(q.foot - floorZ(pr));
    out.push({ id: `drop-${q.id}`, phase: 'hide', ids: [q.id], cables: [], title: q.kind === 'chain' ? T(`Załóż łańcuch na kable ${q.id}`, `Fit the cable chain ${q.id}`) : T(`Zapnij osłonę kabli ${q.id}`, `Close the cable sleeve ${q.id}`), lines: [T(`W środku: ${names}.`, `Inside: ${names}.`), join(T('Miejsce pod blatem: ', 'Place under the desk: '), at, T('.', '.')),
      ...(q.kind === 'chain' ? [T(`Złóż ${form(q.links, 'ogniwo', 'ogniwa', 'ogniw')} i przewlecz kable mniejszą wtyczką naprzód.`, `Join ${q.links} links and thread the cables, smaller plug first.`), T(`Górną podstawę przykręć ${pack.drop.chain.screws} wkrętami przez oczka siatki do blatu. Dolną przyklej taśmą dwustronną do nogi biurka, ${up} nad podłogą.`, `Screw the top base into the desk with ${pack.drop.chain.screws} screws through the grid openings. Tape the bottom base to the desk leg, ${up} above the floor.`)]
        : [T(`Zbierz kable w jeden pęk, owiń osłoną ⌀${q.d} mm i zapnij ją od wylotu kanału do ${up} nad podłogą (${mm(q.length)}).`, `Gather the cables into one bundle, wrap the ⌀${q.d} mm sleeve around it and close it from the channel exit down to ${up} above the floor (${mm(q.length)}).`), pr.desk.sitStand ? T('Zostaw łuk luzu, żeby biurko mogło się podnosić.', 'Leave a loose bend so the desk can rise.') : T('W połowie wysokości przypnij pęk opaską do nogi biurka, jeśli stoi obok.', 'Halfway down, strap the bundle to the desk leg if one is near.')])] });
  }
  const last: Text[] = [T('Pociągnij lekko każdy element w dół. Sprawdź ponownie po dobie.', 'Pull each part down gently. Check again after a day.')];
  if (pr.desk.sitStand) last.push(T('Przejedź biurkiem powoli przez cały zakres. Żaden kabel nie może się napiąć ani zahaczyć.', 'Move the desk slowly through its full travel. No cable may tighten or snag.'));
  last.push(pr.devices.some(d => d.strip) ? T('Na końcu podłącz listwę do gniazdka w ścianie.', 'Finally, plug the power strip into the wall outlet.') : T('Na końcu włóż wtyczki do gniazdka w ścianie.', 'Finally, plug everything into the wall outlet.'));
  out.push({ id: 'check', phase: 'check', ids: [], cables: [], title: T('Kontrola i podłączenie', 'Check and power up'), lines: last });
  void screws;
  return out;
}
