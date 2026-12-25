import { useEffect, useMemo, useRef, useState } from 'react';
import { placedNow } from '../engine/devices';
import { instructions, type Step } from '../engine/instructions';
import { shopLength, shortage } from '../engine/lengths';
import { printBeds } from '../engine/printbeds';
import type { BomRow, Issue, Solution } from '../engine/types';
import { useSolution, useStale, useStore, withGrid, type View } from '../state/store';
import { getSystem } from '../systems';
import type { SystemPack } from '../systems/types';
import { More } from './fields';
import { useUnits } from './units';
import { Icon } from './icons';
import { Reveal } from './motion';
import { PlaceBox, placeInfo } from './Place';
import { Fact, Head, Issues, Item } from './Steps';
import { BundleBox, ChannelChoice } from './Wire';
export const SECTIONS: [BomRow['group'][], string][] = [[['straight', 'joints'], 'Channels'], [['spools'], 'Spools for spare cable'], [['holders', 'mounts', 'buy'], 'Holders and fixings'], [['plates'], 'Plates']];
export const kg = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);
/** Ta część rozmiaru, której nie ma jeszcze w nazwie. */
export const rest = (r: BomRow, name: string) => r.info.size.split(' ').filter(q => q !== 'MU' && !name.replace(/ /g, '').includes(q)).join(' ');
export function Thumb({ row, pack }: { row: BomRow; pack: SystemPack }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let on = true; void import('../three/thumbs').then(m => m.thumb(row, pack)).then(u => { if (on) setSrc(u); }); return () => { on = false; }; }, [row.key, pack]);
  return <span className="thumb">{src && <img src={src} alt="" />}</span>;
}
const uniq = (l: Issue[]) => l.filter((a, i) => l.findIndex(b => b.code === a.code && b.text === a.text) === i).sort((a, b) => ['error', 'warn', 'info'].indexOf(a.level) - ['error', 'warn', 'info'].indexOf(b.level));
/** Stan przed układem: trwa liczenie, brak wyniku albo wynik sprzed zmian. Zwraca null, gdy układ jest gotowy. */
function Waiting({ title }: { title: string }) {
  const { running, progress, result, project: pr } = useStore(), { cancel } = useStore.getState();
  if (running) return <><Head title="Routing cables">{`Looking for the best routes. Cables: ${pr.cables.length}.`}</Head><div className="calc"><output>{Math.round(progress * 100)}%</output><div className="bar" role="progressbar" aria-label="Routing progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} /></div><button className="second" onClick={cancel}>Stop</button></div></>;
  return <Head title={title}>{!pr.cables.length ? 'There are no cables to route yet. Add one in the Cables step.' : !result ? 'Everything is ready to route the cables.' : 'The project has changed, so the previous layout and part list are out of date.'}</Head>;
}
function Variants() {
  const { result, variant, project: pr } = useStore(), lean = pr.rules.minimalGrid, set = useStore(s => s.set), list = result!.solutions;
  return <div className="variants" role="radiogroup" aria-label="Variants">{list.map((s, i) => <button key={s.id} role="radio" aria-checked={i === variant} onClick={() => set({ variant: i, sel: null, stepId: null })}><i aria-hidden="true" /><span>{s.title}</span><b>{kg(withGrid(s, lean).metrics.filament)}</b></button>)}</div>;
}
/** Zostawia płytki tylko pod kanałami, uchwytami i szpulami. Trasy się nie zmieniają, więc wynik widać od razu, a pełną siatkę da się przywrócić. */
function Simplify({ sol }: { sol: Solution }) {
  const { edit, set } = useStore.getState(), both = useStore(s => s.result?.solutions[s.variant]), full = both?.lean ? both.twin : both, lean = both?.lean ? both : both?.twin, less = full && lean ? full.metrics.filament - lean.metrics.filament : 0;
  if (!full || !lean || (!sol.lean && less < 1)) return null;
  const put = (v: boolean) => { edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } })); set({ sel: null, stepId: null, ...(useStore.getState().view === 'top' ? { view: 'bottom' as const } : {}) }); };
  if (sol.lean) return <p className="note">The grid is only where it holds something. <button className="link" onClick={() => put(false)}>Restore the full grid</button></p>;
  return <div className="simplify"><button className="second" onClick={() => put(true)}>Simplify the grid</button><p className="note">{`Removes plates that hold nothing. About ${kg(less)} less filament.`}</p></div>;
}
/** Kabla idącego po blacie nie widać od spodu, a kabla w kanale z góry. */
const seen = (r: Solution['routes'][number]): { view?: View } => { const { view, project: p } = useStore.getState(); if (view === '3d') return {}; const over = r.direct && r.why !== 'near' && r.startFree.some(q => q[2] > p.desk.thickness); return over ? { view: 'top' } : r.nodes.length ? { view: 'bottom' } : {}; };
export function CableList({ sol }: { sol: Solution }) {
  const { len, metres } = useUnits(), { project: pr, sel } = useStore(), { set, addLock, clearLocks, solve } = useStore.getState();
  return <ul className="list" aria-label="Cables">{pr.cables.map(c => {
    const r = sol.routes.find(q => q.id === c.id), f = sol.failed.find(q => q.cable === c.id), on = sel?.t === 'cable' && sel.id === c.id, locked = pr.locks.some(l => l.cables.includes(c.id)), k = r ? shortage(c, r.length, pr.rules.slack) : 0;
    const lock = () => { if (locked) clearLocks(c.id); else addLock({ kind: 'cable', cables: [c.id], cells: r!.nodes, w: sol.width }); solve(); set({ sel: { t: 'cable', id: c.id } }); };
    return <Item key={c.id} dash={c.color} name={c.name} bad={!!f || k === 2} info={f ? 'no route' : k === 2 ? `${len(r!.needed - c.owned!)} short` : k ? 'only just' : c.owned === null ? `buy ${metres(shopLength(r!.needed))}` : metres(c.owned)} on={on} pick={() => set({ sel: on ? null : { t: 'cable', id: c.id }, ...(!on && r ? seen(r) : {}) })}>
      {f && <Issues list={[f.issue]} />}{r && <dl className="facts"><Fact k="Needed with slack" v={len(r.needed)} />{c.owned === null ? <Fact k="Buy at least" v={metres(shopLength(r.needed))} /> : <Fact k="You have" v={metres(c.owned)} />}{r.coil && <Fact k={r.coil.spools.length ? `On ${r.coil.spools.length > 1 ? 'spools' : 'spool'} ${r.coil.spools.map(q => q.id).join(', ')}` : 'To coil up'} v={len(r.coil.spare - r.coil.left)} />}{r.direct ? <Fact k="Route" v={r.why === 'near' ? 'direct, no channel' : 'outside the channels'} /> : <><Fact k="In channels" v={len(r.channelLength)} /><Fact k="Bends" v={r.bends} /></>}</dl>}
      {r && r.nodes.length > 0 && <button className="quiet strong" onClick={lock}>{locked ? 'Unlock route' : 'Lock this route'}</button>}
    </Item>; })}</ul>;
}
/** Sprzęt pod blatem i to, kto wybiera jego miejsce. */
export function UnderList({ sol }: { sol: Solution }) {
  const { project: pr, sel } = useStore(), set = useStore(s => s.set), l = pr.devices.filter(d => d.zone === 'under' && placedNow(d, sol)); if (!l.length) return null;
  return <section><h2>Devices under the desk</h2><ul className="list">{l.map(d => { const on = sel?.t === 'device' && sel.id === d.id; return <Item key={d.id} name={d.name} info={placeInfo(d)} on={on} pick={() => set({ sel: on ? null : { t: 'device', id: d.id }, ...(on ? {} : { view: 'bottom' as const }) })}><PlaceBox d={d} /></Item>; })}</ul><p className="note">Want something elsewhere? Choose an area or drag it on the drawing.</p></section>;
}
export function LayoutPanel({ narrow = false }: { narrow?: boolean }) {
  const { running, result, project: pr, sel } = useStore(), sol = useSolution(), stale = useStale(), { set, clearLocks, solve } = useStore.getState(), [more, setMore] = useState(false), [place, setPlace] = useState(false), [cables, setCables] = useState(false);
  // sprzęt pod blatem lub kabel wskazany na rysunku otwiera swoją listę
  useEffect(() => { if (sel?.t === 'device') setPlace(true); if (sel?.t === 'cable') setCables(true); }, [sel]);
  if (running || !result || stale) return <Waiting title="Layout" />;
  if (!sol) return <><Head title="No layout found" /><Issues list={result.issues} /></>;
  const m = sol.metrics, issues = uniq([...sol.failed.map(f => f.issue), ...sol.issues]), infos = issues.filter(i => i.level === 'info'), n = sol.routes.length, part = sel?.t === 'parts' ? sol.bom.find(r => (sel.key ? r.key === sel.key : sel.ids.some(i => r.ids.includes(i)))) : null;
  const said = sol.ok ? (n === 1 ? 'The cable has a route.' : `All ${n} cables have a route.`) : sol.failed.length ? `Cables without a route: ${sol.failed.length} of ${pr.cables.length}.` : 'This layout needs the fixes described below.';
  const shown = part && <div className="picked"><b>{part.info.name}</b><span>{sel?.t === 'parts' && sel.ids.length === 1 ? sel.ids[0] : `${part.qty}×`}</span><button className="link" onClick={() => set({ step: 'parts', sel: { t: 'parts', ids: part.ids, key: part.key } })}>See in the part list</button></div>;
  const list = <More title={`Cables and lengths (${pr.cables.length})`} on={cables} toggle={setCables}><CableList sol={sol} /></More>;
  const change = <More title="Change the layout" on={place} toggle={setPlace}><section><span className="lab">Variants and filament</span><Variants /></section><UnderList sol={sol} /><ChannelChoice short /><BundleBox short /></More>;
  const notes = (l: Issue[]) => l.length > 0 && <More title={`Notes (${l.length})`}><Issues list={l} /></More>;
  if (narrow) return <div className="phone-sum"><div className="ps-t"><div><h1>Best layout found</h1><p>{`${m.parts} parts`}, {kg(m.filament)}</p></div><button className="second" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Less' : 'Details'}</button></div><Issues list={issues.filter(i => i.level === 'error')} /><Simplify sol={sol} />{shown}<Reveal open={more}><p className="note">{said}</p><Issues list={issues.filter(i => i.level === 'warn')} /><div className="mores">{list}{change}{notes(infos)}</div></Reveal></div>;
  return <>
    <Head title="Best layout found">{said} {`To print: ${m.parts} parts, about ${kg(m.filament)} of filament.`}</Head>
    <Issues list={issues.filter(i => i.level === 'error')} />
    {shown}<Issues list={issues.filter(i => i.level === 'warn')} />
    {pr.locks.length > 0 && <p className="note">{`Locked sections: ${pr.locks.length}.`} <button className="link" onClick={() => { clearLocks(); solve(); }}>Unlock and route again</button></p>}
    <Simplify sol={sol} />
    <div className="mores">{list}{change}
      {notes(infos)}</div>
  </>;
}
function Count({ label, n, of, set }: { label: string; n: number; of: number; set: (n: number) => void }) {
  return <div className="count"><label className="check"><input type="checkbox" checked={n >= of} ref={e => { if (e) e.indeterminate = n > 0 && n < of; }} onChange={() => set(n >= of ? 0 : of)} /><span>{label}</span></label>{of > 1 && <span className="stepper"><button aria-label={`${label}: fewer`} disabled={n <= 0} onClick={() => set(n - 1)}><Icon n="minus" size={14} /></button><output>{Math.min(n, of)}/{of}</output><button aria-label={`${label}: more`} disabled={n >= of} onClick={() => set(n + 1)}><Icon n="plus" size={14} /></button></span>}</div>;
}
const span = (r: BomRow) => { const p = r.thumb.plate, c = r.thumb.channel; return p ? p.nx * p.ny : c ? (c.len ?? 0.5) : 0; };
export const inOrder = (l: BomRow[]) => [...l].sort((a, b) => span(b) - span(a));
export function PartsPage() {
  const { project: pr, sel, running } = useStore(), sol = useSolution(), stale = useStale(), { set, mark } = useStore.getState(), pack = getSystem(pr.system);
  const cur = sel?.t === 'parts' ? sel.key ?? sol?.bom.find(r => sel.ids.some(i => r.ids.includes(i)))?.key ?? null : null;
  if (running || !sol || stale) return <div className="page wait"><Waiting title="Parts" /></div>;
  const qty = (f: (r: BomRow) => boolean) => sol.bom.filter(f).reduce((a, r) => a + r.qty, 0), prints = qty(r => r.group !== 'buy' && r.group !== 'mounts'), snaps = qty(r => r.group === 'mounts'), screws = qty(r => !!r.thumb.screw), own = sol.bom.filter(r => r.group !== 'buy'), total = own.reduce((a, r) => a + r.qty, 0), done = own.reduce((a, r) => a + Math.min(r.qty, pr.progress[r.key]?.printed ?? 0), 0);
  return <div className="page">
    <Head title={`${prints} prints, ${snaps} connectors, ${screws} screws`}>{`About ${kg(sol.metrics.filament)} of filament. Click a part for its settings and where to find it.`}{done > 0 && ` ${`Printed: ${done} of ${total}.`}`}</Head>
    {SECTIONS.map(([gs, name]) => { const l = inOrder(sol.bom.filter(r => gs.includes(r.group))); if (!l.length) return null; return <section key={name}><h2>{name}{!gs.includes('mounts') && <span>{l.reduce((a, r) => a + r.qty, 0)} {gs.includes('spools') ? 'pcs' : 'pcs, same scale'}</span>}</h2><ul className="tiles">{l.flatMap(r => { const i = r.info, nm = i.name, p = pr.progress[r.key] ?? { printed: 0, mounted: 0 }, on = cur === r.key, buy = r.group === 'buy', sub = [rest(r, nm), buy ? 'to buy' : kg(r.mass * r.qty)].filter(Boolean).join(', ');
      return [<li key={r.key} className={`tile${on ? ' on' : ''}`}><button aria-expanded={on} onClick={() => set({ sel: on ? null : { t: 'parts', ids: r.ids, key: r.key } })}><Thumb row={r} pack={pack} /><b className="qty">{p.printed >= r.qty && <Icon n="ok" size={16} />}{r.qty}×</b><span className="nm">{nm}</span><span className="sub">{sub}</span></button></li>,
        on && <li key={`${r.key}+`} className="detail"><div className="d-l"><h3>{nm}</h3>{r.ids.length > 0 && <p className="mono">{[...new Set(r.ids)].join(', ')}</p>}<Count label={buy ? 'Bought' : 'Printed'} n={p.printed} of={r.qty} set={n => mark(r.key, 'printed', n)} /><Count label="Mounted" n={p.mounted} of={r.qty} set={n => mark(r.key, 'mounted', n)} /><button className="quiet strong" onClick={() => set({ step: 'layout', view: 'bottom' })}>Show on the drawing</button></div>
          {i.settings.length > 0 && <div><h4>Generator settings</h4><dl className="facts mono-k">{i.settings.map(([a, b]) => <Fact key={a} k={a} v={b} />)}</dl></div>}
          <div className="d-r"><h4>Where to find it</h4><p>{i.where}</p><h4>{buy ? 'Tip' : 'Printing'}</h4><p>{i.print}</p>{i.author && <><h4>Author and licence</h4><p>{i.author}. {i.licence}.</p></>}{r.mass > 0 && <><h4>Mass of one</h4><p>about {r.mass < 10 ? r.mass.toFixed(1) : Math.round(r.mass)} g</p></>}<h4>Dimension certainty</h4><p>{i.certainty === 'measured' ? 'Measured.' : i.certainty === 'documented' ? 'From documentation or source code, not checked on a print.' : 'Assumed.'}</p></div></li>]; })}</ul></section>; })}
    <section><h2>Print beds</h2><BedList sol={sol} /></section>
    <p className="legal">Unofficial tool, not affiliated with MultiBuild.</p>
  </div>;
}
export function BedList({ sol, plain }: { sol: Solution; plain?: boolean }) {
  const { len } = useUnits(), pr = useStore(s => s.project), sel = useStore(s => s.sel), set = useStore(s => s.set), P = pr.printer, beds = useMemo(() => printBeds(sol.bom, P), [sol, P]), cur = !plain && sel?.t === 'parts' ? sel.key ?? null : null;
  const same: { b: (typeof beds)[number]; n: number; from: number }[] = []; beds.forEach((b, i) => { const k = JSON.stringify(b), l = same[same.length - 1]; if (l && JSON.stringify(l.b) === k) l.n++; else same.push({ b, n: 1, from: i + 1 }); });
  return <><p className="note">{`${beds.length} beds of ${len(P.x)} × ${len(P.y)}. This is a suggestion; your slicer may arrange them differently.`}</p>
    <div className="beds">{same.map(({ b, n, from }) => { const c = new Map<string, number>(); b.items.forEach(i => { const k = `${i.name}${i.label === 'Part' ? '' : `, ${i.label.toLowerCase()}`}`; c.set(k, (c.get(k) ?? 0) + 1); }); return <figure key={from}><svg viewBox={`0 0 ${P.x} ${P.y}`} role="img" aria-label={`Bed ${from}`}><rect className="bed" width={P.x} height={P.y} />{b.items.map((i, k) => { const cx = P.x / 2, cy = P.y / 2; return <rect key={k} className={`it${/^P/.test(i.key) ? ' black' : ''}${cur === i.key ? ' on' : ''}`} onClick={() => { const r = sol.bom.find(q => q.key === i.key)!; set({ sel: { t: 'parts', ids: r.ids, key: r.key } }); }} {...(b.diagonal ? { x: cx - i.w / 2, y: cy - i.d / 2, width: i.w, height: i.d, transform: `rotate(-45 ${cx} ${cy})` } : { x: i.x, y: P.y - i.y - i.d, width: i.w, height: i.d })} rx={2} />; })}</svg><figcaption><b>{n > 1 ? `Beds ${from}–${from + n - 1}` : `Bed ${from}`}</b>{[...c].slice(0, 5).map(([k, v]) => <span key={k}>{v}× {k}</span>)}{c.size > 5 && <span>{`and ${c.size - 5} more`}</span>}</figcaption></figure>; })}</div></>;
}
export const PHASES: Record<Step['phase'], string> = { prepare: 'Preparation', plates: 'Plates', devices: 'Devices', bases: 'Channel bases', cables: 'Cables', lids: 'Lids', hide: 'Spare cable and drops', check: 'Final check' };
/** Części potrzebne w jednym kroku: numery z kroku plus łączniki i wkręty, które do nich należą. */
export function needed(s: Step, sol: Solution): { r: BomRow; n: number }[] {
  if (s.phase === 'cables' || s.phase === 'lids') return []; const has = new Set(s.ids), out: { r: BomRow; n: number }[] = [];
  const screws = sol.plates.filter(p => has.has(p.id)).reduce((a, p) => a + p.screws.length, 0), snaps = [...sol.channels, ...sol.holders, ...sol.spools].filter(c => has.has(c.id)).reduce((a, c) => a + c.snaps.length, 0);
  for (const r of sol.bom) { const n = r.key === 'screw' ? screws : r.key === 'snap' ? snaps : r.ids.filter(i => has.has(i)).length; if (n) out.push({ r, n }); }
  return out.sort((a, b) => Number(a.r.ids.length === 0) - Number(b.r.ids.length === 0) || span(b.r) - span(a.r));
}
const label = (r: BomRow) => { const p = r.thumb.plate, c = r.thumb.channel; return p ? `${p.nx}×${p.ny}` : c ? r.info.size.replace(/ H\d+$/, '') : r.thumb.spool ? `spool ${r.info.size}` : r.thumb.snap ? 'connector' : r.thumb.screw ? `screw ${r.info.size}` : r.thumb.drop ? r.info.name : 'holder'; };
export const Needs = ({ s, sol, pack }: { s: Step; sol: Solution; pack: SystemPack }) => { const l = needed(s, sol); return l.length ? <ul className="needs" aria-label="Parts needed">{l.map(({ r, n }) => <li key={r.key}><Thumb row={r} pack={pack} /><span><b>{n}×</b> {label(r)}</span></li>)}</ul> : null; };
export function useAssembly() {
  const { project: pr, stepId } = useStore(), sol = useSolution(), { set, mark } = useStore.getState(), steps = useMemo(() => (sol ? instructions(pr, sol, getSystem(pr.system)) : []), [sol, pr.desk, pr.devices, pr.cables]), key = (id: string) => `krok:${id}`, ok = (s: Step) => !!pr.progress[key(s.id)]?.mounted, n = Math.max(0, steps.findIndex(s => s.id === stepId));
  const go = (i: number) => { const s = steps[i]; if (s) set({ stepId: s.id, sel: null, ...(useStore.getState().view === 'top' ? { view: 'bottom' as const } : {}) }); };
  return { pr, sol, steps, ok, n, go, done: () => { mark(key(steps[n].id), 'mounted', 1); go(n + 1); }, undo: (s: Step) => mark(key(s.id), 'mounted', ok(s) ? 0 : 1) };
}
export const Segments = () => { const { steps, ok, n, go } = useAssembly(); return <div className="segs" role="group" aria-label="Assembly steps">{steps.map((s, i) => <button key={s.id} className={ok(s) || i < n ? 'ok' : ''} aria-current={i === n ? 'step' : undefined} aria-label={`Step ${i + 1}: ` + s.title} title={`${i + 1}. ${s.title}`} onClick={() => go(i)} />)}</div>; };
export function AssemblyPanel({ part }: { part?: 'top' | 'text' | 'nav' }) {
  const { msg } = useUnits(), { pr, sol, steps, ok, n, go, done, undo } = useAssembly(), { running } = useStore(), stale = useStale(), s = steps[n], all = part === undefined, ph = PHASES, pack = getSystem(pr.system), [list, setList] = useState(false);
  // Po powrocie zaczynamy od pierwszego nieskończonego kroku.
  useEffect(() => { if (!useStore.getState().stepId && steps.length) { const i = steps.findIndex(x => !ok(x)); go(i < 0 ? steps.length - 1 : i); } }, [steps]);
  // następny krok zaczyna się od tytułu, także gdy przycisk był niżej niż ekran
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const el = box.current?.closest('.scrolls'); if (el) el.scrollTop = 0; }, [s?.id]);
  if (running || !sol || stale || !s) return part && part !== 'text' ? null : <Waiting title="Assembly" />;
  const finished = steps.every(ok), nav = <div className="step-nav"><button className="second" disabled={n === 0} onClick={() => go(n - 1)}>Back</button>{!(finished && n === steps.length - 1) && <button className="primary" onClick={done}>{n === steps.length - 1 ? 'Finish' : 'Done'}</button>}</div>;
  return <>
    {(all || part === 'top') && <><div className="step-top"><span className="mono">{`Step ${n + 1} of ${steps.length}`}</span><Segments /></div><h1 className="step-h" key={s.id}>{s.title}</h1></>}
    {(all || part === 'text') && <div className="step-b" key={`b${s.id}`} ref={box}><Needs s={s} sol={sol} pack={pack} />{s.lines.map((l, i) => <p key={i}>{msg(l)}</p>)}{finished && n === steps.length - 1 && <p className="fin"><Icon n="ok" size={18} />All steps done.</p>}</div>}
    {(all || part === 'nav') && nav}
    {all && <div className="more-steps"><button className="quiet" aria-expanded={list} onClick={() => setList(!list)}>{list ? 'Hide the step list' : 'All steps'}</button><Reveal open={list}><ol className="steps">{steps.map((x, i) => <li key={x.id} value={i + 1}>{(i === 0 || steps[i - 1].phase !== x.phase) && <h3>{ph[x.phase]}</h3>}<div className={i === n ? 'on' : ''}><input type="checkbox" aria-label={`Step ${i + 1} done`} checked={ok(x)} onChange={() => undo(x)} /><button onClick={() => go(i)}><span className="mono">{i + 1}</span>{x.title}</button></div></li>)}</ol></Reveal></div>}
  </>;
}
