import { useMemo, useState, type ReactNode } from 'react';
import { cableTemplate } from '../data/connect';
import { portsIn } from '../data/names';
import { CABLES, DEVICES, KIND_COLORS, OBSTACLES, PRINTERS } from '../data/presets';
import { maxStraight } from '../engine/channels';
import { buildGrid, gridIssues } from '../engine/grid';
import { projectSafety } from '../engine/safety';
import type { Cable, CableKind, Device, Issue, Port, Project, Side, Zone } from '../engine/types';
import { fits } from '../engine/util';
import { newId, useSolution, useStale, useStore, type View } from '../state/store';
import { getSystem } from '../systems';
import { PORT_COLORS } from './Drawing';
import { Check, More, Num, Pick, Row, Seg, Slide, Txt } from './fields';
import { useT } from './i18n';
import { Icon } from './icons';
import { Reveal } from './motion';
import { CableForm, LengthPick, Outlets, PlaceBox, PowerBox } from './Place';
import { CableChannel, ChannelChoice, WireBox } from './Wire';

const upd = <T extends { id: string }>(l: T[], id: string, q: Partial<T>) => l.map(o => (o.id === id ? { ...o, ...q } : o));
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <div className="head"><h1>{title}</h1>{children && <p>{children}</p>}</div>;
export const Fact = ({ k, v }: { k: string; v: ReactNode }) => <div><dt>{k}</dt><dd>{v}</dd></div>;
export const Dash = ({ c }: { c: string }) => <i className="dash" style={{ background: c }} aria-hidden="true" />;
/** Pozycja listy: jedna linia, a po wybraniu rozwinięcie między dwiema czarnymi kreskami. */
export function Item({ name, info, on, pick, del, dash, bad, children }: { name: string; info?: string; on: boolean; pick: () => void; del?: () => void; dash?: string; bad?: boolean; children?: ReactNode }) {
  const { t } = useT();
  return <li className={`item${on ? ' on' : ''}`}><button className="line" aria-expanded={on} onClick={pick}>{dash && <Dash c={dash} />}<span className="nm">{name || '–'}</span>{info && <span className={`in${bad ? ' bad' : ''}${/\d/.test(info) ? '' : ' txt'}`}>{info}</span>}</button><Reveal open={on}><div className="item-b">{children}{del && <button className="quiet del" onClick={del}>{t('Usuń', 'Delete')}</button>}</div></Reveal></li>;
}
/** „+ Dodaj”: jedna opcja działa od razu, kilka otwiera listę w panelu. */
export function Add({ label, options }: { label: string; options: [string, string, () => void][] }) {
  const [open, setOpen] = useState(false);
  return <div className="add"><button className="quiet strong" aria-expanded={options.length > 1 ? open : undefined} onClick={() => (options.length > 1 ? setOpen(!open) : options[0][2]())}>+ {label}</button><Reveal open={open}><div className="kinds">{options.map(([k, n, f]) => <button key={k} onClick={() => { setOpen(false); f(); }}>{n}</button>)}</div></Reveal></div>;
}
/** Pierwsze zdanie jest tytułem, reszta i rada są pod spodem. */
export function Issues({ list }: { list: Issue[] }) {
  const { t, msg } = useT(), pr = useStore(s => s.project), set = useStore(s => s.set);
  const go = (i: Issue) => { const id = i.refs?.[0]; if (!id) return; const c = pr.cables.some(x => x.id === id), d = pr.devices.find(x => x.id === id), hole = pr.desk.cutouts.some(x => x.id === id), ob = pr.obstacles.some(x => x.id === id); set(c ? { step: 'layout', sel: { t: 'cable', id } } : d ? { step: 'devices', view: d.zone === 'top' ? 'top' : 'bottom', sel: { t: 'device', id } } : hole || ob ? { step: 'desk', view: 'bottom', sel: { t: hole ? 'cutout' : 'obstacle', id } } : { step: 'layout', view: 'bottom', sel: { t: 'parts', ids: i.refs! } }); };
  if (!list.length) return null;
  return <ul className="issues">{list.map((i, n) => { const full = msg(i.text), cut = full.length > 90 ? full.indexOf(': ') : -1, [a, ...rest] = cut > 0 ? [full.slice(0, cut), full.slice(cut + 2)] : full.split(/(?<=[^\s.]{3})\.\s+(?=[A-ZŁŚŻĆ„“])/), more = rest.join('. '); return <li key={n} className={i.level}><details open={i.level === 'error'}><summary><Icon n={i.level} size={18} /><span>{a.replace(/\.$/, '')}</span></summary><div>{more && <p>{more}</p>}{i.fix && <p>{msg(i.fix)}</p>}{i.refs?.length ? <button className="link" onClick={() => go(i)}>{t('Pokaż na rysunku', 'Show on the drawing')}</button> : null}</div></details></li>; })}</ul>;
}

