import { norm } from '../engine/shape';
import type { Area, Project } from '../engine/types';
import { ARM, CABLES, DEVICES, OBSTACLES, PRINTERS, printer } from './presets';
import { cable, device, emptyProject } from './sample';

type Raw = Record<string, unknown>;
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(q => q && typeof q === 'object') : []);
const KINDS: Record<string, string> = { noga: 'leg', belka: 'beam', szuflada: 'drawer', mechanizm: 'mechanism', inna: 'other' };
const ZONES: Record<string, 'top' | 'under' | 'floor' | 'wall'> = { 'na blacie': 'top', 'pod blatem': 'under', 'na podłodze': 'floor', ściana: 'wall' };
/** „miejsce”: rejon pod blatem widziany z krzesła, gdy dokładne x i y wybierze aplikacja. */
const PLACES: Record<string, Area> = { 'lewy tył': 'left-back', tył: 'center-back', 'prawy tył': 'right-back', lewo: 'left-center', środek: 'center-center', prawo: 'right-center', 'lewy przód': 'left-front', przód: 'center-front', 'prawy przód': 'right-front' };

/** Zamienia prosty opis z moje-biurko/biurko.json na projekt. Niczego nie zgaduje po cichu: braki idą do `missing`, wartości typowe do `assumed`. */
export function mojeBiurko(raw: unknown): { project: Project | null; missing: string[]; assumed: string[] } {
  const q = (raw && typeof raw === 'object' ? raw : {}) as Raw, missing: string[] = [], assumed: string[] = [], p = emptyProject();
  const need = (o: Raw, k: string, where: string, min = 0) => { const v = o[k]; if (typeof v === 'number' && Number.isFinite(v) && v >= min) return v; missing.push(`${where}: ${k}`); return NaN; };
  const may = (o: Raw, k: string, d: number, where: string, unit = 'mm') => { const v = o[k]; if (typeof v === 'number' && Number.isFinite(v)) return v; assumed.push(`${where}: ${k} = ${d} ${unit}`); return d; };
  const txt = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d);
  const b = (q.blat ?? {}) as Raw;
  p.name = txt(q.nazwa, 'Moje biurko');
  p.desk = { ...p.desk, width: need(b, 'szerokosc', 'blat', 100), depth: need(b, 'glebokosc', 'blat', 100), thickness: need(b, 'grubosc', 'blat', 1), sitStand: b.regulowane === true, wallGap: may(b, 'odstep_od_sciany', 50, 'blat') };
  p.desk.heightMin = may(b, 'wysokosc', 740, 'blat'); p.desk.heightMax = p.desk.sitStand ? need(b, 'wysokosc_max', 'blat', 300) : p.desk.heightMin;
  if (b.wyciecie_L && typeof b.wyciecie_L === 'object') { const w = b.wyciecie_L as Raw; p.desk.shape = 'L'; p.desk.notch = { side: w.strona === 'prawa' ? 'right' : 'left', w: need(w, 'szerokosc', 'wyciecie_L', 1), d: need(w, 'glebokosc', 'wyciecie_L', 1) }; }
  p.desk.cutouts = list(q.przelotki).map((o, i) => { const n = txt(o.nazwa, `Przelotka ${i + 1}`), s = need(o, 'srednica', n, 1); return { id: `g${i + 1}`, name: n, kind: 'grommet', round: true, x: need(o, 'x', n), y: need(o, 'y', n), w: s, d: s }; });
  p.obstacles = list(q.przeszkody).map((o, i) => {
    const n = txt(o.nazwa, `Przeszkoda ${i + 1}`), kind = (KINDS[txt(o.rodzaj, '')] ?? 'other') as (typeof OBSTACLES)[number]['kind'], tp = OBSTACLES.find(x => x.kind === kind)!;
    return { id: `o${i + 1}`, name: n, kind, x: need(o, 'x', n), y: need(o, 'y', n), w: need(o, 'szerokosc', n, 1), d: need(o, 'glebokosc', n, 1), h: may(o, 'wysokosc', tp.h, n), margin: may(o, 'margines', tp.margin, n) };
  });
  if (!list(q.urzadzenia).length) missing.push('urzadzenia: lista jest pusta');
  p.devices = list(q.urzadzenia).flatMap((o, i) => {
    const id = txt(o.id, `d${i + 1}`), n = txt(o.nazwa, id), tp = DEVICES.find(x => x.id === o.wzor);
    if (!tp) { missing.push(`${n}: wzor (${DEVICES.map(x => x.id).join(', ')})`); return []; }
    const m = tp.make(), zone = ZONES[txt(o.gdzie, '')] ?? m.zone, auto = zone === 'under' && o.x == null && o.y == null, area = auto && typeof o.miejsce === 'string' ? PLACES[o.miejsce] ?? null : null;
    if (typeof o.miejsce === 'string' && !PLACES[o.miejsce]) missing.push(`${n}: miejsce (${Object.keys(PLACES).join(', ')})`);
    return [device(tp.id, id, n, auto ? 0 : need(o, 'x', n, -1e4), auto ? 0 : need(o, 'y', n, -1e4), { zone, pinned: !auto, area, w: may(o, 'szerokosc', m.w, n), d: may(o, 'glebokosc', m.d, n), h: may(o, 'wysokosc', m.h, n), weight: may(o, 'waga_g', m.weight, n, 'g'), ...(typeof o.obrot === 'number' ? { rot: norm(o.obrot), anyRot: false } : {}), ...(typeof o.nad_blatem === 'number' && zone === 'top' ? { lift: Math.max(0, o.nad_blatem) } : {}), ...(typeof o.zacisk_x === 'number' && zone === 'top' ? { arm: { ...ARM, x: o.zacisk_x } } : {}), watts: may(o, 'moc_W', m.watts, n, 'W'), ...(m.strip ? { stripMax: may(o, 'limit_W', m.stripMax, n, 'W') } : {}) })];
  });
  if (!list(q.kable).length) missing.push('kable: lista jest pusta');
  p.cables = list(q.kable).flatMap((o, i) => {
    const n = txt(o.nazwa, `Kabel ${i + 1}`), tp = CABLES.find(x => x.id === o.wzor); let ok = true;
    if (!tp) { missing.push(`${n}: wzor (${CABLES.map(x => x.id).join(', ')})`); ok = false; }
    for (const k of ['od', 'do']) {
      const [d, port] = txt(o[k], '').split('.'), dev = p.devices.find(x => x.id === d);
      if (!dev) { missing.push(`${n}: ${k} (urządzenie.port)`); ok = false; } else if (!dev.ports.some(x => x.id === port)) { missing.push(`${n}: ${k}, „${dev.name}” ma porty: ${dev.ports.map(x => x.id).join(', ')}`); ok = false; }
    }
    if (!tp || !ok) return [];
    return [cable(tp.id, `k${i + 1}`, n, String(o.od), String(o.do), { diameter: may(o, 'srednica', tp.diameter, n), owned: typeof o.mam_mm === 'number' ? o.mam_mm : null })];
  });
  const pr = q.drukarka;
  if (typeof pr === 'string' && PRINTERS.some(x => x.id === pr)) p.printer = printer(pr);
  else if (pr && typeof pr === 'object') p.printer = { ...printer('custom'), x: need(pr as Raw, 'x', 'drukarka', 20), y: need(pr as Raw, 'y', 'drukarka', 20), z: need(pr as Raw, 'z', 'drukarka', 10) };
  else missing.push(`drukarka: jedna z ${PRINTERS.map(x => x.id).join(', ')} albo {"x":…,"y":…,"z":…}`);
  return { project: missing.length ? null : p, missing, assumed };
}
