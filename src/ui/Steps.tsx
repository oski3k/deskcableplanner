import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isMains } from '../data/connect';
import { paste } from '../data/copy';
import { addWired, moveTo, ownGear, setFeeds, stood } from '../data/guide';
import { ARM, DEVICES, GROUPS, OFFERED, placesOf, OBSTACLES, PRINTERS } from '../data/presets';
import { arrangeIssues, clampAt, keepCentre } from '../engine/arrange';
import { maxStraight } from '../engine/channels';
import { footprint } from '../engine/devices';
import { buildGrid, gridIssues, gridKey } from '../engine/grid';
import { flush, isHigh, standoff } from '../engine/heights';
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
import { tr, nm, inLang } from '../i18n/lang';
import { both, quo, plural } from '../i18n/both';
import { plName } from '../i18n/names';
export const upd = <T extends { id: string }>(l: T[], id: string, q: Partial<T>) => l.map(o => (o.id === id ? { ...o, ...q } : o));
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <div className="head"><h1>{title}</h1>{children && <p>{children}</p>}</div>;
export const Fact = ({ k, v }: { k: string; v: ReactNode }) => <div><dt>{k}</dt><dd>{v}</dd></div>;
export const Dash = ({ c }: { c: string }) => <i className="dash" style={{ background: c }} aria-hidden="true" />;
/** A list item: one line and, when selected, an expansion between two black lines. */
export function Item({ name, info, on, pick, del, dash, bad, children }: { name: string; info?: string; on: boolean; pick: () => void; del?: () => void; dash?: string; bad?: boolean; children?: Lazy }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (!on) return; const h = setTimeout(() => { /* a selected row inside scrolls by itself */ if (!ref.current?.querySelector('[aria-current]')) ref.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, 260); return () => clearTimeout(h); }, [on]);
  return <li ref={ref} className={`item${on ? ' on' : ''}`}><button className="line" aria-expanded={on} onClick={pick}>{dash && <Dash c={dash} />}<span className="nm">{name || '–'}</span>{info && <span className={`in${bad ? ' bad' : ''}${/\d/.test(info) ? '' : ' txt'}`}>{info}</span>}</button><Reveal open={on}>{() => <div className="item-b">{typeof children === 'function' ? children() : children}{del && <button className="quiet del" onClick={del}>{tr('Delete', 'Usuń')}</button>}</div>}</Reveal></li>;
}
/** Swaps the owned lengths of two cables and lays out again. Undo restores both at once. */
export function SwapButton({ pair: [a, b] }: { pair: [Cable, Cable] }) {
  const { metres } = useUnits();
  return <button className="second" onClick={() => useStore.getState().own({ [a.id]: b.owned, [b.id]: a.owned }, both(`Swapped. Use your ${metres(b.owned!)} cable for ${quo(a.name)} and the ${metres(a.owned!)} one for ${quo(b.name)}.`, `Zamieniono. Kabla ${metres(b.owned!)} użyj na ${quo(a.name)}, a kabla ${metres(a.owned!)} na ${quo(b.name)}.`))}>{tr('Swap these two cables', 'Zamień te dwa kable')}</button>;
}
/** The first sentence is the title, the rest and the advice are below. Errors are always expanded, and `open` tells how many other items from the start of the list are too. */
export function Issues({ list, open = 0 }: { list: Issue[]; open?: number }) {
  const sol = useSolution(), { msg } = useUnits(), pr = useStore(s => s.project), set = useStore(s => s.set);
  const go = (i: Issue) => { const id = i.refs?.[0]; if (!id) return; const c = pr.cables.some(x => x.id === id), d = pr.devices.find(x => x.id === id), hole = pr.desk.cutouts.some(x => x.id === id), ob = pr.obstacles.some(x => x.id === id); set(c ? { step: 'layout', sel: { t: 'cable', id } } : d ? { step: 'devices', view: d.zone === 'top' ? 'top' : 'bottom', sel: { t: 'device', id } } : hole || ob ? { step: 'desk', view: 'bottom', sel: { t: hole ? 'cutout' : 'obstacle', id } } : { step: 'layout', view: 'bottom', sel: { t: 'parts', ids: i.refs! } }); };
  if (!list.length) return null; const swaps = sol ? cableSwaps(pr, sol.routes) : new Map<string, Cable>(), names = [...pr.cables, ...pr.devices, ...pr.obstacles, ...pr.desk.cutouts].map(o => nm(o.name));
  return <ul className="issues">{list.map((i, n) => { const { title: a, more } = splitIssue(msg(i.text), names), own = i.code === 'too-short' || i.code === 'tight' ? pr.cables.find(c => c.id === i.refs?.[0]) : undefined, mate = own && swaps.get(own.id), pair: [Cable, Cable] | null = own && mate ? [own, mate] : null; return <li key={n} className={i.level}><details open={i.level === 'error' || n < open}><summary><Icon n={i.level} size={18} /><span>{a.replace(/\.$/, '')}</span></summary><div>{more && <p>{more}</p>}{/* the number of cables alone says nothing */ i.code === 'length-unknown' && <p>{pr.cables.filter(c => i.refs?.includes(c.id)).map(c => nm(c.name)).join('; ')}.</p>}{i.fix && <p>{msg(i.fix)}</p>}{pair && <SwapButton pair={pair} />}{i.refs?.length ? <button className="link" onClick={() => go(i)}>{tr('Show on the drawing', 'Pokaż na rysunku')}</button> : null}</div></details></li>; })}</ul>;
}
function DeskSize() {
  const D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag: string) => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <Row><Num label={tr('Desk width', 'Szerokość biurka')} value={D.width} min={100} max={4000} set={v => d({ width: v }, 'w')} /><Num label={tr('Desk depth', 'Głębokość biurka')} value={D.depth} min={100} max={3000} set={v => d({ depth: v }, 'd')} /></Row>;
}
/** Height of the desktop above the floor: one, or a range for an adjustable desk. */
function Heights() {
  const D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag: string) => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <Row><Num label={D.sitStand ? tr('Lowest', 'Najniżej') : tr('Desk height', 'Wysokość biurka')} value={D.heightMin} min={300} max={1500} set={v => d({ heightMin: v, heightMax: D.sitStand ? Math.max(D.heightMax, v) : v }, 'hm')} />{D.sitStand && <Num label={tr('Highest', 'Najwyżej')} value={D.heightMax} min={D.heightMin} max={1500} set={v => d({ heightMax: v }, 'hx')} />}</Row>;
}
function DeskShape() {
  const D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <>
    <Seg label={tr('Shape', 'Kształt')} value={D.shape} set={v => d({ shape: v, notch: { ...D.notch, w: Math.min(D.notch.w, D.width - 200), d: Math.min(D.notch.d, D.depth - 200) } })} options={[['rect', tr('Rectangle', 'Prostokąt')], ['L', tr('L-shape', 'Kształt L')]]} />
    {D.shape === 'L' && <><p className="note">{tr('The desk size is the whole outline. Enter the missing front corner.', 'Wymiary biurka to cały obrys. Podaj rozmiar brakującego przedniego rogu.')}</p><Seg label={tr('Missing corner', 'Brakujący róg')} value={D.notch.side} set={v => d({ notch: { ...D.notch, side: v } })} options={[['left', tr('Left', 'Lewy')], ['right', tr('Right', 'Prawy')]]} /><Row><Num label={tr('Corner width', 'Szerokość rogu')} value={D.notch.w} max={D.width - 100} set={v => d({ notch: { ...D.notch, w: v } }, 'nw')} /><Num label={tr('Corner depth', 'Głębokość rogu')} value={D.notch.d} max={D.depth - 100} set={v => d({ notch: { ...D.notch, d: v } }, 'nd')} /></Row></>}
    <Row><Num label={tr('Thickness', 'Grubość')} value={D.thickness} min={5} max={100} set={v => d({ thickness: v }, 't')} /><Num label={tr('Gap to the wall', 'Odstęp od ściany')} value={D.wallGap} max={1000} set={v => d({ wallGap: v }, 'wg')} /></Row>
    {!D.sitStand && <Heights />}
  </>;
}
export function DeskStep() {
  const { len } = useUnits(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), sel = useStore(s => s.sel), mesh = useStore(s => s.mesh), tool = useStore(s => s.tool), D = pr.desk, pack = getSystem(pr.system), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, gridKey(pr), pack]);
  const d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag), cut = (id: string, q: object, tag: string) => d({ cutouts: upd(D.cutouts, id, q) }, id + tag), ob = (id: string, q: object, tag: string) => edit(p => ({ ...p, obstacles: upd(p.obstacles, id, q) }), id + tag);
  const hole = (kind: 'grommet' | 'cutout') => { const id = newId('g', D.cutouts), w = kind === 'grommet' ? 80 : 200, mid = Math.round(D.width / 2 - w / 2), y = Math.round(D.depth - 120), taken = (x: number) => D.cutouts.some(c => Math.abs(c.x - x) < c.w + 20) || arrangeIssues({ ...pr, desk: { ...D, cutouts: [{ id, name: '', kind: 'grommet', round: true, x, y, w, d: 80 }] } }).some(i => i.code === 'covered'), /* the first place from the middle that nothing covers */ x = [...Array(40)].map((_, n) => mid + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 40).find(v => v >= 20 && v + w <= D.width - 20 && !taken(v)) ?? mid; d({ cutouts: [...D.cutouts, { id, kind, name: kind === 'grommet' ? `Grommet ${D.cutouts.length + 1}` : `Cutout ${D.cutouts.length + 1}`, round: kind === 'grommet', x, y, w, d: 80 }] }); set({ sel: null, tool: 'select', view: 'bottom' }); };
  /** Further legs go to further corners, the rest to the middle. */
  const block = (o: (typeof OBSTACLES)[number]) => { const id = newId('o', pr.obstacles), w = Math.min(o.w, D.width - 100), nth = pr.obstacles.filter(q => q.kind === o.kind).length, gap = 40, leg = o.kind === 'leg' && nth < 4, x = leg ? (nth % 2 ? D.width - w - gap : gap) : Math.round((D.width - w) / 2), y = leg ? (nth < 2 ? D.depth - o.d - gap : gap) : Math.round((D.depth - o.d) / 2); edit(p => ({ ...p, obstacles: [...p.obstacles, { id, kind: o.kind, name: o.name + (nth ? ` ${nth + 1}` : ''), w, d: o.d, h: o.h, margin: o.margin, x, y }] })); set({ sel: null, tool: 'select', view: 'bottom' }); };
  const [rare, setRare] = useState(false), [open, setOpen] = useState(mesh), [bed, setBed] = useState(false), common = ['leg', 'beam'], tile = (o: (typeof OBSTACLES)[number]) => <button key={o.kind} onClick={() => block(o)}>+ {nm(o.name)}</button>;
  const pick = (k: 'cutout' | 'obstacle', id: string) => () => set({ sel: sel?.t === k && sel.id === id ? null : { t: k, id }, tool: 'select' }), short = (v: number) => len(v).replace(' mm', ''), tools = [['select', tr('Select', 'Zaznacz')], ['erase', tr('Erase cells', 'Usuń pola')], ['erase-rect', tr('Erase area', 'Usuń obszar')], ['restore', tr('Restore cells', 'Przywróć pola')], ['restore-rect', tr('Restore area', 'Przywróć obszar')]] as const;
  return <>
    <Head title={tr('What is under the desk?', 'Co jest pod blatem?')}>{tr('Add what the channels must avoid and drag it into place. Nothing there? Move on.', 'Dodaj to, co kanały muszą omijać, i przeciągnij na miejsce. Nic tam nie ma? Idź dalej.')}</Head>
    <section><PrinterPick custom={() => { setOpen(true); setBed(true); }} /><p className="note">{tr('Every part is sized to fit its bed, so check this before you print.', 'Każda część jest dopasowana do jej stołu, więc sprawdź to przed drukiem.')}</p></section>
    <section><div className="kinds" role="group" aria-label={tr('Add an obstacle or a hole', 'Dodaj przeszkodę lub otwór')}>{OBSTACLES.filter(o => common.includes(o.kind)).map(tile)}<button onClick={() => hole('grommet')}>{tr('+ Grommet', '+ Przelotka')}</button>{rare && <>{OBSTACLES.filter(o => !common.includes(o.kind)).map(tile)}<button onClick={() => hole('cutout')}>{tr('+ Desktop cutout', '+ Wycięcie w blacie')}</button></>}<button aria-expanded={rare} className="other" onClick={() => setRare(!rare)}>{rare ? tr('Fewer', 'Mniej') : tr('Something else', 'Coś innego')}</button></div><ul className="list">
      {pr.obstacles.map(o => <Item key={o.id} name={nm(o.name)} info={`${short(o.w)} × ${short(o.d)}`} on={sel?.t === 'obstacle' && sel.id === o.id} pick={pick('obstacle', o.id)} del={() => edit(p => ({ ...p, obstacles: p.obstacles.filter(x => x.id !== o.id) }))}>
        <Txt label={tr('Name', 'Nazwa')} value={o.name} set={v => ob(o.id, { name: v }, 'n')} />
        <div className="grid2"><Num label={tr('From left', 'Od lewej')} value={o.x} min={-500} set={v => ob(o.id, { x: v }, 'x')} /><Num label={tr('From front', 'Od przodu')} value={o.y} min={-500} set={v => ob(o.id, { y: v }, 'y')} /><Num label={tr('Width', 'Szerokość')} value={o.w} min={1} set={v => ob(o.id, { w: v }, 'w')} /><Num label={tr('Depth', 'Głębokość')} value={o.d} min={1} set={v => ob(o.id, { d: v }, 'd')} /><Num label={tr('Height down', 'Wysokość w dół')} value={o.h} min={1} set={v => ob(o.id, { h: v }, 'h')} /><Num label={tr('Margin around', 'Margines wokół')} value={o.margin} max={300} set={v => ob(o.id, { margin: v }, 'm')} /></div>
      </Item>)}
      {D.cutouts.map(c => <Item key={c.id} name={nm(c.name)} info={c.round ? `⌀ ${short(c.w)}` : `${short(c.w)} × ${short(c.d)}`} on={sel?.t === 'cutout' && sel.id === c.id} pick={pick('cutout', c.id)} del={() => d({ cutouts: D.cutouts.filter(o => o.id !== c.id) })}>
        <Txt label={tr('Name', 'Nazwa')} value={c.name} set={v => cut(c.id, { name: v }, 'n')} />
        <Seg value={c.round ? 'o' : 'p'} set={v => cut(c.id, v === 'o' ? { round: true, d: c.w } : { round: false }, 'r')} options={[['o', tr('Round', 'Okrągły')], ['p', tr('Rectangular', 'Prostokątny')]]} />
        <div className="grid2"><Num label={tr('From left', 'Od lewej')} value={c.x} max={D.width} set={v => cut(c.id, { x: v }, 'x')} /><Num label={tr('From front', 'Od przodu')} value={c.y} max={D.depth} set={v => cut(c.id, { y: v }, 'y')} /><Num label={c.round ? tr('Diameter', 'Średnica') : tr('Width', 'Szerokość')} value={c.w} min={5} max={D.width} set={v => cut(c.id, c.round ? { w: v, d: v } : { w: v }, 'w')} />{!c.round && <Num label={tr('Depth', 'Głębokość')} value={c.d} min={5} max={D.depth} set={v => cut(c.id, { d: v }, 'd')} />}</div>
        <Check label={tr('Cables may pass here', 'Kable mogą tędy przechodzić')} value={c.kind === 'grommet'} set={v => cut(c.id, { kind: v ? 'grommet' : 'cutout' }, 'k')} />
      </Item>)}</ul>
      {!D.cutouts.length && <p className="note">{tr('Without a grommet, cables go down behind the rear edge.', 'Bez przelotki kable schodzą za tylną krawędzią.')}</p>}
    </section>
    <section><Check label={tr('Height-adjustable desk', 'Biurko z regulacją wysokości')} hint={tr('Floor and wall cables get enough length for the highest position.', 'Kable do podłogi i ściany będą wystarczająco długie na najwyższą pozycję.')} value={D.sitStand} set={v => d({ sitStand: v, heightMax: v ? Math.max(D.heightMax, D.heightMin + 400) : D.heightMin })} />{D.sitStand && <Heights />}</section>
    <Issues list={gridIssues(pr, g, pack)} />
    <div className="mores"><More title={tr('More settings', 'Więcej ustawień')} on={open} toggle={v => { setOpen(v); if (!v && mesh) set({ mesh: false, tool: 'select' }); }}><div>
      <More title={tr('Grid under the desk', 'Siatka pod biurkiem')} on={mesh} toggle={v => set({ mesh: v, tool: 'select', sel: null, ...(v ? { view: 'bottom' } : {}) })}>
        <p className="note">{pr.rules.minimalGrid ? tr('Plates go only where channels and holders need them.', 'Płytki są tylko tam, gdzie potrzebują ich kanały i uchwyty.') : tr('Plates cover the whole free underside.', 'Płytki pokrywają cały wolny spód blatu.')}{tr(' Remove the places where you do not want them.', ' Usuń je tam, gdzie ich nie chcesz.')}</p>
        <div className="kinds" role="group" aria-label={tr('Grid tools', 'Narzędzia siatki')}>{tools.map(([k, l]) => <button key={k} aria-pressed={tool === k} onClick={() => set({ tool: k, view: 'bottom' })}>{l}</button>)}</div>
        {pr.removed.length > 0 && <p className="note">{tr(`Removed cells: ${pr.removed.length}.`, `Usunięte pola: ${pr.removed.length}.`)} <button className="link" onClick={() => edit(p => ({ ...p, removed: [] }))}>{tr('Restore all', 'Przywróć wszystkie')}</button></p>}
        <Seg label={tr('Horizontal position', 'Położenie w poziomie')} value={D.alignX} set={v => d({ alignX: v })} options={[['left', tr('Left', 'Lewa')], ['center', tr('Centre', 'Środek')], ['right', tr('Right', 'Prawa')]]} />
        <Seg label={tr('Depth position', 'Położenie w głąb')} value={D.alignY} set={v => d({ alignY: v })} options={[['front', tr('Front', 'Przód')], ['center', tr('Centre', 'Środek')], ['back', tr('Back', 'Tył')]]} />
        <p className="note">{D.width % pack.pitch || D.depth % pack.pitch ? tr(`Left outside the grid: left ${len(g.rest.left)}, right ${len(g.rest.right)}, front ${len(g.rest.front)}, back ${len(g.rest.back)}.`, `Poza siatką zostaje: z lewej ${len(g.rest.left)}, z prawej ${len(g.rest.right)}, z przodu ${len(g.rest.front)}, z tyłu ${len(g.rest.back)}.`) : tr('The grid fills the desktop exactly.', 'Siatka idealnie wypełnia blat.')}</p>
        <Check label={tr('Hide spare cable and drops', 'Ukryj zapas kabli i zejścia')} hint={tr('Cables run in channels from plug to plug, and spare cable winds onto spools, one cable per spool. Cables to the floor and wall share a sleeve. More printing, fewer cables in sight.', 'Kable biegną kanałami od wtyczki do wtyczki, a nadmiar nawija się na szpule, po jednym kablu na szpulę. Kable do podłogi i ściany mają wspólną osłonę. Więcej druku, mniej kabli na widoku.')} value={pr.rules.hide} set={v => edit(p => ({ ...p, rules: { ...p.rules, hide: v } }))} />
        <Check label={tr('Only the grid that is needed', 'Tylko potrzebna siatka')} hint={tr('Plates only under channels and holders. Less printing, but harder to extend later.', 'Płytki tylko pod kanałami i uchwytami. Mniej druku, ale trudniej później coś dołożyć.')} value={pr.rules.minimalGrid} set={v => edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } }))} />
      </More>
      <More title={tr('Printer size and settings', 'Wymiary i ustawienia drukarki')} on={bed} toggle={setBed}><PrinterForm /></More>
    </div></More></div>
  </>;
}
export const KINDS: [CableKind, string][] = [['power', both('Power', 'Zasilanie')], ['data', both('Data', 'Dane')], ['video', both('Video', 'Obraz')], ['audio', both('Audio', 'Dźwięk')]];
/** A device is viewed from the side of the desktop it is on. */
const side = (pr: Project, d: Device): { view?: View } => (d.zone === 'top' || isHigh(pr, d) ? { view: 'top' } : d.zone === 'under' ? { view: 'bottom' } : {});
/** The most common devices at hand, the whole list after expanding. Further clicks add further pieces. */
const COMMON = ['monitor', 'laptop', 'pc-floor', 'dock', 'keyboard', 'mouse', 'speaker', 'lamp'];
function AddDevice({ add }: { add: (id: string) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), plain = (v: string) => v.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), ask = plain(q.trim()), hit = OFFERED.filter(x => (ask ? plain(`${x.name} ${plName(x.name)} ${x.find ?? ''}`).includes(ask) : !COMMON.includes(x.id))), tile = (x: (typeof DEVICES)[number]) => <button key={x.id} onClick={() => add(x.id)}>+ {nm(x.name)}</button>;
  return <div className="pickdev"><div className="kinds" role="group" aria-label={tr('Common devices', 'Popularne urządzenia')}>{COMMON.map(k => tile(DEVICES.find(x => x.id === k)!))}<button aria-expanded={open} className="other" onClick={() => setOpen(!open)}>{open ? tr('Fewer', 'Mniej') : tr('Something else', 'Coś innego')}</button></div>
    <Reveal open={open}>{() => <div className="pickdev">
      <div className="field"><input type="search" aria-label={tr('Search devices', 'Szukaj urządzeń')} placeholder={tr('Search, e.g. router', 'Szukaj, np. router')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && ask && hit.length) { add(hit[0].id); setQ(''); } }} /></div>
      {GROUPS.map(([g, n]) => { const l = hit.filter(x => x.group === g); return l.length > 0 && <div key={g} role="group" aria-label={inLang(n)}><span className="lab">{inLang(n)}</span><div className="kinds">{l.map(tile)}</div></div>; })}
      {!hit.length && <div className="none"><p className="note">{tr('No such preset. Add a custom device and enter its size.', 'Nie ma takiego na liście. Dodaj własne urządzenie i wpisz jego wymiary.')}</p><div className="kinds"><button onClick={() => add('custom')}>{tr('+ Custom device', '+ Własne urządzenie')}</button></div></div>}
    </div>}</Reveal></div>;
}
const sockets = (d: Device) => { const n = d.ports.filter(o => o.kind === 'power' && o.dir === 'out').length; return tr(`${n} ${n === 1 ? 'socket' : 'sockets'}`, `${n} ${plural(n, 'gniazdo', 'gniazda', 'gniazd')}`); };
/** One device in the list: place and size at once, the rest under “More”. */
function DeviceItem({ d, hit }: { d: Device; hit: boolean }) {
  const pr = useStore(s => s.project), sel = useStore(s => s.sel), { edit, set } = useStore.getState();
  const dv = (id: string, q: Partial<Device>, tag: string) => edit(p => ({ ...p, devices: upd(p.devices, id, q) }), id + tag), zones: [Zone, string][] = [['top', tr('On the desk', 'Na biurku')], ['under', tr('Under the desk', 'Pod biurkiem')], ['floor', tr('On the floor', 'Na podłodze')], ['wall', tr('On the wall', 'Na ścianie')]], sides: [Side, string][] = [['front', tr('front', 'przód')], ['back', tr('back', 'tył')], ['left', tr('left', 'lewa')], ['right', tr('right', 'prawa')], ['bottom', tr('bottom', 'spód')]];
  const copy = (d: Device) => { const r = paste(pr, { t: 'device', o: d }); edit(() => r.project); set({ sel: { t: 'device', id: r.id } }); };
  /** A change of zone: the device goes where it can be put, and a holder under the desktop or a wall straightens the angle. */
  const move = (d: Device, zone: Zone) => { const r = moveTo(pr, d, zone); edit(() => r.project, d.id + 'z'); set({ ...side(r.project, r.project.devices.find(o => o.id === d.id)!), msg: r.notes.length ? r.notes.join(' ') : null }); }, places = placesOf(d.template), fits = places.includes(d.zone), hung = d.zone === 'wall' && !flush(d);
  /** A screen turned on its side: the panel swaps width and height, the foot stays, and the ports keep to the middle. */
  const pivot = (d: Device) => { const r = (v: number) => Math.round(v * 10) / 10, w = r(d.h * 0.77), h = r(d.w / 0.77); dv(d.id, { ...keepCentre(d, { w }), h, ports: d.ports.map(o => ({ ...o, offset: r(w / 2 + (o.offset - d.w / 2) * w / d.w) })) }, 'pv'); };
  const whole = (d: Device, v: number) => (d.rot % 90 ? Math.round(v) : v);
  const port = (d: Device, id: string, q: Partial<Port>, tag: string) => dv(d.id, { ports: upd(d.ports, id, q) }, 'p' + id + tag);
  const on = sel?.t === 'device' && sel.id === d.id;
  return <Item name={nm(d.name)} info={hit ? tr('clash', 'kolizja') : isMains(d) ? sockets(d) : d.zone === 'top' ? '' : zones.find(z => z[0] === d.zone)![1].toLowerCase()} bad={hit} on={on} pick={() => set(on ? { sel: null } : { sel: { t: 'device', id: d.id }, ...side(pr, d) })} del={() => { edit(p => ({ ...p, devices: p.devices.filter(x => x.id !== d.id), cables: p.cables.filter(c => c.from.device !== d.id && c.to.device !== d.id) })); set({ sel: null }); }}>{() => <>
      {d.template === 'custom' && <Txt label={tr('Name', 'Nazwa')} value={d.name} set={v => dv(d.id, { name: v }, 'n')} />}
      {(places.length > 1 || !fits) && <Pick label={tr('Where it is', 'Gdzie stoi')} value={d.zone} set={v => move(d, v)} options={zones.filter(z => places.includes(z[0]) || z[0] === d.zone)} />}
      {!fits && <p className="note">{tr('This is an unusual place for this device. You can change it above.', 'To nietypowe miejsce dla tego urządzenia. Możesz je zmienić powyżej.')}</p>}
      {d.zone === 'under' && <><AutoPlace d={d} />{d.pinned && <PlaceBox d={d} />}</>}
      <BrickCables d={d} />
      {d.zone === 'wall' && <Row><Num label={tr('From left', 'Od lewej')} value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label={tr('Above floor', 'Nad podłogą')} value={d.z} set={v => dv(d.id, { z: v }, 'zz')} /></Row>}
      <Outlets d={d} />
      <Row n={3}><Num label={tr('Width', 'Szerokość')} value={d.w} min={5} max={3000} set={v => dv(d.id, { w: v }, 'w')} /><Num label={tr('Depth', 'Głębokość')} value={d.d} min={5} max={3000} set={v => dv(d.id, { d: v }, 'd')} /><Num label={tr('Height', 'Wysokość')} value={d.h} min={2} max={3000} set={v => dv(d.id, { h: v }, 'h')} /></Row>
      {d.template === 'custom' && <Seg label={tr('Shape', 'Kształt')} value={d.round ? 1 : 0} set={v => dv(d.id, { round: v === 1 }, 'ro')} options={[[0, tr('Rectangular', 'Prostokątny')], [1, tr('Round', 'Okrągły')]]} />}
      <More title={tr('More', 'Więcej')}>
        {d.template !== 'custom' && <Txt label={tr('Name', 'Nazwa')} value={d.name} set={v => dv(d.id, { name: v }, 'n')} />}
        {d.template === 'laptop' && d.zone === 'top' && <Seg label={tr('Laptop', 'Laptop')} value={d.upright ? 1 : 0} set={v => edit(p => ({ ...p, devices: p.devices.map(x => (x.id === d.id ? stood(x, v === 1) : x)) }))} options={[[0, tr('Open', 'Otwarty')], [1, tr('Closed, in a stand', 'Zamknięty, w stojaku')]]} />}
        {d.template === 'monitor' && <Seg label={tr('Video cables', 'Kable wideo')} value={d.feeds ?? 1} set={v => { if (v === (d.feeds ?? 1)) return; const r = setFeeds(pr, d.id, v === 2 ? 2 : 1); edit(() => r.project); set({ msg: r.notes.length ? r.notes.join(' ') : null }); }} options={[[1, tr('One', 'Jeden')], [2, tr('Two, side by side', 'Dwa, obraz obok obrazu')]]} />}
        {d.template === 'monitor' && d.zone === 'top' && <><Seg label={tr('Screen', 'Ekran')} value={d.w < d.h * 0.77 ? 1 : 0} set={v => { if (v !== (d.w < d.h * 0.77 ? 1 : 0)) pivot(d); }} options={[[0, tr('Landscape', 'Poziomo')], [1, tr('Portrait', 'Pionowo')]]} />
        <Seg label={tr('Mount', 'Mocowanie')} value={d.arm ? 1 : 0} set={v => dv(d.id, v ? clampAt(pr, { ...d, arm: d.arm ?? { x: 0, ...ARM } }, d.x + footprint(d).w / 2) : { arm: null }, 'arm')} options={[[0, tr('On a foot', 'Na stopce')], [1, tr('On an arm', 'Na ramieniu')]]} /></>}
        {d.zone === 'under' ? !d.pinned && <PlaceBox d={d} /> : <>{d.zone !== 'wall' && <Row><Num label={tr('From left', 'Od lewej')} value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label={tr('From front', 'Od przodu')} value={whole(d, d.y)} min={-3000} set={v => dv(d.id, { y: v }, 'y')} /></Row>}
      {hung && <Num label={tr('Gap behind it, to the wall', 'Odstęp z tyłu, do ściany')} value={standoff(d)} max={1000} set={v => dv(d.id, { out: v }, 'out')} />}
      {(!hung || d.template === 'monitor') && <Turn d={d} now={d.rot} put={(q, tag) => dv(d.id, q, tag)} />}
      {d.arm && <><span className="lab">{tr('Arm clamp', 'Zacisk ramienia')}</span><Row n={3}><Num label={tr('From left', 'Od lewej')} value={d.arm.x} max={pr.desk.width} set={v => dv(d.id, { arm: { ...d.arm!, x: v } }, 'ax')} /><Num label={tr('Width', 'Szerokość')} value={d.arm.w} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, w: v } }, 'aw')} /><Num label={tr('Depth', 'Głębokość')} value={d.arm.d} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, d: v } }, 'ad')} /></Row><p className="note">{tr('The clamp grips the rear edge and also takes space under the desk, so channels avoid it. The size is typical; measure yours.', 'Zacisk obejmuje tylną krawędź i zajmuje też miejsce pod blatem, więc kanały go omijają. To typowe wymiary, zmierz swój.')}</p></>}</>}
        {d.zone === 'top' && <Row><Num label={tr('Raised above desk', 'Wysokość nad blatem')} value={d.lift} max={2000} set={v => dv(d.id, { lift: v }, 'li')} />{d.template === 'monitor' && <Num label={tr('Curve, 0 is flat', 'Krzywizna (0 to płaski)')} value={d.curve} max={10000} set={v => dv(d.id, { curve: v }, 'cu')} />}</Row>}
        <Row><Num label={tr('Weight', 'Waga')} unit="g" value={d.weight} set={v => dv(d.id, { weight: v }, 'g')} />{d.strip ? <Num label={tr('Strip limit', 'Limit listwy')} unit="W" value={d.stripMax} set={v => dv(d.id, { stripMax: v }, 'sm')} /> : <Num label={tr('Power draw', 'Pobór mocy')} unit="W" value={d.watts} set={v => dv(d.id, { watts: v }, 'wt')} />}</Row>
        <More title={tr(`Ports (${d.ports.length})`, `Porty (${d.ports.length})`)}>{d.ports.map(o => <div key={o.id} className="port-ed"><Txt label={tr('Name', 'Nazwa')} value={o.name} set={v => port(d, o.id, { name: v }, 'n')} /><Row><Pick label={tr('Type', 'Rodzaj')} value={o.kind} set={v => port(d, o.id, { kind: v }, 'k')} options={KINDS} /><Pick label={tr('Direction', 'Kierunek')} value={o.dir} set={v => port(d, o.id, { dir: v }, 'd')} options={[['in', tr('input', 'wejście')], ['out', tr('output', 'wyjście')], ['both', tr('both', 'oba')]]} /></Row><Row><Pick label={tr('Side', 'Strona')} value={o.side} set={v => port(d, o.id, { side: v }, 's')} options={sides} /><Num label={tr('From edge', 'Od krawędzi')} value={o.offset} max={3000} set={v => port(d, o.id, { offset: v }, 'o')} /></Row><button className="quiet del" onClick={() => edit(p => ({ ...p, devices: upd(p.devices, d.id, { ports: d.ports.filter(x => x.id !== o.id) }), cables: p.cables.filter(c => !(c.from.device === d.id && c.from.port === o.id) && !(c.to.device === d.id && c.to.port === o.id)) }))}>{tr('Delete port', 'Usuń port')}</button></div>)}<div className="kinds"><button onClick={() => dv(d.id, { ports: [...d.ports, { id: newId('p', d.ports), name: `Port ${d.ports.length + 1}`, kind: 'data', dir: 'both', side: 'back', offset: Math.round(d.w / 2) }] }, 'pa')}>{tr('Add a port', 'Dodaj port')}</button></div></More>
        {d.zone === 'under' && <More title={tr('Mounting and cooling', 'Mocowanie i chłodzenie')}><Seg value={d.mount} set={v => dv(d.id, d.pinned ? keepCentre(d, { mount: v }) : { mount: v }, 'mt')} options={[['holder', tr('Printed holder', 'Drukowany uchwyt')], ['own', tr('My own mounting', 'Własne mocowanie')]]} /><Num label={tr('Free space for cooling', 'Wolne miejsce na chłodzenie')} value={d.airGap} max={300} set={v => dv(d.id, { airGap: v }, 'ag')} /><Check label={tr('This is a power strip', 'To jest listwa zasilająca')} value={d.strip} set={v => dv(d.id, { strip: v }, 'st')} /></More>}
        {(d.pinned || d.zone !== 'under') && <Check label={tr('Lock position', 'Zablokuj położenie')} hint={tr('It cannot be moved by accident on the drawing.', 'Na rysunku nie da się tego przypadkiem przesunąć.')} value={d.fixed} set={v => dv(d.id, { fixed: v }, 'fx')} />}
        <button className="quiet strong" onClick={() => copy(d)}>{tr('Duplicate', 'Duplikuj')}</button>
      </More>
    </>}</Item>;
}
export function DevicesStep() {
  const pr = useStore(s => s.project), { edit, set } = useStore.getState(), pack = getSystem(pr.system), own = ownGear(pr), mains = pr.devices.filter(isMains), strip = mains.some(d => d.strip), hit = new Set(arrangeIssues(pr).filter(i => i.code === 'clash').flatMap(i => i.refs ?? []));
  const add = (id: string) => { const r = addWired(useStore.getState().project, id); const d = r.project.devices.find(q => q.id === r.id)!; edit(() => r.project); /* a strip and an outlet open at once, because the number of sockets has to be entered */ set({ sel: isMains(d) ? { t: 'device', id: d.id } : null, ...side(r.project, d), msg: r.notes.length ? r.notes.join(' ') : null }); };
  return <>
    <Head title={tr('What is on your desk?', 'Co masz na biurku?')}>{tr('Click what you have. Then drag things on the drawing to where they stand.', 'Kliknij to, co masz. Potem przeciągnij rzeczy na rysunku tam, gdzie stoją.')}</Head>
    <DeskSize />
    <AddDevice add={add} />
    {own.length > 0 && <section><h2>{tr('Your devices ', 'Twoje urządzenia ')}<span>{own.length}</span></h2><ul className="list" aria-label={tr('Devices', 'Urządzenia')}>{own.map(d => <DeviceItem key={d.id} d={d} hit={hit.has(d.id)} />)}</ul></section>}
    <section><h2>{tr('Power ', 'Zasilanie ')}<span>{mains.length}</span></h2>{mains.length > 0 && <ul className="list" aria-label={tr('Power strips and outlets', 'Listwy i gniazdka')}>{mains.map(d => <DeviceItem key={d.id} d={d} hit={hit.has(d.id)} />)}</ul>}
      <div className="kinds" role="group" aria-label={tr('Add a power source', 'Dodaj źródło zasilania')}><button onClick={() => add('strip')}>{tr('+ Power strip', '+ Listwa zasilająca')}</button><button onClick={() => add('wall-power')}>{tr('+ Wall outlet', '+ Gniazdko w ścianie')}</button></div></section>
    <Issues list={projectSafety(pr).filter(i => i.level !== 'info')} />
    <div className="mores"><More title={tr('Desk shape and thickness', 'Kształt i grubość biurka')}><DeskShape /></More>
      <More title={strip ? tr('Power: from a strip', 'Zasilanie: z listwy') : tr('Power: straight from the wall', 'Zasilanie: prosto ze ściany')}><PowerBox /></More></div>
    {own.length > 0 && <p className="note">{tr('Device sizes are typical. Click a device to enter yours. ', 'Wymiary urządzeń są typowe. Kliknij urządzenie, żeby wpisać swoje. ')}{pack.plannerNotes[1] && inLang(pack.plannerNotes[1])}</p>}
  </>;
}
function PrinterPick({ custom }: { custom: () => void }) {
  const P = useStore(s => s.project.printer), edit = useStore(s => s.edit);
  return <Pick label={tr('Which printer do you have?', 'Jaką masz drukarkę?')} value={P.id} set={v => { const q = PRINTERS.find(x => x.id === v)!; edit(p => ({ ...p, printer: { ...p.printer, id: v, name: q.name, ...(v === 'custom' ? {} : { x: q.x, y: q.y, z: q.z }) } })); if (v === 'custom') custom(); }} options={PRINTERS.map(q => [q.id, q.id === 'custom' ? tr('Other, I will enter the size below', 'Inną, wymiary wpiszę niżej') : q.name])} />;
}
function PrinterForm() {
  const pr = useStore(s => s.project), edit = useStore(s => s.edit), P = pr.printer, pack = getSystem(pr.system), s = (q: Partial<Project['printer']>, tag = '') => edit(p => ({ ...p, printer: { ...p.printer, ...q } }), tag);
  const best = useMemo(() => { let b = [0, 0]; for (let x = 1; x <= pack.plate.maxCells; x++) for (let y = 1; y <= x; y++) if (x * y > b[0] * b[1] && fits(pack.plate.size({ nx: x, ny: y, borders: { top: false, right: false, bottom: false, left: false }, custom: false }), P)) b = [x, y]; return b; }, [P, pack]), run = maxStraight(pack, 1, pack.channel.heights[0], P);
  return <>
    <Row n={3}><Num label={tr('Width X', 'Szerokość X')} unit="mm" value={P.x} min={20} max={2000} set={v => s({ x: v, id: 'custom', name: 'Custom' }, 'x')} /><Num label={tr('Depth Y', 'Głębokość Y')} unit="mm" value={P.y} min={20} max={2000} set={v => s({ y: v, id: 'custom', name: 'Custom' }, 'y')} /><Num label={tr('Height Z', 'Wysokość Z')} unit="mm" value={P.z} min={10} max={2000} set={v => s({ z: v, id: 'custom', name: 'Custom' }, 'z')} /></Row>
    <Num label={tr('Margin from the bed edge', 'Margines od krawędzi stołu')} unit="mm" value={P.margin} max={50} set={v => s({ margin: v }, 'm')} />
    <Check label={tr('Diagonal printing is fine', 'Można drukować po skosie')} hint={tr('Allows longer channels on a small bed.', 'Pozwala na dłuższe kanały na małym stole.')} value={P.diagonal} set={v => s({ diagonal: v })} />
    <dl className="facts"><Fact k={tr('Largest plate', 'Największa płytka')} v={best[0] ? `${best[0]} × ${best[1]}` : tr('none fits', 'żadna się nie mieści')} /><Fact k={tr('Longest straight channel', 'Najdłuższy prosty kanał')} v={run ? `${Math.round(run * pack.pitch)} mm` : tr('none fits ', 'żaden się nie mieści')} /></dl>
    <p className="note">{tr('Plate teeth are included in the size. Bed sizes come from the makers; some slicers also reserve purge zones.', 'Wymiar uwzględnia zęby płytki. Rozmiary stołów podają producenci, a niektóre slicery rezerwują też miejsce na czyszczenie dyszy.')}</p>
  </>;
}