export function DeskStep() {
  const { t, len, lang } = useT(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), sel = useStore(s => s.sel), mesh = useStore(s => s.mesh), tool = useStore(s => s.tool), D = pr.desk, pack = getSystem(pr.system), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, pack]);
  const d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag), cut = (id: string, q: object, tag: string) => d({ cutouts: upd(D.cutouts, id, q) }, id + tag), ob = (id: string, q: object, tag: string) => edit(p => ({ ...p, obstacles: upd(p.obstacles, id, q) }), id + tag);
  const hole = (kind: 'grommet' | 'cutout') => { const id = newId('g', D.cutouts); d({ cutouts: [...D.cutouts, { id, kind, name: kind === 'grommet' ? t('Przelotka', 'Grommet') + ` ${D.cutouts.length + 1}` : t('Wycięcie', 'Cutout') + ` ${D.cutouts.length + 1}`, round: kind === 'grommet', x: Math.round(D.width / 2 - 40), y: Math.round(D.depth - 120), w: kind === 'grommet' ? 80 : 200, d: 80 }] }); set({ sel: { t: 'cutout', id }, tool: 'select' }); };
  const block = (o: (typeof OBSTACLES)[number]) => { const id = newId('o', pr.obstacles), w = Math.min(o.w, D.width - 100); edit(p => ({ ...p, obstacles: [...p.obstacles, { id, kind: o.kind, name: o.name[lang], w, d: o.d, h: o.h, margin: o.margin, x: Math.round((D.width - w) / 2), y: Math.round((D.depth - o.d) / 2) }] })); set({ sel: { t: 'obstacle', id }, tool: 'select', view: 'bottom' }); };
  const pick = (k: 'cutout' | 'obstacle', id: string) => () => set({ sel: sel?.t === k && sel.id === id ? null : { t: k, id }, tool: 'select' }), short = (v: number) => len(v).replace(' mm', ''), tools = [['select', t('Wskazuj', 'Select')], ['erase', t('Usuń pola', 'Erase cells')], ['erase-rect', t('Usuń prostokąt', 'Erase area')], ['restore', t('Przywróć pola', 'Restore cells')], ['restore-rect', t('Przywróć prostokąt', 'Restore area')]] as const;
  return <>
    <Head title={t('Biurko', 'Desk')}>{t('Zmierz blat od spodu i zaznacz, co na nim przeszkadza.', 'Measure the underside and mark what is in the way.')}</Head>
    <div className="grid2"><Num label={t('Szerokość', 'Width')} value={D.width} min={100} max={4000} set={v => d({ width: v }, 'w')} /><Num label={t('Głębokość', 'Depth')} value={D.depth} min={100} max={3000} set={v => d({ depth: v }, 'd')} /><Num label={t('Grubość blatu', 'Thickness')} value={D.thickness} min={5} max={100} set={v => d({ thickness: v }, 't')} /><Num label={t('Odstęp od ściany', 'Gap to the wall')} value={D.wallGap} max={1000} set={v => d({ wallGap: v }, 'wg')} /></div>
    <section><h2>{t('Przeszkody i otwory', 'Obstacles and holes')}</h2><ul className="list">
      {pr.obstacles.map(o => <Item key={o.id} name={o.name} info={`${short(o.w)} × ${short(o.d)}`} on={sel?.t === 'obstacle' && sel.id === o.id} pick={pick('obstacle', o.id)} del={() => edit(p => ({ ...p, obstacles: p.obstacles.filter(x => x.id !== o.id) }))}>
        <Txt label={t('Nazwa', 'Name')} value={o.name} set={v => ob(o.id, { name: v }, 'n')} />
        <div className="grid2"><Num label={t('Od lewej', 'From left')} value={o.x} min={-500} set={v => ob(o.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={o.y} min={-500} set={v => ob(o.id, { y: v }, 'y')} /><Num label={t('Szerokość', 'Width')} value={o.w} min={1} set={v => ob(o.id, { w: v }, 'w')} /><Num label={t('Głębokość', 'Depth')} value={o.d} min={1} set={v => ob(o.id, { d: v }, 'd')} /><Num label={t('Wysokość w dół', 'Height down')} value={o.h} min={1} set={v => ob(o.id, { h: v }, 'h')} /><Num label={t('Margines wokół', 'Margin around')} value={o.margin} max={300} set={v => ob(o.id, { margin: v }, 'm')} /></div>
      </Item>)}
      {D.cutouts.map(c => <Item key={c.id} name={c.name} info={c.round ? `⌀ ${short(c.w)}` : `${short(c.w)} × ${short(c.d)}`} on={sel?.t === 'cutout' && sel.id === c.id} pick={pick('cutout', c.id)} del={() => d({ cutouts: D.cutouts.filter(o => o.id !== c.id) })}>
        <Txt label={t('Nazwa', 'Name')} value={c.name} set={v => cut(c.id, { name: v }, 'n')} />
        <Seg value={c.round ? 'o' : 'p'} set={v => cut(c.id, v === 'o' ? { round: true, d: c.w } : { round: false }, 'r')} options={[['o', t('Okrągła', 'Round')], ['p', t('Prostokątna', 'Rectangular')]]} />
        <div className="grid2"><Num label={t('Od lewej', 'From left')} value={c.x} max={D.width} set={v => cut(c.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={c.y} max={D.depth} set={v => cut(c.id, { y: v }, 'y')} /><Num label={c.round ? t('Średnica', 'Diameter') : t('Szerokość', 'Width')} value={c.w} min={5} max={D.width} set={v => cut(c.id, c.round ? { w: v, d: v } : { w: v }, 'w')} />{!c.round && <Num label={t('Głębokość', 'Depth')} value={c.d} min={5} max={D.depth} set={v => cut(c.id, { d: v }, 'd')} />}</div>
        <Check label={t('Kable mogą tędy przechodzić', 'Cables may pass here')} value={c.kind === 'grommet'} set={v => cut(c.id, { kind: v ? 'grommet' : 'cutout' }, 'k')} />
      </Item>)}</ul>
      {!D.cutouts.length && <p className="note">{t('Bez przelotki kable zejdą za tylną krawędzią blatu.', 'Without a grommet, cables go down behind the rear edge.')}</p>}
      <Add label={t('Dodaj', 'Add')} options={[['g', t('Przelotka', 'Grommet'), () => hole('grommet')], ['c', t('Wycięcie w blacie', 'Desktop cutout'), () => hole('cutout')], ...OBSTACLES.map((o): [string, string, () => void] => [o.kind, t(o.name), () => block(o)])]} />
    </section>
    <dl className="facts"><Fact k={t('Siatka', 'Grid')} v={t(`${g.nx} × ${g.ny} pól`, `${g.nx} × ${g.ny} cells`)} /><Fact k={t('Pole', 'Cell')} v={len(pack.pitch)} /><Fact k={t('Stół drukarki', 'Printer bed')} v={`${short(pr.printer.x)} × ${len(pr.printer.y)}`} /></dl>
    <Issues list={gridIssues(pr, g, pack)} />
    <div className="mores">
      <More title={t('Kształt i wysokość', 'Shape and height')}>
        <Seg label={t('Kształt', 'Shape')} value={D.shape} set={v => d({ shape: v, notch: { ...D.notch, w: Math.min(D.notch.w, D.width - 200), d: Math.min(D.notch.d, D.depth - 200) } })} options={[['rect', t('Prostokąt', 'Rectangle')], ['L', t('Kształt L', 'L-shape')]]} />
        {D.shape === 'L' && <><p className="note">{t('Wymiary biurka to cały obrys. Podaj róg, którego brakuje z przodu.', 'The desk size is the whole outline. Enter the missing front corner.')}</p><Seg label={t('Brakujący róg', 'Missing corner')} value={D.notch.side} set={v => d({ notch: { ...D.notch, side: v } })} options={[['left', t('Po lewej', 'Left')], ['right', t('Po prawej', 'Right')]]} /><Row><Num label={t('Szerokość rogu', 'Corner width')} value={D.notch.w} max={D.width - 100} set={v => d({ notch: { ...D.notch, w: v } }, 'nw')} /><Num label={t('Głębokość rogu', 'Corner depth')} value={D.notch.d} max={D.depth - 100} set={v => d({ notch: { ...D.notch, d: v } }, 'nd')} /></Row></>}
        <Check label={t('Biurko regulowane', 'Height-adjustable desk')} hint={t('Kable do podłogi i ściany dostaną długość na najwyższe położenie.', 'Floor and wall cables get enough length for the highest position.')} value={D.sitStand} set={v => d({ sitStand: v, heightMax: v ? Math.max(D.heightMax, D.heightMin + 400) : D.heightMin })} />
        <Row><Num label={D.sitStand ? t('Najniżej', 'Lowest') : t('Wysokość biurka', 'Desk height')} value={D.heightMin} min={300} max={1500} set={v => d({ heightMin: v, ...(D.sitStand ? {} : { heightMax: v }) }, 'hm')} />{D.sitStand && <Num label={t('Najwyżej', 'Highest')} value={D.heightMax} min={D.heightMin} max={1500} set={v => d({ heightMax: v }, 'hx')} />}</Row>
      </More>
      <More title={t('Siatka pod blatem', 'Grid under the desk')} on={mesh} toggle={v => set({ mesh: v, tool: 'select', sel: null, ...(v ? { view: 'bottom' } : {}) })}>
        <p className="note">{t('Płytki pokryją cały wolny spód. Usuń miejsca, w których ich nie chcesz.', 'Plates cover the whole free underside. Remove the places where you do not want them.')}</p>
        <div className="kinds" role="group" aria-label={t('Narzędzia siatki', 'Grid tools')}>{tools.map(([k, l]) => <button key={k} aria-pressed={tool === k} onClick={() => set({ tool: k, view: 'bottom' })}>{l}</button>)}</div>
        {pr.removed.length > 0 && <p className="note">{t(`Usunięte pola: ${pr.removed.length}.`, `Removed cells: ${pr.removed.length}.`)} <button className="link" onClick={() => edit(p => ({ ...p, removed: [] }))}>{t('Przywróć wszystkie', 'Restore all')}</button></p>}
        <Seg label={t('Położenie w poziomie', 'Horizontal position')} value={D.alignX} set={v => d({ alignX: v })} options={[['left', t('Do lewej', 'Left')], ['center', t('Środek', 'Centre')], ['right', t('Do prawej', 'Right')]]} />
        <Seg label={t('Położenie w głąb', 'Depth position')} value={D.alignY} set={v => d({ alignY: v })} options={[['front', t('Do przodu', 'Front')], ['center', t('Środek', 'Centre')], ['back', t('Do tyłu', 'Back')]]} />
        <p className="note">{D.width % pack.pitch || D.depth % pack.pitch ? t(`Poza siatką zostaje: z lewej ${len(g.rest.left)}, z prawej ${len(g.rest.right)}, z przodu ${len(g.rest.front)}, z tyłu ${len(g.rest.back)}.`, `Left outside the grid: left ${len(g.rest.left)}, right ${len(g.rest.right)}, front ${len(g.rest.front)}, back ${len(g.rest.back)}.`) : t('Siatka wypełnia blat bez reszty.', 'The grid fills the desktop exactly.')}</p>
        <Check label={t('Schowaj zapas i zejścia kabli', 'Hide spare cable and drops')} hint={t('Zapas długich kabli trafi do pudełek, a kable do podłogi i ściany do wspólnej osłony. Więcej druku, mniej kabli na widoku.', 'Spare cable goes into boxes, and cables to the floor and wall into a shared sleeve or chain. More printing, fewer visible cables.')} value={pr.rules.hide} set={v => edit(p => ({ ...p, rules: { ...p.rules, hide: v } }))} />
        <Check label={t('Tylko potrzebna siatka', 'Only the grid that is needed')} hint={t('Płytki powstaną tylko pod kanałami i uchwytami. Mniej druku, ale trudniej coś później dołożyć.', 'Plates only under channels and holders. Less printing, but harder to extend later.')} value={pr.rules.minimalGrid} set={v => edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } }))} />
      </More>
      <More title={t('Drukarka', 'Printer')}><PrinterForm /></More>
    </div>
  </>;
}

