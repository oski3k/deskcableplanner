import { Credit } from './Credit';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { gaps } from '../data/gaps';
import { placedNow } from '../engine/devices';
import { isOldTick, isStep, layoutPrint, mountKey, stepKeys } from '../engine/imprint';
import { instructions, type Step } from '../engine/instructions';
import { isHop } from '../engine/lengths';
import type { BomRow, Cable, Issue, Progress, Project, Solution } from '../engine/types';
import { backToBuilt, useSolution, useStale, useStore, useWayBack, withGrid, type View } from '../state/store';
import { getSystem } from '../systems';
import type { SystemPack } from '../systems/types';
import { More } from './fields';
import { useUnits } from './units';
import { Icon } from './icons';
import { Reveal } from './motion';
import { AutoPlace, isBrick, LengthPick, PlaceBox, placeInfo } from './Place';
import { PartDraw } from './PartDraw';
import { PlateDraw } from './PlateDraw';
import { cableNeed, cableType, plainNote, settingsOf, shopping, trial, type Want } from './shopping';
import { useFeedback } from '../state/feedback';
import { Fact, Head, Issues, Item, SwapButton } from './Steps';
import { GetLink, partLinks } from './GetLink';
import { BundleBox, ChannelChoice } from './Wire';
export const SECTIONS: [BomRow['group'][], string][] = [[['straight', 'joints'], 'Channels'], [['spools'], 'Spools for spare cable'], [['holders', 'mounts'], 'Holders and connectors'], [['plates'], 'Plates']];
export const kg = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);
/** The part of the size that is not in the name yet. */
export const rest = (r: BomRow, name: string) => r.info.size.split(' ').filter(q => q !== 'MU' && !name.replace(/ /g, '').includes(q)).join(' ');
export function Thumb({ row, pack }: { row: BomRow; pack: SystemPack }) {
  const [src, setSrc] = useState</* undefined: still being made */ string | null | undefined>();
  useEffect(() => { let on = true; void import('../three/thumbs').then(m => m.thumb(row, pack)).catch(() => null).then(u => { if (on) setSrc(u); }); return () => { on = false; }; }, [row.key, pack]);
  return <span className="thumb">{src ? <img src={src} alt="" /> : src === null && <PartDraw row={row} pack={pack} />}</span>;
}
const uniq = (l: Issue[]) => l.filter((a, i) => l.findIndex(b => b.code === a.code && b.text === a.text) === i).sort((a, b) => ['error', 'warn', 'info'].indexOf(a.level) - ['error', 'warn', 'info'].indexOf(b.level));
/** The state before a layout: a computation is running, there is no result or the result is from before the changes. Returns null when the layout is ready. */
function Waiting({ title }: { title: string }) {
  const { running, progress, result, project: pr } = useStore(), { cancel } = useStore.getState();
  if (running) return <><Head title="Routing cables">{`Looking for the best routes. Cables: ${pr.cables.length}.`}</Head><div className="calc"><output>{Math.round(progress * 100)}%</output><div className="bar" role="progressbar" aria-label="Routing progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} /></div><button className="second" onClick={cancel}>Stop</button></div></>;
  return <Head title={title}>{!pr.cables.length ? 'There are no cables to route yet. Add one in the Cables step.' : !result ? 'Everything is ready to route the cables.' : 'The project has changed, so the previous layout and part list are out of date.'}</Head>;
}
/** Errors, warnings and notes of a layout, each once: the same in the list and in the comparison of variants. */
const issuesOf = (s: Solution) => uniq([...s.failed.map(f => f.issue), ...s.issues]);
const some = (n: number, one: string) => `${n || 'no'} ${one}${n === 1 ? '' : 's'}`;
/** Comparison of variants, always on top. The numbers are for the grid that is shown. */
function Variants() {
  const { long } = useUnits(), { result, variant, project: pr } = useStore(), lean = pr.rules.minimalGrid, choose = useStore(s => s.choose), list = result!.solutions; if (list.length < 2) return null;
  // as in any radio group: Tab enters the selected one, and the arrows, Home and End switch together with the focus
  const keys = (e: KeyboardEvent<HTMLDivElement>) => { const n = list.length, i = { ArrowDown: variant + 1, ArrowRight: variant + 1, ArrowUp: variant - 1, ArrowLeft: variant - 1, Home: 0, End: n - 1 }[e.key]; if (i === undefined) return; e.preventDefault(); const k = (i + n) % n; choose(k); (e.currentTarget.children[k] as HTMLElement).focus(); };
  return <section className="compare"><h2 id="compare">Compare layouts</h2><div className="variants" role="radiogroup" aria-labelledby="compare" onKeyDown={keys}>{list.map((v, i) => { const s = withGrid(v, lean), l = issuesOf(s), bad = l.filter(q => q.level === 'error').length, warn = l.filter(q => q.level === 'warn').length;
    return <button key={v.id} role="radio" aria-checked={i === variant} tabIndex={i === variant ? 0 : -1} onClick={() => choose(i)}><i aria-hidden="true" /><b>{s.title}</b><span>{s.metrics.parts} parts</span><span>{kg(s.metrics.filament)}</span><span className={bad ? 'bad' : ''}>{bad ? some(bad, 'problem') + (warn ? `, ${some(warn, 'warning')}` : '') : some(warn, 'warning')}</span><span>{long(s.exposed)} in sight</span></button>; })}</div></section>;
}
/** Two grids of the same layout: only where they hold something, or on the whole desktop. The routes do not change, so the result is visible at once. */
function Simplify({ sol }: { sol: Solution }) {
  const { edit, set } = useStore.getState(), both = useStore(s => s.result?.solutions[s.variant]), full = both?.lean ? both.twin : both, lean = both?.lean ? both : both?.twin, less = full && lean ? full.metrics.filament - lean.metrics.filament : 0;
  if (!full || !lean || less < 1) return null;
  const put = (v: boolean) => { edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } })); set({ sel: null, stepId: null, ...(useStore.getState().view === 'top' ? { view: 'bottom' as const } : {}) }); };
  if (sol.lean) return <p className="note">{'The grid is only where it holds something. '}<button className="link" onClick={() => put(false)}>Cover the whole desk</button>{` to add things later: about ${kg(less)} more filament.`}</p>;
  return <div className="simplify"><button className="second" onClick={() => put(true)}>{`Simplify the grid, save ${kg(less)}`}</button><p className="note">The grid covers the whole desk. This removes the plates that hold nothing, and the routes stay the same.</p></div>;
}
/** A cable running over the desktop cannot be seen from below, and a cable in a channel cannot be seen from above. */
const seen = (r: Solution['routes'][number]): { view?: View } => { const { view, project: p } = useStore.getState(); if (view === '3d') return {}; const over = r.direct && r.why !== 'near' && r.startFree.some(q => q[2] > p.desk.thickness); return over ? { view: 'top' } : r.nodes.length || !r.direct ? { view: 'bottom' } : {}; };
/** The length of a cable someone has, corrected at the result. The layout is computed again only after the button, not at every character. */
function Have({ c }: { c: Cable }) {
  const [v, setV] = useState(c.owned);
  return <div className="have"><LengthPick label="You have" value={v} set={setV} />{v !== c.owned && <button className="second" onClick={() => useStore.getState().own({ [c.id]: v })}>Save and route again</button>}</div>;
}
export function CableList({ sol }: { sol: Solution }) {
  const { len, metres } = useUnits(), { project: pr, sel } = useStore(), { set, addLock, clearLocks, solve } = useStore.getState();
  return <ul className="list two" aria-label="Cables">{pr.cables.map(c => {
    const r = sol.routes.find(q => q.id === c.id), f = sol.failed.find(q => q.cable === c.id), on = sel?.t === 'cable' && sel.id === c.id, locked = pr.locks.some(l => l.cables.includes(c.id)), w = cableNeed(pr, sol, c), k = w.lack, ty = cableType(c), long = w.length === null ? '' : metres(w.length);
    const lock = () => { if (locked) clearLocks(c.id); else addLock({ kind: 'cable', cables: [c.id], cells: r!.nodes, w: sol.width }); solve(); set({ sel: { t: 'cable', id: c.id } }); };
    return <Item key={c.id} dash={c.color} name={c.name.includes(ty.short) ? c.name : `${c.name}, ${ty.short}`} bad={!!f || k === 2} info={f ? 'no route' : k === 2 ? `${len(r!.needed - c.owned!)} too short` : k ? 'only just' : w.act === 'buy' ? `buy a ${long} cable` : w.act === 'check' ? `needs at least ${long}` : `you have ${metres(c.owned!)}`} on={on} pick={() => set({ sel: on ? null : { t: 'cable', id: c.id }, ...(!on && r ? seen(r) : {}) })}>
      {f && <Issues list={[f.issue]} />}{r && w.act === 'check' && <p className="note">{`This one usually comes with the device. Check that yours is at least ${long} long.`}</p>}{r && <dl className="facts"><Fact k="Type" v={ty.ends === 'part of the strip' ? ty.name : `${ty.name}, ${ty.ends}`} /><Fact k="Needed with slack" v={len(r.needed)} />{w.act === 'buy' && <Fact k="Buy" v={long} />}{r.coil && <Fact k={r.coil.spools.length ? `On ${r.coil.spools.length > 1 ? 'spools' : 'spool'} ${r.coil.spools.map(q => q.id).join(', ')}` : 'To coil up'} v={len(r.coil.spare - r.coil.left)} />}{r.direct || isHop(r) ? <Fact k="Route" v={r.why === 'near' || isHop(r) ? 'direct, no channel' : 'outside the channels'} /> : <><Fact k="In channels" v={len(r.channelLength)} /><Fact k="Bends" v={r.bends} /></>}</dl>}
      {w.swap && <><p className="note">{`Swap it with “${w.swap.name}”: then both are long enough.`}</p><SwapButton pair={[c, w.swap]} /></>}<Have key={`${c.owned}`} c={c} />
      {r && r.nodes.length > 0 && <button className="quiet strong" onClick={lock}>{locked ? 'Unlock route' : 'Lock this route'}</button>}
    </Item>; })}</ul>;
}
/** Devices under the desktop and who chooses their place. */
export function UnderList({ sol }: { sol: Solution }) {
  const { project: pr, sel } = useStore(), set = useStore(s => s.set), l = pr.devices.filter(d => d.zone === 'under' && placedNow(d, sol)); if (!l.length) return null;
  return <section><h2>Devices under the desk</h2><ul className="list">{l.map(d => { const on = sel?.t === 'device' && sel.id === d.id; return <Item key={d.id} name={d.name} info={placeInfo(d)} on={on} pick={() => set({ sel: on ? null : { t: 'device', id: d.id }, ...(on ? {} : { view: 'bottom' as const }) })}><AutoPlace d={d} /><PlaceBox d={d} />{isBrick(d) && <button className="quiet strong" onClick={() => set({ step: 'devices', view: 'bottom', sel: { t: 'device', id: d.id } })}>Enter the cable lengths</button>}</Item>; })}</ul><p className="note">Want something elsewhere? Choose an area or drag it on the drawing.</p></section>;
}
/** Devices whose connections lack something. A route for every cable does not mean that everything will work, so this is shown above the lists, without expanding. */
function Missing({ list }: { list: ReturnType<typeof gaps> }) {
  const set = useStore(s => s.set), at = (id: string) => set({ step: 'cables', view: 'top', sel: { t: 'device', id }, tool: 'select' });
  return <section className="missing" aria-label="Not connected yet"><h2><Icon n="warn" size={18} />Not connected yet</h2><ul>{list.map((g, i) => <li key={i}>{g.text} <button className="link" onClick={() => at(g.device)}>Fix in Cables</button></li>)}</ul></section>;
}
export function LayoutPanel({ narrow = false }: { narrow?: boolean }) {
  const { running, result, project: pr, sel } = useStore(), sol = useSolution(), stale = useStale(), { set, clearLocks, solve } = useStore.getState(), [more, setMore] = useState(false), [place, setPlace] = useState(false), [cables, setCables] = useState(false);
  // a device under the desktop or a cable picked in the drawing opens its list
  useEffect(() => { if (sel?.t === 'device') setPlace(true); if (sel?.t === 'cable') setCables(true); }, [sel]);
  if (running || !result || stale) return <Waiting title="Layout" />;
  if (!sol) return <><Head title="No layout found" /><Issues list={result.issues} /><div><button className="second" onClick={() => useFeedback.getState().open('problem')}>Report this problem</button></div></>;
  const m = sol.metrics, issues = issuesOf(sol), warns = issues.filter(i => i.level === 'warn'), infos = issues.filter(i => i.level === 'info'), n = sol.routes.length, part = sel?.t === 'parts' ? sol.bom.find(r => (sel.key ? r.key === sel.key : sel.ids.some(i => r.ids.includes(i)))) : null;
  const said = sol.ok ? (n === 1 ? 'The cable has a route.' : `All ${n} ${gaps(pr).length ? 'cables you added' : 'cables'} have a route.`) : sol.failed.length ? `Cables without a route: ${sol.failed.length} of ${pr.cables.length}.` : 'This layout needs the fixes described below.';
  const shown = part && <div className="picked"><b>{part.info.name}</b><span>{sel?.t === 'parts' && sel.ids.length === 1 ? sel.ids[0] : `${part.qty}×`}</span><GetLink row={part} pack={getSystem(pr.system)} sol={sol} copyable={false} /><button className="link" onClick={() => set({ step: 'parts', sel: { t: 'parts', ids: part.ids, key: part.key } })}>See in the part list</button></div>;
  const open = gaps(pr), miss = open.length > 0 && <Missing list={open} />;
  const printer = <p className="note printer">{`Parts fit the printer: ${pr.printer.name}. `}<button className="link" onClick={() => set({ step: 'desk', sel: null })}>Change printer</button></p>;
  const list = <More title={`Cables and lengths (${pr.cables.length})`} on={cables} toggle={setCables}><CableList sol={sol} /></More>;
  const change = <More title="Change the layout" on={place} toggle={setPlace}><UnderList sol={sol} /><ChannelChoice short /><BundleBox short /></More>;
  const notes = (l: Issue[]) => l.length > 0 && <More title={`Notes (${l.length})`}><Issues list={l} /></More>;
  if (narrow) return <div className="phone-sum"><div className="ps-t"><div><h1>Best layout found</h1><p>{`${m.parts} parts`}, {kg(m.filament)}</p></div><button className="second" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Less' : 'Details'}</button></div><Issues list={issues.filter(i => i.level === 'error')} /><Variants />{printer}{miss}<Issues list={warns.slice(0, 1)} open={1} /><Simplify sol={sol} />{shown}<Reveal open={more}><p className="note">{said}</p><Issues list={warns.slice(1)} open={9} /><div className="mores">{list}{change}{notes(infos)}</div></Reveal></div>;
  return <>
    <Head title="Best layout found">{said} {`To print: ${m.parts} parts, about ${kg(m.filament)} of filament.`}</Head>
    <Issues list={issues.filter(i => i.level === 'error')} />
    <Variants />
    {printer}
    {miss}{shown}<Issues list={warns} open={2} />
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
const ACTS: [Want['act'], string, string][] = [['buy', 'To buy', ''], ['avoid', 'Do not use on this desk', ''], ['swap', 'Swap cables you already have', 'Nothing to buy: each pair only has to trade places.'], ['check', 'Check the cables you already have', 'These usually come with the device. Measure yours and buy a longer one only if it is too short.'], ['have', 'Cables you have', '']];
/** A short description of the length, shared by the screen and the print. */
export const wantSize = (w: Want, metres: (mm: number) => string) => (w.length === null ? '' : w.act === 'check' ? `at least ${metres(w.length)}` : metres(w.length));
/** Shopping and cables: one list on the screen, in the print and in the CSV file. */
function Shop({ pr, sol, cur }: { pr: Project; sol: Solution; cur: string | null }) {
  const { metres, msg } = useUnits(), mark = useStore(s => s.mark), all = useMemo(() => shopping(pr, sol), [pr.cables, pr.devices, pr.rules, sol]), at = useRef<HTMLLIElement>(null);
  useEffect(() => { at.current?.scrollIntoView({ block: 'center' }); }, []);
  return <div className="shops">{ACTS.map(([act, title, hint]) => { const l = all.filter(w => w.act === act); if (!l.length) return null; const box = act === 'buy' || act === 'check'; return <section key={act} className={`shop-${act}`}><h2>{title}</h2>{hint && <p className="note">{hint}</p>}<ul className="shop">{l.map(w => { const got = pr.progress[w.key]?.printed ?? 0, n = w.qty ?? 1, use = w.use.join(w.row ? ', ' : '; ');
    return <li key={w.key} className={w.key === cur ? 'on' : ''} ref={w.key === cur ? at : undefined}><label>{box && <input type="checkbox" checked={got >= n} onChange={() => mark(w.key, 'printed', got >= n ? 0 : n)} />}<b className="mono">{w.qty !== null && `${w.qty}×`}</b><span><b>{w.name}</b>{w.detail && <small>{w.detail}</small>}</span></label><span className="mono len">{wantSize(w, metres)}</span>{(use || plainNote(w)) && <span className="for">{use && `For: ${use}. `}{plainNote(w)}</span>}{w.warn && <span className="for warned"><Icon n="warn" size={16} />{msg(w.warn)}</span>}{w.swap && <span className="for"><SwapButton pair={w.swap} /></span>}</li>; })}</ul></section>; })}</div>;
}
export const FIRST = { title: 'Print these first', text: 'One small piece of each kind from your own list. If they fit, they go into the desk, so nothing is printed twice. If not, find out why before you print the rest. The files come from their authors, not from this app.' };
/** The trial before the other prints: at the very top, because later is too late. */
function First({ pr, sol }: { pr: Project; sol: Solution }) {
  const { msg } = useUnits(), pack = getSystem(pr.system), l = useMemo(() => trial(pr, sol), [pr.devices, sol]); if (!l.length) return null;
  return <section className="first"><h2>{FIRST.title}</h2><p className="note">{FIRST.text}</p><ul className="shop">{l.map(t => { const i = t.row.info, done = (pr.progress[t.row.key]?.printed ?? 0) >= t.qty; return <li key={t.row.key}><div className="t-l"><b className="mono">{t.qty}×</b><span><b>{i.name}</b><small>{[rest(t.row, i.name), t.ids.join(', ')].filter(Boolean).join(', ')}</small></span></div>{done && <span className="got"><Icon n="ok" size={16} />printed</span>}<span className="for">{msg(t.check)}</span><span className="for"><GetLink row={t.row} pack={pack} sol={sol} /></span>
    <details className="for"><summary>Settings</summary><dl className="facts mono-k">{settingsOf(t.row, sol).map(([a, b]) => <Fact key={a} k={a} v={b} />)}</dl><p>{i.where}</p></details></li>; })}</ul></section>;
}
export function PartsPage() {
  const { project: pr, sel, running } = useStore(), sol = useSolution(), stale = useStale(), { set, mark } = useStore.getState(), pack = getSystem(pr.system);
  const cur = sel?.t === 'parts' ? sel.key ?? sol?.bom.find(r => sel.ids.some(i => r.ids.includes(i)))?.key ?? null : null;
  if (running || !sol || stale) return <div className="page wait"><Waiting title="Parts" /></div>;
  const qty = (f: (r: BomRow) => boolean) => sol.bom.filter(f).reduce((a, r) => a + r.qty, 0), prints = qty(r => r.group !== 'buy' && r.group !== 'mounts'), snaps = qty(r => r.group === 'mounts'), screws = qty(r => !!r.thumb.screw && !r.avoid), wants = shopping(pr, sol), glue = wants.some(w => w.key === 'glue'), cords = wants.filter(w => !w.row && w.act === 'buy' && w.use.length).reduce((a, w) => a + (w.qty ?? 0), 0), own = sol.bom.filter(r => r.group !== 'buy'), total = own.reduce((a, r) => a + r.qty, 0), done = own.reduce((a, r) => a + Math.min(r.qty, pr.progress[r.key]?.printed ?? 0), 0);
  return <div className="page">
    <Head title={`Print ${prints} parts and ${snaps} connectors`}>{(screws > 0 || cords > 0 || glue) && `To buy: ${[...(screws ? [`${screws} screws`] : []), ...(cords ? [`${cords} ${cords === 1 ? 'cable' : 'cables'}`] : []), ...(glue ? ['adhesive mounting'] : [])].join(', ').replace(/, ([^,]*)$/, ' and $1')}, listed below.`}{done > 0 && ` Printed: ${done} of ${total}.`}</Head>
    <First pr={pr} sol={sol} />
    <Shop pr={pr} sol={sol} cur={cur} />
    {SECTIONS.map(([gs, name]) => { const l = inOrder(sol.bom.filter(r => gs.includes(r.group))); if (!l.length) return null; const gets = partLinks(pack, l); return <section key={name}><h2>{name}{!gs.includes('mounts') && <span>{l.reduce((a, r) => a + r.qty, 0)} {gs.includes('spools') ? 'pcs' : 'pcs, same scale'}</span>}</h2>{gets.length > 0 && <p className="gets">{'Files: '}{gets.map((g, n) => <span key={g.url}>{n > 0 && ', '}<a className="link" href={g.url} target="_blank" rel="noopener noreferrer">{g.title}</a>{` on ${g.site}`}</span>)}</p>}<ul className="tiles">{l.flatMap(r => { const i = r.info, nm = i.name, p = pr.progress[r.key] ?? { printed: 0 }, on = cur === r.key, ids = [...new Set(r.ids)], sub = [rest(r, nm), kg(r.mass * r.qty)].filter(Boolean).join(', '), edit = r.thumb.plate?.custom ? sol.plates.find(q => q.id === r.ids[0]) : null;
      return [<li key={r.key} className={`tile${on ? ' on' : ''}`}><button aria-expanded={on} onClick={() => set({ sel: on ? null : { t: 'parts', ids: r.ids, key: r.key } })}><Thumb row={r} pack={pack} /><b className="qty">{p.printed >= r.qty && <Icon n="ok" size={16} />}{r.qty}×</b>{ids.length > 0 && <span className="ids">{ids.join(', ')}</span>}<span className="nm">{nm}</span><span className="sub">{sub}</span><span className="open">{i.settings.length ? 'Settings and checklist' : 'Details and checklist'}<Icon n="down" size={16} /></span></button></li>,
        on && <li key={`${r.key}+`} className="detail"><div className="d-l"><h3>{nm}</h3>{ids.length > 0 && <p className="mono">{ids.join(', ')}</p>}<Count label="Printed" n={p.printed} of={r.qty} set={n => mark(r.key, 'printed', n)} /><Count label="Mounted" n={pr.progress[mountKey(pr, sol, pack, r)]?.mounted ?? 0} of={r.qty} set={n => mark(mountKey(pr, sol, pack, r), 'mounted', n)} /><button className="quiet strong" onClick={() => set({ step: 'layout', view: 'bottom' })}>Show on the drawing</button></div>
          {i.settings.length > 0 && <div><h4>Generator settings</h4><dl className="facts mono-k">{settingsOf(r, sol).map(([a, b]) => <Fact key={a} k={a} v={b} />)}</dl>{edit && <PlateDraw p={edit} />}</div>}
          <div className="d-r"><h4>Where to find it</h4><p>{i.where}</p><GetLink row={r} pack={pack} sol={sol} /><h4>Printing</h4><p>{i.print}</p>{i.author && <><h4>Author and licence</h4><p>{i.author}. {i.licence}.</p></>}{r.mass > 0 && <><h4>Mass of one</h4><p>about {r.mass < 10 ? r.mass.toFixed(1) : Math.round(r.mass)} g</p></>}<h4>Dimension certainty</h4><p>{i.certainty === 'measured' ? 'Measured.' : i.certainty === 'documented' ? 'From documentation or source code, not checked on a print.' : 'Assumed.'}</p></div></li>]; })}</ul></section>; })}
    <Credit />
  </div>;
}
export const PHASES: Record<Step['phase'], string> = { prepare: 'Preparation', plates: 'Plates', devices: 'Devices', bases: 'Channel bases', cables: 'Cables', lids: 'Lids', hide: 'Spare cable and drops', check: 'Final check' };
/** The parts needed in one step: the numbers from the step plus the connectors and screws that belong to them. */
export function needed(s: Step, sol: Solution): { r: BomRow; n: number; /** which pieces, when they are numbered */ ids: string[] }[] {
  if (s.phase === 'cables' || s.phase === 'lids') return []; const has = new Set(s.ids), out: ReturnType<typeof needed> = [];
  const screws = sol.plates.filter(p => has.has(p.id)).reduce((a, p) => a + p.screws.length, 0), snaps = [...sol.channels, ...sol.holders, ...sol.spools].filter(c => has.has(c.id)).reduce((a, c) => a + c.snaps.length, 0);
  for (const r of sol.bom) { if (r.avoid) continue; const ids = r.ids.filter(i => has.has(i)), n = r.key === 'screw' ? screws : r.key === 'snap' ? snaps : ids.length; if (n) out.push({ r, n, ids: [...new Set(ids)] }); }
  return out.sort((a, b) => Number(a.r.ids.length === 0) - Number(b.r.ids.length === 0) || span(b.r) - span(a.r));
}
const label = (r: BomRow) => { const p = r.thumb.plate, c = r.thumb.channel; return p ? `${p.nx}×${p.ny}` : c ? r.info.size.replace(/ H\d+$/, '') : r.thumb.spool ? `spool ${r.info.size}` : r.thumb.snap ? 'connector' : r.thumb.screw ? `screw ${r.info.size}` : r.thumb.drop ? r.info.name.replace(/^Hook-and-loop /, '') : 'holder'; };
export const Needs = ({ s, sol, pack }: { s: Step; sol: Solution; pack: SystemPack }) => { const l = needed(s, sol); return l.length ? <ul className="needs" aria-label="Parts needed">{l.map(({ r, n, ids }) => <li key={r.key}><Thumb row={r} pack={pack} /><span><b>{n}×</b> {label(r)}{ids.length > 0 && <strong>{ids.join(', ')}</strong>}</span></li>)}</ul> : null; };
export function useAssembly() {
  const { project: pr, stepId } = useStore(), sol = useSolution(), { set, mark } = useStore.getState(), steps = useMemo(() => (sol ? instructions(pr, sol, getSystem(pr.system)) : []), [sol, pr.desk, pr.devices, pr.cables]), keys = useMemo(() => (sol ? stepKeys(pr, sol, getSystem(pr.system), steps) : []), [steps]), key = (s: Step) => keys[steps.indexOf(s)], ok = (s: Step) => !!pr.progress[key(s)]?.mounted, n = Math.max(0, steps.findIndex(s => s.id === stepId));
  const go = (i: number) => { const s = steps[i]; if (s) set({ stepId: s.id, sel: null, ...(useStore.getState().view === 'top' ? { view: 'bottom' as const } : {}) }); };
  return { pr, sol, steps, keys, ok, n, go, done: () => { mark(key(steps[n]), 'mounted', 1); go(n + 1); }, undo: (s: Step) => mark(key(s), 'mounted', ok(s) ? 0 : 1) };
}
export const Segments = () => { const { steps, ok, n, go } = useAssembly(); return <div className="segs" role="group" aria-label="Assembly steps">{steps.map((s, i) => <button key={s.id} className={ok(s) || i < n ? 'ok' : ''} aria-current={i === n ? 'step' : undefined} aria-label={`Step ${i + 1}: ` + s.title} title={`${i + 1}. ${s.title}`} onClick={() => go(i)} />)}</div>; };
/** Ticks that are not visible on the screen because they were for another layout. It disappears with the first step ticked in this one. */
function Unticked({ pr, sol, keys }: { pr: Project; sol: Solution; keys: string[] }) {
  const cur = useStore(s => s.result?.solutions[s.variant]), way = useWayBack(), b = pr.built, gone = (f: (k: string, v: Progress) => boolean) => Object.entries(pr.progress).some(([k, v]) => v.mounted > 0 && f(k, v) && !keys.includes(k));
  if (b && cur && (b.layout !== layoutPrint(cur) || b.lean !== sol.lean) && gone(isStep)) return <p className="note" role="status">You ticked steps for a different layout. Steps that changed are not ticked here.{way && <> <button className="link" onClick={backToBuilt}>Go back to that layout</button></>}</p>;
  return gone(isOldTick) ? <p className="note" role="status">Your earlier ticks and “Mounted” counts are not shown, because an older version of the app did not save which layout they were for. Tick the steps you have done again.</p> : null;
}
export function AssemblyPanel({ part }: { part?: 'top' | 'text' | 'nav' }) {
  const { msg } = useUnits(), { pr, sol, steps, keys, ok, n, go, done, undo } = useAssembly(), { running } = useStore(), stale = useStale(), s = steps[n], all = part === undefined, ph = PHASES, pack = getSystem(pr.system), [list, setList] = useState(false);
  // After returning, start from the first unfinished step.
  useEffect(() => { if (!useStore.getState().stepId && steps.length) { const i = steps.findIndex(x => !ok(x)); go(i < 0 ? steps.length - 1 : i); } }, [steps]);
  // the next step starts from its title, also when the button was below the screen
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const el = box.current?.closest('.scrolls'); if (el) el.scrollTop = 0; }, [s?.id]);
  if (running || !sol || stale || !s) return part && part !== 'text' ? null : <Waiting title="Assembly" />;
  const finished = steps.every(ok), nav = <div className="step-nav"><button className="second" disabled={n === 0} onClick={() => go(n - 1)}>Back</button>{!(finished && n === steps.length - 1) && <button className="primary" onClick={done}>{n === steps.length - 1 ? 'Finish' : 'Done'}</button>}</div>;
  return <>
    {(all || part === 'top') && <><div className="step-top"><span className="mono">{`Step ${n + 1} of ${steps.length}`}</span><Segments /></div><h1 className="step-h" key={s.id}>{s.title}</h1></>}
    {(all || part === 'text') && <div className="step-b" key={`b${s.id}`} ref={box}><Unticked pr={pr} sol={sol} keys={keys} /><Needs s={s} sol={sol} pack={pack} />{s.lines.map((l, i) => <p key={i}>{msg(l)}</p>)}{finished && n === steps.length - 1 && <p className="fin"><Icon n="ok" size={18} />All steps done.</p>}</div>}
    {(all || part === 'nav') && nav}
    {all && <div className="more-steps"><button className="quiet" aria-expanded={list} onClick={() => setList(!list)}>{list ? 'Hide the step list' : 'All steps'}</button><Reveal open={list}><ol className="steps">{steps.map((x, i) => <li key={x.id} value={i + 1}>{(i === 0 || steps[i - 1].phase !== x.phase) && <h3>{ph[x.phase]}</h3>}<div className={i === n ? 'on' : ''}><input type="checkbox" aria-label={`Step ${i + 1} done`} checked={ok(x)} onChange={() => undo(x)} /><button onClick={() => go(i)}><span className="mono">{i + 1}</span>{x.title}</button></div></li>)}</ol></Reveal></div>}
  </>;
}
