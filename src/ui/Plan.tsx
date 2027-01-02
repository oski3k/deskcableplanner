import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import { cable as mkCable } from '../data/sample';
import { guessPorts } from '../data/connect';
import { wiredGear } from '../data/guide';
import { CABLES, KIND_COLORS } from '../data/presets';
import { clashParts, facing, magnet, seatOf, turned } from '../engine/arrange';
import { placedNow, placeDevices } from '../engine/devices';
import { buildGrid, cellAt, gridKey, OK } from '../engine/grid';
import { flush, seenFrom } from '../engine/heights';
import { instructions } from '../engine/instructions';
import { draftShapes } from '../engine/paths';
import { norm, quarter, type Pt } from '../engine/shape';
import type { Cable, Cell, ChannelInst, Device, Project, Rect, Solution } from '../engine/types';
import { newId, useSolution, useStale, useStore, type View } from '../state/store';
import { getSystem } from '../systems';
import type { SceneOptions } from '../three/model';
import type { Pick, World } from '../three/world';
import { Chip, deskPath, Drawing, Sides } from './Drawing';
import { Switch } from './fields';
import { useUnits } from './units';
import { Icon } from './icons';
import { chase, out, tween } from './motion';
import { projection } from './projection';
import { tr, nm } from '../i18n/lang';
import { quo } from '../i18n/both';
/** The frame of the drawing: its centre in mm and the number of millimetres per pixel. */
interface Cam { x: number; y: number; k: number }
type Drag = { k: 'pan'; x: number; y: number; c: Cam } | { k: 'move'; t: 'device' | 'cutout' | 'obstacle' | 'avoid'; id: string; dx: number; dy: number; x0: number; y0: number } | { k: 'spin'; d: Device; off: number; rot: number } | { k: 'seat'; dx: number; dy: number } | { k: 'cells'; on: boolean; done: Set<string> } | { k: 'rect'; a: [number, number]; b: [number, number]; act: 'erase' | 'restore' | 'avoid' } | { k: 'run'; run: Run; a: [number, number]; by: number } | { k: 'place'; id: string; rot: number; r: Rect; a: [number, number]; by: [number, number] } | null;
interface Run { cables: string[]; cells: Cell[]; d: number }
/** The straight stretch a channel belongs to, without the outermost cells: bends have to fit there. */
function runOf(s: Solution, c: ChannelInst): Run | null {
  if (c.spec.kind !== 'I') return null;
  const own = new Set(c.cells.map(String)), d = c.dirs[0]; let best: Run | null = null;
  for (const r of s.routes) {
    if (!c.cables.includes(r.id)) continue; const N = r.nodes, k = N.findIndex(n => own.has(String(n))); if (k < 0) continue;
    const same = (a: Cell, b: Cell) => (d === 0 ? a[1] === b[1] : a[0] === b[0]); let a = k, b = k; while (a > 0 && same(N[a - 1], N[k])) a--; while (b + 1 < N.length && same(N[b + 1], N[k])) b++;
    const cut = b - a >= 7 ? 2 : b - a >= 4 ? 1 : 0, cells = N.slice(a + cut, b - cut + 1); if (cells.length < 2) continue;
    if (!best || cells.length < best.cells.length) best = { cables: [], cells, d };
  }
  if (!best) return null;
  best.cables = s.routes.filter(r => { const h = new Set(r.nodes.map(String)); return best!.cells.every(n => h.has(String(n))); }).map(r => r.id);
  return best.cables.length ? best : null;
}
const snap = (v: number) => Math.round(v / 5) * 5;
const NONE = new Set<string>();
/** The whole layout. Always the same object, so that moving between steps does not build an identical model again. */
const WHOLE: SceneOptions = {};
/** The drawing and the model are the same picture: from below, from above and in 3D only the camera changes. Labels and dimensions lie above it. */
export default function Plan({ turn = false, bar = true }: { turn?: boolean; bar?: boolean }) {
  const { len, unit } = useUnits(), box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const stored = useStore(s => s.project), [held0, setHeld0] = useState<Project | null>(null), /* while dragging, the version under the finger, saved in the project with a small delay */ pr = held0 ?? stored, /* a phone is for viewing, so it shows the editing steps like a finished layout */ step = useStore(s => (turn && (s.step === 'desk' || s.step === 'devices') ? 'layout' : s.step)), view = useStore(s => s.view), sel = useStore(s => s.sel), tool = useStore(s => s.tool), mesh = useStore(s => s.mesh), lids = useStore(s => s.lids), stepId = useStore(s => s.stepId), running = useStore(s => s.running), sol = useSolution(), stale = useStale(), { set, edit } = useStore.getState();
  const pack = getSystem(pr.system), three = view === '3d', [flat, setFlat] = useState<View>(view === '3d' ? 'bottom' : view), bottom = flat === 'bottom';
  if (!three && flat !== view) setFlat(view);
  const q = useMemo(() => projection(pr, bottom, turn), [pr.desk.width, pr.desk.depth, bottom, turn]), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, gridKey(pr), pack]);
  const placing = step === 'devices' && !bottom && !three && !turn, seat = useMemo(() => seatOf(pr), [pr.desk]), room = placing ? Math.max(0, 70 - seat.y) : 0, [guides, setGuides] = useState<[Pt, Pt][]>([]);
  const live = !!sol && !stale && step !== 'desk' && !(step === 'cables' && (tool === 'link' || view === 'top')), build = step === 'assembly' && live, /* the Cables step in 3D: a view from above through a transparent desktop */ airy = step === 'cables' && three, [world, setWorld] = useState<World | null>(null), [failed, setFailed] = useState(false), [sz, setSz] = useState<[number, number] | null>(null), [cam, setCam] = useState<Cam | null>(null), [drag, setDrag] = useState<Drag>(null), [from, setFrom] = useState<[string, string] | null>(null), [moving, setMoving] = useState(false);
  const touches = useRef(new Map<number, [number, number]>()), pinch = useRef<{ d: number; c: Cam } | null>(null), gliding = useRef(() => {}), zoomTo = useRef<{ k: number; px: number; py: number } | null>(null), shown = useRef<Cam | null>(null);
  // Assembly steps: only what is already mounted is on the desktop.
  const steps = useMemo(() => (build && sol ? instructions(pr, sol, pack) : []), [build, sol, pr.desk, pr.devices, pr.cables]), n = Math.max(0, steps.findIndex(s => s.id === stepId)), cur = steps[n];
  const focus = useMemo(() => {
    if (!turn || !build || !cur || !sol) return null; const has = new Set(cur.ids), l: Rect[] = [...sol.plates.filter(p => has.has(p.id)).map(p => ({ x: g.ox + p.i * g.p, y: g.oy + p.j * g.p, w: p.spec.nx * g.p, d: p.spec.ny * g.p })), ...[...sol.holders, ...sol.drops].filter(o => has.has(o.id)).map(o => o.rect), ...[...sol.channels, ...sol.spools].filter(o => has.has(o.id)).flatMap(o => o.cells.map(v => ({ x: g.ox + v[0] * g.p, y: g.oy + v[1] * g.p, w: g.p, d: g.p })))].map(r => { const o = q.r(r); return { x: o.x, y: o.y, w: o.width, d: o.height }; });
    if (!l.length) return { x: 0, w: q.W }; const x = Math.min(...l.map(r => r.x)); return { x, w: Math.max(...l.map(r => r.x + r.w)) - x };
  }, [turn, build, cur, sol, q, g]);
  /* ---- frame ---- */
  const [w, h] = sz ?? [1000, 600], ruler = !turn && w > 520, /* narrow screen: every pixel of width counts */ slim = !turn && w <= 520, M = turn ? { l: 14, r: 14, t: 14, b: 14 } : ruler ? { l: 42, r: 64, t: 62, b: 66 } : slim ? { l: 12, r: 12, /* when arranging devices at the back edge the rotation handle has to fit */ t: step === 'devices' ? 56 : 24, b: 26 } : { l: 36, r: 24, t: 44, b: 40 };
  // device labels stand above the wall outlet, so with a deep desktop the frame leaves room for them
  const high = (step === 'layout' || step === 'devices') && !turn && !three ? Math.max(0, ...pr.devices.filter(d => d.zone === 'wall').map(d => d.y + d.d - pr.desk.depth)) : 0;
  /* room for the labels above the outlet; on a narrow screen they stand next to it */ const head = slim ? 24 : 62;
  const fit = useMemo((): Cam => { const wide = q.W / Math.max(60, w - M.l - M.r), k = Math.max(wide, q.H / Math.max(60, h - M.t - M.b), high ? (q.H + high) / Math.max(60, h - head - M.b) : 0, room ? (q.H + room) / Math.max(60, h - M.t) : 0), low = Math.max(M.b, room / k), top = high ? Math.max(M.t, high / k + head) : M.t; return { x: q.W / 2 + (M.r - M.l) / 2 * k, y: q.H / 2 + (low - top) / 2 * k, k }; }, [q, w, h, ruler, slim, step, room, high]);
  // Phone, assembly: the desktop at full height, and horizontally the frame keeps to the parts of the current step.
  const crop = useMemo((): Cam | null => {
    if (!turn || !focus) return null; const f = fit, k0 = Math.min(f.k, Math.max(q.H / Math.max(60, h - 28), focus.w / Math.max(60, w - 24))), half = (w / 2 - 10) * k0, mid = focus.x + focus.w / 2, lo = half, hi = q.W - half;
    return { x: lo > hi ? q.W / 2 : Math.min(hi, Math.max(lo, mid)), y: q.H / 2, k: k0 };
  }, [turn, focus, fit, w, h, q]);
  const c = cam ?? crop ?? fit, k = c.k; shown.current = c; const frame = { x: c.x - w * k / 2, y: c.y - h * k / 2, w: w * k, h: h * k }, /* a grabbed drawing moves as a finished layer and gets its new frame only after release; painting the whole SVG every frame was the most expensive part of panning */ still = drag?.k === 'pan' && drag.c.k === k ? drag.c : c, vb = `${still.x - w * k / 2} ${still.y - h * k / 2} ${frame.w} ${frame.h}`, /* visible margins, so that no emptiness slides in from outside the frame */ slide = still === c ? undefined : { overflow: 'visible', willChange: 'transform', transform: `translate(${(still.x - c.x) / k}px, ${(still.y - c.y) / k}px)` };
  useEffect(() => { const ro = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width > 20 && height > 20) setSz([Math.round(width), Math.round(height)]); }); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  useEffect(() => { gliding.current(); zoomTo.current = null; setCam(null); }, [q, step]);
  useEffect(() => () => gliding.current(), []);
  const halt = () => { gliding.current(); zoomTo.current = null; };
  const glide = (to: Cam | null) => { const a = c, b = to ?? fit; halt(); gliding.current = tween(280, e => { const p = out(e), m = (u: number, v: number) => u + (v - u) * p; setCam({ x: m(a.x, b.x), y: m(a.y, b.y), k: m(a.k, b.k) }); }, () => { if (!to) setCam(null); }); };
  const limit = (v: number) => Math.min(fit.k * 1.6, Math.max(0.12, v));
  const scaled = (f: number, px: number, py: number, o: Cam): Cam => { const n = limit(o.k * f), s = n / o.k; return { x: px - (px - o.x) * s, y: py - (py - o.y) * s, k: n }; };
  const zoom = (f: number) => { if (three && world) world.dolly(f); else glide(scaled(f, c.x, c.y, c)); };
  const mm = (e: { clientX: number; clientY: number }): [number, number] => { const r = box.current!.getBoundingClientRect(); return [frame.x + (e.clientX - r.left) * k, frame.y + (e.clientY - r.top) * k]; }, at = (e: { clientX: number; clientY: number }) => q.u(...mm(e));
  useEffect(() => { const el = svg.current!, f = (e: WheelEvent) => {
    // A notch of the wheel changes only the target. The drawing reaches it frame by frame, and the place under the cursor stays put.
    e.preventDefault(); const r = box.current!.getBoundingClientRect(), going = zoomTo.current, z = zoomTo.current = { k: limit((going?.k ?? c.k) * Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.003)), px: e.clientX - r.left - r.width / 2, py: e.clientY - r.top - r.height / 2 }; if (going) return;
    gliding.current(); gliding.current = chase(p => { const g = zoomTo.current ?? z, o = shown.current!, near = p === 1 || Math.abs(Math.log(g.k / o.k)) < 5e-4, n = scaled(near ? g.k / o.k : (g.k / o.k) ** p, o.x + g.px * o.k, o.y + g.py * o.k, o); shown.current = n; setCam(n); if (near) zoomTo.current = null; return near; });
  }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); });
  /* ---- model ---- */
  useEffect(() => { let on = true, made: World | null = null; import('../three/world').then(m => { if (!on) return; made = new m.World(canvas.current!); setWorld(made); }).catch(() => { if (on) setFailed(true); }); return () => { on = false; made?.dispose(); }; }, []);
  useLayoutEffect(() => { if (world && sz) world.size(sz[0], sz[1], Math.min(2, devicePixelRatio || 1)); }, [world, sz]);
  // Without a layout a device under the desktop stands where the engine would first choose, and the cables run indicatively.
  const /* the Devices step: the last layout does not know the place of a new device */ unseated = step === 'devices' && !live && pr.devices.some(d => !placedNow(d, sol)), rough = (airy || unseated) && !live, where = useMemo(() => (rough ? JSON.stringify([pr.devices.map(d => ({ ...d, name: '', ports: d.ports.map(o => ({ ...o, name: '' })) })), pr.cables.map(c => ({ ...c, name: '', color: '', via: [] })), pr.obstacles.map(o => ({ ...o, name: '' }))]) : ''), [rough, pr.devices, pr.cables, pr.obstacles]), spots = useMemo(() => (rough ? placeDevices(pr, g, pack, 0).placed : null), [rough, where, g, pack]);
  /** Where to take the positions of devices that the app places. */
  const seats = useMemo(() => (unseated && spots ? { devices: [...spots.values()] } : sol), [unseated, spots, sol]);
  const draft = useMemo((): SceneOptions | null => (airy && spots ? { at: { devices: [...spots.values()] }, draft: draftShapes(pr, spots, g), glass: true } : null), [airy, spots, g, pr.cables]);
  const airOpt = useMemo((): SceneOptions | null => (airy && live && sol ? { glass: true, ids: new Set([...sol.devices, ...sol.holders, ...sol.spools, ...sol.drops, ...sol.bundles].map(o => o.id)) } : null), [airy, live, sol]);
  const opt = useMemo((): SceneOptions => { if (draft ?? airOpt) return (draft ?? airOpt)!; if (step === 'desk') return { gear: false, ...(mesh ? { board: okCells(g) } : {}) }; if (!live) return { board: okCells(g), at: seats }; if (!build) return WHOLE; const past = steps.slice(0, n + 1); return { ids: new Set(past.flatMap(s => s.ids)), cables: new Set(past.flatMap(s => s.cables)) }; }, [draft, airOpt, step, mesh, live, build, g, steps, n, seats]);
  const shape = useMemo(() => JSON.stringify([pr.desk, pr.obstacles.map(o => ({ ...o, name: '' })), pr.devices.map(d => ({ ...d, name: '', ports: d.ports.map(o => ({ ...o, name: '' })) })), pr.cables.map(o => [o.id, o.from, o.to, live ? o.color + o.diameter : ''])]), [pr.desk, pr.obstacles, pr.devices, pr.cables, live]), before = useRef<{ sol: Solution | null; n: number; opt: SceneOptions | null }>({ sol: null, n: -1, opt: null }), busy = drag?.k === 'move' || drag?.k === 'spin';
  useLayoutEffect(() => {
    if (!world || busy) return; const b = before.current, fresh = live && b.sol !== sol, next = build && cur && n === b.n + 1; before.current = { sol: live ? sol : b.sol, n: build ? n : -1, opt };
    world.build(pr, live ? sol : null, pack, opt, next ? new Set([...cur.ids, ...cur.cables]) : fresh && !build ? 'all' : null);
  }, [world, shape, opt, live ? sol : null, busy]);
  const lidStep = steps.findIndex(s => s.phase === 'lids'), lidsOn = build ? lidStep >= 0 && n >= lidStep : lids && live;
  useEffect(() => { world?.lids(lidsOn); }, [world, lidsOn, opt]);
  const parts = useMemo(() => (build ? new Set(cur?.ids ?? []) : sel?.t === 'parts' ? new Set(sel.key && !sel.ids.length ? sol?.bom.find(b => b.key === sel.key)?.ids ?? [] : sel.ids) : NONE), [build, cur, sel, sol]);
  const cable = build ? cur?.cables[0] ?? null : (live || airy) && sel?.t === 'cable' && (step === 'layout' || step === 'cables') ? sel.id : null;
  const picked = useMemo((): Pick => (cable ? { cable, strength: three ? 0.36 : 0.44 } : build || step !== 'layout' ? {} : sel?.t === 'parts' ? { ids: parts, key: sel.key ?? null, strength: 0.4 } : {}), [cable, build, step, sel, parts, three]);
  useEffect(() => { world?.select(picked); }, [world, picked, shape, opt, live ? sol : null]);
  // The Cables step: a selected device or cable hides the other cables. While connecting ports all are visible.
  const only = useMemo((): Set<string> | null => {
    if (step !== 'cables' || tool === 'link') return null; if (sel?.t === 'cable') return new Set([sel.id]);
    return sel?.t === 'device' && wiredGear(pr).some(d => d.id === sel.id) ? new Set(pr.cables.filter(o => o.from.device === sel.id || o.to.device === sel.id).map(o => o.id)) : null;
  }, [step, tool, sel, pr.cables, pr.devices]);
  useEffect(() => { world?.only(only); }, [world, only]);
  /* ---- camera ---- */
  const last = useRef({ view: '', size: '' }), near = step === 'cables' && live, above = airy || step === 'devices' && pr.devices.find(d => sel?.t === 'device' && d.id === sel.id)?.zone !== 'under';
  useLayoutEffect(() => {
    if (!world || !sz) return; const key = three ? `3d${above ? `${airy ? '=' : '^'}${pr.desk.width}x${pr.desk.depth}` : near ? `:${cable ?? ''}` : ''}` : view, first = last.current.view === '', change = last.current.view !== key, grown = last.current.size !== String(sz); last.current = { view: key, size: String(sz) };
    if (three) { if (!change && !grown) return; setMoving(true); const s = pr.devices.find(d => d.strip && d.zone === 'under') ?? pr.devices.find(d => d.zone === 'under'); world.freeView(near ? world.boxOf(cable ? { cable } : { device: s?.id ?? null }) : null, () => setMoving(false), above, airy); return; }
    if (change && !first) { setMoving(true); world.flatView(q, frame, true, () => setMoving(false)); } else world.flatView(q, frame, moving, () => setMoving(false));
  }, [world, sz, c.x, c.y, k, view, q, near, above, cable, shape]);
  const paint = (x: number, y: number, dr: Extract<Drag, { k: 'cells' }>) => { const o = cellAt(g, x, y); if (!o) return; const v = `${o[0]},${o[1]}`; if (dr.done.has(v)) return; dr.done.add(v); edit(p => ({ ...p, removed: dr.on ? p.removed.filter(r => r !== v) : p.removed.includes(v) ? p.removed : [...p.removed, v] }), 'paint'); };
  const list = (p: Project, t0: 'device' | 'cutout' | 'obstacle' | 'avoid', id: string, f: <T extends { x: number; y: number }>(o: T) => T): Project => t0 === 'device' ? { ...p, devices: p.devices.map(o => (o.id === id ? f(o) : o)) } : t0 === 'cutout' ? { ...p, desk: { ...p.desk, cutouts: p.desk.cutouts.map(o => (o.id === id ? f(o) : o)) } } : t0 === 'obstacle' ? { ...p, obstacles: p.obstacles.map(o => (o.id === id ? f(o) : o)) } : { ...p, avoid: p.avoid.map(o => (o.id === id ? f(o) : o)) };
  const canMove = (o: string) => ((o === 'cutout' || o === 'obstacle') && step === 'desk') || (o === 'device' && step === 'devices') || (o === 'avoid' && step === 'cables');
  /** A change during dragging. The drawing sees it at once, and the project, the side panel and the collision check at most eight times a second. */
  const soon = useRef<{ p: Project; tag: string; id: number } | null>(null);
  const settle = () => { const s = soon.current; if (!s) return; soon.current = null; clearTimeout(s.id); edit(() => s.p, s.tag); setHeld0(null); };
  const stir = (f: (p: Project) => Project, tag: string) => { const s = soon.current, base = s?.p ?? useStore.getState().project, p = f(base); if (p === base) return; if (s && s.tag !== tag) settle(); soon.current = { p, tag, id: soon.current?.id ?? window.setTimeout(settle, 120) }; setHeld0(p); };
  useEffect(() => settle, []);
  /** A device where it stands now, already as placed by hand. */
  const held = (id: string): Device | null => { const d = pr.devices.find(o => o.id === id), a = d && placedNow(d, seats); return d && a ? { ...d, pinned: true, x: a.rect.x, y: a.rect.y, rot: a.rot } : null; };
  const angleAt = (d: Device, x: number, y: number) => { const a = placedNow(d, null)!.rect; return Math.atan2(y - a.y - a.d / 2, x - a.x - a.w / 2) * 180 / Math.PI - 90; };
  /** An angle snapped to the direction of the person and to multiples of 15°. With Shift every 1°. */
  const angle = (d: Device, raw: number, free: boolean) => { const r = Math.round(norm(raw)) % 360, near = (a: number, b: number) => Math.abs(norm(a - b + 180) - 180); if (d.zone === 'under' && d.mount === 'holder') return quarter(raw); if (free) return r; const me = facing(pr, d), m = norm(Math.round(r / 15) * 15); return d.zone === 'top' && near(r, me) <= 3 ? me : near(r, m) <= 4 ? m : r; };
  const put = (id: string, v: Partial<Device>, tag: string, via = edit) => via(p => ({ ...p, devices: p.devices.map(o => (o.id === id ? { ...o, ...v } : o)) }), tag);
  const chosen = step === 'devices' && sel?.t === 'device' ? pr.devices.find(d => d.id === sel.id) : undefined;
  useEffect(() => {
    if (!chosen || chosen.fixed || three || turn) return; const f = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest('input,select,textarea,dialog,[contenteditable]'))) return; const d = held(chosen.id); if (!d) return;
      const s = e.shiftKey ? 1 : 5, m = bottom ? -1 : 1, by: Record<string, [number, number]> = { ArrowLeft: [-s * m, 0], ArrowRight: [s * m, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }, v = by[e.key];
      if (v) { e.preventDefault(); put(d.id, { pinned: true, rot: d.rot, x: d.x + v[0], ...(d.zone === 'wall' ? {} : { y: d.y + v[1] }) }, `key${d.id}`); }
      else if ((e.key === '[' || e.key === ']') && (d.zone !== 'wall' || (!flush(d) && d.template === 'monitor'))) { e.preventDefault(); const q0 = d.zone === 'under' && d.mount === 'holder' ? 90 : 15; put(d.id, { pinned: true, ...turned(d, d.rot + (e.key === '[' ? q0 : -q0)) }, `turn${d.id}`); }
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  });
  const connect = (dev: string, port: string) => {
    if (!from) { setFrom([dev, port]); return; }
    if (from[0] === dev) { setFrom(from[1] === port ? null : [dev, port]); return; }
    const a = pr.devices.find(d => d.id === from[0])!, b = pr.devices.find(d => d.id === dev)!, pa = a.ports.find(x => x.id === from[1])!, pb = b.ports.find(x => x.id === port)!;
    const swap = pa.dir === 'in' && pb.dir === 'out', [A, ap, B, bp] = swap ? [b, pb, a, pa] : [a, pa, b, pb];
    const tp = guessPorts(A, ap, B, bp), kind = CABLES.find(x => x.id === tp)!.kind;
    const id = newId('k', pr.cables), n = pr.cables.filter(c => c.kind === kind).length, cc: Cable = mkCable(tp, id, `${A.name} → ${B.name}`, `${A.id}.${ap.id}`, `${B.id}.${bp.id}`, { color: KIND_COLORS[kind][n % KIND_COLORS[kind].length] });
    edit(p => ({ ...p, cables: [...p.cables, { ...cc, from: { ...cc.from, kept: true } }] })); set({ sel: { t: 'cable', id } }); setFrom(null);
  };
  useEffect(() => { if (step !== 'cables' || three) setFrom(null); }, [step, three]);
  const down = (e: PE) => {
    if (e.button > 1) return; halt(); const s = svg.current!; try { s.setPointerCapture(e.pointerId); } catch { /* the pointer is already released */ }
    touches.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.current.size === 2) { const [a, b] = [...touches.current.values()]; pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c }; setDrag(null); return; }
    const [x, y] = at(e), o = (e.target as Element).closest('[data-h]')?.getAttribute('data-h')?.split(':') ?? [''], pan = (): Drag => ({ k: 'pan', x: e.clientX, y: e.clientY, c });
    if (step === 'desk' && mesh && tool !== 'select') { if (tool === 'erase' || tool === 'restore') { const d = { k: 'cells' as const, on: tool === 'restore', done: new Set<string>() }; setDrag(d); paint(x, y, d); } else setDrag({ k: 'rect', a: [x, y], b: [x, y], act: tool === 'erase-rect' ? 'erase' : 'restore' }); return; }
    if (step === 'cables' && tool === 'avoid') { setDrag({ k: 'rect', a: [x, y], b: [x, y], act: 'avoid' }); return; }
    if (step === 'cables' && tool === 'via' && sel?.t === 'cable') { const v = cellAt(g, x, y); if (v) edit(p => ({ ...p, cables: p.cables.map(b => (b.id !== sel.id ? b : { ...b, via: b.via.some(u => u[0] === v[0] && u[1] === v[1]) ? b.via.filter(u => u[0] !== v[0] || u[1] !== v[1]) : [...b.via, v] })) })); return; }
    if (o[0] === 'port') { connect(o[1], o[2]); return; }
    if (o[0] === 'spin') { const d = held(o[1]); if (d) setDrag({ k: 'spin', d, off: d.rot - angleAt(d, x, y), rot: d.rot }); return; }
    if (o[0] === 'seat') { setDrag({ k: 'seat', dx: x - seat.x, dy: y - seat.y }); return; }
    if (build) { setDrag(pan()); return; }
    if (o[0] === 'device' || o[0] === 'cutout' || o[0] === 'obstacle' || o[0] === 'avoid') {
      if (step === 'layout' && o[0] !== 'device') { set({ sel: null }); setDrag(pan()); return; }
      set({ sel: { t: o[0], id: o[1] } });
      if (o[0] === 'device' && pr.devices.find(d => d.id === o[1])?.fixed) return;
      const own = step === 'layout' && live && !turn && o[0] === 'device' ? pr.devices.find(d => d.id === o[1] && d.zone === 'under') : undefined, was = own && placedNow(own, sol);
      if (was) { setDrag({ k: 'place', id: was.id, rot: was.rot, r: was.rect, a: [x, y], by: [0, 0] }); return; }
      if (canMove(o[0])) { const r: Rect | undefined = o[0] === 'device' ? placedNow(pr.devices.find(d => d.id === o[1])!, seats)?.rect : o[0] === 'cutout' ? pr.desk.cutouts.find(b => b.id === o[1]) : o[0] === 'obstacle' ? pr.obstacles.find(b => b.id === o[1]) : pr.avoid.find(b => b.id === o[1]); if (r) setDrag({ k: 'move', t: o[0], id: o[1], dx: x - r.x, dy: y - r.y, x0: r.x, y0: r.y }); }
      return;
    }
    if ((o[0] === 'cable' || o[0] === 'part') && step !== 'devices') {
      const plate = o[0] === 'part' && !!sol?.plates.some(b => b.id === o[1]); set({ sel: o[0] === 'cable' ? { t: 'cable', id: o[1] } : plate && sel ? null : { t: 'parts', ids: [o[1]] } });
      const under = cellAt(g, x, y), ch = step === 'layout' && live ? sol?.channels.find(b => (o[0] === 'part' ? b.id === o[1] : under && b.cells.some(v => v[0] === under[0] && v[1] === under[1]))) : undefined, run = ch && sol && runOf(sol, ch); setDrag(run && !turn ? { k: 'run', run, a: [x, y], by: 0 } : pan()); return;
    }
    set({ sel: null }); setDrag(pan());
  };
  const move = (e: PE) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.current && touches.current.size === 2) { const [a, b] = [...touches.current.values()], p = pinch.current, r = box.current!.getBoundingClientRect(), mx = (a[0] + b[0]) / 2 - r.left - r.width / 2, my = (a[1] + b[1]) / 2 - r.top - r.height / 2; setCam(scaled(p.d / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), p.c.x + mx * p.c.k, p.c.y + my * p.c.k, p.c)); return; }
    if (!drag) return; const [x, y] = at(e);
    if (drag.k === 'pan') { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3) setCam({ ...drag.c, x: drag.c.x - (e.clientX - drag.x) * k, y: drag.c.y - (e.clientY - drag.y) * k }); }
    else if (drag.k === 'cells') paint(x, y, drag);
    else if (drag.k === 'rect') setDrag({ ...drag, b: [x, y] });
    else if (drag.k === 'seat') { const s = { x: snap(x - drag.dx), y: snap(y - drag.dy) }; stir(p => ({ ...p, desk: { ...p.desk, seat: s } }), 'seat'); }
    else if (drag.k === 'spin') { const rot = angle(drag.d, angleAt(drag.d, x, y) + drag.off, e.shiftKey); if (rot === drag.rot) return; world?.nudge(drag.d.id, 0, 0, rot - drag.d.rot); put(drag.d.id, { pinned: true, ...turned(drag.d, rot) }, `spin${drag.d.id}`, stir); setDrag({ ...drag, rot }); }
    else if (drag.k === 'run') { const u = sol?.width ?? 1, m = drag.run.d === 0 ? y - drag.a[1] : x - drag.a[0]; setDrag({ ...drag, by: Math.round(m / (g.p * u)) * u }); }
    else if (drag.k === 'place') { const by: [number, number] = [snap(x - drag.a[0]), snap(y - drag.a[1])]; if (by[0] !== drag.by[0] || by[1] !== drag.by[1]) { world?.nudge(drag.id, ...by); setDrag({ ...drag, by }); } }
    else {
      const rx = x - drag.dx, ry = y - drag.dy, own = drag.t === 'device' ? held(drag.id) : null, rot = own?.rot, pull = own && own.zone !== 'under' && !e.altKey && !e.shiftKey ? magnet(pr, own, rx, ry, 9 * k) : null, near = (v: number, r: number) => Math.abs(v - r) < 0.006;
      const nx = pull && !near(pull.x, rx) ? pull.x : snap(rx), ny = own?.zone === 'wall' ? drag.y0 : pull && !near(pull.y, ry) ? pull.y : snap(ry); setGuides(pull?.guides ?? []);
      world?.nudge(drag.id, nx - drag.x0, ny - drag.y0); stir(p => list(p, drag.t, drag.id, o => (o.x === nx && o.y === ny ? o : { ...o, x: nx, y: ny, ...(drag.t === 'device' ? { pinned: true, ...(rot !== undefined ? { rot } : {}) } : {}) })), `move${drag.id}`); }
  };
  const up = (e: PE) => {
    touches.current.delete(e.pointerId); if (touches.current.size < 2) pinch.current = null;
    if (drag?.k === 'rect') {
      const r = { x: Math.min(drag.a[0], drag.b[0]), y: Math.min(drag.a[1], drag.b[1]), w: Math.abs(drag.a[0] - drag.b[0]), d: Math.abs(drag.a[1] - drag.b[1]) };
      if (drag.act === 'avoid') { if (r.w > 10 && r.d > 10) { const id = newId('z', pr.avoid); edit(p => ({ ...p, avoid: [...p.avoid, { id, name: `Area ${p.avoid.length + 1}`, cables: [], x: snap(r.x), y: snap(r.y), w: snap(r.w), d: snap(r.d) }] })); set({ sel: { t: 'avoid', id }, tool: 'select' }); } }
      else { const hit: string[] = []; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const X = g.ox + (i + 0.5) * g.p, Y = g.oy + (j + 0.5) * g.p; if (X > r.x && X < r.x + r.w && Y > r.y && Y < r.y + r.d) hit.push(`${i},${j}`); } const H = new Set(hit); edit(p => ({ ...p, removed: drag.act === 'erase' ? [...new Set([...p.removed, ...hit])] : p.removed.filter(v => !H.has(v)) })); }
    }
    if (drag?.k === 'run' && drag.by) { const { run, by } = drag; useStore.getState().addLock({ kind: 'run', cables: run.cables, cells: shift(run, by), w: sol?.width ?? 1 }); useStore.getState().solve(); }
    if (drag?.k === 'place' && (drag.by[0] || drag.by[1])) useStore.getState().place(drag.id, { pinned: true, x: Math.round(drag.r.x + drag.by[0]), y: Math.round(drag.r.y + drag.by[1]), rot: drag.rot });
    settle(); setDrag(null); setGuides([]);
  };
  const shift = (r: Run, by: number): Cell[] => r.cells.map(([i, j]) => (r.d === 0 ? [i, j + by] : [i + by, j]));
  // In 3D a click selects a cable or part, and dragging rotates the model. The rings and the nodes between them both carry the plate number; as in the drawing, a plate clicked while something is selected only clears the selection.
  const press = useRef<[number, number]>([0, 0]), tap = (e: PE) => { if (!three || build || !world || Math.hypot(e.clientX - press.current[0], e.clientY - press.current[1]) > 4) return; const r = canvas.current!.getBoundingClientRect(), hit = (dx: number, dy: number) => world.pick((e.clientX + dx - r.left) / r.width, (e.clientY + dy - r.top) / r.height), /* a cable is thin, so a click right next to it counts too */ u = (airy ? [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [8, 0], [-8, 0], [0, 8], [0, -8]].map(([a, b]) => hit(a, b)).find(o => o?.cable) : null) ?? hit(0, 0); const dev = u?.device ?? (step === 'devices' && u?.kind === 'plug' ? u.at : null); if (step === 'devices' || (airy && dev)) { set({ sel: dev ? { t: 'device', id: String(dev) } : null }); return; } set({ sel: u?.cable ? { t: 'cable', id: String(u.cable) } : u?.id && step === 'layout' && !((u.kind === 'plates' || u.kind === 'nodes') && sel) ? { t: 'parts', ids: [String(u.id)] } : null }); };
  const cellBox = ([i, j]: Cell, s = 1) => q.r({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p * s, d: g.p * s }), ghost = drag?.k === 'run' && drag.by ? shift(drag.run, drag.by).map(v => cellBox(v, sol?.width ?? 1)) : [];
  const lifted = drag?.k === 'place' && (drag.by[0] || drag.by[1]) ? { ...drag.r, x: drag.r.x + drag.by[0], y: drag.r.y + drag.by[1] } : null;
  const band = drag?.k === 'rect' ? q.r({ x: Math.min(drag.a[0], drag.b[0]), y: Math.min(drag.a[1], drag.b[1]), w: Math.abs(drag.a[0] - drag.b[0]), d: Math.abs(drag.a[1] - drag.b[1]) }) : null;
  const fp = from && (() => { const d = pr.devices.find(o => o.id === from[0]); return d ? `${nm(d.name)}: ${nm(d.ports.find(o => o.id === from[1])?.name ?? '')}` : ''; })();
  const other = sel && (sel.t === 'cutout' || sel.t === 'obstacle' || sel.t === 'avoid') ? sel.id : null, wiring = step === 'cables' && (!live || tool !== 'select');
  const hint = three ? null : step === 'cables' && tool === 'via' ? tr('Click the cells this cable must pass through.', 'Kliknij pola, przez które ma przejść ten kabel.') : step === 'cables' && tool === 'avoid' ? tr('Draw a rectangle for cables to avoid.', 'Narysuj prostokąt, który kable mają omijać.') : fp ? tr(`From ${quo(fp)}. Now pick the second port.`, `Od ${quo(fp)}. Teraz wskaż drugi port.`) : tool === 'link' ? tr('Pick a port dot, then another, to join them with a cable.', 'Wskaż kropkę portu, a potem drugą, żeby połączyć je kablem.') : drag?.k === 'spin' ? tr('Shift: turn by 1°.', 'Shift: obrót co 1°.') : drag?.k === 'run' ? (drag.by ? tr(`Moved by ${len(Math.abs(drag.by) * g.p)}. Release to re-route the rest.`, `Przesunięto o ${len(Math.abs(drag.by) * g.p)}. Puść, żeby wyznaczyć resztę tras.`) : tr('Drag this section to move and lock it.', 'Przeciągnij ten odcinek, żeby go przesunąć i zablokować.')) : lifted ? tr(`${len(lifted.x)} from the left, ${len(lifted.y)} from the front. Release to route the cables again.`, `${len(lifted.x)} od lewej, ${len(lifted.y)} od przodu. Puść, żeby wyznaczyć trasy ponownie.`) : step === 'desk' && mesh && tool !== 'select' ? (tool.startsWith('erase') ? tr('Drag over the cells you want to remove.', 'Przeciągnij po polach, które chcesz usunąć.') : tr('Drag over the cells you want to restore.', 'Przeciągnij po polach, które chcesz przywrócić.')) : null;
  const bad = useMemo(() => (step === 'devices' ? [...clashParts({ ...pr, devices: pr.devices.filter(d => d.zone === 'top') }).values()].flat() : undefined), [step, pr.devices, pr.desk, pr.obstacles]);
  const top = useMemo(() => <>{guides.map((l, i) => { const [a, b] = l.map(v => q.p(...v)); return <path key={i} className="guide" d={`M${a.join(' ')}L${b.join(' ')}`} />; })}{ghost.map((r, i) => <rect key={i} className="shift" {...r} />)}{lifted && <rect className="shift" {...q.r(lifted)} />}{band && <rect className={`band ${drag?.k === 'rect' ? drag.act : ''}`} {...band} />}</>, [guides, q, g, sol, drag?.k === 'pan' ? null : drag]);
  const views: [View, string][] = [['bottom', tr('From below', 'Od spodu')], ['top', tr('From above', 'Z góry')], ['3d', '3D']], photo = !failed;
  return <div className="viewer">
    <div ref={box} className={`stage${three ? ' free' : ''}${moving ? ' moving' : ''}${world ? ' ready' : ''}${turn ? ' turned' : ''}${failed ? ' plain' : ''}`}>
      <svg className="under" style={slide} viewBox={vb} aria-hidden="true"><path d={deskPath(pr, q)} transform={`translate(${q.W * 0.01} ${q.H * 0.01}) scale(.98)`} /></svg>
      <canvas ref={canvas} onPointerDownCapture={e => { press.current = [e.clientX, e.clientY]; }} onPointerUp={tap} role="img" aria-label={tr('3D model of the desk', 'Model 3D biurka')} aria-hidden={!three} />
      <svg ref={svg} className={`over tool-${tool} step-${step}${drag ? ' dragging' : ''}`} style={slide} viewBox={vb} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label={bottom ? tr('Desk drawing from below', 'Rysunek biurka od spodu') : tr('Desk drawing from above', 'Rysunek biurka z góry')}>
        <Drawing pr={pr} pack={pack} sol={live || (step === 'devices' && !unseated) ? sol : null} loose={!live} at={step === 'cables' ? sol : unseated ? seats : null} q={q} k={k} photo={photo} ids={parts} cable={wiring ? (sel?.t === 'cable' ? sel.id : null) : cable} rings={build ? cur?.phase === 'bases' || cur?.phase === 'devices' : undefined} device={(step === 'devices' || (step === 'layout' && live)) && sel?.t === 'device' && !lifted ? sel.id : null} other={step === 'desk' || step === 'cables' ? other : null} from={from?.join(':')} desk={step === 'desk' && !mesh} mesh={step === 'desk' && mesh} ports={step === 'cables' && !turn ? true : undefined} rats={wiring} names={((step === 'layout' && live && !parts.size) || step === 'devices') && sel?.t !== 'device'} marks={build || parts.size > 0} spin={!!chosen && !chosen.fixed && chosen.zone !== 'wall'} angle={drag?.k === 'spin' ? `${drag.rot}°${drag.d.zone === 'top' && drag.rot === facing(pr, drag.d) ? tr(' facing you', ' przodem do Ciebie') : ''}` : null} bad={bad} seat={placing ? seat : null} ghosts={bottom ? step === 'devices' || wiring : step === 'cables' && !three} focus={step === 'cables' && sel?.t === 'device' ? sel.id : null} only={only} ruler={ruler} inch={unit === 'in'} len={len}>
          {placing && <DeviceNames pr={pr} q={q} k={k} skip={sel?.t === 'device' ? sel.id : null} />}{top}
        </Drawing>
      </svg>
      {!three && !ruler && (build || step === 'layout') && <Sides turn={turn} bottom={bottom} />}
      {hint && <p className="hint" role="status">{hint}</p>}
    </div>
    {bar && <div className="viewbar"><div role="group" aria-label={tr('View', 'Widok')}>{views.map(([v, l]) => <button key={v} aria-pressed={view === v} disabled={v === '3d' && failed} onClick={() => set({ view: v })}>{l}</button>)}</div>{live && !build && !airy && step !== 'devices' && <Switch label={tr('Lids', 'Pokrywy')} value={lids} set={v => set({ lids: v })} />}
      <div className="zoom"><button aria-label={tr('Zoom out', 'Oddal')} onClick={() => zoom(1.4)}><Icon n="minus" /></button><button aria-label={tr('Zoom in', 'Przybliż')} onClick={() => zoom(0.7)}><Icon n="plus" /></button><button aria-label={tr('Fit', 'Dopasuj')} onClick={() => { if (three && world) world.freeView(near ? world.boxOf(cable ? { cable } : { device: pr.devices.find(d => d.zone === 'under')?.id ?? null }) : null, undefined, above, airy); else glide(null); }}><Icon n="fit" /></button></div></div>}
    {running && <i className="busyline" />}
  </div>;
}
/** The Devices step, view from above: labels of what stands on the desktop (the drawing labels the rest). They do not catch clicks, and if they would overlap, they look for a free place nearby. */
function DeviceNames({ pr, q, k, skip }: { pr: Project; q: ReturnType<typeof projection>; k: number; skip: string | null }) {
  // the outlet labels are already taken: the drawing puts them next to the outlets, on the right
  const own = useRef<SVGGElement>(null);
  // dimensions and the rotation handle have priority: a label that would overlap them disappears (the list has the name). We measure what the drawing really put down
  useLayoutEffect(() => {
    const g = own.current!, keep = [...g.ownerSVGElement!.querySelectorAll('.dim .chip rect, .turn .chip rect, .spin .knob')].map(e => e.getBoundingClientRect());
    for (const c of g.querySelectorAll<SVGGElement>(':scope > .chip')) { c.style.display = ''; const b = c.getBoundingClientRect(); if (keep.some(o => o.left < b.right && b.left < o.right && o.top < b.bottom && b.top < o.bottom)) c.style.display = 'none'; }
  });
  const size = 12, done: { x: number; y: number; w: number }[] = pr.devices.filter(d => seenFrom(pr, d) === 'wall').map(d => { const r = q.r(placedNow(d, null)!.rect), w = nm(d.name).length * 13 * 0.56 * k; return { x: r.x + r.width + 8 * k + w / 2, y: r.y + r.height / 2, w }; });
  return <g ref={own} style={{ pointerEvents: 'none' }}>{pr.devices.filter(d => seenFrom(pr, d) === 'top' && d.id !== skip && /* small drawing: a label only where it fits on the device, the list names the rest */ (q.W / k > 520 || nm(d.name).length * size * 0.56 + size <= q.r(placedNow(d, null)!.rect).width / k)).map(d => {
    const a = placedNow(d, null); if (!a) return null; const [x, y0] = q.p(a.rect.x + a.rect.w / 2, a.rect.y + a.rect.d / 2), w = nm(d.name).length * size * 0.56 * k + size * k; let y = y0;
    // the nearest free place: once higher, once lower, so that a label does not drift away from its device
    for (let n = 1; done.some(o => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < size * 1.8 * k); n++) y = y0 + (n % 2 ? -(n + 1) / 2 : n / 2) * size * 1.8 * k;
    done.push({ x, y, w }); return <Chip key={d.id} x={x} y={y} s={nm(d.name)} k={k} size={size} mono={false} />;
  })}</g>;
}
const okCells = (g: ReturnType<typeof buildGrid>): Cell[] => { const l: Cell[] = []; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (g.s[j * g.nx + i] === OK) l.push([i, j]); return l; };
