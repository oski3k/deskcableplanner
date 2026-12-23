import { memo, useMemo, type ReactNode } from 'react';
import { portWorld } from '../engine/devices';
import { useStore } from '../state/store';
import { buildGrid, notchRect, OBSTACLE, OK, REMOVED, type Grid } from '../engine/grid';
import { lanes, rounded, routePoints } from '../engine/paths';
import type { Cell, Device, P3, PlacedDevice, Project, Rect, Solution } from '../engine/types';
import type { SystemPack } from '../systems/types';

/** Odbicie w widoku od spodu dzieje się wyłącznie tutaj. Napisy zostają czytelne. */
export interface Proj { bottom: boolean; x(x: number): number; y(y: number): number; r(r: Rect): { x: number; y: number; width: number; height: number }; ux(sx: number): number; uy(sy: number): number }
export const projection = (pr: Project, bottom: boolean): Proj => {
  const W = pr.desk.width, D = pr.desk.depth, x = (v: number) => (bottom ? W - v : v), y = (v: number) => D - v;
  return { bottom, x, y, ux: x, uy: y, r: r => ({ x: bottom ? W - r.x - r.w : r.x, y: D - r.y - r.d, width: r.w, height: r.d }) };
};
export const deviceNow = (d: Device, sol: Solution | null): PlacedDevice | null => {
  if (d.zone === 'under' && !d.pinned) return sol?.devices.find(q => q.id === d.id) ?? null;
  const q = d.rot % 180 ? { w: d.d, d: d.w } : { w: d.w, d: d.d }, rect = { x: d.x, y: d.y, ...q }; return { id: d.id, rect, rot: d.rot, outer: rect, holder: null };
};
export const PORT_COLORS = { power: '#e4572e', data: '#2f8fd0', video: '#9a62cf', audio: '#d0a21c' };

export interface DrawingProps {
  pr: Project; pack: SystemPack; sol: Solution | null; bottom: boolean; ids?: Set<string>; cable?: string | null; device?: string | null; other?: string | null;
  mode: 'edit' | 'result'; ports?: boolean; rats?: boolean; labels?: boolean; mounts?: boolean; dimOthers?: boolean; paper?: boolean; hide?: string | null; from?: string | null; t: (a: string, b: string) => string; children?: ReactNode;
}
const path = (p: P3[], q: Proj) => p.map((a, i) => `${i ? 'L' : 'M'}${q.x(a[0]).toFixed(1)} ${q.y(a[1]).toFixed(1)}`).join('');

const GridLayer = memo(function GridLayer({ g, q, sol }: { g: Grid; q: Proj; sol: Solution | null }) {
  const d = useMemo(() => {
    let ok = '', off = ''; const has = sol ? new Set(sol.cells.map(c => c[1] * g.nx + c[0])) : null;
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const k = j * g.nx + i, v = g.s[k], r = q.r({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p, d: g.p }), s = `M${r.x.toFixed(1)} ${r.y.toFixed(1)}h${g.p}v${g.p}h-${g.p}z`; if (v === OK && (!has || has.has(k))) ok += s; else if (v === REMOVED || v === OBSTACLE || (v === OK && has)) off += s; }
    return { ok, off };
  }, [g, q, sol]);
  return <><path className="cell-off" d={d.off} /><path className="cell" d={d.ok} /></>;
});

/** Obrys grupy pól jako jedna ścieżka (krawędzie, których nie dzieli z sąsiadem). */
const blob = (cells: Cell[], g: Grid, q: Proj) => { let s = ''; for (const [i, j] of cells) { const r = q.r({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p, d: g.p }); s += `M${r.x.toFixed(1)} ${r.y.toFixed(1)}h${g.p}v${g.p}h-${g.p}z`; } return s; };
const edges = (cells: Cell[], g: Grid, q: Proj) => { const h = new Set(cells.map(String)); let s = ''; for (const [i, j] of cells) { const x0 = q.x(g.ox + i * g.p), x1 = q.x(g.ox + (i + 1) * g.p), y0 = q.y(g.oy + j * g.p), y1 = q.y(g.oy + (j + 1) * g.p); if (!h.has(`${i - 1},${j}`)) s += `M${x0} ${y0}V${y1}`; if (!h.has(`${i + 1},${j}`)) s += `M${x1} ${y0}V${y1}`; if (!h.has(`${i},${j - 1}`)) s += `M${x0} ${y0}H${x1}`; if (!h.has(`${i},${j + 1}`)) s += `M${x0} ${y1}H${x1}`; } return s; };

