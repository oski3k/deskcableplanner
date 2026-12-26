import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isMains } from '../data/connect';
import { paste } from '../data/copy';
import { addWired, ownGear } from '../data/guide';
import { ARM, DEVICES, GROUPS, OBSTACLES, PRINTERS } from '../data/presets';
import { arrangeIssues, clampAt, keepCentre, settle } from '../engine/arrange';
import { maxStraight } from '../engine/channels';
import { footprint } from '../engine/devices';
import { buildGrid, gridIssues, gridKey } from '../engine/grid';
import { projectSafety } from '../engine/safety';
import { cableSwaps } from '../engine/swap';
import type { Cable, CableKind, Device, Issue, Port, Project, Side, Zone } from '../engine/types';
import { fits } from '../engine/util';
import { newId, useSolution, useStore, type View } from '../state/store';
import { getSystem } from '../systems';
import { Check, More, Num, Pick, Row, Seg, Txt } from './fields';
import { useUnits } from './units';
import { Icon } from './icons';
import { splitIssue } from './issueText';
import { calm, Reveal, type Lazy } from './motion';
import { AutoPlace, BrickCables, Outlets, PlaceBox, PowerBox, Turn } from './Place';
export const upd = <T extends { id: string }>(l: T[], id: string, q: Partial<T>) => l.map(o => (o.id === id ? { ...o, ...q } : o));
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <div className="head"><h1>{title}</h1>{children && <p>{children}</p>}</div>;
export const Fact = ({ k, v }: { k: string; v: ReactNode }) => <div><dt>{k}</dt><dd>{v}</dd></div>;
export const Dash = ({ c }: { c: string }) => <i className="dash" style={{ background: c }} aria-hidden="true" />;
/** A list item: one line and, when selected, an expansion between two black lines. */
export function Item({ name, info, on, pick, del, dash, bad, children }: { name: string; info?: string; on: boolean; pick: () => void; del?: () => void; dash?: string; bad?: boolean; children?: Lazy }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (!on) return; const h = setTimeout(() => { /* a selected row inside scrolls by itself */ if (!ref.current?.querySelector('[aria-current]')) ref.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, 260); return () => clearTimeout(h); }, [on]);
  return <li ref={ref} className={`item${on ? ' on' : ''}`}><button className="line" aria-expanded={on} onClick={pick}>{dash && <Dash c={dash} />}<span className="nm">{name || '–'}</span>{info && <span className={`in${bad ? ' bad' : ''}${/\d/.test(info) ? '' : ' txt'}`}>{info}</span>}</button><Reveal open={on}>{() => <div className="item-b">{typeof children === 'function' ? children() : children}{del && <button className="quiet del" onClick={del}>Delete</button>}</div>}</Reveal></li>;
}
/** Swaps the owned lengths of two cables and lays out again. Undo restores both at once. */
export function SwapButton({ pair: [a, b] }: { pair: [Cable, Cable] }) {
  const { metres } = useUnits();
  return <button className="second" onClick={() => useStore.getState().own({ [a.id]: b.owned, [b.id]: a.owned }, `Swapped. Use your ${metres(b.owned!)} cable for “${a.name}” and the ${metres(a.owned!)} one for “${b.name}”.`)}>Swap these two cables</button>;
}
/** The first sentence is the title, the rest and the advice are below. Errors are always expanded, and `open` tells how many other items from the start of the list are too. */
export function Issues({ list, open = 0 }: { list: Issue[]; open?: number }) {
  const sol = useSolution(), { msg } = useUnits(), pr = useStore(s => s.project), set = useStore(s => s.set);
  const go = (i: Issue) => { const id = i.refs?.[0]; if (!id) return; const c = pr.cables.some(x => x.id === id), d = pr.devices.find(x => x.id === id), hole = pr.desk.cutouts.some(x => x.id === id), ob = pr.obstacles.some(x => x.id === id); set(c ? { step: 'layout', sel: { t: 'cable', id } } : d ? { step: 'devices', view: d.zone === 'top' ? 'top' : 'bottom', sel: { t: 'device', id } } : hole || ob ? { step: 'desk', view: 'bottom', sel: { t: hole ? 'cutout' : 'obstacle', id } } : { step: 'layout', view: 'bottom', sel: { t: 'parts', ids: i.refs! } }); };
  if (!list.length) return null; const swaps = sol ? cableSwaps(pr, sol.routes) : new Map<string, Cable>(), names = [...pr.cables, ...pr.devices, ...pr.obstacles, ...pr.desk.cutouts].map(o => o.name);
  return <ul className="issues">{list.map((i, n) => { const { title: a, more } = splitIssue(msg(i.text), names), own = i.code === 'too-short' || i.code === 'tight' ? pr.cables.find(c => c.id === i.refs?.[0]) : undefined, mate = own && swaps.get(own.id), pair: [Cable, Cable] | null = own && mate ? [own, mate] : null; return <li key={n} className={i.level}><details open={i.level === 'error' || n < open}><summary><Icon n={i.level} size={18} /><span>{a.replace(/\.$/, '')}</span></summary><div>{more && <p>{more}</p>}{/* the number of cables alone says nothing */ i.code === 'length-unknown' && <p>{pr.cables.filter(c => i.refs?.includes(c.id)).map(c => c.name).join('; ')}.</p>}{i.fix && <p>{msg(i.fix)}</p>}{pair && <SwapButton pair={pair} />}{i.refs?.length ? <button className="link" onClick={() => go(i)}>Show on the drawing</button> : null}</div></details></li>; })}</ul>;
}
function DeskSize() {
  const D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag: string) => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <Row><Num label="Desk width" value={D.width} min={100} max={4000} set={v => d({ width: v }, 'w')} /><Num label="Desk depth" value={D.depth} min={100} max={3000} set={v => d({ depth: v }, 'd')} /></Row>;
}
/** Height of the desktop above the floor: one, or a range for an adjustable desk. */
function Heights() {
  const D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag: string) => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <Row><Num label={D.sitStand ? 'Lowest' : 'Desk height'} value={D.heightMin} min={300} max={1500} set={v => d({ heightMin: v, heightMax: D.sitStand ? Math.max(D.heightMax, v) : v }, 'hm')} />{D.sitStand && <Num label="Highest" value={D.heightMax} min={D.heightMin} max={1500} set={v => d({ heightMax: v }, 'hx')} />}</Row>;
}
function DeskShape() {
  const D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <>
    <Seg label="Shape" value={D.shape} set={v => d({ shape: v, notch: { ...D.notch, w: Math.min(D.notch.w, D.width - 200), d: Math.min(D.notch.d, D.depth - 200) } })} options={[['rect', 'Rectangle'], ['L', 'L-shape']]} />
    {D.shape === 'L' && <><p className="note">The desk size is the whole outline. Enter the missing front corner.</p><Seg label="Missing corner" value={D.notch.side} set={v => d({ notch: { ...D.notch, side: v } })} options={[['left', 'Left'], ['right', 'Right']]} /><Row><Num label="Corner width" value={D.notch.w} max={D.width - 100} set={v => d({ notch: { ...D.notch, w: v } }, 'nw')} /><Num label="Corner depth" value={D.notch.d} max={D.depth - 100} set={v => d({ notch: { ...D.notch, d: v } }, 'nd')} /></Row></>}
    <Row><Num label="Thickness" value={D.thickness} min={5} max={100} set={v => d({ thickness: v }, 't')} /><Num label="Gap to the wall" value={D.wallGap} max={1000} set={v => d({ wallGap: v }, 'wg')} /></Row>
    {!D.sitStand && <Heights />}
  </>;
}
export function DeskStep() {
  const { len } = useUnits(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), sel = useStore(s => s.sel), mesh = useStore(s => s.mesh), tool = useStore(s => s.tool), D = pr.desk, pack = getSystem(pr.system), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, gridKey(pr), pack]);
  const d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag), cut = (id: string, q: object, tag: string) => d({ cutouts: upd(D.cutouts, id, q) }, id + tag), ob = (id: string, q: object, tag: string) => edit(p => ({ ...p, obstacles: upd(p.obstacles, id, q) }), id + tag);
  const hole = (kind: 'grommet' | 'cutout') => { const id = newId('g', D.cutouts), w = kind === 'grommet' ? 80 : 200, mid = Math.round(D.width / 2 - w / 2), y = Math.round(D.depth - 120), taken = (x: number) => D.cutouts.some(c => Math.abs(c.x - x) < c.w + 20) || arrangeIssues({ ...pr, desk: { ...D, cutouts: [{ id, name: '', kind: 'grommet', round: true, x, y, w, d: 80 }] } }).some(i => i.code === 'covered'), /* the first place from the middle that nothing covers */ x = [...Array(40)].map((_, n) => mid + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 40).find(v => v >= 20 && v + w <= D.width - 20 && !taken(v)) ?? mid; d({ cutouts: [...D.cutouts, { id, kind, name: kind === 'grommet' ? `Grommet ${D.cutouts.length + 1}` : `Cutout ${D.cutouts.length + 1}`, round: kind === 'grommet', x, y, w, d: 80 }] }); set({ sel: null, tool: 'select', view: 'bottom' }); };
  /** Further legs go to further corners, the rest to the middle. */
  const block = (o: (typeof OBSTACLES)[number]) => { const id = newId('o', pr.obstacles), w = Math.min(o.w, D.width - 100), nth = pr.obstacles.filter(q => q.kind === o.kind).length, gap = 40, leg = o.kind === 'leg' && nth < 4, x = leg ? (nth % 2 ? D.width - w - gap : gap) : Math.round((D.width - w) / 2), y = leg ? (nth < 2 ? D.depth - o.d - gap : gap) : Math.round((D.depth - o.d) / 2); edit(p => ({ ...p, obstacles: [...p.obstacles, { id, kind: o.kind, name: o.name + (nth ? ` ${nth + 1}` : ''), w, d: o.d, h: o.h, margin: o.margin, x, y }] })); set({ sel: null, tool: 'select', view: 'bottom' }); };
  const [rare, setRare] = useState(false), [open, setOpen] = useState(mesh), [bed, setBed] = useState(false), common = ['leg', 'beam'], tile = (o: (typeof OBSTACLES)[number]) => <button key={o.kind} onClick={() => block(o)}>+ {o.name}</button>;
  const pick = (k: 'cutout' | 'obstacle', id: string) => () => set({ sel: sel?.t === k && sel.id === id ? null : { t: k, id }, tool: 'select' }), short = (v: number) => len(v).replace(' mm', ''), tools = [['select', 'Select'], ['erase', 'Erase cells'], ['erase-rect', 'Erase area'], ['restore', 'Restore cells'], ['restore-rect', 'Restore area']] as const;
  return <>
    <Head title="What is under the desk?">Add what the channels must avoid and drag it into place. Nothing there? Move on.</Head>
    <section><PrinterPick custom={() => { setOpen(true); setBed(true); }} /><p className="note">Every part is sized to fit its bed, so check this before you print.</p></section>
    <section><div className="kinds" role="group" aria-label="Add an obstacle or a hole">{OBSTACLES.filter(o => common.includes(o.kind)).map(tile)}<button onClick={() => hole('grommet')}>+ Grommet</button>{rare && <>{OBSTACLES.filter(o => !common.includes(o.kind)).map(tile)}<button onClick={() => hole('cutout')}>+ Desktop cutout</button></>}<button aria-expanded={rare} className="other" onClick={() => setRare(!rare)}>{rare ? 'Fewer' : 'Something else'}</button></div><ul className="list">
      {pr.obstacles.map(o => <Item key={o.id} name={o.name} info={`${short(o.w)} × ${short(o.d)}`} on={sel?.t === 'obstacle' && sel.id === o.id} pick={pick('obstacle', o.id)} del={() => edit(p => ({ ...p, obstacles: p.obstacles.filter(x => x.id !== o.id) }))}>
        <Txt label="Name" value={o.name} set={v => ob(o.id, { name: v }, 'n')} />
        <div className="grid2"><Num label="From left" value={o.x} min={-500} set={v => ob(o.id, { x: v }, 'x')} /><Num label="From front" value={o.y} min={-500} set={v => ob(o.id, { y: v }, 'y')} /><Num label="Width" value={o.w} min={1} set={v => ob(o.id, { w: v }, 'w')} /><Num label="Depth" value={o.d} min={1} set={v => ob(o.id, { d: v }, 'd')} /><Num label="Height down" value={o.h} min={1} set={v => ob(o.id, { h: v }, 'h')} /><Num label="Margin around" value={o.margin} max={300} set={v => ob(o.id, { margin: v }, 'm')} /></div>
      </Item>)}
      {D.cutouts.map(c => <Item key={c.id} name={c.name} info={c.round ? `⌀ ${short(c.w)}` : `${short(c.w)} × ${short(c.d)}`} on={sel?.t === 'cutout' && sel.id === c.id} pick={pick('cutout', c.id)} del={() => d({ cutouts: D.cutouts.filter(o => o.id !== c.id) })}>
        <Txt label="Name" value={c.name} set={v => cut(c.id, { name: v }, 'n')} />
        <Seg value={c.round ? 'o' : 'p'} set={v => cut(c.id, v === 'o' ? { round: true, d: c.w } : { round: false }, 'r')} options={[['o', 'Round'], ['p', 'Rectangular']]} />
        <div className="grid2"><Num label="From left" value={c.x} max={D.width} set={v => cut(c.id, { x: v }, 'x')} /><Num label="From front" value={c.y} max={D.depth} set={v => cut(c.id, { y: v }, 'y')} /><Num label={c.round ? 'Diameter' : 'Width'} value={c.w} min={5} max={D.width} set={v => cut(c.id, c.round ? { w: v, d: v } : { w: v }, 'w')} />{!c.round && <Num label="Depth" value={c.d} min={5} max={D.depth} set={v => cut(c.id, { d: v }, 'd')} />}</div>
        <Check label="Cables may pass here" value={c.kind === 'grommet'} set={v => cut(c.id, { kind: v ? 'grommet' : 'cutout' }, 'k')} />
      </Item>)}</ul>
      {!D.cutouts.length && <p className="note">Without a grommet, cables go down behind the rear edge.</p>}
    </section>
    <section><Check label="Height-adjustable desk" hint="Floor and wall cables get enough length for the highest position." value={D.sitStand} set={v => d({ sitStand: v, heightMax: v ? Math.max(D.heightMax, D.heightMin + 400) : D.heightMin })} />{D.sitStand && <Heights />}</section>
    <Issues list={gridIssues(pr, g, pack)} />
    <div className="mores"><More title="More settings" on={open} toggle={v => { setOpen(v); if (!v && mesh) set({ mesh: false, tool: 'select' }); }}><div>
      <More title="Grid under the desk" on={mesh} toggle={v => set({ mesh: v, tool: 'select', sel: null, ...(v ? { view: 'bottom' } : {}) })}>
        <p className="note">{pr.rules.minimalGrid ? 'Plates go only where channels and holders need them.' : 'Plates cover the whole free underside.'} Remove the places where you do not want them.</p>
        <div className="kinds" role="group" aria-label="Grid tools">{tools.map(([k, l]) => <button key={k} aria-pressed={tool === k} onClick={() => set({ tool: k, view: 'bottom' })}>{l}</button>)}</div>
        {pr.removed.length > 0 && <p className="note">{`Removed cells: ${pr.removed.length}.`} <button className="link" onClick={() => edit(p => ({ ...p, removed: [] }))}>Restore all</button></p>}
        <Seg label="Horizontal position" value={D.alignX} set={v => d({ alignX: v })} options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]} />
        <Seg label="Depth position" value={D.alignY} set={v => d({ alignY: v })} options={[['front', 'Front'], ['center', 'Centre'], ['back', 'Back']]} />
        <p className="note">{D.width % pack.pitch || D.depth % pack.pitch ? `Left outside the grid: left ${len(g.rest.left)}, right ${len(g.rest.right)}, front ${len(g.rest.front)}, back ${len(g.rest.back)}.` : 'The grid fills the desktop exactly.'}</p>
        <Check label="Hide spare cable and drops" hint="Cables run in channels from plug to plug, and spare cable winds onto spools, one cable per spool. Cables to the floor and wall share a sleeve or chain. More printing, fewer cables in sight." value={pr.rules.hide} set={v => edit(p => ({ ...p, rules: { ...p.rules, hide: v } }))} />
        <Check label="Only the grid that is needed" hint="Plates only under channels and holders. Less printing, but harder to extend later." value={pr.rules.minimalGrid} set={v => edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } }))} />
      </More>
      <More title="Printer size and settings" on={bed} toggle={setBed}><PrinterForm /></More>
    </div></More></div>
  </>;
}
export const KINDS: [CableKind, string][] = [['power', 'Power'], ['data', 'Data'], ['video', 'Video'], ['audio', 'Audio']];
/** A device is viewed from the side of the desktop it is on. */
const side = (d: { zone: Zone }): { view?: View } => (d.zone === 'top' ? { view: 'top' } : d.zone === 'under' ? { view: 'bottom' } : {});
/** The most common devices at hand, the whole list after expanding. Further clicks add further pieces. */
const COMMON = ['monitor', 'laptop', 'pc-floor', 'pc-desk', 'dock', 'keyboard', 'mouse', 'speaker', 'lamp'];
function AddDevice({ add }: { add: (id: string) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), plain = (v: string) => v.toLowerCase(), ask = plain(q.trim()), hit = DEVICES.filter(x => (ask ? plain(`${x.name} ${x.find ?? ''}`).includes(ask) : !COMMON.includes(x.id))), tile = (x: (typeof DEVICES)[number]) => <button key={x.id} onClick={() => add(x.id)}>+ {x.name}</button>;
  return <div className="pickdev"><div className="kinds" role="group" aria-label="Common devices">{COMMON.map(k => tile(DEVICES.find(x => x.id === k)!))}<button aria-expanded={open} className="other" onClick={() => setOpen(!open)}>{open ? 'Fewer' : 'Something else'}</button></div>
    <Reveal open={open}>{() => <div className="pickdev">
      <div className="field"><input type="search" aria-label="Search devices" placeholder="Search, e.g. router" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && ask && hit.length) { add(hit[0].id); setQ(''); } }} /></div>
      {GROUPS.map(([g, n]) => { const l = hit.filter(x => x.group === g); return l.length > 0 && <div key={g} role="group" aria-label={n}><span className="lab">{n}</span><div className="kinds">{l.map(tile)}</div></div>; })}
      {!hit.length && <div className="none"><p className="note">No such preset. Add a custom device and enter its size.</p><div className="kinds"><button onClick={() => add('custom')}>+ Custom device</button></div></div>}
    </div>}</Reveal></div>;
}
const sockets = (d: Device) => { const n = d.ports.filter(o => o.kind === 'power' && o.dir === 'out').length; return `${n} ${n === 1 ? 'socket' : 'sockets'}`; };
/** One device in the list: place and size at once, the rest under “More”. */
function DeviceItem({ d, hit }: { d: Device; hit: boolean }) {
  const pr = useStore(s => s.project), sel = useStore(s => s.sel), { edit, set } = useStore.getState();
  const dv = (id: string, q: Partial<Device>, tag: string) => edit(p => ({ ...p, devices: upd(p.devices, id, q) }), id + tag), zones: [Zone, string][] = [['top', 'On the desk'], ['under', 'Under the desk'], ['floor', 'On the floor'], ['wall', 'On the wall']], sides: [Side, string][] = [['front', 'front'], ['back', 'back'], ['left', 'left'], ['right', 'right'], ['bottom', 'bottom']];
  const copy = (d: Device) => { const r = paste(pr, { t: 'device', o: d }); edit(() => r.project); set({ sel: { t: 'device', id: r.id } }); };
  /** A change of zone: the device goes where it can be put, and a holder under the desktop or a wall straightens the angle. */
  const move = (d: Device, zone: Zone) => { edit(p => { const q: Device = { ...d, zone, pinned: zone !== 'under' || d.pinned, z: zone === 'wall' ? 300 : 0, lift: 0, arm: null }; return { ...p, devices: upd(p.devices, d.id, zone === 'wall' ? { ...q, rot: 0, y: p.desk.depth + p.desk.wallGap } : d.zone === 'wall' ? settle(p, q) : { ...q, ...keepCentre(d, { zone }) }) }; }, d.id + 'z'); set(side({ zone })); };
  /** A screen turned on its side: the panel swaps width and height, the foot stays, and the ports keep to the middle. */
  const pivot = (d: Device) => { const r = (v: number) => Math.round(v * 10) / 10, w = r(d.h * 0.77), h = r(d.w / 0.77); dv(d.id, { ...keepCentre(d, { w }), h, ports: d.ports.map(o => ({ ...o, offset: r(w / 2 + (o.offset - d.w / 2) * w / d.w) })) }, 'pv'); };
  const whole = (d: Device, v: number) => (d.rot % 90 ? Math.round(v) : v);
  const port = (d: Device, id: string, q: Partial<Port>, tag: string) => dv(d.id, { ports: upd(d.ports, id, q) }, 'p' + id + tag);
  const on = sel?.t === 'device' && sel.id === d.id;
  return <Item name={d.name} info={hit ? 'clash' : isMains(d) ? sockets(d) : d.zone === 'top' ? '' : zones.find(z => z[0] === d.zone)![1].toLowerCase()} bad={hit} on={on} pick={() => set(on ? { sel: null } : { sel: { t: 'device', id: d.id }, ...side(d) })} del={() => { edit(p => ({ ...p, devices: p.devices.filter(x => x.id !== d.id), cables: p.cables.filter(c => c.from.device !== d.id && c.to.device !== d.id) })); set({ sel: null }); }}>{() => <>
      {d.template === 'custom' && <Txt label="Name" value={d.name} set={v => dv(d.id, { name: v }, 'n')} />}
      <Pick label="Where it is" value={d.zone} set={v => move(d, v)} options={zones} />
      {d.zone === 'under' && <><AutoPlace d={d} />{d.pinned && <PlaceBox d={d} />}</>}
      <BrickCables d={d} />
      {d.zone === 'wall' && <Row><Num label="From left" value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label="Above floor" value={d.z} set={v => dv(d.id, { z: v }, 'zz')} /></Row>}
      <Outlets d={d} />
      <Row n={3}><Num label="Width" value={d.w} min={5} max={3000} set={v => dv(d.id, { w: v }, 'w')} /><Num label="Depth" value={d.d} min={5} max={3000} set={v => dv(d.id, { d: v }, 'd')} /><Num label="Height" value={d.h} min={2} max={3000} set={v => dv(d.id, { h: v }, 'h')} /></Row>
      {d.template === 'custom' && <Seg label="Shape" value={d.round ? 1 : 0} set={v => dv(d.id, { round: v === 1 }, 'ro')} options={[[0, 'Rectangular'], [1, 'Round']]} />}
      <More title="More">
        {d.template !== 'custom' && <Txt label="Name" value={d.name} set={v => dv(d.id, { name: v }, 'n')} />}
        {d.template === 'monitor' && d.zone === 'top' && <><Seg label="Screen" value={d.w < d.h * 0.77 ? 1 : 0} set={v => { if (v !== (d.w < d.h * 0.77 ? 1 : 0)) pivot(d); }} options={[[0, 'Landscape'], [1, 'Portrait']]} />
        <Seg label="Mount" value={d.arm ? 1 : 0} set={v => dv(d.id, v ? clampAt(pr, { ...d, arm: d.arm ?? { x: 0, ...ARM } }, d.x + footprint(d).w / 2) : { arm: null }, 'arm')} options={[[0, 'On a foot'], [1, 'On an arm']]} /></>}
        {d.zone === 'under' ? !d.pinned && <PlaceBox d={d} /> : <>{d.zone !== 'wall' && <Row><Num label="From left" value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label="From front" value={whole(d, d.y)} min={-3000} set={v => dv(d.id, { y: v }, 'y')} /></Row>}
      <Turn d={d} now={d.rot} put={(q, tag) => dv(d.id, q, tag)} />
      {d.arm && <><span className="lab">Arm clamp</span><Row n={3}><Num label="From left" value={d.arm.x} max={pr.desk.width} set={v => dv(d.id, { arm: { ...d.arm!, x: v } }, 'ax')} /><Num label="Width" value={d.arm.w} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, w: v } }, 'aw')} /><Num label="Depth" value={d.arm.d} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, d: v } }, 'ad')} /></Row><p className="note">The clamp grips the rear edge and also takes space under the desk, so channels avoid it. The size is typical; measure yours.</p></>}</>}
        {d.zone === 'top' && <Row><Num label="Raised above desk" value={d.lift} max={2000} set={v => dv(d.id, { lift: v }, 'li')} />{d.template === 'monitor' && <Num label="Curve, 0 is flat" value={d.curve} max={10000} set={v => dv(d.id, { curve: v }, 'cu')} />}</Row>}
        <Row><Num label="Weight" unit="g" value={d.weight} set={v => dv(d.id, { weight: v }, 'g')} />{d.strip ? <Num label="Strip limit" unit="W" value={d.stripMax} set={v => dv(d.id, { stripMax: v }, 'sm')} /> : <Num label="Power draw" unit="W" value={d.watts} set={v => dv(d.id, { watts: v }, 'wt')} />}</Row>
        <More title={`Ports (${d.ports.length})`}>{d.ports.map(o => <div key={o.id} className="port-ed"><Txt label="Name" value={o.name} set={v => port(d, o.id, { name: v }, 'n')} /><Row><Pick label="Type" value={o.kind} set={v => port(d, o.id, { kind: v }, 'k')} options={KINDS} /><Pick label="Direction" value={o.dir} set={v => port(d, o.id, { dir: v }, 'd')} options={[['in', 'input'], ['out', 'output'], ['both', 'both']]} /></Row><Row><Pick label="Side" value={o.side} set={v => port(d, o.id, { side: v }, 's')} options={sides} /><Num label="From edge" value={o.offset} max={3000} set={v => port(d, o.id, { offset: v }, 'o')} /></Row><button className="quiet del" onClick={() => edit(p => ({ ...p, devices: upd(p.devices, d.id, { ports: d.ports.filter(x => x.id !== o.id) }), cables: p.cables.filter(c => !(c.from.device === d.id && c.from.port === o.id) && !(c.to.device === d.id && c.to.port === o.id)) }))}>Delete port</button></div>)}<div className="kinds"><button onClick={() => dv(d.id, { ports: [...d.ports, { id: newId('p', d.ports), name: `Port ${d.ports.length + 1}`, kind: 'data', dir: 'both', side: 'back', offset: Math.round(d.w / 2) }] }, 'pa')}>Add a port</button></div></More>
        {d.zone === 'under' && <More title="Mounting and cooling"><Seg value={d.mount} set={v => dv(d.id, d.pinned ? keepCentre(d, { mount: v }) : { mount: v }, 'mt')} options={[['holder', 'Printed holder'], ['own', 'My own mounting']]} /><Num label="Free space for cooling" value={d.airGap} max={300} set={v => dv(d.id, { airGap: v }, 'ag')} /><Check label="This is a power strip" value={d.strip} set={v => dv(d.id, { strip: v }, 'st')} /></More>}
        {(d.pinned || d.zone !== 'under') && <Check label="Lock position" hint="It cannot be moved by accident on the drawing." value={d.fixed} set={v => dv(d.id, { fixed: v }, 'fx')} />}
        <button className="quiet strong" onClick={() => copy(d)}>Duplicate</button>
      </More>
    </>}</Item>;
}
export function DevicesStep() {
  const pr = useStore(s => s.project), { edit, set } = useStore.getState(), pack = getSystem(pr.system), own = ownGear(pr), mains = pr.devices.filter(isMains), strip = mains.some(d => d.strip), hit = new Set(arrangeIssues(pr).filter(i => i.code === 'clash').flatMap(i => i.refs ?? []));
  const add = (id: string) => { const r = addWired(useStore.getState().project, id); const d = r.project.devices.find(q => q.id === r.id)!; edit(() => r.project); /* a strip and an outlet open at once, because the number of sockets has to be entered */ set({ sel: isMains(d) ? { t: 'device', id: d.id } : null, ...side(d), msg: r.notes.length ? r.notes.join(' ') : null }); };
  return <>
    <Head title="What is on your desk?">Click what you have. Then drag things on the drawing to where they stand.</Head>
    <DeskSize />
    <AddDevice add={add} />
    {own.length > 0 && <section><h2>Your devices <span>{own.length}</span></h2><ul className="list" aria-label="Devices">{own.map(d => <DeviceItem key={d.id} d={d} hit={hit.has(d.id)} />)}</ul></section>}
    <section><h2>Power <span>{mains.length}</span></h2>{mains.length > 0 && <ul className="list" aria-label="Power strips and outlets">{mains.map(d => <DeviceItem key={d.id} d={d} hit={hit.has(d.id)} />)}</ul>}
      <div className="kinds" role="group" aria-label="Add a power source"><button onClick={() => add('strip')}>+ Power strip</button><button onClick={() => add('wall-power')}>+ Wall outlet</button></div></section>
    <Issues list={projectSafety(pr).filter(i => i.level !== 'info')} />
    <div className="mores"><More title="Desk shape and thickness"><DeskShape /></More>
      <More title={strip ? 'Power: from a strip' : 'Power: straight from the wall'}><PowerBox /></More></div>
    {own.length > 0 && <p className="note">Device sizes are typical. Click a device to enter yours. {pack.plannerNotes[1] && pack.plannerNotes[1]}</p>}
  </>;
}
function PrinterPick({ custom }: { custom: () => void }) {
  const P = useStore(s => s.project.printer), edit = useStore(s => s.edit);
  return <Pick label="Which printer do you have?" value={P.id} set={v => { const q = PRINTERS.find(x => x.id === v)!; edit(p => ({ ...p, printer: { ...p.printer, id: v, name: q.name, ...(v === 'custom' ? {} : { x: q.x, y: q.y, z: q.z }) } })); if (v === 'custom') custom(); }} options={PRINTERS.map(q => [q.id, q.id === 'custom' ? 'Other, I will enter the size below' : q.name])} />;
}
function PrinterForm() {
  const pr = useStore(s => s.project), edit = useStore(s => s.edit), P = pr.printer, pack = getSystem(pr.system), s = (q: Partial<Project['printer']>, tag = '') => edit(p => ({ ...p, printer: { ...p.printer, ...q } }), tag);
  const best = useMemo(() => { let b = [0, 0]; for (let x = 1; x <= pack.plate.maxCells; x++) for (let y = 1; y <= x; y++) if (x * y > b[0] * b[1] && fits(pack.plate.size({ nx: x, ny: y, borders: { top: false, right: false, bottom: false, left: false }, custom: false }), P)) b = [x, y]; return b; }, [P, pack]), run = maxStraight(pack, 1, pack.channel.heights[0], P);
  return <>
    <Row n={3}><Num label="Width X" unit="mm" value={P.x} min={20} max={2000} set={v => s({ x: v, id: 'custom', name: 'Custom' }, 'x')} /><Num label="Depth Y" unit="mm" value={P.y} min={20} max={2000} set={v => s({ y: v, id: 'custom', name: 'Custom' }, 'y')} /><Num label="Height Z" unit="mm" value={P.z} min={10} max={2000} set={v => s({ z: v, id: 'custom', name: 'Custom' }, 'z')} /></Row>
    <Num label="Margin from the bed edge" unit="mm" value={P.margin} max={50} set={v => s({ margin: v }, 'm')} />
    <Check label="Diagonal printing is fine" hint="Allows longer channels on a small bed." value={P.diagonal} set={v => s({ diagonal: v })} />
    <dl className="facts"><Fact k="Largest plate" v={best[0] ? `${best[0]} × ${best[1]}` : 'none fits'} /><Fact k="Longest straight channel" v={run ? `${Math.round(run * pack.pitch)} mm` : 'none fits'} /></dl>
    <p className="note">{'Plate teeth are included in the size. Bed sizes come from the makers; some slicers also reserve purge zones.'}</p>
  </>;
}
