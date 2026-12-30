import { cableTemplate } from '../data/connect';
import { straps } from '../engine/bom';
import { cutText } from '../engine/diamonds';
import { touch } from '../engine/instructions';
import { shopLength, shortage } from '../engine/lengths';
import { GLUE, screwNote } from '../engine/screws';
import { cableSwaps } from '../engine/swap';
import type { BomRow, Cable, CableKind, PlateInst, Project, Solution } from '../engine/types';
import { getSystem } from '../systems';
import { partLink } from './GetLink';
import { pick } from '../i18n/both';
import { tr, nm, inLang } from '../i18n/lang';
import { both, quo } from '../i18n/both';

/** One shopping list for the screen, the print and the CSV file. Data only, without units, so that the pieces and lengths are the same everywhere. */
export interface Want {
  key: string; /** buy: buy it; avoid: do not use with this desk, it is listed as a warning and does not count towards anything; swap: swap it with another owned cable, so buy nothing; check: it usually comes with the device, so only check the length; have: the user gave the length and the cable reaches */ act: 'buy' | 'avoid' | 'swap' | 'check' | 'have';
  name: string; /** cable connectors, or the size */ detail: string; /** cable: the length to buy, the smallest sufficient one or the owned one [mm]; null: no route, so unknown */ length: number | null;
  /** null: it is not known how many, or do not buy */ qty: number | null; /** cable names or part numbers */ use: string[]; note: string; /** the part of the note that is a warning, for example about a screw into a thin desktop */ warn?: string; /** which two cables to swap */ swap?: [Cable, Cable]; /** the parts list item when it is not a cable */ row: BomRow | null;
}
/** The kind of a cable and its connectors in shop words. */
const TYPES: Record<string, { short: string; name: string; ends: string }> = {
  c13: { short: 'IEC C13', name: both('Mains cable, IEC C13', 'Kabel zasilający IEC C13'), ends: both('mains plug to C13', 'wtyczka sieciowa – C13') }, flat: { short: both('Euro plug', 'płaska wtyczka'), name: both('Mains cable, flat Euro plug', 'Kabel zasilający z płaską wtyczką'), ends: both('Euro plug to the device', 'płaska wtyczka – urządzenie') },
  'strip-lead': { short: both('strip lead', 'przewód listwy'), name: both('Power strip lead', 'Przewód listwy zasilającej'), ends: both('part of the strip', 'część listwy') }, dc: { short: 'DC', name: both('Low-voltage DC cable', 'Kabel niskonapięciowy DC'), ends: both('power brick to the device', 'zasilacz – urządzenie') },
  usbc: { short: 'USB-C', name: both('USB-C cable', 'Kabel USB-C'), ends: both('USB-C to USB-C', 'USB-C – USB-C') }, usba: { short: 'USB-A', name: both('USB cable', 'Kabel USB'), ends: both('USB-A to the port on the device', 'USB-A – port w urządzeniu') }, dp: { short: 'DisplayPort', name: both('DisplayPort cable', 'Kabel DisplayPort'), ends: both('DisplayPort to DisplayPort', 'DisplayPort – DisplayPort') },
  hdmi: { short: 'HDMI', name: both('HDMI cable', 'Kabel HDMI'), ends: both('HDMI to HDMI', 'HDMI – HDMI') }, lan: { short: 'Cat 6', name: both('Network cable, Cat 6', 'Kabel sieciowy Cat 6'), ends: both('RJ45 to RJ45', 'RJ45 – RJ45') }, audio: { short: both('3.5 mm audio', 'audio 3,5 mm'), name: both('Audio cable, 3.5 mm', 'Kabel audio 3,5 mm'), ends: both('3.5 mm jack to 3.5 mm jack', 'jack 3,5 mm – jack 3,5 mm') },
};
const KIND: Record<CableKind, string> = { power: both('Power cable', 'Kabel zasilający'), data: both('Data cable', 'Kabel do danych'), video: both('Video cable', 'Kabel wideo'), audio: both('Audio cable', 'Kabel audio') };
/** A cable with changed dimensions fits no template: we only know its category, and that is what we call it. */
export function cableType(c: Cable): { short: string; name: string; ends: string } {
  const t = cableTemplate(c), n = KIND[c.kind]; return (t && TYPES[t.id]) ?? { short: n.toLowerCase(), name: n, ends: both('type not known, check both ports', 'rodzaj nieznany, sprawdź oba porty') };
}
/** Devices that usually have their cord fixed or in the box. */
const WIRED = ['keyboard', 'mouse', 'webcam', 'headphones', 'hub'];
/** Power cords usually come with the device too. This is an assumption, so the list asks to check rather than say that the cable is there. */
export function comesAlong(pr: Project, c: Cable): boolean {
  const l = [c.from, c.to].map(e => pr.devices.find(d => d.id === e.device)?.template ?? ''); return c.kind === 'power' || l.some(t => WIRED.includes(t)) || (l.includes('dock') && l.includes('laptop'));
}
export interface CableNeed { act: Want['act']; /** as in Want */ length: number | null; /** 0: reaches, 1: only just, 2: too short */ lack: 0 | 1 | 2; /** the other cable of a pair that can be swapped so that both reach; length is then the length after the swap */ swap?: Cable }
export function cableNeed(pr: Project, sol: Solution, c: Cable, swaps = cableSwaps(pr, sol.routes)): CableNeed {
  const r = sol.routes.find(q => q.id === c.id), lack = r ? shortage(c, r.length, pr.rules.slack) as 0 | 1 | 2 : 0;
  // as long as it is enough to swap two cables that are already there, we do not advise buying anything
  const swap = swaps.get(c.id) ?? pr.cables.find(o => swaps.get(o.id)?.id === c.id); if (swap) return { act: 'swap', length: swap.owned, lack, swap };
  if (c.owned !== null && lack < 2) return { act: 'have', length: c.owned, lack };
  // a cable that is too short has to be replaced, also when it came in the box with the device
  if (c.owned === null && comesAlong(pr, c)) return { act: 'check', length: r ? Math.ceil(r.needed / 10) * 10 : null, lack };
  return { act: 'buy', length: r ? shopLength(r.needed) : null, lack };
}
const ORDER: Want['act'][] = ['buy', 'swap', 'check', 'have'];
/** The note without the warning, which the screen and the print show separately. */
export const plainNote = (w: Want) => (w.warn ? w.note.split(w.warn).join('').trim() : w.note);
export function shopping(pr: Project, sol: Solution): Want[] {
  const cables: Want[] = [], swaps = cableSwaps(pr, sol.routes), pack = getSystem(pr.system);
  for (const c of pr.cables) {
    const t = cableType(c), n = cableNeed(pr, sol, c, swaps), note = n.length === null ? both('No route yet, so the length is unknown.', 'Nie ma jeszcze trasy, więc długość jest nieznana.') : n.swap ? (swaps.has(c.id) ? both(`Yours ${n.lack === 2 ? 'is too short' : 'only just reaches'} here. Swap it with ${quo(n.swap.name)}: then both are long enough.`, `Twój ${n.lack === 2 ? 'jest tu za krótki' : 'ledwo tu sięga'}. Zamień go z ${quo(n.swap.name)}: wtedy oba będą wystarczająco długie.`) : both(`Use the one from ${quo(n.swap.name)}.`, `Użyj tego z ${quo(n.swap.name)}.`)) : n.lack === 2 ? both('The one you have is too short.', 'Ten, który masz, jest za krótki.') : n.lack === 1 ? both('Only just reaches.', 'Ledwo sięga.') : '';
    const key = pick(`cable:${n.act}:${t.name}:${n.length}:${note}`, 'en') /* saved with the ticks, so it is the same in both languages */, same = cables.find(q => q.key === key); if (same) { same.qty!++; same.use.push(c.name); } else cables.push({ key, act: n.act, name: t.name, detail: t.ends, length: n.length, qty: 1, use: [c.name], note, ...(n.swap && swaps.has(c.id) ? { swap: [c, n.swap] as [Cable, Cable] } : {}), row: null });
  }
  // a pair to swap stands together: first the cable that is too short, with the advice, and the other one below it
  const pairs = cables.flatMap(w => (w.swap ? [w, cables.find(o => o.act === 'swap' && o.use.includes(w.swap![1].name))!] : []));
  cables.sort((a, b) => ORDER.indexOf(a.act) - ORDER.indexOf(b.act) || pairs.indexOf(a) - pairs.indexOf(b) || (a.name < b.name ? -1 : a.name > b.name ? 1 : (a.length ?? 1e9) - (b.length ?? 1e9)));
  const parts = sol.bom.filter(r => r.group === 'buy').map((r): Want => ({ key: r.key, act: r.avoid ? 'avoid' : 'buy', name: r.info.name, detail: /* the screw dimension is already in the name */ r.thumb.screw ? '' : r.info.size, length: null, qty: r.avoid ? null : r.qty, use: [...new Set(r.ids)], note: r.info.print, row: r }));
  // the same advice for several sleeves is enough once
  for (const w of parts) if (w.row!.thumb.screw) { const more = screwNote(pack.screw, pr.desk.thickness); if (more && w.note.includes(more)) w.warn = more; }
  parts.forEach((w, i) => { if (parts.findIndex(o => o.row!.info.print === w.note) < i) w.note = ''; });
  const n = straps(sol), tie: Want[] = n ? [{ key: 'straps', act: 'buy', name: both('Hook-and-loop strap', 'Opaska rzepowa'), detail: both('reusable cable tie', 'opaska wielokrotnego użytku'), length: null, qty: n, use: [], note: both('For the spare cable and the ends of the sleeves.', 'Na nadmiar kabli i końce oplotów.'), row: null }] : [];
  // instead of screws that would go through the desktop stands what the engine advises; we do not know the quantity
  const bad = parts.filter(w => w.act === 'avoid'), glue: Want[] = bad.length ? [{ key: 'glue', act: 'buy', name: GLUE.name, detail: GLUE.like, length: null, qty: null, use: [], note: both(`Instead of screws, for the plates. ${GLUE.test}`, `Zamiast wkrętów, do płytek. ${GLUE.test}`), row: null }] : [];
  return [...cables.filter(q => q.act === 'buy'), ...parts.filter(w => w.act === 'buy'), ...glue, ...tie, ...bad, ...cables.filter(q => q.act !== 'buy')];
}
/** What to print first, one piece each, and what to check then. */
export interface Trial { row: BomRow; qty: number; /** which pieces, when they are numbered */ ids: string[]; check: string }
/**
 * A trial before the other prints, from items on the person's own list: two touching plates, the shortest straight channel, a connector for it, snaps for both and one holder.
 * These are the same pieces that are on the list anyway, so they do not raise any total. We do not hand out the authors' files, and the list item says where to get them.
 */
