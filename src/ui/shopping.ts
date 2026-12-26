import { cableTemplate } from '../data/connect';
import { straps } from '../engine/bom';
import { cutText } from '../engine/diamonds';
import { touch } from '../engine/instructions';
import { shopLength, shortage } from '../engine/lengths';
import { GLUE, screwNote } from '../engine/screws';
import { cableSwaps } from '../engine/swap';
import type { BomRow, Cable, CableKind, PlateInst, Project, Solution } from '../engine/types';
import { getSystem } from '../systems';

/** Jedna lista zakupów dla ekranu, wydruku i pliku CSV. Same dane, bez jednostek, żeby wszędzie były te same sztuki i długości. */
export interface Want {
  key: string; /** buy: kupić; avoid: nie używać przy tym biurku, stoi na liście jako ostrzeżenie i nie liczy się do niczego; swap: zamienić z innym posiadanym kablem, więc nic nie kupować; check: zwykle jest przy sprzęcie, więc tylko sprawdzić długość; have: użytkownik podał długość i kabel sięga */ act: 'buy' | 'avoid' | 'swap' | 'check' | 'have';
  name: string; /** końcówki kabla albo rozmiar */ detail: string; /** kabel: długość do kupienia, najmniejsza wystarczająca albo posiadana [mm]; null: brak trasy, więc nieznana */ length: number | null;
  /** null: nie wiadomo ile albo nie kupować */ qty: number | null; /** nazwy kabli albo numery części */ use: string[]; note: string; /** ta część uwagi, która jest ostrzeżeniem, na przykład o wkręcie do cienkiego blatu */ warn?: string; /** które dwa kable zamienić */ swap?: [Cable, Cable]; /** pozycja listy części, gdy to nie kabel */ row: BomRow | null;
}
/** Rodzaj kabla i jego końcówki słowami ze sklepu. */
const TYPES: Record<string, { short: string; name: string; ends: string }> = {
  c13: { short: 'IEC C13', name: 'Mains cable, IEC C13', ends: 'mains plug to C13' }, flat: { short: 'Euro plug', name: 'Mains cable, flat Euro plug', ends: 'Euro plug to the device' },
  'strip-lead': { short: 'strip lead', name: 'Power strip lead', ends: 'part of the strip' }, dc: { short: 'DC', name: 'Low-voltage DC cable', ends: 'power brick to the device' },
  usbc: { short: 'USB-C', name: 'USB-C cable', ends: 'USB-C to USB-C' }, usba: { short: 'USB-A', name: 'USB cable', ends: 'USB-A to the port on the device' }, dp: { short: 'DisplayPort', name: 'DisplayPort cable', ends: 'DisplayPort to DisplayPort' },
  hdmi: { short: 'HDMI', name: 'HDMI cable', ends: 'HDMI to HDMI' }, lan: { short: 'Cat 6', name: 'Network cable, Cat 6', ends: 'RJ45 to RJ45' }, audio: { short: '3.5 mm audio', name: 'Audio cable, 3.5 mm', ends: '3.5 mm jack to 3.5 mm jack' },
};
const KIND: Record<CableKind, string> = { power: 'Power', data: 'Data', video: 'Video', audio: 'Audio' };
/** Kabel ze zmienionymi wymiarami nie pasuje do żadnego wzoru: znamy tylko jego kategorię i tak go nazywamy. */
export function cableType(c: Cable): { short: string; name: string; ends: string } {
  const t = cableTemplate(c), n = `${KIND[c.kind]} cable`; return (t && TYPES[t.id]) ?? { short: n.toLowerCase(), name: n, ends: 'type not known, check both ports' };
}
/** Sprzęt, który zwykle ma przewód na stałe lub w pudełku. */
const WIRED = ['keyboard', 'mouse', 'webcam', 'headphones', 'hub'];
/** Przewody zasilające też zwykle są przy sprzęcie. To założenie, dlatego lista prosi o sprawdzenie, a nie mówi, że kabel jest. */
export function comesAlong(pr: Project, c: Cable): boolean {
  const l = [c.from, c.to].map(e => pr.devices.find(d => d.id === e.device)?.template ?? ''); return c.kind === 'power' || l.some(t => WIRED.includes(t)) || (l.includes('dock') && l.includes('laptop'));
}
export interface CableNeed { act: Want['act']; /** jak w Want */ length: number | null; /** 0: sięga, 1: na styk, 2: za krótki */ lack: 0 | 1 | 2; /** drugi kabel pary, którą można zamienić, i wtedy oba sięgają; length to wtedy długość po zamianie */ swap?: Cable }
export function cableNeed(pr: Project, sol: Solution, c: Cable, swaps = cableSwaps(pr, sol.routes)): CableNeed {
  const r = sol.routes.find(q => q.id === c.id), lack = r ? shortage(c, r.length, pr.rules.slack) as 0 | 1 | 2 : 0;
  // dopóki starczy zamienić dwa kable, które już są, nie radzimy nic kupować
  const swap = swaps.get(c.id) ?? pr.cables.find(o => swaps.get(o.id)?.id === c.id); if (swap) return { act: 'swap', length: swap.owned, lack, swap };
  if (c.owned !== null && lack < 2) return { act: 'have', length: c.owned, lack };
  // za krótki kabel trzeba wymienić, także gdy był w pudełku ze sprzętem
  if (c.owned === null && comesAlong(pr, c)) return { act: 'check', length: r ? Math.ceil(r.needed / 10) * 10 : null, lack };
  return { act: 'buy', length: r ? shopLength(r.needed) : null, lack };
}
const ORDER: Want['act'][] = ['buy', 'swap', 'check', 'have'];
/** Uwaga bez ostrzeżenia, które ekran i wydruk pokazują osobno. */
export const plainNote = (w: Want) => (w.warn ? w.note.replace(w.warn, '').trim() : w.note);
export function shopping(pr: Project, sol: Solution): Want[] {
  const cables: Want[] = [], swaps = cableSwaps(pr, sol.routes), pack = getSystem(pr.system);
  for (const c of pr.cables) {
    const t = cableType(c), n = cableNeed(pr, sol, c, swaps), note = n.length === null ? 'No route yet, so the length is unknown.' : n.swap ? (swaps.has(c.id) ? `Yours ${n.lack === 2 ? 'is too short' : 'only just reaches'} here. Swap it with “${n.swap.name}”: then both are long enough.` : `Use the one from “${n.swap.name}”.`) : n.lack === 2 ? 'The one you have is too short.' : n.lack === 1 ? 'Only just reaches.' : '';
    const key = `cable:${n.act}:${t.name}:${n.length}:${note}`, same = cables.find(q => q.key === key); if (same) { same.qty!++; same.use.push(c.name); } else cables.push({ key, act: n.act, name: t.name, detail: t.ends, length: n.length, qty: 1, use: [c.name], note, ...(n.swap && swaps.has(c.id) ? { swap: [c, n.swap] as [Cable, Cable] } : {}), row: null });
  }
  // para do zamiany stoi razem: najpierw kabel, któremu brakuje długości, z radą, a pod nim drugi
  const pairs = cables.flatMap(w => (w.swap ? [w, cables.find(o => o.act === 'swap' && o.use.includes(w.swap![1].name))!] : []));
  cables.sort((a, b) => ORDER.indexOf(a.act) - ORDER.indexOf(b.act) || pairs.indexOf(a) - pairs.indexOf(b) || (a.name < b.name ? -1 : a.name > b.name ? 1 : (a.length ?? 1e9) - (b.length ?? 1e9)));
  const parts = sol.bom.filter(r => r.group === 'buy').map((r): Want => ({ key: r.key, act: r.avoid ? 'avoid' : 'buy', name: r.info.name, detail: /* wymiar wkrętu jest już w nazwie */ r.thumb.screw ? '' : r.info.size, length: null, qty: r.avoid ? null : r.qty, use: [...new Set(r.ids)], note: r.info.print, row: r }));
  // ta sama rada przy kilku oplotach wystarczy raz
  for (const w of parts) if (w.row!.thumb.screw) { const more = screwNote(w.key === 'screw' ? pack.screw : pack.drop.chain.screw, pr.desk.thickness); if (more && w.note.includes(more)) w.warn = more; }
  parts.forEach((w, i) => { if (parts.findIndex(o => o.row!.info.print === w.note) < i) w.note = ''; });
  const n = straps(sol), tie: Want[] = n ? [{ key: 'straps', act: 'buy', name: 'Hook-and-loop strap', detail: 'reusable cable tie', length: null, qty: n, use: [], note: 'For the spare cable and the ends of the sleeves.', row: null }] : [];
  // zamiast wkrętów, które przebiłyby blat, stoi to, co radzi silnik; ilości nie znamy
  const bad = parts.filter(w => w.act === 'avoid'), what = bad.map(w => (w.key === 'screw' ? 'the plates' : 'the top chain base')).join(' and '), glue: Want[] = bad.length ? [{ key: 'glue', act: 'buy', name: GLUE.name, detail: GLUE.like, length: null, qty: null, use: [], note: `Instead of screws, for ${what}. ${GLUE.test}`, row: null }] : [];
  return [...cables.filter(q => q.act === 'buy'), ...parts.filter(w => w.act === 'buy'), ...glue, ...tie, ...bad, ...cables.filter(q => q.act !== 'buy')];
}
/** Co wydrukować najpierw, po sztuce, i co wtedy sprawdzić. */
export interface Trial { row: BomRow; qty: number; /** które sztuki, gdy są numerowane */ ids: string[]; check: string }
/**
 * Próba przed resztą wydruków, z pozycji z własnej listy osoby: dwie stykające się płytki, najkrótszy prosty kanał, łącznik do niego, zatrzaski do obu i jeden uchwyt.
 * To te same sztuki, które i tak są na liście, więc nie zwiększają żadnej sumy. Plików autorów nie rozdajemy, a skąd je wziąć, mówi pozycja listy.
 */