const KINDS = (t: (a: string, b: string) => string): [CableKind, string][] => [['power', t('Zasilanie', 'Power')], ['data', t('Dane', 'Data')], ['video', t('Obraz', 'Video')], ['audio', t('Dźwięk', 'Audio')]];
/** Sprzęt ogląda się z tej strony blatu, po której jest. */
const side = (d: { zone: Zone }): { view?: View } => (d.zone === 'top' ? { view: 'top' } : d.zone === 'under' ? { view: 'bottom' } : {});
export function DevicesStep() {
  const { t, lang } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), { edit, set } = useStore.getState(), pack = getSystem(pr.system);
  const dv = (id: string, q: Partial<Device>, tag: string) => edit(p => ({ ...p, devices: upd(p.devices, id, q) }), id + tag), zones: [Zone, string][] = [['top', t('Na biurku', 'On the desk')], ['under', t('Pod blatem', 'Under the desk')], ['floor', t('Na podłodze', 'On the floor')], ['wall', t('Na ścianie', 'On the wall')]], sides: [Side, string][] = [['front', t('przód', 'front')], ['back', t('tył', 'back')], ['left', t('lewy bok', 'left')], ['right', t('prawy bok', 'right')], ['bottom', t('spód', 'bottom')]];
  const add = (id: string) => { const tp = DEVICES.find(x => x.id === id)!, m = portsIn(lang, tp.make()), nid = newId('d', pr.devices), same = pr.devices.filter(d => d.template === id).length; edit(p => ({ ...p, devices: [...p.devices, { ...m, id: nid, name: tp.name[lang] + (same ? ` ${same + 1}` : ''), x: Math.round((p.desk.width - m.w) / 2 / 5) * 5 + same * 40, y: m.zone === 'wall' ? p.desk.depth + p.desk.wallGap : Math.max(0, Math.round((p.desk.depth - m.d - 30) / 5) * 5) }] })); set({ sel: { t: 'device', id: nid }, ...side(m) }); };
  const port = (d: Device, id: string, q: Partial<Port>, tag: string) => dv(d.id, { ports: upd(d.ports, id, q) }, 'p' + id + tag);
  return <>
    <Head title={t('Sprzęt', 'Devices')}>{t('Przeciągnij urządzenie albo wpisz jego miejsce.', 'Drag a device or type its position.')}</Head>
    <PowerBox />
    <section><ul className="list" aria-label={t('Urządzenia', 'Devices')}>{pr.devices.map(d => { const on = sel?.t === 'device' && sel.id === d.id; return <Item key={d.id} name={d.name} info={zones.find(z => z[0] === d.zone)![1].toLowerCase()} on={on} pick={() => set(on ? { sel: null } : { sel: { t: 'device', id: d.id }, ...side(d) })} del={() => edit(p => ({ ...p, devices: p.devices.filter(x => x.id !== d.id), cables: p.cables.filter(c => c.from.device !== d.id && c.to.device !== d.id) }))}>
      {on && <WireBox only={d.id} />}
      <Txt label={t('Nazwa', 'Name')} value={d.name} set={v => dv(d.id, { name: v }, 'n')} />
      <Pick label={t('Gdzie stoi', 'Where it is')} value={d.zone} set={v => { dv(d.id, { zone: v, ...(v === 'wall' ? { y: pr.desk.depth + pr.desk.wallGap, z: 300 } : {}), pinned: v !== 'under' || d.pinned }, 'z'); set(side({ zone: v })); }} options={zones} />
      {d.zone === 'under' ? <PlaceBox d={d} /> : <><Row><Num label={t('Od lewej', 'From left')} value={d.x} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={d.y} min={-3000} set={v => dv(d.id, { y: v }, 'y')} />{d.zone === 'wall' && <Num label={t('Nad podłogą', 'Above floor')} value={d.z} set={v => dv(d.id, { z: v }, 'zz')} />}</Row>
        <Seg label={t('Obrót', 'Rotation')} value={d.rot} set={v => dv(d.id, { rot: v }, 'r')} options={[[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']]} /></>}
      <Outlets d={d} />
      <Row n={3}><Num label={t('Szerokość', 'Width')} value={d.w} min={5} max={3000} set={v => dv(d.id, { w: v }, 'w')} /><Num label={t('Głębokość', 'Depth')} value={d.d} min={5} max={3000} set={v => dv(d.id, { d: v }, 'd')} /><Num label={t('Wysokość', 'Height')} value={d.h} min={2} max={3000} set={v => dv(d.id, { h: v }, 'h')} /></Row>
      <Row><Num label={t('Waga', 'Weight')} unit="g" value={d.weight} set={v => dv(d.id, { weight: v }, 'g')} />{d.strip ? <Num label={t('Limit listwy', 'Strip limit')} unit="W" value={d.stripMax} set={v => dv(d.id, { stripMax: v }, 'sm')} /> : <Num label={t('Pobór mocy', 'Power draw')} unit="W" value={d.watts} set={v => dv(d.id, { watts: v }, 'wt')} />}</Row>
      <More title={t('Porty', 'Ports') + ` (${d.ports.length})`}>{d.ports.map(o => <div key={o.id} className="port-ed"><Txt label={t('Nazwa', 'Name')} value={o.name} set={v => port(d, o.id, { name: v }, 'n')} /><Row><Pick label={t('Rodzaj', 'Type')} value={o.kind} set={v => port(d, o.id, { kind: v }, 'k')} options={KINDS(t)} /><Pick label={t('Kierunek', 'Direction')} value={o.dir} set={v => port(d, o.id, { dir: v }, 'd')} options={[['in', t('wejście', 'input')], ['out', t('wyjście', 'output')], ['both', t('oba', 'both')]]} /></Row><Row><Pick label={t('Ścianka', 'Side')} value={o.side} set={v => port(d, o.id, { side: v }, 's')} options={sides} /><Num label={t('Od krawędzi', 'From edge')} value={o.offset} max={3000} set={v => port(d, o.id, { offset: v }, 'o')} /></Row><button className="quiet del" onClick={() => edit(p => ({ ...p, devices: upd(p.devices, d.id, { ports: d.ports.filter(x => x.id !== o.id) }), cables: p.cables.filter(c => !(c.from.device === d.id && c.from.port === o.id) && !(c.to.device === d.id && c.to.port === o.id)) }))}>{t('Usuń port', 'Delete port')}</button></div>)}<div className="kinds"><button onClick={() => dv(d.id, { ports: [...d.ports, { id: newId('p', d.ports), name: `Port ${d.ports.length + 1}`, kind: 'data', dir: 'both', side: 'back', offset: Math.round(d.w / 2) }] }, 'pa')}>{t('Dodaj port', 'Add a port')}</button></div></More>
      {d.zone === 'under' && <More title={t('Mocowanie i chłodzenie', 'Mounting and cooling')}><Seg value={d.mount} set={v => dv(d.id, { mount: v }, 'mt')} options={[['holder', t('Drukowany uchwyt', 'Printed holder')], ['own', t('Mocuję po swojemu', 'My own mounting')]]} /><Num label={t('Wolne miejsce na chłodzenie', 'Free space for cooling')} value={d.airGap} max={300} set={v => dv(d.id, { airGap: v }, 'ag')} /><Check label={t('To jest listwa zasilająca', 'This is a power strip')} value={d.strip} set={v => dv(d.id, { strip: v }, 'st')} /></More>}
    </Item>; })}</ul>
    <Add label={t('Dodaj urządzenie', 'Add a device')} options={DEVICES.map((x): [string, string, () => void] => [x.id, t(x.name), () => add(x.id)])} /></section>
    <Issues list={projectSafety(pr).filter(i => i.level !== 'info')} />
    <p className="note">{t('Wymiary wzorów są typowe. Zmierz swój sprzęt i popraw liczby.', 'Preset sizes are typical. Measure your gear and correct the numbers.')} {pack.plannerNotes[1] && t(pack.plannerNotes[1])}</p>
  </>;
}

export function CablesStep() {
  const { t, lang, len, metres } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), tool = useStore(s => s.tool), [adding, setAdding] = useState(!pr.cables.length), sol = useSolution(), stale = useStale(), { edit, set } = useStore.getState();
  const cb = (id: string, q: Partial<Cable>, tag: string) => edit(p => ({ ...p, cables: upd(p.cables, id, q) }), id + tag), dn = (id: string) => pr.devices.find(d => d.id === id)?.name ?? '?';
  const ends = pr.devices.flatMap(d => d.ports.map((o): [string, string] => [`${d.id}|${o.id}`, `${d.name}: ${o.name}`])), end = (v: string) => { const [device, port] = v.split('|'); return { device, port }; };
  return <>
    <Head title={t('Kable', 'Cables')}>{t('Powiedz, co z czym łączysz i jak długi masz kabel. Trasę znajdzie aplikacja.', 'Say what connects to what and how long your cable is. The app finds the route.')}</Head>
    {!pr.cables.length && <p className="note">{t('Nie ma jeszcze żadnego kabla.', 'There are no cables yet.')}</p>}
    <ChannelChoice />
    <WireBox />
    <section><ul className="list" aria-label={t('Połączenia', 'Connections')}>{pr.cables.map(c => <Item key={c.id} dash={c.color} name={`${dn(c.from.device)} → ${dn(c.to.device)}`} info={(c.owned === null ? t('długość?', 'length?') : metres(c.owned)) + (c.solo === undefined ? '' : c.solo ? t(', własna', ', own') : t(', wspólna', ', shared'))} on={sel?.t === 'cable' && sel.id === c.id} pick={() => set({ sel: sel?.t === 'cable' && sel.id === c.id ? null : { t: 'cable', id: c.id }, tool: 'select' })} del={() => edit(p => ({ ...p, cables: p.cables.filter(x => x.id !== c.id), locks: p.locks.filter(l => !l.cables.includes(c.id)) }))}>
      <Txt label={t('Nazwa', 'Name')} value={c.name} set={v => cb(c.id, { name: v }, 'n')} />
      <LengthPick value={c.owned} set={(v, typed) => cb(c.id, { owned: v }, typed ? 'ol' : '')} />
      <Pick label={t('Jaki kabel', 'Cable type')} value={cableTemplate(c)?.id ?? ''} set={v => { const tp = CABLES.find(x => x.id === v); if (tp) cb(c.id, { kind: tp.kind, diameter: tp.diameter, minBend: tp.minBend, plugA: tp.plugA, plugB: tp.plugB, color: c.kind === tp.kind ? c.color : KIND_COLORS[tp.kind][0] }, 'tp'); }} options={[...(cableTemplate(c) ? [] : [['', t('Własne wymiary', 'Own dimensions')] as [string, string]]), ...CABLES.map((x): [string, string] => [x.id, x.name[lang]])]} />
      <Pick label={t('Od', 'From')} value={`${c.from.device}|${c.from.port}`} set={v => cb(c.id, { from: end(v) }, 'f')} options={ends} /><Pick label={t('Do', 'To')} value={`${c.to.device}|${c.to.port}`} set={v => cb(c.id, { to: end(v) }, 't')} options={ends} />
      {[c.from, c.to].every(e => pr.devices.find(d => d.id === e.device)?.zone !== 'under') && <Seg label={t('Którędy', 'Which way')} value={c.way} set={v => cb(c.id, { way: v }, 'way')} options={[['auto', t('Pod blatem', 'Under the desk')], ['free', t('Poza kanałami', 'Outside the channels')]]} />}
      {c.way !== 'free' && <CableChannel c={c} />}
      <More title={t('Średnica, zgięcie i wtyczki', 'Diameter, bend and plugs')}><Row><Num label={t('Średnica', 'Diameter')} value={c.diameter} min={1} max={60} set={v => cb(c.id, { diameter: v }, 'dm')} /><Num label={t('Najmniejszy promień', 'Minimum bend radius')} value={c.minBend} max={500} set={v => cb(c.id, { minBend: v }, 'mb')} /></Row><Pick label={t('Rodzaj', 'Type')} value={c.kind} set={v => cb(c.id, { kind: v, color: KIND_COLORS[v][0] }, 'k')} options={KINDS(t)} />
        {(['plugA', 'plugB'] as const).map(k => <div key={k}><span className="lab">{k === 'plugA' ? t('Wtyczka na początku', 'Plug at the start') : t('Wtyczka na końcu', 'Plug at the end')}</span><Row n={3}><Num label={t('Szerokość', 'Width')} value={c[k].w} min={2} max={100} set={v => cb(c.id, { [k]: { ...c[k], w: v } }, k + 'w')} /><Num label={t('Wysokość', 'Height')} value={c[k].h} min={2} max={100} set={v => cb(c.id, { [k]: { ...c[k], h: v } }, k + 'h')} /><Num label={t('Długość', 'Length')} value={c[k].l} min={5} max={150} set={v => cb(c.id, { [k]: { ...c[k], l: v } }, k + 'l')} /></Row></div>)}</More>
      <More title={t('Punkty przejścia', 'Waypoints') + (c.via.length ? ` (${c.via.length})` : '')}><p className="note">{t('Kabel przejdzie przez wskazane pola w podanej kolejności.', 'The cable will pass through these cells in order.')}</p><div className="kinds"><button aria-pressed={tool === 'via'} onClick={() => set({ tool: tool === 'via' ? 'select' : 'via', view: 'bottom' })}>{tool === 'via' ? t('Zakończ wskazywanie', 'Finish picking') : t('Wskaż na rysunku', 'Pick on the drawing')}</button>{c.via.length > 0 && <button onClick={() => cb(c.id, { via: [] }, 'v0')}>{t('Usuń punkty', 'Clear points')}</button>}</div></More>
      {pr.locks.some(l => l.cables.includes(c.id)) && <div className="kinds"><button onClick={() => useStore.getState().clearLocks(c.id)}>{t('Odblokuj trasę', 'Unlock route')}</button></div>}
    </Item>)}</ul>
      <div className="add"><button className="quiet strong" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? t('Zwiń formularz', 'Hide the form') : `+ ${t('Dodaj kabel', 'Add a cable')}`}</button><Reveal open={adding}><CableForm link={<button type="button" className="link" onClick={() => set({ tool: 'link', sel: null, view: useStore.getState().view === 'top' ? 'top' : 'bottom' })}>{t('Wskaż porty na rysunku', 'Pick ports on the drawing')}</button>} /></Reveal></div>
      {(tool === 'link' || !sol || stale) && <div className="legend">{KINDS(t).map(([k, n]) => <span key={k}><i style={{ background: PORT_COLORS[k] }} />{n}</span>)}{tool === 'link' && <button className="link" onClick={() => set({ tool: 'select' })}>{t('Zakończ łączenie', 'Finish connecting')}</button>}</div>}
    </section>
    <div className="mores"><More title={t('Zasady układania', 'Routing rules')}><Rules /></More>
    <More title={t('Obszary do omijania', 'Areas to avoid') + (pr.avoid.length ? ` (${pr.avoid.length})` : '')}><p className="note">{t('Zaznacz na rysunku miejsca, w których nie chcesz kabli.', 'Mark places on the drawing where you want no cables.')}</p><ul className="list">
    {pr.avoid.map(z => <Item key={z.id} name={z.name} info={`${len(z.w)} × ${len(z.d)}`} on={sel?.t === 'avoid' && sel.id === z.id} pick={() => set({ sel: sel?.t === 'avoid' && sel.id === z.id ? null : { t: 'avoid', id: z.id }, view: 'bottom' })} del={() => edit(p => ({ ...p, avoid: p.avoid.filter(x => x.id !== z.id) }))}>
      <Txt label={t('Nazwa', 'Name')} value={z.name} set={v => edit(p => ({ ...p, avoid: upd(p.avoid, z.id, { name: v }) }), z.id)} /><p className="note">{t('Nie zaznaczaj nic, żeby omijały go wszystkie kable.', 'Leave all unticked to apply to every cable.')}</p>
      {pr.cables.map(c => <Check key={c.id} label={c.name} value={z.cables.includes(c.id)} set={v => edit(p => ({ ...p, avoid: upd(p.avoid, z.id, { cables: v ? [...z.cables, c.id] : z.cables.filter(x => x !== c.id) }) }))} />)}
    </Item>)}</ul>
      <button className="quiet strong" aria-pressed={tool === 'avoid'} onClick={() => set({ tool: tool === 'avoid' ? 'select' : 'avoid', view: 'bottom' })}>{tool === 'avoid' ? t('Anuluj zaznaczanie', 'Cancel drawing') : t('+ Zaznacz obszar', '+ Draw an area')}</button></More></div>
  </>;
}

function Rules() {
  const { t, len } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), R = pr.rules, pack = getSystem(pr.system), r = (q: Partial<Project['rules']>, tag = '') => edit(p => ({ ...p, rules: { ...p.rules, ...q } }), tag);
  const cabs = pr.cables.map((c): [string, string] => [c.id, c.name]);
  return <>
    {R.mode !== 'separate' && <Check label={t('Jak najwięcej wspólnych prowadnic', 'As many shared channels as possible')} hint={t('Nawet gdy kabel pójdzie przez to dłuższą drogą.', 'Even if a cable takes a longer way.')} value={R.mode === 'together'} set={v => r({ mode: v ? 'together' : 'auto' })} />}
    <Check label={t('Zasilanie z dala od danych i obrazu', 'Keep power away from data and video')} hint={t('Przewody 230 V dostaną osobne kanały.', 'Mains cables get their own channels.')} value={R.separatePower} set={v => r({ separatePower: v })} />
    <Pick label={t('Co jest najważniejsze', 'What matters most')} value={R.preference} set={v => r({ preference: v })} options={[['tidy', t('Połączona sieć z odgałęzieniami', 'Connected network with branches')], ['shortest', t('Najkrótsze kable', 'Shortest cables')], ['bends', t('Najmniej zakrętów', 'Fewest bends')], ['filament', t('Najmniej filamentu', 'Least filament')], ['easy', t('Najłatwiejszy montaż', 'Easiest assembly')]]} />
    <p className="note">{t('Pozostałe podejścia i tak zobaczysz jako warianty.', 'You will still see the other approaches as variants.')}</p>
    <Slide label={t('Miejsce na dołożenie kabla', 'Room for another cable')} value={R.spare} min={0} max={0.6} step={0.05} show={`${Math.round(R.spare * 100)}%`} set={v => r({ spare: v }, 'sp')} />
    <Num label={t('Luz przy każdej wtyczce', 'Slack at each plug')} value={R.slack} max={2000} set={v => r({ slack: v }, 'sl')} />
    <h3>{t('Pary kabli', 'Cable pairs')}</h3>
    {R.pairs.map((q, i) => { const s = (o: Partial<typeof q>) => r({ pairs: R.pairs.map((x, k) => (k === i ? { ...x, ...o } : x)) }); return <div key={i} className="pair"><Pick label={t('Kabel', 'Cable')} value={q.a} set={v => s({ a: v })} options={cabs} /><Pick label={t('Zasada', 'Rule')} value={q.rule} set={v => s({ rule: v })} options={[['together', t('zawsze razem z', 'always with')], ['apart', t('zawsze osobno od', 'never with')]]} /><Pick label={t('Kabel', 'Cable')} value={q.b} set={v => s({ b: v })} options={cabs} /><button className="quiet del" onClick={() => r({ pairs: R.pairs.filter((_, k) => k !== i) })}>{t('Usuń', 'Delete')}</button></div>; })}
    <div className="kinds"><button disabled={pr.cables.length < 2} onClick={() => r({ pairs: [...R.pairs, { a: pr.cables[0].id, b: pr.cables[1].id, rule: 'apart' }] })}>{t('Dodaj parę', 'Add a pair')}</button></div>
    <h3>{t('Zaawansowane', 'Advanced')}</h3><Slide label={t('Największe wypełnienie kanału', 'Maximum channel fill')} value={R.maxFill} min={0.2} max={1} step={0.05} show={`${Math.round(R.maxFill * 100)}%`} set={v => r({ maxFill: v }, 'mf')} />
      <Pick label={t('Najwyższy kanał (wnętrze)', 'Tallest channel (inside)')} value={String(R.maxHeight)} set={v => r({ maxHeight: Number(v) })} options={pack.channel.heights.map((h): [string, string] => [String(h), len(h)])} />
  </>;
}