export function trial(pr: Project, sol: Solution): Trial[] {
  const row = (id: string) => sol.bom.find(r => r.ids.includes(id))!, out: Trial[] = [], low = <T,>(l: T[], f: (v: T) => number) => l.reduce<T | null>((a, b) => (a === null || f(b) < f(a) ? b : a), null);
  const add = (id: string, check: string) => { const r = row(id), was = out.find(t => t.row === r); if (was) { was.qty++; was.ids.push(id); } else out.push({ row: r, qty: 1, ids: [id], check }); };
  const fits = (name?: string) => (name ? both(`Does it fit ${quo(name)}?`, `Czy pasuje do niego ${quo(name)}?`) : both('Does it fit the device?', 'Czy pasuje do niego urządzenie?'));
  // a plate with diamonds to remove needs more work in the generator, so a plain one is better for a trial
  const cost = (p: PlateInst) => p.spec.nx * p.spec.ny + (p.spec.custom ? 8 : 0), pairs = sol.plates.flatMap((a, i) => sol.plates.slice(i + 1).filter(b => touch(a, b)).map(b => [a, b])), two = low(pairs, l => cost(l[0]) + cost(l[1])) ?? [low(sol.plates, cost)].filter(p => p !== null);
  for (const p of two) { const s = row(p.id).prints[0].size, w = both(`It should measure ${Math.round(s.x)}×${Math.round(s.y)} mm, teeth included.`, `Powinna mieć ${Math.round(s.x)}×${Math.round(s.y)} mm razem z zębami.`); add(p.id, two.length > 1 ? both(`${w} Do the two plates join?`, `${w} Czy obie płytki się łączą?`) : w); }
  const I = low(sol.channels.filter(c => c.spec.kind === 'I'), c => /* on a one-cell channel it is not clear whether the lid closes */ ((c.spec.len ?? 1) < 2 ? 1e4 : 0) + c.spec.w * (c.spec.len ?? 1) * 100 + c.spec.h), J = low(sol.channels.filter(c => c.spec.kind !== 'I' && (!I || (c.spec.w === I.spec.w && c.spec.h === I.spec.h))), c => c.mass), H = low(sol.holders, h => h.mass);
  const snaps = [I, J, H].reduce((a, c) => a + (c?.snaps.length ?? 0), 0), snap = sol.bom.find(r => r.thumb.snap); if (snap && snaps) out.push({ row: snap, qty: snaps, ids: [], check: both('Do they click into the plate and stay in when you pull them?', 'Czy wskakują w płytkę i trzymają się, gdy za nie pociągniesz?') });
  if (I) add(I.id, both('Does the base sit on the connectors, and does the lid click shut over your cables?', 'Czy podstawa siedzi na zatrzaskach, a pokrywa zamyka się nad Twoimi kablami?'));
  if (J) add(J.id, I ? both('Does it line up with the straight channel?', 'Czy pasuje do prostego kanału?') : both('Does the base sit on the connectors, and does the lid click shut?', 'Czy podstawa siedzi na zatrzaskach, a pokrywa się zamyka?'));
  if (H) add(H.id, fits(pr.devices.find(d => d.id === H.device)?.name));
  return out;
}
/** Generator settings together with the list of diamonds to remove, which the system pack itself does not know. */
export function settingsOf(r: BomRow, sol: Solution): [string, string][] {
  const p = r.thumb.plate?.custom ? sol.plates.find(q => q.id === r.ids[0]) : null; return p ? r.info.settings.map(([a, b], i, l) => (i === l.length - 1 ? [a, `${b}: ${cutText(p)}`] : [a, b])) : r.info.settings;
}
/**
 * A cell of the CSV file. Names may come from someone else's link or file, and a spreadsheet runs text starting with = + - @ as a formula, so it gets an apostrophe.
 * A spreadsheet with Polish settings splits rows at semicolons even inside quotation marks, so characters that could start a new cell are replaced with a comma.
 * A list: every item is protected separately. Numbers stay numbers.
 */