export function trial(pr: Project, sol: Solution): Trial[] {
  const row = (id: string) => sol.bom.find(r => r.ids.includes(id))!, out: Trial[] = [], low = <T,>(l: T[], f: (v: T) => number) => l.reduce<T | null>((a, b) => (a === null || f(b) < f(a) ? b : a), null);
  const add = (id: string, check: string) => { const r = row(id), was = out.find(t => t.row === r); if (was) { was.qty++; was.ids.push(id); } else out.push({ row: r, qty: 1, ids: [id], check }); };
  // płytka z rombami do usunięcia wymaga więcej pracy w generatorze, więc na próbę lepsza jest zwykła
  const cost = (p: PlateInst) => p.spec.nx * p.spec.ny + (p.spec.custom ? 8 : 0), pairs = sol.plates.flatMap((a, i) => sol.plates.slice(i + 1).filter(b => touch(a, b)).map(b => [a, b])), two = low(pairs, l => cost(l[0]) + cost(l[1])) ?? [low(sol.plates, cost)].filter(p => p !== null);
  for (const p of two) { const s = row(p.id).prints[0].size, w = `It should measure ${Math.round(s.x)}×${Math.round(s.y)} mm, teeth included.`; add(p.id, two.length > 1 ? `${w} Do the two plates join?` : w); }
  const I = low(sol.channels.filter(c => c.spec.kind === 'I'), c => /* na kanale na jedno pole nie widać, czy pokrywka się domyka */ ((c.spec.len ?? 1) < 2 ? 1e4 : 0) + c.spec.w * (c.spec.len ?? 1) * 100 + c.spec.h), J = low(sol.channels.filter(c => c.spec.kind !== 'I' && (!I || (c.spec.w === I.spec.w && c.spec.h === I.spec.h))), c => c.mass), H = low(sol.holders, h => h.mass);
  const snaps = [I, J, H].reduce((a, c) => a + (c?.snaps.length ?? 0), 0), snap = sol.bom.find(r => r.thumb.snap); if (snap && snaps) out.push({ row: snap, qty: snaps, ids: [], check: 'Do they click into the plate and stay in when you pull them?' });
  if (I) add(I.id, 'Does the base sit on the connectors, and does the lid click shut over your cables?');
  if (J) add(J.id, I ? 'Does it line up with the straight channel?' : 'Does the base sit on the connectors, and does the lid click shut?');
  if (H) add(H.id, `Does it fit “${pr.devices.find(d => d.id === H.device)?.name ?? 'the device'}”?`);
  return out;
}
/** Ustawienia generatora razem z listą rombów do usunięcia, której sam pakiet systemu nie zna. */
export function settingsOf(r: BomRow, sol: Solution): [string, string][] {
  const p = r.thumb.plate?.custom ? sol.plates.find(q => q.id === r.ids[0]) : null; return p ? r.info.settings.map(([a, b], i, l) => (i === l.length - 1 ? [a, `${b}: ${cutText(p)}`] : [a, b])) : r.info.settings;
}
/**
 * Komórka pliku CSV. Nazwy mogą pochodzić z cudzego linku lub pliku, a arkusz wykonuje tekst zaczynający się od = + - @ jako formułę, więc dostaje apostrof.
 * Arkusz z polskimi ustawieniami dzieli wiersze średnikiem także wewnątrz cudzysłowu, dlatego znaki, które mogłyby zacząć nową komórkę, zamieniamy na przecinek.
 * Lista: każda pozycja jest zabezpieczona osobno. Liczby zostają liczbami.
 */
