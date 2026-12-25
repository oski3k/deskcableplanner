import { cableTemplate } from '../data/connect';
import { straps } from '../engine/bom';
import { cutText } from '../engine/diamonds';
import { shopLength, shortage } from '../engine/lengths';
import type { BomRow, Cable, CableKind, Project, Solution } from '../engine/types';

/** Jedna lista zakupów dla ekranu, wydruku i pliku CSV. Same dane, bez jednostek, żeby wszędzie były te same sztuki i długości. */
export interface Want {
  key: string; /** buy: kupić; check: zwykle jest przy sprzęcie, więc tylko sprawdzić długość; have: użytkownik podał długość i kabel sięga */ act: 'buy' | 'check' | 'have';
  name: string; /** końcówki kabla albo rozmiar */ detail: string; /** kabel: długość do kupienia, najmniejsza wystarczająca albo posiadana [mm]; null: brak trasy, więc nieznana */ length: number | null;
  qty: number; /** nazwy kabli albo numery części */ use: string[]; note: string; /** pozycja listy części, gdy to nie kabel */ row: BomRow | null;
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
export interface CableNeed { act: Want['act']; /** jak w Want */ length: number | null; /** 0: sięga, 1: na styk, 2: za krótki */ lack: 0 | 1 | 2 }
export function cableNeed(pr: Project, sol: Solution, c: Cable): CableNeed {
  const r = sol.routes.find(q => q.id === c.id), lack = r ? shortage(c, r.length, pr.rules.slack) as 0 | 1 | 2 : 0;
  if (c.owned !== null && lack < 2) return { act: 'have', length: c.owned, lack };
  // za krótki kabel trzeba wymienić, także gdy był w pudełku ze sprzętem
  if (c.owned === null && comesAlong(pr, c)) return { act: 'check', length: r ? Math.ceil(r.needed / 10) * 10 : null, lack };
  return { act: 'buy', length: r ? shopLength(r.needed) : null, lack };
}
const ORDER: Want['act'][] = ['buy', 'check', 'have'];
export function shopping(pr: Project, sol: Solution): Want[] {
  const cables: Want[] = [];
  for (const c of pr.cables) {
    const t = cableType(c), n = cableNeed(pr, sol, c), note = n.length === null ? 'No route yet, so the length is unknown.' : n.lack === 2 ? 'The one you have is too short.' : n.lack === 1 ? 'Only just reaches.' : '';
    const key = `cable:${n.act}:${t.name}:${n.length}:${note}`, same = cables.find(q => q.key === key); if (same) { same.qty++; same.use.push(c.name); } else cables.push({ key, act: n.act, name: t.name, detail: t.ends, length: n.length, qty: 1, use: [c.name], note, row: null });
  }
  cables.sort((a, b) => ORDER.indexOf(a.act) - ORDER.indexOf(b.act) || (a.name < b.name ? -1 : a.name > b.name ? 1 : (a.length ?? 1e9) - (b.length ?? 1e9)));
  const parts = sol.bom.filter(r => r.group === 'buy').map((r): Want => ({ key: r.key, act: 'buy', name: r.info.name, detail: /* wymiar wkrętu jest już w nazwie */ r.thumb.screw ? '' : r.info.size, length: null, qty: r.qty, use: [...new Set(r.ids)], note: r.info.print, row: r }));
  // ta sama rada przy kilku oplotach wystarczy raz
  parts.forEach((w, i) => { if (parts.findIndex(o => o.row!.info.print === w.note) < i) w.note = ''; });
  const n = straps(sol), tie: Want[] = n ? [{ key: 'straps', act: 'buy', name: 'Hook-and-loop strap', detail: 'reusable cable tie', length: null, qty: n, use: [], note: 'For the spare cable and the ends of the sleeves.', row: null }] : [];
  return [...cables.filter(q => q.act === 'buy'), ...parts, ...tie, ...cables.filter(q => q.act !== 'buy')];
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
/** Plik CSV: najpierw zakupy, potem wydruki. Liczby sztuk są te same co na ekranie i na wydruku. */
export function partsCsv(pr: Project, sol: Solution, metres: (mm: number) => string): string {
  const say = { buy: 'Buy', check: 'Check yours', have: 'Have' }, size = (w: Want) => [w.length === null ? '' : `${w.act === 'check' ? 'at least ' : ''}${metres(w.length)}`, w.detail].filter(Boolean).join(', ');
  const rows: (string | number | string[])[][] = [['Get', 'Item', 'Size', 'Quantity', 'Est. mass [g]', 'Numbers or cables', 'Settings', 'Notes', 'Where', 'Author', 'Licence'],
    ...shopping(pr, sol).map(w => [say[w.act], w.name, size(w), w.qty, '', w.use, '', w.note, w.row?.info.where ?? '', w.row?.info.author ?? '', w.row?.info.licence ?? '']),
    ...sol.bom.filter(r => r.group !== 'buy').map(r => ['Print', r.info.name, r.info.size, r.qty, Math.round(r.mass * r.qty), r.ids, settingsOf(r, sol).map(x => x.join('=')), '', r.info.where, r.info.author, r.info.licence])];
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
