import { emptyProject } from '../data/sample';
import { onWall } from '../data/connect';
import { inEnglish } from '../data/names';
import { ARM, DEVICES } from '../data/presets';
import { SYSTEMS } from '../systems';
import { norm } from '../engine/shape';
import type { Area, Cable, Device, Project } from '../engine/types';

const AREAS: readonly Area[] = ['left-front', 'left-center', 'left-back', 'center-front', 'center-center', 'center-back', 'right-front', 'right-center', 'right-back'];

const num = (v: unknown, d: number, lo = -1e5, hi = 1e5) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const str = (v: unknown, d: string) => (typeof v === 'string' ? v.slice(0, 200) : d);
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(q => q && typeof q === 'object').slice(0, 500) : []);
const one = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
const cells = (v: unknown) => (Array.isArray(v) ? v.filter(q => Array.isArray(q) && q.length === 2 && q.every(Number.isInteger)).map(q => [q[0], q[1]] as const) : []);

/** Czyta projekt z pliku lub linku. Braki uzupełnia wartościami domyślnymi, śmieci odrzuca. */
export function readProject(raw: unknown): Project {
  const q = obj(raw), b = emptyProject(), d = obj(q.desk), r = obj(q.rules), p = obj(q.printer), n = obj(d.notch);
  if (!q.desk || !Array.isArray(q.devices)) throw new Error('format');
  const ids = new Set<string>(), uid = (v: unknown, pre: string) => { let id = str(v, '') || pre; while (ids.has(id)) id += '_'; ids.add(id); return id; };
  const zone = ['under', 'top', 'floor', 'wall'] as const, kind = ['power', 'data', 'video', 'audio'] as const;
  const devices = arr(q.devices).map((v, i): Device => {
    const tp = DEVICES.find(t => t.id === v.template)?.make(), D = { ...DEVICES[DEVICES.length - 1].make(), ...tp };
    return { id: uid(v.id, `d${i}`), name: str(v.name, `#${i + 1}`), template: str(v.template, 'custom'), zone: one(v.zone, zone, D.zone), x: num(v.x, 0), y: num(v.y, 0), z: num(v.z, D.z), rot: norm(num(v.rot, 0)),
      w: num(v.w, D.w, 5, 3000), d: num(v.d, D.d, 5, 3000), h: num(v.h, D.h, 2, 3000), weight: num(v.weight, D.weight, 0), pinned: typeof v.pinned === 'boolean' ? v.pinned : D.pinned, area: AREAS.find(a => a === v.area) ?? null, anyRot: v.anyRot !== false, mount: one(v.mount, ['holder', 'own'], D.mount),
      airGap: num(v.airGap, D.airGap, 0, 300), watts: num(v.watts, D.watts, 0), strip: typeof v.strip === 'boolean' ? v.strip : D.strip, stripMax: num(v.stripMax, D.stripMax, 0), lift: num(v.lift, 0, 0, 2000), fixed: v.fixed === true, round: v.round === true, curve: num(v.curve, 0, 0, 10000), arm: v.arm && typeof v.arm === 'object' ? { x: num(obj(v.arm).x, 0, -1000, 5000), w: num(obj(v.arm).w, ARM.w, 10, 400), d: num(obj(v.arm).d, ARM.d, 10, 400) } : null,
      ports: Array.isArray(v.ports) ? arr(v.ports).map((o, k) => ({ id: str(o.id, `p${k}`), name: str(o.name, `Port ${k + 1}`), kind: one(o.kind, kind, 'data'), dir: one(o.dir, ['in', 'out', 'both'], 'both'), side: one(o.side, ['left', 'right', 'front', 'back', 'bottom'], 'back'), offset: num(o.offset, 10, 0, 3000) })) : D.ports };
  });
  const plug = (v: unknown) => { const o = obj(v); return { w: num(o.w, 12, 2, 100), h: num(o.h, 10, 2, 100), l: num(o.l, 30, 5, 150) }; }, end = (v: unknown) => { const o = obj(v); return { device: str(o.device, ''), port: str(o.port, ''), ...(o.kept === true ? { kept: true as const } : {}) }; };
  const cables = arr(q.cables).map((v, i): Cable => ({ id: uid(v.id, `c${i}`), name: str(v.name, `#${i + 1}`), kind: one(v.kind, kind, 'data'), from: end(v.from), to: end(v.to), diameter: num(v.diameter, 5, 1, 60), minBend: num(v.minBend, 20, 0, 500), ...(v.bendKnown === true ? { bendKnown: true } : {}), plugA: plug(v.plugA), plugB: plug(v.plugB), owned: typeof v.owned === 'number' ? num(v.owned, 0, 0) : null, way: one(v.way, ['auto', 'free'], 'auto'), color: /^#[0-9a-f]{6}$/i.test(str(v.color, '')) ? str(v.color, '') : '#1f7fc4', via: cells(v.via), ...(typeof v.solo === 'boolean' ? { solo: v.solo } : {}) }));
  const names = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((c): c is string => typeof c === 'string'))] : []), tied = new Map(arr(q.bundles).map(v => [str(v.device, ''), names(v.cables)]));
  const rect = (v: Record<string, unknown>) => ({ x: num(v.x, 0), y: num(v.y, 0), w: num(v.w, 50, 1, 6000), d: num(v.d, 50, 1, 6000) });
  const prog: Project['progress'] = {}; for (const [k, v] of Object.entries(obj(q.progress)).slice(0, 2000)) { const o = obj(v); prog[k] = { printed: num(o.printed, 0, 0, 1e4), mounted: num(o.mounted, 0, 0, 1e4) }; }
  // starsze zapisy mogły zostawić gniazdko pod blatem po zmianie jego głębokości
  const project = onWall({
    version: 2, name: str(q.name, b.name), system: SYSTEMS[str(q.system, b.system)] ? str(q.system, b.system) : b.system,
    desk: { width: num(d.width, 1400, 100, 4000), depth: num(d.depth, 700, 100, 3000), thickness: num(d.thickness, 25, 5, 100), shape: one(d.shape, ['rect', 'L'], 'rect'), notch: { side: one(n.side, ['left', 'right'], 'left'), w: num(n.w, 700, 0, 3900), d: num(n.d, 300, 0, 2900) },
      cutouts: arr(d.cutouts).map((v, i) => ({ ...rect(v), id: uid(v.id, `g${i}`), name: str(v.name, `G${i + 1}`), kind: one(v.kind, ['grommet', 'cutout'], 'grommet'), round: v.round === true })),
      wallGap: num(d.wallGap, 50, 0, 1000), sitStand: d.sitStand === true, heightMin: num(d.heightMin, 740, 300, 1500), heightMax: num(d.heightMax, 740, 300, 1500), alignX: one(d.alignX, ['left', 'center', 'right'], 'center'), alignY: one(d.alignY, ['front', 'center', 'back'], 'center'), seat: d.seat && typeof d.seat === 'object' ? { x: num(obj(d.seat).x, 700, -3000, 7000), y: num(obj(d.seat).y, -250, -3000, 6000) } : null },
    removed: Array.isArray(q.removed) ? q.removed.filter((v): v is string => typeof v === 'string' && /^\d+,\d+$/.test(v)).slice(0, 20000) : [],
    obstacles: arr(q.obstacles).map((v, i) => ({ ...rect(v), id: uid(v.id, `o${i}`), name: str(v.name, `#${i + 1}`), kind: one(v.kind, ['leg', 'beam', 'drawer', 'mechanism', 'other'], 'other'), margin: num(v.margin, 10, 0, 300), h: num(v.h, 50, 1, 2000) })),
    devices, cables, bundles: [...tied].filter(([d, l]) => d && l.length > 1).map(([device, l]) => ({ device, cables: l })), avoid: arr(q.avoid).map((v, i) => ({ ...rect(v), id: uid(v.id, `z${i}`), name: str(v.name, `#${i + 1}`), cables: Array.isArray(v.cables) ? v.cables.filter((c): c is string => typeof c === 'string') : [] })),
    rules: { mode: one(r.mode, ['smart', 'auto', 'together', 'separate'], b.rules.mode), maxFill: num(r.maxFill, 0.6, 0.1, 1), spare: num(r.spare, 0.2, 0, 0.8), separatePower: r.separatePower !== false, pairs: arr(r.pairs).map(v => ({ a: str(v.a, ''), b: str(v.b, ''), rule: one(v.rule, ['together', 'apart'], 'apart') })), preference: one(r.preference, ['tidy', 'shortest', 'bends', 'filament', 'easy'], 'tidy'), slack: num(r.slack, 100, 0, 2000), maxHeight: num(r.maxHeight, 30, 12, 72), minimalGrid: r.minimalGrid === true, hide: r.hide !== false },
    printer: { id: str(p.id, 'custom'), name: str(p.name, 'Custom'), x: num(p.x, 220, 20, 2000), y: num(p.y, 220, 20, 2000), z: num(p.z, 220, 10, 2000), margin: num(p.margin, 2, 0, 50), diagonal: p.diagonal === true },
    locks: arr(q.locks).map((v, i) => ({ id: uid(v.id, `l${i}`), kind: one(v.kind, ['cable', 'run'], 'run'), cables: Array.isArray(v.cables) ? v.cables.filter((c): c is string => typeof c === 'string') : [], cells: cells(v.cells), w: num(v.w, 1, 1, 4) })).filter(l => l.cells.length && l.cables.length),
    progress: prog,
  });
  return q.version === 2 ? project : inEnglish(project);
}

const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u: Uint8Array, t: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([u as BlobPart]).stream().pipeThrough(t)).arrayBuffer());
/** Cały projekt mieści się w części linku po #, która nie trafia na serwer. */
export const encodeProject = async (p: Project) => b64(await pipe(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream('deflate-raw')));
export const decodeProject = async (s: string) => readProject(JSON.parse(new TextDecoder().decode(await pipe(unb64(s), new DecompressionStream('deflate-raw')))));
