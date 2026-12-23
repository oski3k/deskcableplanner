import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import { cable as mkCable } from '../data/sample';
import { KIND_COLORS } from '../data/presets';
import { buildGrid, cellAt } from '../engine/grid';
import { DX, DY } from '../engine/util';
import type { Cable, Cell, ChannelInst, Project, Rect, Solution } from '../engine/types';
import { newId, useSolution, useStale, useStore } from '../state/store';
import { getSystem } from '../systems';
import { deviceNow, Drawing, projection } from './Drawing';
import { useT } from './i18n';

type Drag = { k: 'pan'; x: number; y: number; b: Box } | { k: 'move'; t: 'device' | 'cutout' | 'obstacle' | 'avoid'; id: string; dx: number; dy: number } | { k: 'cells'; on: boolean; done: Set<string> } | { k: 'rect'; a: [number, number]; b: [number, number]; act: 'erase' | 'restore' | 'avoid' } | { k: 'run'; run: Run; a: [number, number]; by: number } | null;
interface Box { x: number; y: number; w: number; h: number }
interface Run { cables: string[]; cells: Cell[]; d: number }

/** Prosty odcinek, do którego należy kanał, bez skrajnych pól: na nich muszą zmieścić się zakręty. */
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

export default function Plan() {
  const { t, len } = useT(), svg = useRef<SVGSVGElement>(null);
  const pr = useStore(s => s.project), step = useStore(s => s.step), view = useStore(s => s.view), sel = useStore(s => s.sel), tool = useStore(s => s.tool), tab = useStore(s => s.tab), sol = useSolution(), stale = useStale(), { set, edit } = useStore.getState();
  const pack = getSystem(pr.system), bottom = view === 'bottom', q = useMemo(() => projection(pr, bottom), [pr.desk.width, pr.desk.depth, bottom]), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, pack]);
  const res = step === 'result' && !stale, [box, setBox] = useState<Box | null>(null), [drag, setDrag] = useState<Drag>(null), [aspect, setAspect] = useState(1.6), [from, setFrom] = useState<[string, string] | null>(null);
  const touches = useRef(new Map<number, [number, number]>()), pinch = useRef<{ d: number; b: Box } | null>(null);
  const back = pr.devices.some(d => d.zone === 'wall') ? Math.max(70, pr.desk.wallGap + 50) : 50, fit: Box = { x: -90, y: -back, w: pr.desk.width + 140, h: pr.desk.depth + back + 90 };
  useEffect(() => { const ro = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width && height) setAspect(width / height); }); ro.observe(svg.current!); return () => ro.disconnect(); }, []);
  useEffect(() => setBox(null), [pr.desk.width, pr.desk.depth, bottom]);
  useEffect(() => { if (step !== 'cables') setFrom(null); }, [step]);
  const full = ((b: Box): Box => (b.w / b.h < aspect ? { x: b.x - (b.h * aspect - b.w) / 2, y: b.y, w: b.h * aspect, h: b.h } : { x: b.x, y: b.y - (b.w / aspect - b.h) / 2, w: b.w, h: b.w / aspect }))(fit), vb = box ?? full;
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [q.ux(p.x), q.uy(p.y)]; };
  const zoom = (k: number, cx: number, cy: number, b = vb) => { const w = Math.min(full.w * 2, Math.max(150, b.w * k)), f = w / b.w; setBox({ x: cx - (cx - b.x) * f, y: cy - (cy - b.y) * f, w, h: b.h * f }); };
  useEffect(() => { const el = svg.current!, f = (e: WheelEvent) => { e.preventDefault(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(el.getScreenCTM()!.inverse()); zoom(Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.003), p.x, p.y); }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); });

  const paint = (x: number, y: number, dr: Extract<Drag, { k: 'cells' }>) => { const c = cellAt(g, x, y); if (!c) return; const k = `${c[0]},${c[1]}`; if (dr.done.has(k)) return; dr.done.add(k); edit(p => ({ ...p, removed: dr.on ? p.removed.filter(r => r !== k) : p.removed.includes(k) ? p.removed : [...p.removed, k] }), 'paint'); };
  const list = (p: Project, k: 'device' | 'cutout' | 'obstacle' | 'avoid', id: string, f: <T extends { x: number; y: number }>(o: T) => T): Project => k === 'device' ? { ...p, devices: p.devices.map(o => (o.id === id ? f(o) : o)) } : k === 'cutout' ? { ...p, desk: { ...p.desk, cutouts: p.desk.cutouts.map(o => (o.id === id ? f(o) : o)) } } : k === 'obstacle' ? { ...p, obstacles: p.obstacles.map(o => (o.id === id ? f(o) : o)) } : { ...p, avoid: p.avoid.map(o => (o.id === id ? f(o) : o)) };
  const canMove = (k: string) => (k === 'cutout' && step === 'desk') || (k === 'obstacle' && step === 'grid') || (k === 'device' && step === 'devices') || (k === 'avoid' && step === 'cables');

  const connect = (dev: string, port: string) => {
    if (!from) { setFrom([dev, port]); return; }
    if (from[0] === dev) { setFrom(from[1] === port ? null : [dev, port]); return; }
    const a = pr.devices.find(d => d.id === from[0])!, b = pr.devices.find(d => d.id === dev)!, pa = a.ports.find(x => x.id === from[1])!, pb = b.ports.find(x => x.id === port)!;
    const swap = pa.dir === 'in' && pb.dir === 'out', [A, ap, B, bp] = swap ? [b, pb, a, pa] : [a, pa, b, pb];
    const kind = ap.kind === bp.kind ? ap.kind : ap.kind === 'video' || bp.kind === 'video' ? 'video' : 'data', name = `${bp.name} ${bp.kind.toUpperCase()}`;
    const tp = kind === 'power' ? (A.zone === 'wall' && B.strip ? 'strip-lead' : A.strip || A.zone === 'wall' ? (B.watts > 60 || B.template === 'monitor' ? 'c13' : 'flat') : 'dc') : kind === 'video' ? (/HDMI/i.test(ap.name + bp.name) ? 'hdmi' : 'dp') : kind === 'audio' ? 'audio' : /LAN|WAN/i.test(name + ap.name) ? 'lan' : /USB-C|Laptop/i.test(ap.name + bp.name) ? 'usbc' : 'usba';
    const id = newId('k', pr.cables), n = pr.cables.filter(c => c.kind === kind).length, cc: Cable = mkCable(tp, id, `${A.name} → ${B.name}`, `${A.id}.${ap.id}`, `${B.id}.${bp.id}`, { color: KIND_COLORS[kind][n % KIND_COLORS[kind].length] });
    edit(p => ({ ...p, cables: [...p.cables, cc] })); set({ sel: { t: 'cable', id } }); setFrom(null);
  };

  const down = (e: PE) => {
    if (e.button > 1) return; const s = svg.current!; try { s.setPointerCapture(e.pointerId); } catch { /* wskaźnik już zwolniony */ }
    touches.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.current.size === 2) { const [a, b] = [...touches.current.values()]; pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), b: vb }; setDrag(null); return; }
    const [x, y] = at(e), h = (e.target as Element).closest('[data-h]')?.getAttribute('data-h')?.split(':') ?? [''];
    if (step === 'grid' && tool !== 'select') { if (tool === 'erase' || tool === 'restore') { const d = { k: 'cells' as const, on: tool === 'restore', done: new Set<string>() }; setDrag(d); paint(x, y, d); } else setDrag({ k: 'rect', a: [x, y], b: [x, y], act: tool === 'erase-rect' ? 'erase' : 'restore' }); return; }
    if (step === 'cables' && tool === 'avoid') { setDrag({ k: 'rect', a: [x, y], b: [x, y], act: 'avoid' }); return; }
    if (step === 'cables' && tool === 'via' && sel?.t === 'cable') { const c = cellAt(g, x, y); if (c) edit(p => ({ ...p, cables: p.cables.map(o => (o.id !== sel.id ? o : { ...o, via: o.via.some(v => v[0] === c[0] && v[1] === c[1]) ? o.via.filter(v => v[0] !== c[0] || v[1] !== c[1]) : [...o.via, c] })) })); return; }
    if (h[0] === 'port') { connect(h[1], h[2]); return; }
    if (h[0] === 'device' || h[0] === 'cutout' || h[0] === 'obstacle' || h[0] === 'avoid') {
      set({ sel: { t: h[0], id: h[1] } });
      if (canMove(h[0])) { const r: Rect | undefined = h[0] === 'device' ? deviceNow(pr.devices.find(d => d.id === h[1])!, sol)?.rect : h[0] === 'cutout' ? pr.desk.cutouts.find(c => c.id === h[1]) : h[0] === 'obstacle' ? pr.obstacles.find(c => c.id === h[1]) : pr.avoid.find(c => c.id === h[1]); if (r) setDrag({ k: 'move', t: h[0], id: h[1], dx: x - r.x, dy: y - r.y }); }
      return;
    }
    if (h[0] === 'cable' || h[0] === 'part') {
      set({ sel: h[0] === 'cable' ? { t: 'cable', id: h[1] } : { t: 'parts', ids: [h[1]] } });
      const under = cellAt(g, x, y), c = res ? sol?.channels.find(o => (h[0] === 'part' ? o.id === h[1] : under && o.cells.some(n => n[0] === under[0] && n[1] === under[1]))) : undefined, run = c && sol && runOf(sol, c); if (run && window.innerWidth >= 760) setDrag({ k: 'run', run, a: [x, y], by: 0 }); else setDrag({ k: 'pan', x: e.clientX, y: e.clientY, b: vb }); return;
    }
    set({ sel: null }); setDrag({ k: 'pan', x: e.clientX, y: e.clientY, b: vb });
  };
  const move = (e: PE) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.current && touches.current.size === 2) { const [a, b] = [...touches.current.values()], c = pinch.current, r = svg.current!.getBoundingClientRect(), mx = ((a[0] + b[0]) / 2 - r.left) / r.width, my = ((a[1] + b[1]) / 2 - r.top) / r.height; zoom(c.d / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), c.b.x + mx * c.b.w, c.b.y + my * c.b.h, c.b); return; }
    if (!drag) return; const [x, y] = at(e);
    if (drag.k === 'pan') { const r = svg.current!.getBoundingClientRect(), k = drag.b.w / r.width; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3) setBox({ ...drag.b, x: drag.b.x - (e.clientX - drag.x) * k, y: drag.b.y - (e.clientY - drag.y) * k }); }
    else if (drag.k === 'cells') paint(x, y, drag);
    else if (drag.k === 'rect') setDrag({ ...drag, b: [x, y] });
    else if (drag.k === 'run') { const w = sol?.width ?? 1, m = drag.run.d === 0 ? y - drag.a[1] : x - drag.a[0]; setDrag({ ...drag, by: Math.round(m / (g.p * w)) * w }); }
    else { const nx = snap(x - drag.dx), ny = snap(y - drag.dy), rot = deviceNow(pr.devices.find(d => d.id === drag.id) ?? pr.devices[0], sol)?.rot; edit(p => list(p, drag.t, drag.id, o => (o.x === nx && o.y === ny ? o : { ...o, x: nx, y: ny, ...(drag.t === 'device' ? { pinned: true, ...(rot !== undefined ? { rot } : {}) } : {}) })), `move${drag.id}`); }
  };
  const up = (e: PE) => {
    touches.current.delete(e.pointerId); if (touches.current.size < 2) pinch.current = null;
    if (drag?.k === 'rect') {
      const r = { x: Math.min(drag.a[0], drag.b[0]), y: Math.min(drag.a[1], drag.b[1]), w: Math.abs(drag.a[0] - drag.b[0]), d: Math.abs(drag.a[1] - drag.b[1]) };
      if (drag.act === 'avoid') { if (r.w > 10 && r.d > 10) { const id = newId('z', pr.avoid); edit(p => ({ ...p, avoid: [...p.avoid, { id, name: t('Obszar', 'Area') + ` ${p.avoid.length + 1}`, cables: [], x: snap(r.x), y: snap(r.y), w: snap(r.w), d: snap(r.d) }] })); set({ sel: { t: 'avoid', id }, tool: 'select' }); } }
      else { const hit: string[] = []; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const X = g.ox + (i + 0.5) * g.p, Y = g.oy + (j + 0.5) * g.p; if (X > r.x && X < r.x + r.w && Y > r.y && Y < r.y + r.d) hit.push(`${i},${j}`); } const H = new Set(hit); edit(p => ({ ...p, removed: drag.act === 'erase' ? [...new Set([...p.removed, ...hit])] : p.removed.filter(k => !H.has(k)) })); }
    }
    if (drag?.k === 'run' && drag.by) { const { run, by } = drag; useStore.getState().addLock({ kind: 'run', cables: run.cables, cells: shift(run, by), w: sol?.width ?? 1 }); useStore.getState().solve(); }
    setDrag(null);
  };
  const shift = (r: Run, by: number): Cell[] => r.cells.map(([i, j]) => (r.d === 0 ? [i, j + by] : [i + by, j]));

  const parts = useMemo(() => new Set(sel?.t === 'parts' ? (sel.key && !sel.ids.length ? sol?.bom.find(b => b.key === sel.key)?.ids ?? [] : sel.ids) : []), [sel, sol]);
  const ghost = drag?.k === 'run' && drag.by ? shift(drag.run, drag.by).map(([i, j]) => q.r({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p * (sol?.width ?? 1), d: g.p * (sol?.width ?? 1) })) : [];
  const rect = drag?.k === 'rect' ? q.r({ x: Math.min(drag.a[0], drag.b[0]), y: Math.min(drag.a[1], drag.b[1]), w: Math.abs(drag.a[0] - drag.b[0]), d: Math.abs(drag.a[1] - drag.b[1]) }) : null;
  const fp = from && (() => { const d = pr.devices.find(o => o.id === from[0]); return d ? `${d.name}: ${d.ports.find(o => o.id === from[1])?.name}` : ''; })();
  const other = sel && (sel.t === 'cutout' || sel.t === 'obstacle' || sel.t === 'avoid') ? sel.id : null;
  void DX; void DY;
  return <div className="plan">
    <svg ref={svg} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" className={`tool-${tool} step-${step}${drag ? ' dragging' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label={bottom ? t('Rysunek biurka od spodu', 'Desk drawing from below') : t('Rysunek biurka z góry', 'Desk drawing from above')}>
      <defs><pattern id="hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" className="h0" /><rect width="5" height="12" className="h1" /></pattern></defs>
      <Drawing pr={pr} pack={pack} sol={stale && step === 'result' ? null : sol} bottom={bottom} mode={res ? 'result' : 'edit'} ids={parts} cable={sel?.t === 'cable' ? sel.id : null} device={sel?.t === 'device' ? sel.id : null} other={other} from={from?.join(':')} ports={step === 'cables' || (step === 'devices' && sel?.t === 'device')} rats={step === 'cables'} labels={res} mounts={res && (tab === 'assembly' || parts.size > 0)} t={t}>
        {ghost.map((r, i) => <rect key={i} className="ghost" {...r} />)}{rect && <rect className={`band ${drag?.k === 'rect' ? drag.act : ''}`} {...rect} />}
      </Drawing>
    </svg>
    <div className="zoom"><button aria-label={t('Przybliż', 'Zoom in')} onClick={() => zoom(0.75, vb.x + vb.w / 2, vb.y + vb.h / 2)}>+</button><button aria-label={t('Oddal', 'Zoom out')} onClick={() => zoom(1.33, vb.x + vb.w / 2, vb.y + vb.h / 2)}>−</button><button onClick={() => setBox(null)}>{t('Całość', 'Fit')}</button></div>
    {step === 'cables' && <p className="hint">{tool === 'via' ? t('Klikaj pola, przez które kabel ma przejść.', 'Click the cells this cable must pass through.') : tool === 'avoid' ? t('Zaznacz prostokąt, którego kable mają unikać.', 'Draw a rectangle for cables to avoid.') : fp ? t(`Od „${fp}”. Teraz kliknij drugi port.`, `From “${fp}”. Now click the second port.`) : t('Kliknij kropkę portu, a potem drugą, żeby połączyć je kablem.', 'Click a port dot, then another, to join them with a cable.')}</p>}
    {res && drag?.k === 'run' && <p className="hint">{drag.by ? t(`Przesunięcie o ${len(Math.abs(drag.by) * g.p)}. Puść, a reszta ułoży się od nowa.`, `Moved by ${len(Math.abs(drag.by) * g.p)}. Release to re-route the rest.`) : t('Przeciągnij odcinek, żeby go przesunąć i zablokować.', 'Drag this section to move and lock it.')}</p>}
  </div>;
}