export function Drawing(p: DrawingProps) {
  const { pr, pack, sol, t } = p, D = pr.desk, q = useMemo(() => projection(pr, p.bottom), [D.width, D.depth, p.bottom]), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, pack]);
  const n = notchRect(pr), res = p.mode === 'result' ? sol : null, ids = p.ids ?? new Set<string>();
  const deskPath = useMemo(() => { const c = (x: number, y: number) => `${q.x(x)} ${q.y(y)}`, W = D.width, H = D.depth; if (!n) return `M${c(0, 0)}L${c(W, 0)}L${c(W, H)}L${c(0, H)}z`; return D.notch.side === 'left' ? `M${c(n.w, 0)}L${c(W, 0)}L${c(W, H)}L${c(0, H)}L${c(0, n.d)}L${c(n.w, n.d)}z` : `M${c(0, 0)}L${c(n.x, 0)}L${c(n.x, n.d)}L${c(W, n.d)}L${c(W, H)}L${c(0, H)}z`; }, [D, q]);
  const shapes = useMemo(() => res?.channels.map(c => { const m = c.cells[Math.floor(c.cells.length / 2)], a = c.spec.kind === 'I' ? m : c.at, w = c.spec.w / 2; return { c, fill: blob(c.cells, g, q), line: edges(c.cells, g, q), at: [q.x(g.ox + (a[0] + (c.spec.kind === 'I' ? 0.5 : w)) * g.p), q.y(g.oy + (a[1] + (c.spec.kind === 'I' ? 0.5 : w)) * g.p)] }; }) ?? [], [res, g, q]);
  const wires = useMemo(() => { if (!res) return []; const l = lanes(pr, res, pack); return res.routes.flatMap(r => { const c = pr.cables.find(x => x.id === r.id); if (!c) return []; const w = routePoints(r, g, pack, res.width, l.get(r.id) ?? 0); return [{ c, from: path(w.from, q), mid: w.mid.length > 1 ? path(rounded(w.mid, 14), q) : '', to: path(w.to, q) }]; }); }, [res, g, q, pr.cables]);
  const tick = D.width > 2600 ? 500 : 200, inch = useStore(s => s.unit) === 'in', small = inch ? 50.8 : 50, every = inch ? (D.width > 2600 ? 10 : 5) : tick / 50, ticks = (L: number) => Array.from({ length: Math.floor(L / small + 1e-6) + 1 }, (_, i) => ({ v: i * small, big: i % every === 0, n: inch ? i * 2 : i * 50 }));
  const fs = Math.max(13, D.width / 85), under = p.bottom;
  const devs = pr.devices.flatMap(d => { const a = deviceNow(d, sol); return a && p.hide !== d.id ? [{ d, a }] : []; }).sort((a, b) => Number(a.d.zone === 'under') - Number(b.d.zone === 'under'));

  const deviceEl = ({ d, a }: (typeof devs)[number]) => {
    const r = q.r(a.rect), on = p.device === d.id || ids.has(d.id), size = Math.min(fs, r.width / Math.max(4, d.name.length) * 1.75, r.height * 0.6), vert = r.height > r.width * 1.6, s2 = vert ? Math.min(fs, r.height / Math.max(4, d.name.length) * 1.75, r.width * 0.6) : size;
    return <g key={d.id} data-h={`device:${d.id}`} className={`dev z-${d.zone}${d.pinned || res ? '' : ' auto'}${on ? ' on' : ''}${under && d.zone === 'top' ? ' behind' : ''}`}>
      {a.holder && res && a.holder.parts.map((x, i) => <rect key={i} className="holder" {...q.r(x.rect)} rx={3} />)}
      <rect className="body" {...r} rx={5} />
      {d.zone === 'wall' ? <text className="wall-t" x={r.x + r.width / 2} y={r.y - fs * 0.7} fontSize={fs * 0.9}>{d.name}</text> : s2 > 5 && <text x={r.x + r.width / 2} y={r.y + r.height / 2} fontSize={s2} transform={vert ? `rotate(-90 ${r.x + r.width / 2} ${r.y + r.height / 2})` : undefined}>{d.name}</text>}
    </g>;
  };
  return <>
    <path className="mat" d={deskPath} data-h="desk" />
    <GridLayer g={g} q={q} sol={res} />
    {res && res.plates.map(x => { const r = q.r({ x: g.ox + x.i * g.p, y: g.oy + x.j * g.p, w: x.spec.nx * g.p, d: x.spec.ny * g.p }), on = ids.has(x.id); return <g key={x.id} data-h={`part:${x.id}`} className={`plate${on ? ' on' : ''}`}><rect {...r} />{p.labels && <text x={r.x + 8} y={r.y + fs * 0.95} fontSize={fs * 0.8}>{x.id}</text>}</g>; })}
    {p.mounts && res?.plates.filter(x => ids.has(x.id)).flatMap(x => x.screws.map(([i, j]) => <circle key={`${x.id}${i},${j}`} className="screw" cx={q.x(g.ox + i * g.p)} cy={q.y(g.oy + j * g.p)} r={4.5} />))}
    {D.cutouts.map(c => { const r = q.r(c); return <g key={c.id} data-h={`cutout:${c.id}`} className={`cut${p.other === c.id ? ' on' : ''}`}>{c.round ? <ellipse cx={r.x + r.width / 2} cy={r.y + r.height / 2} rx={r.width / 2} ry={r.height / 2} /> : <rect {...r} rx={3} />}</g>; })}
    {pr.obstacles.map(o => { const r = q.r(o), v = r.height > r.width * 1.6, s = Math.min(fs, (v ? r.height : r.width) / Math.max(4, o.name.length) * 1.7, (v ? r.width : r.height) * 0.7); return <g key={o.id} data-h={`obstacle:${o.id}`} className={`obs${p.other === o.id ? ' on' : ''}`}><rect {...r} rx={2} /><text x={r.x + r.width / 2} y={r.y + r.height / 2} fontSize={s} transform={v ? `rotate(-90 ${r.x + r.width / 2} ${r.y + r.height / 2})` : undefined}>{o.name}</text></g>; })}
    {devs.filter(x => (under ? x.d.zone !== 'under' : x.d.zone === 'under')).map(deviceEl)}
    {shapes.map(({ c, fill, line }) => <g key={c.id} data-h={`part:${c.id}`} className={`chan k-${c.spec.kind}${ids.has(c.id) ? ' on' : ''}${p.cable && !c.cables.includes(p.cable) ? ' dim' : ''}${pr.locks.some(l => l.cables.some(i => c.cables.includes(i)) && l.cells.some(x => c.cells.some(y => x[0] === y[0] && x[1] === y[1]))) ? ' locked' : ''}`}><path className="fill" d={fill} /><path className="line" d={line} /></g>)}
    {wires.map(w => { const dim = p.cable ? p.cable !== w.c.id : false; return <g key={w.c.id} data-h={`cable:${w.c.id}`} className={`wire${p.cable === w.c.id ? ' on' : ''}${dim ? ' dim' : ''}`} stroke={w.c.color} strokeWidth={Math.max(3, w.c.diameter * 0.75)}>{p.cable === w.c.id && <path className="halo" d={`${w.from}${w.mid}${w.to}`} />}<path className="free" d={w.from} /><path d={w.mid} /><path className="free" d={w.to} /></g>; })}
    {p.mounts && [...(res?.channels ?? []), ...(res?.holders ?? [])].filter(c => ids.has(c.id)).flatMap(c => c.snaps.map(([i, j]) => <circle key={`${c.id}${i},${j}`} className="snap" cx={q.x(g.ox + (i + 0.5) * g.p)} cy={q.y(g.oy + (j + 0.5) * g.p)} r={8} />))}
    {devs.filter(x => (under ? x.d.zone === 'under' : x.d.zone !== 'under')).map(deviceEl)}
    {p.labels && shapes.map(({ c, at }) => <text key={c.id} className={`tag${ids.has(c.id) ? ' on' : ''}`} x={at[0]} y={at[1]} fontSize={fs * 0.74}>{c.id}</text>)}
    {p.mode === 'edit' && pr.avoid.map(z => <rect key={z.id} data-h={`avoid:${z.id}`} className={`avoid${p.other === z.id ? ' on' : ''}`} {...q.r(z)} />)}
    {p.rats && pr.cables.map(c => { const e = [c.from, c.to].map(x => { const d = pr.devices.find(y => y.id === x.device), a = d && deviceNow(d, sol), o = d?.ports.find(y => y.id === x.port); return d && a && o ? portWorld(d, o, a.rect, a.rot) : null; }); if (!e[0] || !e[1]) return null; const on = p.cable === c.id, m: [number, number][] = [[e[0].x, e[0].y], ...c.via.map(([i, j]): [number, number] => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p]), [e[1].x, e[1].y]]; return <g key={c.id} data-h={`cable:${c.id}`} className={`rat${on ? ' on' : ''}${p.cable && !on ? ' dim' : ''}`} stroke={c.color}><path className="hit" d={path(m.map(x => [x[0], x[1], 0]), q)} /><path d={path(m.map(x => [x[0], x[1], 0]), q)} />{on && c.via.map(([i, j]) => <circle key={`${i},${j}`} cx={q.x(g.ox + (i + 0.5) * g.p)} cy={q.y(g.oy + (j + 0.5) * g.p)} r={10} fill={c.color} />)}</g>; })}
    {p.ports && devs.map(({ d, a }) => <g key={d.id}>{d.ports.map(o => { const w = portWorld(d, o, a.rect, a.rot); return <circle key={o.id} data-h={`port:${d.id}:${o.id}`} className={`port${p.from === `${d.id}:${o.id}` ? ' from' : ''}`} cx={q.x(w.x)} cy={q.y(w.y)} r={9} fill={PORT_COLORS[o.kind]}><title>{`${d.name}: ${o.name}`}</title></circle>; })}</g>)}
    <g className="ruler" fontSize={fs * 0.8}>
      {ticks(D.width).map(({ v, big, n }) => <g key={n}><path d={`M${q.x(v)} ${D.depth + 6}v${big ? 11 : 5}`} />{big && <text x={q.x(v)} y={D.depth + 20 + fs * 0.6}>{n}{inch ? '″' : ''}</text>}</g>)}
      {ticks(D.depth).map(({ v, big, n }) => <g key={n}><path d={`M-6 ${q.y(v)}h${big ? -11 : -5}`} />{big && <text x={-22} y={q.y(v)} style={{ textAnchor: 'end' }}>{n}{inch ? '″' : ''}</text>}</g>)}
      <text className="side" x={D.width / 2} y={D.depth + 34 + fs * 1.6} fontSize={fs}>{t('PRZÓD, tu siedzisz', 'FRONT, you sit here')}</text>
      <text className="side" x={D.width / 2} y={-14} fontSize={fs}>{t('TYŁ', 'BACK')}</text>
      <text className="side" x={0} y={-14} fontSize={fs} style={{ textAnchor: 'start' }}>{under ? t('prawa strona biurka', 'right side of the desk') : t('lewa strona biurka', 'left side of the desk')}</text>
      <text className="side" x={D.width} y={-14} fontSize={fs} style={{ textAnchor: 'end' }}>{under ? t('lewa strona biurka', 'left side of the desk') : t('prawa strona biurka', 'right side of the desk')}</text>
    </g>
    {p.children}
  </>;
}