const safe = (v: string) => { const t = v.replace(/(?:\r\n|[;\t\r\n\v\f\u0085\u2028\u2029]) ?/g, ', '); return /^\s*[=+\-@]/.test(t) ? `'${t}` : t; };
const cell = (v: string | number | string[]) => `"${(typeof v === 'number' ? String(v) : typeof v === 'string' ? safe(inLang(v)) : v.map(s => safe(inLang(s))).join(', ')).replace(/"/g, '""')}"`;
/** The CSV file: first the trial, then shopping and prints. The piece counts are the same as on the screen and in print. The trial consists of pieces from the “Print” rows, so its quantity and mass are only in a note: the column totals do not change. */
export function partsCsv(pr: Project, sol: Solution, metres: (mm: number) => string, msg: (s: string) => string = s => s): string {
  const say = { buy: tr('Buy', 'Kup'), avoid: tr('Do not use', 'Nie używaj'), swap: tr('Swap', 'Zamień'), check: tr('Check yours', 'Sprawdź swój'), have: tr('Have', 'Masz') }, size = (w: Want) => [w.length === null ? '' : `${w.act === 'check' ? tr('at least ', 'co najmniej ') : ''}${metres(w.length)}`, w.detail].filter(Boolean).join(', '), pack = getSystem(pr.system), link = (r: BomRow | null) => (r && partLink(pack, r.info)?.url) ?? '';
  const rows: (string | number | string[])[][] = [[tr('Get', 'Co zrobić'), tr('Item', 'Pozycja'), tr('Size', 'Rozmiar'), tr('Quantity', 'Liczba'), tr('Est. mass [g]', 'Szac. masa [g]'), tr('Numbers or cables', 'Numery lub kable'), tr('Settings', 'Ustawienia'), tr('Notes', 'Uwagi'), tr('Where', 'Gdzie'), tr('Author', 'Autor'), tr('Licence', 'Licencja'), tr('Link', 'Link')],
    ...trial(pr, sol).map(t => [tr('Print first', 'Wydrukuj najpierw'), t.row.info.name, t.row.info.size, '', '', t.ids, settingsOf(t.row, sol).map(x => x.join('=')), `${tr(`Print ${t.qty} first, already counted in the ${t.row.qty} below.`, `Najpierw wydrukuj ${t.qty}, są już wliczone w ${t.row.qty} poniżej.`)} ${inLang(msg(t.check))}`, t.row.info.where, t.row.info.author, t.row.info.licence, link(t.row)]),
    ...shopping(pr, sol).map(w => [say[w.act], w.name, size(w), w.qty ?? '', '', w.use.map(nm), '', inLang(msg(w.note)), w.row?.info.where ?? '', w.row?.info.author ?? '', w.row?.info.licence ?? '', link(w.row)]),
    ...sol.bom.filter(r => r.group !== 'buy').map(r => [tr('Print', 'Wydrukuj'), r.info.name, r.info.size, r.qty, Math.round(r.mass * r.qty), r.ids, settingsOf(r, sol).map(x => x.join('=')), '', r.info.where, r.info.author, r.info.licence, link(r)])];
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