const safe = (v: string) => { const t = v.replace(/(?:\r\n|[;\t\r\n\v\f\u0085\u2028\u2029]) ?/g, ', '); return /^\s*[=+\-@]/.test(t) ? `'${t}` : t; };
const cell = (v: string | number | string[]) => `"${(typeof v === 'number' ? String(v) : typeof v === 'string' ? safe(v) : v.map(safe).join(', ')).replace(/"/g, '""')}"`;
/** Plik CSV: najpierw próba, potem zakupy i wydruki. Liczby sztuk są te same co na ekranie i na wydruku. Próba to sztuki z wierszy „Print”, więc jej ilość i masa są tylko w uwadze: sumy kolumn się nie zmieniają. */
export function partsCsv(pr: Project, sol: Solution, metres: (mm: number) => string, msg: (s: string) => string = s => s): string {
  const say = { buy: 'Buy', avoid: 'Do not use', swap: 'Swap', check: 'Check yours', have: 'Have' }, size = (w: Want) => [w.length === null ? '' : `${w.act === 'check' ? 'at least ' : ''}${metres(w.length)}`, w.detail].filter(Boolean).join(', ');
  const rows: (string | number | string[])[][] = [['Get', 'Item', 'Size', 'Quantity', 'Est. mass [g]', 'Numbers or cables', 'Settings', 'Notes', 'Where', 'Author', 'Licence'],
    ...trial(pr, sol).map(t => ['Print first', t.row.info.name, t.row.info.size, '', '', t.ids, settingsOf(t.row, sol).map(x => x.join('=')), `Print ${t.qty} first, already counted in the ${t.row.qty} below. ${msg(t.check)}`, t.row.info.where, t.row.info.author, t.row.info.licence]),
    ...shopping(pr, sol).map(w => [say[w.act], w.name, size(w), w.qty ?? '', '', w.use, '', msg(w.note), w.row?.info.where ?? '', w.row?.info.author ?? '', w.row?.info.licence ?? '']),
    ...sol.bom.filter(r => r.group !== 'buy').map(r => ['Print', r.info.name, r.info.size, r.qty, Math.round(r.mass * r.qty), r.ids, settingsOf(r, sol).map(x => x.join('=')), '', r.info.where, r.info.author, r.info.licence])];
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
