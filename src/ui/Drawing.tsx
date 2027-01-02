import { memo, useMemo, type CSSProperties, type ReactNode } from 'react';
import { placedNow, portWorld } from '../engine/devices';
import { buildGrid, gridKey, notchRect, OBSTACLE, OK, REMOVED, type Grid } from '../engine/grid';
import { bundleShape, cableShapes } from '../engine/paths';
import { seenFrom } from '../engine/heights';
import { drawnAt } from '../engine/plugs';
import { bounds, outline, toDesk, type Pt } from '../engine/shape';
import { useStore } from '../state/store';
import { bodies, cellBox, placeTags, type Box, type Placed, type Tag } from './labels';
import type { Cell, Device, P3, PlacedDevice, Project, Rect, Solution } from '../engine/types';
import type { SystemPack } from '../systems/types';
import type { Proj } from './projection';
import { tr, nm } from '../i18n/lang';
export const PORT_COLORS = { power: '#d8381c', data: '#1467cf', video: '#6a3fd0', audio: '#b98a00' };
export interface DrawingProps {
  pr: Project; pack: SystemPack; sol: Solution | null; /** the layout that only device positions are taken from when the channels are not drawn */ at?: Pick<Solution, 'devices'> | null; q: Proj;
  /** millimetres of the desktop per pixel: labels and lines have a constant size on the screen */
  k: number;
  /** a picture of the model lies under the drawing, so only labels and clickable areas are drawn */
  photo: boolean;
  /** print: the selected cable is drawn on the picture; part numbers avoid the selected cable both on the screen and on paper */ ink?: boolean; /** the print frame; part numbers must fit inside it */ area?: Box; /** connector holes marked with circles; when not given: everywhere except the step with the lids */ rings?: boolean;
  ids?: Set<string>; cable?: string | null; device?: string | null; other?: string | null; from?: string | null; /** the Cables step: the device whose cables are on the list now */ focus?: string | null; /** only these cables, the rest are not in the drawing */ only?: Set<string> | null;
  /** desk: dimensions of the desktop; mesh: grid cells for editing; ports, rats: connecting cables; names: device labels; marks: outlines and numbers of parts; ghosts: devices on the other side of the desktop */
  /** the layout is behind the project, so the devices stand where they were moved */ loose?: boolean;
  desk?: boolean; mesh?: boolean; ports?: boolean; rats?: boolean; names?: boolean; marks?: boolean; ghosts?: boolean; ruler?: boolean;
  /** the selected device can be rotated by its handle */ spin?: boolean; /** the angle shown while rotating */ angle?: string | null; /** the parts of devices that overlap */ bad?: Pt[][]; /** where the person at the desk sits */ seat?: { x: number; y: number } | null;
  inch?: boolean; len: (mm: number) => string; children?: ReactNode;
}
const f1 = (v: number) => v.toFixed(1);
export const line = (p: readonly (readonly [number, number, ...number[]])[], q: Proj) => p.map((a, i) => { const s = q.p(a[0], a[1]); return `${i ? 'L' : 'M'}${f1(s[0])} ${f1(s[1])}`; }).join('');
export const deskPath = (pr: Project, q: Proj) => { const D = pr.desk, n = notchRect(pr), W = D.width, H = D.depth; return line(!n ? [[0, 0], [W, 0], [W, H], [0, H]] : D.notch.side === 'left' ? [[n.w, 0], [W, 0], [W, H], [0, H], [0, n.d], [n.w, n.d]] : [[0, 0], [n.x, 0], [n.x, n.d], [W, n.d], [W, H], [0, H]], q) + 'z'; };
const cellRect = (g: Grid, i: number, j: number, w = 1): Rect => ({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: w * g.p, d: w * g.p });
const blob = (cells: readonly Cell[], g: Grid, q: Proj) => cells.map(([i, j]) => { const r = q.r(cellRect(g, i, j)); return `M${f1(r.x)} ${f1(r.y)}h${f1(r.width)}v${f1(r.height)}h${f1(-r.width)}z`; }).join('');
/** Outline of a group of cells: the edges a cell does not share with a neighbour. */
const edges = (cells: readonly Cell[], g: Grid, q: Proj) => { const h = new Set(cells.map(String)), X = (i: number) => g.ox + i * g.p, Y = (j: number) => g.oy + j * g.p; let s = ''; for (const [i, j] of cells) { if (!h.has(`${i - 1},${j}`)) s += line([[X(i), Y(j)], [X(i), Y(j + 1)]], q); if (!h.has(`${i + 1},${j}`)) s += line([[X(i + 1), Y(j)], [X(i + 1), Y(j + 1)]], q); if (!h.has(`${i},${j - 1}`)) s += line([[X(i), Y(j)], [X(i + 1), Y(j)]], q); if (!h.has(`${i},${j + 1}`)) s += line([[X(i), Y(j + 1)], [X(i + 1), Y(j + 1)]], q); } return s; };
const Cells = memo(function Cells({ g, q, sol, mesh }: { g: Grid; q: Proj; sol: Solution | null; mesh: boolean }) {
  const d = useMemo(() => { const ok: Cell[] = [], off: Cell[] = [], has = sol ? new Set(sol.cells.map(String)) : null; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const v = g.s[j * g.nx + i]; if (v === OK && (!has || has.has(`${i},${j}`))) ok.push([i, j]); else if (v === REMOVED || (v === OBSTACLE && !mesh)) off.push([i, j]); } return { ok: blob(ok, g, q), off: blob(off, g, q) }; }, [g, q, sol, mesh]);
  return <>{!mesh && <path className="cell" d={d.ok} />}<path className="cell-off" d={d.off} /></>;
});
/** A label: white on the picture, black for the selected cable. The width is computed from the number of characters. */
const chipW = (s: string, size: number, mono: boolean) => s.length * size * (mono ? 0.6 : 0.56) + size * 0.95;
export function Chip({ x, y, s, k, size = 12.5, dark, mono = true, style }: { x: number; y: number; s: string; k: number; size?: number; dark?: boolean; mono?: boolean; style?: CSSProperties }) {
  const f = size * k, w = chipW(s, f, mono); return <g className={`chip${dark ? ' dark' : ''}`} style={style}><rect x={x - w / 2} y={y - f * 0.85} width={w} height={f * 1.7} rx={f * 0.22} /><text className={mono ? 'num' : ''} x={x} y={y} fontSize={f}>{s}</text></g>;
}
/** A part number. When it stands next to the part, a line with a dot at the end leads to it. */
const TAG = 12, SMALL = 10;
function Lead({ o, k }: { o: Placed; k: number }) {
  if (!o.line) return null; const l = `M${o.line.map(f1).join(' ')}`; return <g><path className="lead case" d={l} /><path className="lead" d={l} /><circle className="lead-end" cx={o.line[2]} cy={o.line[3]} r={2.6 * k} /></g>;
}
/** Labels of the desk edges where there is no ruler: on a phone the drawing is rotated and the frame may be cropped, so arrows tell in which direction an edge is. */
export const Sides = ({ turn, bottom }: { turn: boolean; bottom: boolean }) => { const [a, b] = bottom ? [tr('right side', 'prawa strona'), tr('left side', 'lewa strona')] : [tr('left side', 'lewa strona'), tr('right side', 'prawa strona')]; return <div className={`sides${turn ? ' turn' : ''}`}><span>{a}</span><span>{b}</span><span>{turn ? tr('front edge', 'przednia krawędź') : tr('front, you sit here', 'przód, tu siedzisz')}</span>{turn && <span>{tr('rear edge', 'tylna krawędź')}</span>}</div>; };
/** A dimension line between two points of the desktop. */
function Dim({ a, b, s, q, k, at = 0.5, under }: { a: [number, number]; b: [number, number]; s: string; q: Proj; k: number; at?: number; /** when the text does not fit on the line, it goes below it, not above */ under?: boolean }) {
  const [x0, y0] = q.p(...a), [x1, y1] = q.p(...b), L = Math.hypot(x1 - x0, y1 - y0); if (L < 4 * k) return null; const nx = -(y1 - y0) / L * 5 * k, ny = (x1 - x0) / L * 5 * k, size = 12.5, w = chipW(s, size * k, true), flat = Math.abs(x1 - x0) > Math.abs(y1 - y0), tight = flat ? L < w + 8 * k : L < 34 * k, cx = x0 + (x1 - x0) * at, cy = y0 + (y1 - y0) * at;
  return <g className="dim"><path d={`M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}M${f1(x0 - nx)} ${f1(y0 - ny)}l${f1(2 * nx)} ${f1(2 * ny)}M${f1(x1 - nx)} ${f1(y1 - ny)}l${f1(2 * nx)} ${f1(2 * ny)}`} /><Chip x={cx + (tight && !flat ? w / 2 + 8 * k : 0)} y={cy - (tight && flat ? (under ? -17 : 17) * k : 0)} s={s} k={k} size={size} /></g>;
}
const Corners = ({ r, k }: { r: { x: number; y: number; width: number; height: number }; k: number }) => { const g = 5 * k, c = Math.min(16 * k, r.width / 2 + g, r.height / 2 + g), x0 = r.x - g, y0 = r.y - g, x1 = r.x + r.width + g, y1 = r.y + r.height + g, d = `M${x0} ${y0 + c}V${y0}H${x0 + c}M${x1 - c} ${y0}H${x1}V${y0 + c}M${x1} ${y1 - c}V${y1}H${x1 - c}M${x0 + c} ${y1}H${x0}V${y1 - c}`; return <g className="corners"><path d={d} /><path d={d} /></g>; };
/** Corners around a rotated device: at the corners of its outline, not of the rectangle around it. */
function Slanted({ d, a, q, k }: { d: Device; a: PlacedDevice; q: Proj; k: number }) {
  const o = outline(d, a.rect, a.rot, 5 * k).map(v => q.p(v[0], v[1])), n = o.length;
  const to = (a: number[], b: number[]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(16 * k, L / 2) / L; return `${f1(a[0] + (b[0] - a[0]) * t)} ${f1(a[1] + (b[1] - a[1]) * t)}`; }, l = o.map((v, i) => `M${to(v, o[(i + n - 1) % n])}L${f1(v[0])} ${f1(v[1])}L${to(v, o[(i + 1) % n])}`).join('');
  return <g className="corners"><path d={l} /><path d={l} /></g>;
}
/** Labels above the desktop with a thin line to the device, spread out so that they do not overlap. A wall outlet has its label next to it or, when a line would cross it, above. */
function Names({ list, q, k }: { list: { id: string; name: string; wall: boolean; at: [number, number]; r: { x: number; y: number; width: number; height: number } }[]; q: Proj; k: number }) {
  if (q.turn) return null; const f = 13 * k, len = (n: string) => n.length * f * 0.56, wide = (n: string) => len(n) + 14 * k, l = list.filter(o => !o.wall).map(o => ({ ...o, w: wide(o.name), x: o.at[0] })).sort((a, b) => a.x - b.x);
  for (let n = 0; n < 24; n++) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], gap = b.x - a.x - (a.w + b.w) / 2; if (gap < 0) { a.x += gap / 2; b.x -= gap / 2; } }
  const all = list.filter(o => o.wall), walls = all.map(o => {
    const w = len(o.name), spots = [{ x: o.r.x + o.r.width + 8 * k, y: o.r.y + o.r.height / 2 }, { x: o.r.x + o.r.width / 2 - w / 2, y: o.r.y - f * 0.8 }, { x: o.r.x - 8 * k - w, y: o.r.y + o.r.height / 2 }];
    const clear = (s: { x: number; y: number }) => !l.some(b => b.at[0] > s.x - 5 * k && b.at[0] < s.x + w + 5 * k) && !all.some(b => b.id !== o.id && b.r.x < s.x + w + 5 * k && b.r.x + b.r.width > s.x - 5 * k);
    return { ...o, ...(spots.find(clear) ?? spots[0]) };
  });
  // when the wall labels reach under the top ones, the lines go straight up above them and only turn there
  const hit = walls.some(o => l.some(b => b.x + b.w / 2 > Math.min(o.x, o.r.x) - 8 * k && b.x - b.w / 2 < o.x + wide(o.name))), knee = hit ? Math.min(-13 * k, ...walls.map(o => Math.min(o.y - f * 0.7, o.r.y) - 3 * k)) : -13 * k, y = hit ? knee - 24 * k : -26 * k;
  return <g className="names">{l.map(o => <g key={o.id}><path d={`M${f1(o.at[0])} ${f1(o.at[1])}V${f1(knee)}L${f1(o.x)} ${f1(y + 10 * k)}`} /><circle cx={o.at[0]} cy={o.at[1]} r={3 * k} /><text x={o.x} y={y} fontSize={f}>{o.name}</text></g>)}{walls.map(o => <text key={o.id} className="end" x={o.x} y={o.y} fontSize={f}>{o.name}</text>)}</g>;
}
function Ruler({ q, k, pr, pack, inch }: { q: Proj; k: number; pr: Project; pack: SystemPack; inch: boolean }) {
  const u = inch ? 25.4 : 1, D = pr.desk, sizes = inch ? [2, 5, 10, 20, 50] : [50, 100, 200, 500, 1000], big = (sizes.find(v => v * u / k >= 58) ?? sizes[sizes.length - 1]) * u, mid = big / 2, small = inch ? u : pack.pitch, f = 11.5 * k, y0 = q.H + 9 * k, x0 = q.W + 9 * k, W = D.width, H = D.depth, is = (v: number, m: number) => Math.abs(v / m - Math.round(v / m)) < 1e-6;
  const list = (L: number, m: number) => Array.from({ length: Math.floor(L / m + 1e-6) + 1 }, (_, i) => i * m), fine = small / k >= 3.6 ? small : mid; let d = '';
  for (const v of list(W, fine)) d += `M${f1(q.p(v, 0)[0])} ${f1(y0)}v${f1((is(v, mid) ? 8 : 4) * k)}`; for (const v of list(H, fine)) d += `M${f1(x0)} ${f1(q.p(0, v)[1])}h${f1((is(v, mid) ? 8 : 4) * k)}`;
  const num = (v: number) => (inch ? `${Math.round(v / u)}″` : String(Math.round(v))), left = q.bottom ? tr('right side', 'prawa strona') : tr('left side', 'lewa strona'), right = q.bottom ? tr('left side', 'lewa strona') : tr('right side', 'prawa strona'), /* width of the desktop on the screen: on a narrow one the labels would overlap */ px = W / k;
  return <g className="ruler" fontSize={f}><path d={d} />{list(W, big).map(v => <text key={v} className="num" x={q.p(v, 0)[0]} y={y0 + 18 * k}>{num(v)}</text>)}{list(H, big).map(v => <text key={v} className="num end" x={x0 + 14 * k} y={q.p(0, v)[1]}>{num(v)}</text>)}
    {px >= 140 && <><text x={0} y={y0 + 38 * k} className="end" fontSize={12.5 * k}>{left}</text><text x={q.W} y={y0 + 38 * k} className="start" fontSize={12.5 * k}>{right}</text></>}{(px >= 270 || px < 140 && px >= 120) && <text x={q.W / 2} y={y0 + 38 * k} fontSize={12.5 * k}>{tr('front, you sit here', 'przód, tu siedzisz')}</text>}</g>;
}
/** Outline of a device after rotation. */
const Body = ({ d, a, q, r }: { d: Device; a: PlacedDevice; q: Proj; r: number }) => (a.rot % 90 ? <path d={line(outline(d, a.rect, a.rot), q) + 'z'} /> : <rect {...q.r(a.rect)} rx={r} />);
/** The selected device: a mark at the front and a rotation handle behind its back. */
function Turn({ d, a, q, k, label, handle }: { d: Device; a: PlacedDevice; q: Proj; k: number; label: string | null; handle: boolean }) {
  const at = (x: number, y: number) => q.p(...toDesk(d, a.rect, a.rot, x, y)), s = Math.min(9 * k, d.w * 0.2), f = [at(d.w / 2 - s, 5 * k + s), at(d.w / 2, 5 * k), at(d.w / 2 + s, 5 * k + s)], b = at(d.w / 2, d.d), /* with a device smaller than the touch area the handle stands further away so that it does not cover it */ far = Math.min(d.w, d.d) / k < 60 ? 46 : 34, h = at(d.w / 2, d.d + far * k), l = at(d.w / 2, d.d + (far + 32) * k), n = f.map(p => p.map(f1).join(' ')).join('L');
  return <g className="turn"><path className="front case" d={`M${n}`} /><path className="front" d={`M${n}`} />{handle && <><path className="stem" d={`M${b.map(f1).join(' ')}L${h.map(f1).join(' ')}`} /><g data-h={`spin:${d.id}`} className="spin" transform={`translate(${f1(h[0])} ${f1(h[1])}) scale(${k})`}><circle className="grab" r={22} /><circle className="knob" r={13} /><path d="M5.6 -2.6A6.2 6.2 0 1 0 6.1 1.4M6.4 -6.2v3.9h-3.9" /></g></>}{label && <Chip x={l[0]} y={l[1]} s={label} k={k} dark mono={false} />}</g>;
}
/** Panning changes only the viewBox, so the drawing itself is not made again. */
export const Drawing = memo(function Drawing(p: DrawingProps) {
  const { pr, pack, sol, q, k, len, photo } = p, D = pr.desk, g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, gridKey(pr), pack]), ids = p.ids ?? new Set<string>(), W = D.width, H = D.depth;
  // A layout has its own device positions, so dragging does not change the course of the cables.
  const kit = JSON.stringify(pr.devices.map(d => ({ ...d, name: '', x: 0, y: 0, rot: 0, pinned: false, fixed: false })));
  const wires = useMemo(() => (sol ? [...cableShapes(pr, sol, g, pack)].filter(([id]) => !p.only || p.only.has(id)).map(([id, l]) => ({ id, l, c: pr.cables.find(c => c.id === id)! })) : []), [sol, g, pr.cables, pr.desk, kit, pack, p.only]);
  const chans = useMemo(() => sol?.channels.map(c => { const n = c.cells.length, s = c.cells.reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]), near = c.spec.kind === 'I' ? [s[0] / n, s[1] / n] : [c.at[0] + (c.spec.w - 1) / 2, c.at[1] + (c.spec.w - 1) / 2]; return { c, fill: blob(c.cells, g, q), line: edges(c.cells, g, q), at: q.p(g.ox + (near[0] + 0.5) * g.p, g.oy + (near[1] + 0.5) * g.p) }; }) ?? [], [sol, g, q]);
  const reels = useMemo(() => sol?.spools.map(c => { const l = blob(c.cells, g, q), x = c.cells.map(v => v[0]), y = c.cells.map(v => v[1]); return { c, fill: l, line: edges(c.cells, g, q), at: q.p(g.ox + (Math.min(...x) + Math.max(...x) + 1) / 2 * g.p, g.oy + (Math.min(...y) + Math.max(...y) + 1) / 2 * g.p) }; }) ?? [], [sol, g, q]);
  const spots = sol ?? p.at ?? null, devs = useMemo(() => pr.devices.flatMap(d => { const a = sol && !p.loose ? drawnAt(d, sol, g.p) : placedNow(d, spots); return a ? [{ d, a, r: q.r(a.rect) }] : []; }), [pr.devices, spots, q, sol, p.loose, g.p]), seen = (d: Device) => { const z = seenFrom(pr, d); return (q.bottom ? z === 'under' || z === 'wall' : z === 'top' || z === 'wall'); };
  // A cable is visible from below until it passes through the desktop; from above the other way round.
  const show = (a: P3) => { const over = a[2] > D.thickness, out = a[1] > H || a[1] < 0 || a[0] < 0 || a[0] > W; return out || over !== q.bottom; };
  const parts = (l: P3[]) => { const s: { on: boolean; p: P3[] }[] = []; for (const a of l) { const on = show(a), z = s[s.length - 1]; if (z?.on === on) z.p.push(a); else s.push({ on, p: z ? [z.p[z.p.length - 1], a] : [a] }); } return s; };
  const paths = useMemo(() => new Map(wires.map(w => [w.id, parts(w.l).filter(x => x.on).map(x => line(x.p, q)).join('')])), [wires, q, D]);
  const braids = useMemo(() => (photo ? [] : sol?.bundles ?? []).filter(b => !p.only || b.cables.some(id => p.only!.has(id))).map(b => ({ b, l: parts(bundleShape(pr, sol!, b)).filter(x => x.on).map(x => line(x.p, q)).join('') })), [sol, photo, q, D, p.only, pr]);
  const pickd = p.other ? [...D.cutouts, ...pr.obstacles, ...pr.avoid].find(o => o.id === p.other) : null, dev = p.device ? devs.find(x => x.d.id === p.device) : null, target = dev && seen(dev.d) ? dev.a.rect : pickd, isObstacle = !!pickd && pr.obstacles.some(o => o.id === pickd.id);
  const legs = pr.obstacles.filter(o => o.kind === 'leg').sort((a, b) => a.x - b.x), L = legs[0], R = legs[legs.length - 1], hole = [...D.cutouts].filter(c => c.round).sort((a, b) => a.x - b.x), yMid = H * 0.25, clearX = W * (q.bottom ? 0.36 : 0.64);
  const wire = p.cable ? wires.find(w => w.id === p.cable) : null, need = wire && sol?.routes.find(r => r.id === wire.id)?.needed;
  const tag = wire && (() => { const v = wire.l.filter(show), l = v.length ? v : wire.l, m = q.p(l[l.length >> 1][0], l[l.length >> 1][1]), s = need ? `${nm(wire.c.name)}, ${len(need)}` : nm(wire.c.name), w = chipW(s, 13 * k, false) / 2 + 4 * k; return { s, x: Math.min(q.W - w, Math.max(w, m[0])), y: m[1] < q.H * 0.8 ? m[1] + 28 * k : m[1] - 28 * k }; })();
  // Number positions are computed for the zoom rounded up, so with the mouse wheel they do not jump and are not computed every frame.
  const step = useStore(o => o.stepId), rings = p.rings ?? step !== 'lids', kq = p.area ? k : 2 ** (Math.ceil(Math.log2(k) * 3) / 3), few = (sol && ids.size) || 0, big = q.turn && few > 8 ? SMALL : TAG;
  const holes = useMemo((): { screws: [number, number][]; snaps: [number, number][] } => { if (!sol || !p.marks || !few) return { screws: [], snaps: [] }; const on = <T extends { id: string }>(l: T[]) => l.filter(o => ids.has(o.id)); return { screws: on(sol.plates).flatMap(x => x.screws.map(([a, b]) => q.p(g.ox + a * g.p, g.oy + b * g.p))), snaps: rings ? [...on(sol.channels), ...on(sol.spools), ...on(sol.holders)].flatMap(x => x.snaps.map(([a, b]) => q.p(g.ox + (a + 0.5) * g.p, g.oy + (b + 0.5) * g.p))) : [] }; }, [sol, p.marks, p.ids, q, g, rings]);
  const tags = useMemo((): Placed[] => {
    if (!sol || !p.marks || !few) return []; const size = big * kq, pad = 8 * kq, l: Tag[] = [], add = (id: string, body: Box[], at?: [number, number]) => l.push({ id, body, w: chipW(id, size, true), h: size * 1.7, at: at ?? [body.reduce((a, b) => a + b.x + b.w / 2, 0) / body.length, body.reduce((a, b) => a + b.y + b.h / 2, 0) / body.length] });
    bodies(sol, g, q, ids).forEach(o => add(o.id, o.body));
    for (const b of sol.bundles) if (ids.has(b.id)) { const e = b.path[b.path.length - 1], c = q.p(e[0], Math.min(e[1], H - 14 * kq)); add(b.id, [{ x: c[0] - 8, y: c[1] - 8, w: 16, h: 16 }]); }
    const r = 7 * kq, dot = ([x, y]: [number, number]): Box => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }), all = l.flatMap(t => t.body), x0 = Math.min(...all.map(b => b.x)), x1 = Math.max(...all.map(b => b.x + b.w));
    // a phone crops the drawing to the parts of the step, so the numbers keep to that strip
    /* a step with a cable has many numbers, so they get the whole width of the visible frame (as Plan computes it), not just the strip at the parts */ const half = p.cable ? 72 * kq : 0, mid = Math.min(q.W - half, Math.max(half, (x0 + x1) / 2)), left = Math.max(-6 * kq, Math.min(x0 - 24 * kq, p.cable ? mid - half : Infinity)), right = Math.min(q.W + 6 * kq, Math.max(x1 + 24 * kq, p.cable ? mid + half : -Infinity));
    const area = p.area ?? (q.turn ? { x: left, y: 0, w: right - left, h: q.H } : { x: -20 * kq, y: -30 * kq, w: q.W + 40 * kq, h: q.H + 34 * kq });
    const busy: Box[] = [...devs.filter(x => seen(x.d) && !ids.has(x.d.id)).map(x => ({ x: x.r.x, y: x.r.y, w: x.r.width, h: x.r.height })), ...sol.channels.filter(c => !ids.has(c.id)).flatMap(c => c.cells.map(v => cellBox(g, q, v))), ...(p.cable ? wires.filter(w => w.id === p.cable).flatMap(w => w.l.filter((_, i) => i % 4 === 0).map(v => { const c = q.p(v[0], v[1]); return { x: c[0] - 4, y: c[1] - 4, w: 8, h: 8 }; })) : [])];
    return placeTags(l, { holes: [...holes.screws, ...holes.snaps].map(dot), busy, area: p.area ? { x: area.x + pad, y: area.y + pad, w: area.w - 2 * pad, h: area.h - 2 * pad } : area, gap: (q.turn ? 2 : 4) * kq, far: q.turn && !p.area ? 44 * kq : undefined, /* a step with a cable lists the numbers in its text, so all of them must be there */ all: !!p.cable });
  }, [sol, p.marks, p.ids, q, g, kq, holes, big, p.area, p.ink, p.cable, devs, wires]);
  // Pictures and clickable areas do not depend on the zoom, so with the mouse wheel they stay unchanged. Only labels and dimensions are made again.
  const base = useMemo(() => <>
    {!photo && <><path className="mat" d={deskPath(pr, q)} /><Cells g={g} q={q} sol={sol} mesh={false} /></>}
    <path className="ground" d={deskPath(pr, q)} data-h="desk" />
    {photo && p.mesh && <Cells g={g} q={q} sol={null} mesh />}
    {sol?.plates.map(x => { const r = q.r({ x: g.ox + x.i * g.p, y: g.oy + x.j * g.p, w: x.spec.nx * g.p, d: x.spec.ny * g.p }); return <rect key={x.id} data-h={`part:${x.id}`} className={photo ? 'hit' : 'plate'} {...r} />; })}
    {D.cutouts.map(c => { const r = q.r(c); return <g key={c.id} data-h={`cutout:${c.id}`} className={photo ? 'hit' : 'cut'}>{c.round ? <ellipse cx={r.x + r.width / 2} cy={r.y + r.height / 2} rx={r.width / 2} ry={r.height / 2} /> : <rect {...r} rx={3} />}</g>; })}
    {q.bottom && pr.obstacles.map(o => <rect key={o.id} data-h={`obstacle:${o.id}`} className={photo ? 'hit' : 'obs'} {...q.r(o)}><title>{nm(o.name)}</title></rect>)}
    {q.bottom && [...chans, ...reels].map(({ c, fill, line: l }) => <g key={c.id} data-h={`part:${c.id}`} className={photo ? 'hit chan' : 'chan flat'}><path d={fill} />{!photo && <path className="line" d={l} />}</g>)}
    {(p.ink && p.cable ? [...wires].sort((a, b) => Number(a.id === p.cable) - Number(b.id === p.cable)) : wires).map(w => { const l = paths.get(w.id); return <g key={w.id} data-h={`cable:${w.id}`} className="wire">{!photo && <path d={l} stroke={w.c.color} strokeWidth={5} opacity={p.cable && p.cable !== w.id ? 0.25 : 1} />}{p.ink && p.cable === w.id && <><path d={l} stroke="#fff" strokeWidth={8} /><path d={l} stroke={w.c.color} strokeWidth={4.5} /></>}<path className="grab" d={l}><title>{nm(w.c.name)}</title></path></g>; })}
    {braids.map(({ b, l }) => <path key={b.id} className="braid" d={l} strokeWidth={b.d} />)}
  </>, [photo, p.mesh, p.ink, p.cable, D, pr.obstacles, sol, q, g, chans, reels, wires, paths, braids, /* new with the language, and the titles hold names */ len]);
  return <>
    {base}
    {devs.filter(x => seen(x.d)).map(({ d, a }) => <g key={d.id} data-h={`device:${d.id}`} className={photo ? 'hit' : 'dev'}><Body d={d} a={a} q={q} r={4} /><title>{nm(d.name)}</title></g>)}
    {p.bad && !q.bottom && <g className="clash">{p.bad.map((l, i) => <path key={i} d={line(l, q) + 'z'} />)}</g>}
    {p.ghosts && devs.filter(x => !seen(x.d) || x.d.zone === 'floor').map(({ d, a, r }) => <g key={d.id} className="ghost-dev"><Body d={d} a={a} q={q} r={4 * k} />{r.width > nm(d.name).length * 7 * k && <text x={r.x + r.width / 2} y={r.y + r.height / 2} fontSize={12 * k}>{nm(d.name)}</text>}</g>)}
    {p.marks && <g className="marks-g">
      {sol?.plates.filter(x => ids.has(x.id)).map(x => { const r = q.r({ x: g.ox + x.i * g.p, y: g.oy + x.j * g.p, w: x.spec.nx * g.p, d: x.spec.ny * g.p }), i = 1.5 * k; return <g key={x.id}><rect className="frame" x={r.x + i} y={r.y + i} width={r.width - 2 * i} height={r.height - 2 * i} rx={3 * k} /></g>; })}
      {[...chans, ...reels].filter(x => ids.has(x.c.id)).map(x => <path key={x.c.id} className="frame dark" d={x.line} />)}
      {sol?.holders.filter(h => ids.has(h.id)).map(h => <rect key={h.id} className="frame dark" {...q.r(h.rect)} />)}
      {sol?.drops.filter(d => ids.has(d.id)).map(d => <rect key={d.id} className="frame dark" {...q.r(d.rect)} />)}
      {holes.screws.map(c => <circle key={c.join()} className="ring" cx={c[0]} cy={c[1]} r={(q.turn ? 4 : 6) * k} />)}
      {holes.snaps.map(c => <circle key={c.join()} className="ring dark" cx={c[0]} cy={c[1]} r={(q.turn ? 3.5 : 5) * k} />)}
      {tags.map(o => <Lead key={o.id} o={o} k={k} />)}
      {tags.map(o => <Chip key={o.id} x={o.x} y={o.y} s={o.id} k={k} size={big} />)}
    </g>}
    {/* the cable name is already in the step title, and here it would cover part numbers */}
    {tag && !p.rats && !p.ink && !step && <Chip x={tag.x} y={tag.y} s={tag.s} k={k} size={13} dark mono={false} style={{ animation: 'fade .25s .15s backwards' }} />}
    {p.names && !p.cable && <Names q={q} k={k} list={devs.filter(x => seen(x.d) && seenFrom(pr, x.d) !== 'top').map(x => ({ id: x.d.id, name: nm(x.d.name), wall: x.d.zone === 'wall', r: x.r, at: [x.r.x + x.r.width * (x.d.zone === 'wall' ? 0.5 : 0.35), x.r.y + Math.min(x.r.height / 2, 24 * k)] }))} />}
    {p.desk && !target && <g className="dims">
      <Dim q={q} k={k} a={[0, H * 0.07]} b={[W, H * 0.07]} s={len(W)} /><Dim q={q} k={k} a={[clearX, 0]} b={[clearX, H]} s={len(H)} at={q.turn ? 0.3 : 0.36} />
      {q.bottom && L && <Dim q={q} k={k} a={[0, L.y + L.d * 0.7]} b={[L.x, L.y + L.d * 0.7]} s={len(L.x)} />}
      {q.bottom && L && R !== L && <Dim q={q} k={k} a={[L.x + L.w, yMid]} b={[R.x, yMid]} s={len(R.x - L.x - L.w)} />}
      {hole.length > 1 && <Dim q={q} k={k} a={[hole[0].x + hole[0].w / 2, hole[0].y - 28 * k]} b={[hole[hole.length - 1].x + hole[hole.length - 1].w / 2, hole[0].y - 28 * k]} s={len(hole[hole.length - 1].x + hole[hole.length - 1].w / 2 - hole[0].x - hole[0].w / 2)} />}
      {hole.map(c => { const s = q.p(c.x + c.w / 2, c.y + c.d / 2); return c.w / k > (p.inch ? 44 : 34) && <text key={c.id} className="num on-dark" x={s[0]} y={s[1]} fontSize={11.5 * k}>{`⌀ ${p.inch ? len(c.w).replace(' in', '″') : Math.round(c.w)}`}</text>; })}
    </g>}
    {p.seat && (() => { const [x, y] = q.p(p.seat.x, p.seat.y); return <g data-h="seat" className="seat"><circle className="grab" cx={x} cy={y} r={24 * k} /><g transform={`translate(${f1(x)} ${f1(y)}) scale(${k})`}><path d="M-15 10a15 15 0 0 1 30 0" /><circle r={7} cy={-3} /></g><text className="end" x={x + 24 * k} y={y} fontSize={12.5 * k}>{tr('You sit here', 'Tu siedzisz')}</text></g>; })()}
    {target && dev && dev.a.rot % 90 !== 0 && !p.rats && (() => {
      const { d, a } = dev, P = (x: number, y: number) => toDesk(d, a.rect, a.rot, x, y), si = Math.abs(Math.sin(a.rot * Math.PI / 180)), gap = (18 + 16 * si) * k, gx = (18 + 16 * (1 - si)) * k, o = outline(d, a.rect, a.rot), b = bounds(o), left = o.reduce((m, v) => (v[0] < m[0] ? v : m)), low = o.reduce((m, v) => (v[1] < m[1] ? v : m)); 
      return <g className="dims" key={d.id}><Slanted d={d} a={a} q={q} k={k} />{W / k > 420 && <><Dim q={q} k={k} a={P(0, -gap)} b={P(d.w, -gap)} s={len(d.w)} /><Dim q={q} k={k} a={P(d.w + gx, 0)} b={P(d.w + gx, d.d)} s={len(d.d)} /></>}
        {b.x > 20 * k && <Dim q={q} k={k} under={W / k <= 420} a={[0, W / k > 420 ? left[1] : b.y - 8 * k]} b={[b.x - 8 * k, W / k > 420 ? left[1] : b.y - 8 * k]} s={len(b.x)} />}{b.y > 50 * k && <Dim q={q} k={k} a={[low[0], 0]} b={[low[0], b.y - gap - 13 * k]} s={len(b.y)} />}</g>;
    })()}
    {dev && seen(dev.d) && !p.rats && <Turn d={dev.d} a={dev.a} q={q} k={k} label={p.angle ?? (dev.a.rot % 90 ? `${Math.round(dev.a.rot)}°` : null)} handle={!!p.spin} />}
    {target && !(dev && dev.a.rot % 90) && !p.rats && (() => { const r = q.r(target), mx = target.x + target.w / 2, gap = 16 * k, /* phone: the text of the distance from the left would cover a small device, so the line runs along its front with the text below it */ small = W / k <= 420, my = small ? target.y - 10 * k : target.y + target.d / 2, front = Math.max(0, target.y), sideX = target.x + target.w + gap < W - 30 * k ? target.x + target.w + gap : target.x - gap; return <g className="dims" key={'id' in target ? String(target.id) : p.device}>
      {'id' in target && !isObstacle && pr.avoid.some(z => z.id === (target as { id?: string }).id) ? null : <Corners r={r} k={k} />}
      {/* in a small drawing (phone) only the distances stay, because the device dimensions would cover them */}
      {W / k > 420 && <><Dim q={q} k={k} a={[target.x, target.y - gap]} b={[target.x + target.w, target.y - gap]} s={len(target.w)} /><Dim q={q} k={k} a={[sideX, target.y]} b={[sideX, target.y + target.d]} s={len(target.d)} /></>}
      {target.x > 0 && <Dim q={q} k={k} under={small} a={[0, my]} b={[target.x - 5 * k, my]} s={len(target.x)} />}{front > 24 * k && <Dim q={q} k={k} a={[mx, 0]} b={[mx, target.y - gap - 13 * k]} s={len(target.y)} />}
    </g>; })()}
    {pr.avoid.length > 0 && p.ports !== undefined && pr.avoid.map(z => <rect key={z.id} data-h={`avoid:${z.id}`} className={`avoid${p.other === z.id ? ' on' : ''}`} {...q.r(z)} />)}
    {p.rats && pr.cables.filter(c => !p.only || p.only.has(c.id)).map(c => { const e = [c.from, c.to].map(x => { const d = pr.devices.find(y => y.id === x.device), a = d && placedNow(d, spots), o = d?.ports.find(y => y.id === x.port); return d && a && o ? portWorld(d, o, a.rect, a.rot) : null; }); if (!e[0] || !e[1]) return null; const on = p.cable === c.id, m: [number, number][] = [[e[0].x, e[0].y], ...c.via.map(([i, j]): [number, number] => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p]), [e[1].x, e[1].y]], d = line(m, q); return <g key={c.id} data-h={`cable:${c.id}`} className={`rat${on ? ' on' : ''}${(p.cable ? !on : p.focus && c.from.device !== p.focus && c.to.device !== p.focus) ? ' dim' : ''}`} stroke={c.color}><path className="grab" d={d} /><path className="case" d={d} /><path d={d} />{on && c.via.map(([i, j]) => { const s = q.p(g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p); return <circle key={`${i},${j}`} cx={s[0]} cy={s[1]} r={6 * k} fill={c.color} />; })}</g>; })}
    {p.rats && p.focus && devs.filter(x => x.d.id === p.focus).map(x => (x.a.rot % 90 ? <Slanted key={x.d.id} d={x.d} a={x.a} q={q} k={k} /> : <Corners key={x.d.id} r={x.r} k={k} />))}
    {p.ports && devs.map(({ d, a }) => <g key={d.id}>{d.ports.map(o => { const w = portWorld(d, o, a.rect, a.rot), s = q.p(w.x, w.y); return <g key={o.id} data-h={`port:${d.id}:${o.id}`} className={`port${p.from === `${d.id}:${o.id}` ? ' from' : ''}`}><circle className="grab" cx={s[0]} cy={s[1]} r={12 * k} /><circle cx={s[0]} cy={s[1]} r={5.5 * k} fill={PORT_COLORS[o.kind]} /><title>{`${nm(d.name)}: ${nm(o.name)}`}</title></g>; })}</g>)}
    {p.ruler && <Ruler q={q} k={k} pr={pr} pack={pack} inch={!!p.inch} />}
    {p.children}
  </>;
});