function PrinterForm() {
  const { t, lang, len } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), P = pr.printer, pack = getSystem(pr.system), s = (q: Partial<Project['printer']>, tag = '') => edit(p => ({ ...p, printer: { ...p.printer, ...q } }), tag);
  const best = useMemo(() => { let b = [0, 0]; for (let x = 1; x <= pack.plate.maxCells; x++) for (let y = 1; y <= x; y++) if (x * y > b[0] * b[1] && fits(pack.plate.size({ nx: x, ny: y, borders: { top: false, right: false, bottom: false, left: false }, custom: false }), P)) b = [x, y]; return b; }, [P, pack]), run = maxStraight(pack, 1, pack.channel.heights[0], P);
  return <>
    <Pick label={t('Drukarka', 'Printer')} value={P.id} set={v => { const q = PRINTERS.find(x => x.id === v)!; s({ id: v, name: q.name, ...(v === 'custom' ? {} : { x: q.x, y: q.y, z: q.z }) }); }} options={PRINTERS.map(q => [q.id, q.id === 'custom' ? t('Inna, podam wymiary', 'Other, I will enter the size') : q.name])} />
    <Row n={3}><Num label={t('Szerokość X', 'Width X')} value={P.x} min={20} max={2000} set={v => s({ x: v, id: 'custom', name: t('Własna', 'Custom') }, 'x')} /><Num label={t('Głębokość Y', 'Depth Y')} value={P.y} min={20} max={2000} set={v => s({ y: v, id: 'custom', name: t('Własna', 'Custom') }, 'y')} /><Num label={t('Wysokość Z', 'Height Z')} value={P.z} min={10} max={2000} set={v => s({ z: v, id: 'custom', name: t('Własna', 'Custom') }, 'z')} /></Row>
    <Num label={t('Margines od krawędzi stołu', 'Margin from the bed edge')} value={P.margin} max={50} set={v => s({ margin: v }, 'm')} />
    <Check label={t('Wolno drukować po skosie', 'Diagonal printing is fine')} hint={t('Pozwala na dłuższe kanały na małym stole.', 'Allows longer channels on a small bed.')} value={P.diagonal} set={v => s({ diagonal: v })} />
    <dl className="facts"><Fact k={t('Największa płytka', 'Largest plate')} v={best[0] ? `${best[0]} × ${best[1]}` : t('żadna się nie mieści', 'none fits')} /><Fact k={t('Najdłuższy prosty kanał', 'Longest straight channel')} v={run ? len(run * pack.pitch) : t('żaden się nie mieści', 'none fits')} /></dl>
    <p className="note">{lang === 'pl' ? 'Zaczepy płytek są wliczone w rozmiar. Wartości stołu pochodzą od producentów, a część slicerów odejmuje jeszcze strefy czyszczenia dyszy.' : 'Plate teeth are included in the size. Bed sizes come from the makers; some slicers also reserve purge zones.'}</p>
  </>;
}
