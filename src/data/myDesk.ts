import { norm } from '../engine/shape';
import type { Area, Project } from '../engine/types';
import { ARM, CABLES, DEVICES, OBSTACLES, PRINTERS, printer } from './presets';
import { cable, device, emptyProject } from './sample';

type Raw = Record<string, unknown>;
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(q => q && typeof q === 'object') : []);
const ZONES: Record<string, 'top' | 'under' | 'floor' | 'wall'> = { 'on the desktop': 'top', 'under the desktop': 'under', 'on the floor': 'floor', 'on the wall': 'wall' };
/** “area”: a part of the underside as seen from the chair, for when the app chooses the exact x and y. */
const PLACES: Record<string, Area> = { 'back left': 'left-back', back: 'center-back', 'back right': 'right-back', left: 'left-center', center: 'center-center', right: 'right-center', 'front left': 'left-front', front: 'center-front', 'front right': 'right-front' };

/** Turns the simple description in my-desk/desk.json into a project. Nothing is guessed silently: gaps go to `missing`, typical values to `assumed`. */
export function myDesk(raw: unknown): { project: Project | null; missing: string[]; assumed: string[] } {
  const q = (raw && typeof raw === 'object' ? raw : {}) as Raw, missing: string[] = [], assumed: string[] = [], p = emptyProject();
  const need = (o: Raw, k: string, where: string, min = 0) => { const v = o[k]; if (typeof v === 'number' && Number.isFinite(v) && v >= min) return v; missing.push(`${where}: ${k}`); return NaN; };
  const may = (o: Raw, k: string, d: number, where: string, unit = 'mm') => { const v = o[k]; if (typeof v === 'number' && Number.isFinite(v)) return v; assumed.push(`${where}: ${k} = ${d} ${unit}`); return d; };
  const txt = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d);
  const b = (q.desktop ?? {}) as Raw;
  p.name = txt(q.name, 'My desk');
  p.desk = { ...p.desk, width: need(b, 'width', 'desktop', 100), depth: need(b, 'depth', 'desktop', 100), thickness: need(b, 'thickness', 'desktop', 1), sitStand: b.adjustable === true, wallGap: may(b, 'wall_gap', 50, 'desktop') };
  p.desk.heightMin = may(b, 'height', 740, 'desktop'); p.desk.heightMax = p.desk.sitStand ? need(b, 'height_max', 'desktop', 300) : p.desk.heightMin;
  if (b.l_cutout && typeof b.l_cutout === 'object') { const w = b.l_cutout as Raw; p.desk.shape = 'L'; p.desk.notch = { side: w.side === 'right' ? 'right' : 'left', w: need(w, 'width', 'l_cutout', 1), d: need(w, 'depth', 'l_cutout', 1) }; }
  p.desk.cutouts = list(q.grommets).map((o, i) => { const n = txt(o.name, `Grommet ${i + 1}`), s = need(o, 'diameter', n, 1); return { id: `g${i + 1}`, name: n, kind: 'grommet', round: true, x: need(o, 'x', n), y: need(o, 'y', n), w: s, d: s }; });
  p.obstacles = list(q.obstacles).map((o, i) => {
    const n = txt(o.name, `Obstacle ${i + 1}`), kind = (OBSTACLES.find(x => x.kind === o.kind)?.kind ?? 'other'), tp = OBSTACLES.find(x => x.kind === kind)!;
    return { id: `o${i + 1}`, name: n, kind, x: need(o, 'x', n), y: need(o, 'y', n), w: need(o, 'width', n, 1), d: need(o, 'depth', n, 1), h: may(o, 'height', tp.h, n), margin: may(o, 'margin', tp.margin, n) };
  });
  if (!list(q.devices).length) missing.push('devices: the list is empty');
  p.devices = list(q.devices).flatMap((o, i) => {
    const id = txt(o.id, `d${i + 1}`), n = txt(o.name, id), tp = DEVICES.find(x => x.id === o.template);
    if (!tp) { missing.push(`${n}: template (${DEVICES.map(x => x.id).join(', ')})`); return []; }
    const m = tp.make(), zone = ZONES[txt(o.zone, '')] ?? m.zone, auto = zone === 'under' && o.x == null && o.y == null, area = auto && typeof o.area === 'string' ? PLACES[o.area] ?? null : null;
    if (typeof o.area === 'string' && !PLACES[o.area]) missing.push(`${n}: area (${Object.keys(PLACES).join(', ')})`);
    return [device(tp.id, id, n, auto ? 0 : need(o, 'x', n, -1e4), auto ? 0 : need(o, 'y', n, -1e4), { zone, pinned: !auto, area, w: may(o, 'width', m.w, n), d: may(o, 'depth', m.d, n), h: may(o, 'height', m.h, n), weight: may(o, 'weight_g', m.weight, n, 'g'), ...(typeof o.rotation === 'number' ? { rot: norm(o.rotation), anyRot: false } : {}), ...(typeof o.above_desktop === 'number' && zone === 'top' ? { lift: Math.max(0, o.above_desktop) } : {}), ...(typeof o.clamp_x === 'number' && zone === 'top' ? { arm: { ...ARM, x: o.clamp_x } } : {}), watts: may(o, 'power_W', m.watts, n, 'W'), ...(m.strip ? { stripMax: may(o, 'limit_W', m.stripMax, n, 'W') } : {}) })];
  });
  if (!list(q.cables).length) missing.push('cables: the list is empty');
  p.cables = list(q.cables).flatMap((o, i) => {
    const n = txt(o.name, `Cable ${i + 1}`), tp = CABLES.find(x => x.id === o.template); let ok = true;
    if (!tp) { missing.push(`${n}: template (${CABLES.map(x => x.id).join(', ')})`); ok = false; }
    for (const k of ['from', 'to']) {
      const [d, port] = txt(o[k], '').split('.'), dev = p.devices.find(x => x.id === d);
      if (!dev) { missing.push(`${n}: ${k} (device.port)`); ok = false; } else if (!dev.ports.some(x => x.id === port)) { missing.push(`${n}: ${k}, “${dev.name}” has ports: ${dev.ports.map(x => x.id).join(', ')}`); ok = false; }
    }
    if (!tp || !ok) return [];
    return [cable(tp.id, `k${i + 1}`, n, String(o.from), String(o.to), { diameter: may(o, 'diameter', tp.diameter, n), owned: typeof o.owned_mm === 'number' ? o.owned_mm : null })];
  });
  const pr = q.printer;
  if (typeof pr === 'string' && PRINTERS.some(x => x.id === pr)) p.printer = printer(pr);
  else if (pr && typeof pr === 'object') p.printer = { ...printer('custom'), x: need(pr as Raw, 'x', 'printer', 20), y: need(pr as Raw, 'y', 'printer', 20), z: need(pr as Raw, 'z', 'printer', 10) };
  else missing.push(`printer: one of ${PRINTERS.map(x => x.id).join(', ')} or {"x":…,"y":…,"z":…}`);
  return { project: missing.length ? null : p, missing, assumed };
}
