import { useMemo, useState, type ReactNode } from 'react';
import { portsIn } from '../data/names';
import { ARM, CABLES, DEVICES, GROUPS, KIND_COLORS, OBSTACLES, PRINTERS } from '../data/presets';
import { arrangeIssues, clampAt, duplicate, facing, keepCentre, settle, turned } from '../engine/arrange';
import { maxStraight } from '../engine/channels';
import { footprint, placedNow } from '../engine/devices';
import { buildGrid, gridIssues, gridKey } from '../engine/grid';
import { projectSafety } from '../engine/safety';
import { quarter } from '../engine/shape';
import type { Cable, CableKind, Device, Issue, Port, Project, Side, Zone } from '../engine/types';
import { fits } from '../engine/util';
import { newId, useSolution, useStale, useStore, type View } from '../state/store';
import { getSystem } from '../systems';
import { PORT_COLORS } from './Drawing';
import { Check, More, Num, Pick, Row, Seg, Slide, Txt } from './fields';
import { useT } from './i18n';
import { Icon } from './icons';
import { Reveal } from './motion';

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
  const { t, len, lang } = useT(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), sel = useStore(s => s.sel), mesh = useStore(s => s.mesh), tool = useStore(s => s.tool), D = pr.desk, pack = getSystem(pr.system), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, gridKey(pr), pack]);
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
        <Check label={t('Tylko potrzebna siatka', 'Only the grid that is needed')} hint={t('Płytki powstaną tylko pod kanałami i uchwytami. Mniej druku, ale trudniej coś później dołożyć.', 'Plates only under channels and holders. Less printing, but harder to extend later.')} value={pr.rules.minimalGrid} set={v => edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } }))} />
      </More>
      <More title={t('Drukarka', 'Printer')}><PrinterForm /></More>
    </div>
  </>;
}

const KINDS = (t: (a: string, b: string) => string): [CableKind, string][] => [['power', t('Zasilanie', 'Power')], ['data', t('Dane', 'Data')], ['video', t('Obraz', 'Video')], ['audio', t('Dźwięk', 'Audio')]];
/** Sprzęt ogląda się z tej strony blatu, po której jest. */
const side = (d: { zone: Zone }): { view?: View } => (d.zone === 'top' ? { view: 'top' } : d.zone === 'under' ? { view: 'bottom' } : {});
/** Lista wzorów z podziałem na grupy i wyszukiwarką. */
function AddDevice({ add }: { add: (id: string) => void }) {
  const { t, lang } = useT(), [open, setOpen] = useState(false), [q, setQ] = useState(''), plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l'), ask = plain(q.trim()), hit = DEVICES.filter(x => !ask || plain(`${x.name.pl} ${x.name.en} ${x.find ?? ''}`).includes(ask)), take = (id: string) => { setOpen(false); setQ(''); add(id); };
  return <div className="add"><button className="quiet strong" aria-expanded={open} onClick={() => setOpen(!open)}>+ {t('Dodaj urządzenie', 'Add a device')}</button><Reveal open={open}><div className="pickdev">
    <div className="field"><input type="search" aria-label={t('Szukaj urządzenia', 'Search devices')} placeholder={t('Szukaj, np. monitor', 'Search, e.g. monitor')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && ask && hit.length) take(hit[0].id); }} /></div>
    {GROUPS.map(([g, n]) => { const l = hit.filter(x => x.group === g); return l.length > 0 && <div key={g} role="group" aria-label={n[lang]}><span className="lab">{n[lang]}</span><div className="kinds">{l.map(x => <button key={x.id} onClick={() => take(x.id)}>{x.name[lang]}</button>)}</div></div>; })}
    {!hit.length && <div className="none"><p className="note">{t('Nie ma takiego wzoru. Dodaj własne urządzenie i wpisz jego wymiary.', 'No such preset. Add a custom device and enter its size.')}</p><div className="kinds"><button onClick={() => take('custom')}>{t('Własne urządzenie', 'Custom device')}</button></div></div>}
  </div></Reveal></div>;
}
/** Obrót: w uchwycie pod blatem i na ścianie co 90°, wszędzie indziej o dowolny kąt. */
function Turn({ d, now, put }: { d: Device; now: number; put: (q: Partial<Device>, tag: string) => void }) {
  const { t } = useT(), pr = useStore(s => s.project), held = d.zone === 'under' && d.mount === 'holder';
  if (held || d.zone === 'wall') return <><Seg label={t('Obrót', 'Rotation')} value={quarter(now)} set={v => put(turned(d, v), 'r')} options={[[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']]} />{held && <p className="note">{t('Drukowany uchwyt musi trafić w siatkę, więc obraca się co 90°. Dowolny kąt daje „Mocuję po swojemu”.', 'A printed holder has to line up with the grid, so it turns by 90°. “My own mounting” allows any angle.')}</p>}</>;
  const me = facing(pr, d);
  return <div className="turnf"><Num label={t('Obrót', 'Rotation')} unit="°" value={d.rot} min={-360} max={360} set={v => put(turned(d, v), 'r')} /><div className="kinds"><button aria-label={t('Obróć o 45° w lewo', 'Turn 45° left')} onClick={() => put(turned(d, d.rot + 45), 'r+')}><Icon n="left" size={16} />45°</button><button aria-label={t('Obróć o 45° w prawo', 'Turn 45° right')} onClick={() => put(turned(d, d.rot - 45), 'r-')}><Icon n="right" size={16} />45°</button>{d.zone === 'top' && <button aria-pressed={me === d.rot} onClick={() => put(turned(d, me), 'me')}>{t('Skieruj do mnie', 'Face me')}</button>}</div></div>;
}
export function DevicesStep() {
  const { t, lang } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), sol = useSolution(), { edit, set } = useStore.getState(), pack = getSystem(pr.system);
  const dv = (id: string, q: Partial<Device>, tag: string) => edit(p => ({ ...p, devices: upd(p.devices, id, q) }), id + tag), zones: [Zone, string][] = [['top', t('Na biurku', 'On the desk')], ['under', t('Pod blatem', 'Under the desk')], ['floor', t('Na podłodze', 'On the floor')], ['wall', t('Na ścianie', 'On the wall')]], sides: [Side, string][] = [['front', t('przód', 'front')], ['back', t('tył', 'back')], ['left', t('lewy bok', 'left')], ['right', t('prawy bok', 'right')], ['bottom', t('spód', 'bottom')]];
  const add = (id: string) => { const tp = DEVICES.find(x => x.id === id)!, m = portsIn(lang, tp.make()), nid = newId('d', pr.devices), base = tp.name[lang], same = pr.devices.filter(d => d.name === base || (d.name.startsWith(`${base} `) && /^\d+$/.test(d.name.slice(base.length + 1)))).length; edit(p => ({ ...p, devices: [...p.devices, settle(p, { ...m, id: nid, name: base + (same ? ` ${same + 1}` : ''), x: 0, y: 0 })] })); set({ sel: { t: 'device', id: nid }, ...side(m) }); };
  const copy = (d: Device) => { const id = newId('d', pr.devices), stem = d.name.replace(/ \d+$/, ''); let n = 2; while (pr.devices.some(o => o.name === `${stem} ${n}`)) n++; edit(p => ({ ...p, devices: [...p.devices, duplicate(p, d, id, `${stem} ${n}`)] })); set({ sel: { t: 'device', id } }); };
  /** Zmiana strefy: sprzęt trafia tam, gdzie da się go postawić, a uchwyt pod blatem i ściana prostują kąt. */
  const move = (d: Device, zone: Zone) => { edit(p => { const q: Device = { ...d, zone, pinned: zone !== 'under' || d.pinned, z: zone === 'wall' ? 300 : 0, lift: 0, arm: null }; return { ...p, devices: upd(p.devices, d.id, zone === 'wall' ? { ...q, rot: 0, y: p.desk.depth + p.desk.wallGap } : d.zone === 'wall' ? settle(p, q) : { ...q, ...keepCentre(d, { zone }) }) }; }, d.id + 'z'); set(side({ zone })); };
  /** Ekran na bok: panel zamienia szerokość z wysokością, stopa zostaje, a porty trzymają się środka. */
  const pivot = (d: Device) => { const r = (v: number) => Math.round(v * 10) / 10, w = r(d.h * 0.77), h = r(d.w / 0.77); dv(d.id, { ...keepCentre(d, { w }), h, ports: d.ports.map(o => ({ ...o, offset: r(w / 2 + (o.offset - d.w / 2) * w / d.w) })) }, 'pv'); };
  const hit = new Set(arrangeIssues(pr).filter(i => i.code === 'clash').flatMap(i => i.refs ?? [])), whole = (d: Device, v: number) => (d.rot % 90 ? Math.round(v) : v);
  const port = (d: Device, id: string, q: Partial<Port>, tag: string) => dv(d.id, { ports: upd(d.ports, id, q) }, 'p' + id + tag);
  return <>
    <Head title={t('Sprzęt', 'Devices')}>{t('Przeciągnij urządzenie, obróć je okrągłym uchwytem albo wpisz liczby.', 'Drag a device, turn it with the round handle, or type the numbers.')}</Head>
    <section><ul className="list" aria-label={t('Urządzenia', 'Devices')}>{pr.devices.map(d => { const now = placedNow(d, sol), on = sel?.t === 'device' && sel.id === d.id; return <Item key={d.id} name={d.name} info={hit.has(d.id) ? t('kolizja', 'clash') : zones.find(z => z[0] === d.zone)![1].toLowerCase()} bad={hit.has(d.id)} on={on} pick={() => set(on ? { sel: null } : { sel: { t: 'device', id: d.id }, ...side(d) })} del={() => edit(p => ({ ...p, devices: p.devices.filter(x => x.id !== d.id), cables: p.cables.filter(c => c.from.device !== d.id && c.to.device !== d.id) }))}>
      <Txt label={t('Nazwa', 'Name')} value={d.name} set={v => dv(d.id, { name: v }, 'n')} />
      <Pick label={t('Gdzie stoi', 'Where it is')} value={d.zone} set={v => move(d, v)} options={zones} />
      {d.template === 'monitor' && d.zone === 'top' && <><Seg label={t('Ekran', 'Screen')} value={d.w < d.h * 0.77 ? 1 : 0} set={v => { if (v !== (d.w < d.h * 0.77 ? 1 : 0)) pivot(d); }} options={[[0, t('Poziomo', 'Landscape')], [1, t('Pionowo', 'Portrait')]]} />
        <Seg label={t('Mocowanie', 'Mount')} value={d.arm ? 1 : 0} set={v => dv(d.id, v ? clampAt(pr, { ...d, arm: d.arm ?? { x: 0, ...ARM } }, d.x + footprint(d).w / 2) : { arm: null }, 'arm')} options={[[0, t('Na stopie', 'On a foot')], [1, t('Na ramieniu', 'On an arm')]]} /></>}
      {d.zone === 'under' && <Seg label={t('Miejsce', 'Position')} value={d.pinned ? 1 : 0} set={v => dv(d.id, { pinned: v === 1, ...(v && now ? { x: Math.round(now.rect.x), y: Math.round(now.rect.y), rot: now.rot } : {}) }, 'pin')} options={[[0, t('Wybierze aplikacja', 'App decides')], [1, t('Przypięte tutaj', 'Pinned here')]]} />}
      {(d.pinned || d.zone !== 'under') && <><Row><Num label={t('Od lewej', 'From left')} value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={whole(d, d.y)} min={-3000} set={v => dv(d.id, { y: v }, 'y')} />{d.zone === 'wall' && <Num label={t('Nad podłogą', 'Above floor')} value={d.z} set={v => dv(d.id, { z: v }, 'zz')} />}</Row>
        <Turn d={d} now={now?.rot ?? d.rot} put={(q, tag) => dv(d.id, q, tag)} />
        {d.arm && <><span className="lab">{t('Zacisk ramienia', 'Arm clamp')}</span><Row n={3}><Num label={t('Od lewej', 'From left')} value={d.arm.x} max={pr.desk.width} set={v => dv(d.id, { arm: { ...d.arm!, x: v } }, 'ax')} /><Num label={t('Szerokość', 'Width')} value={d.arm.w} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, w: v } }, 'aw')} /><Num label={t('Głębokość', 'Depth')} value={d.arm.d} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, d: v } }, 'ad')} /></Row><p className="note">{t('Zacisk trzyma tylną krawędź i zajmuje też miejsce pod blatem, więc kanały go ominą. Rozmiar jest typowy, zmierz swój.', 'The clamp grips the rear edge and also takes space under the desk, so channels avoid it. The size is typical; measure yours.')}</p></>}</>}
      <Row n={3}><Num label={t('Szerokość', 'Width')} value={d.w} min={5} max={3000} set={v => dv(d.id, { w: v }, 'w')} /><Num label={t('Głębokość', 'Depth')} value={d.d} min={5} max={3000} set={v => dv(d.id, { d: v }, 'd')} /><Num label={t('Wysokość', 'Height')} value={d.h} min={2} max={3000} set={v => dv(d.id, { h: v }, 'h')} /></Row>
      {d.template === 'custom' && <Seg label={t('Kształt', 'Shape')} value={d.round ? 1 : 0} set={v => dv(d.id, { round: v === 1 }, 'ro')} options={[[0, t('Prostokątny', 'Rectangular')], [1, t('Okrągły', 'Round')]]} />}
      {d.zone === 'top' && <Row><Num label={t('Wyżej nad blatem', 'Raised above desk')} value={d.lift} max={2000} set={v => dv(d.id, { lift: v }, 'li')} />{d.template === 'monitor' && <Num label={t('Krzywizna, 0 to płaski', 'Curve, 0 is flat')} value={d.curve} max={10000} set={v => dv(d.id, { curve: v }, 'cu')} />}</Row>}
      <Row><Num label={t('Waga', 'Weight')} unit="g" value={d.weight} set={v => dv(d.id, { weight: v }, 'g')} />{d.strip ? <Num label={t('Limit listwy', 'Strip limit')} unit="W" value={d.stripMax} set={v => dv(d.id, { stripMax: v }, 'sm')} /> : <Num label={t('Pobór mocy', 'Power draw')} unit="W" value={d.watts} set={v => dv(d.id, { watts: v }, 'wt')} />}</Row>
      <More title={t('Porty', 'Ports') + ` (${d.ports.length})`}>{d.ports.map(o => <div key={o.id} className="port-ed"><Txt label={t('Nazwa', 'Name')} value={o.name} set={v => port(d, o.id, { name: v }, 'n')} /><Row><Pick label={t('Rodzaj', 'Type')} value={o.kind} set={v => port(d, o.id, { kind: v }, 'k')} options={KINDS(t)} /><Pick label={t('Kierunek', 'Direction')} value={o.dir} set={v => port(d, o.id, { dir: v }, 'd')} options={[['in', t('wejście', 'input')], ['out', t('wyjście', 'output')], ['both', t('oba', 'both')]]} /></Row><Row><Pick label={t('Ścianka', 'Side')} value={o.side} set={v => port(d, o.id, { side: v }, 's')} options={sides} /><Num label={t('Od krawędzi', 'From edge')} value={o.offset} max={3000} set={v => port(d, o.id, { offset: v }, 'o')} /></Row><button className="quiet del" onClick={() => edit(p => ({ ...p, devices: upd(p.devices, d.id, { ports: d.ports.filter(x => x.id !== o.id) }), cables: p.cables.filter(c => !(c.from.device === d.id && c.from.port === o.id) && !(c.to.device === d.id && c.to.port === o.id)) }))}>{t('Usuń port', 'Delete port')}</button></div>)}<div className="kinds"><button onClick={() => dv(d.id, { ports: [...d.ports, { id: newId('p', d.ports), name: `Port ${d.ports.length + 1}`, kind: 'data', dir: 'both', side: 'back', offset: Math.round(d.w / 2) }] }, 'pa')}>{t('Dodaj port', 'Add a port')}</button></div></More>
      {d.zone === 'under' && <More title={t('Mocowanie i chłodzenie', 'Mounting and cooling')}><Seg value={d.mount} set={v => dv(d.id, d.pinned ? keepCentre(d, { mount: v }) : { mount: v }, 'mt')} options={[['holder', t('Drukowany uchwyt', 'Printed holder')], ['own', t('Mocuję po swojemu', 'My own mounting')]]} /><Num label={t('Wolne miejsce na chłodzenie', 'Free space for cooling')} value={d.airGap} max={300} set={v => dv(d.id, { airGap: v }, 'ag')} /><Check label={t('To jest listwa zasilająca', 'This is a power strip')} value={d.strip} set={v => dv(d.id, { strip: v }, 'st')} /></More>}
      {(d.pinned || d.zone !== 'under') && <Check label={t('Zablokuj miejsce', 'Lock position')} hint={t('Nie przesuniesz go przypadkiem na rysunku.', 'It cannot be moved by accident on the drawing.')} value={d.fixed} set={v => dv(d.id, { fixed: v }, 'fx')} />}
      <button className="quiet" onClick={() => copy(d)}>{t('Duplikuj', 'Duplicate')}</button>
    </Item>; })}</ul>
    <AddDevice add={add} /></section>
    <Issues list={projectSafety(pr).filter(i => i.level !== 'info')} />
    <p className="note">{t('Wymiary wzorów są typowe. Zmierz swój sprzęt i popraw liczby.', 'Preset sizes are typical. Measure your gear and correct the numbers.')} {pack.plannerNotes[1] && t(pack.plannerNotes[1])}</p>
  </>;
}

export function CablesStep() {
  const { t, lang, len } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), tool = useStore(s => s.tool), sol = useSolution(), stale = useStale(), { edit, set } = useStore.getState();
  const cb = (id: string, q: Partial<Cable>, tag: string) => edit(p => ({ ...p, cables: upd(p.cables, id, q) }), id + tag), dn = (id: string) => pr.devices.find(d => d.id === id)?.name ?? '?';
  const ends = pr.devices.flatMap(d => d.ports.map((o): [string, string] => [`${d.id}|${o.id}`, `${d.name}: ${o.name}`])), end = (v: string) => { const [device, port] = v.split('|'); return { device, port }; };
  return <>
    <Head title={t('Kable', 'Cables')}>{t('Wskaż, co z czym połączyć. Trasę znajdzie program.', 'Choose what connects to what. The program finds the route.')}</Head>
    {!pr.cables.length && <p className="note">{t('Nie ma jeszcze żadnego kabla.', 'There are no cables yet.')}</p>}
    <section><ul className="list" aria-label={t('Połączenia', 'Connections')}>{pr.cables.map(c => <Item key={c.id} dash={c.color} name={`${dn(c.from.device)} → ${dn(c.to.device)}`} on={sel?.t === 'cable' && sel.id === c.id} pick={() => set({ sel: sel?.t === 'cable' && sel.id === c.id ? null : { t: 'cable', id: c.id }, tool: 'select' })} del={() => edit(p => ({ ...p, cables: p.cables.filter(x => x.id !== c.id), locks: p.locks.filter(l => !l.cables.includes(c.id)) }))}>
      <Txt label={t('Nazwa', 'Name')} value={c.name} set={v => cb(c.id, { name: v }, 'n')} />
      <Pick label={t('Wzór kabla', 'Cable preset')} value="" set={v => { const tp = CABLES.find(x => x.id === v); if (tp) cb(c.id, { kind: tp.kind, diameter: tp.diameter, minBend: tp.minBend, plugA: tp.plugA, plugB: tp.plugB, color: c.kind === tp.kind ? c.color : KIND_COLORS[tp.kind][0] }, 'tp'); }} options={[['', t('Wybierz, aby wypełnić wymiary', 'Choose to fill in sizes')], ...CABLES.map((x): [string, string] => [x.id, x.name[lang]])]} />
      <Pick label={t('Od', 'From')} value={`${c.from.device}|${c.from.port}`} set={v => cb(c.id, { from: end(v) }, 'f')} options={ends} /><Pick label={t('Do', 'To')} value={`${c.to.device}|${c.to.port}`} set={v => cb(c.id, { to: end(v) }, 't')} options={ends} />
      <div className="field own"><Check label={t('Mam już ten kabel', 'I already own this cable')} value={c.owned !== null} set={v => cb(c.id, { owned: v ? 2000 : null }, 'ow')} />{c.owned !== null && <Num label={t('Jego długość', 'Its length')} value={c.owned} max={30000} set={v => cb(c.id, { owned: v }, 'ol')} />}</div>
      <More title={t('Średnica, zgięcie i wtyczki', 'Diameter, bend and plugs')}><Row><Num label={t('Średnica', 'Diameter')} value={c.diameter} min={1} max={60} set={v => cb(c.id, { diameter: v }, 'dm')} /><Num label={t('Najmniejszy promień', 'Minimum bend radius')} value={c.minBend} max={500} set={v => cb(c.id, { minBend: v }, 'mb')} /></Row><Pick label={t('Rodzaj', 'Type')} value={c.kind} set={v => cb(c.id, { kind: v, color: KIND_COLORS[v][0] }, 'k')} options={KINDS(t)} />
        {(['plugA', 'plugB'] as const).map(k => <div key={k}><span className="lab">{k === 'plugA' ? t('Wtyczka na początku', 'Plug at the start') : t('Wtyczka na końcu', 'Plug at the end')}</span><Row n={3}><Num label={t('Szerokość', 'Width')} value={c[k].w} min={2} max={100} set={v => cb(c.id, { [k]: { ...c[k], w: v } }, k + 'w')} /><Num label={t('Wysokość', 'Height')} value={c[k].h} min={2} max={100} set={v => cb(c.id, { [k]: { ...c[k], h: v } }, k + 'h')} /><Num label={t('Długość', 'Length')} value={c[k].l} min={5} max={150} set={v => cb(c.id, { [k]: { ...c[k], l: v } }, k + 'l')} /></Row></div>)}</More>
      <More title={t('Punkty przejścia', 'Waypoints') + (c.via.length ? ` (${c.via.length})` : '')}><p className="note">{t('Kabel przejdzie przez wskazane pola w podanej kolejności.', 'The cable will pass through these cells in order.')}</p><div className="kinds"><button aria-pressed={tool === 'via'} onClick={() => set({ tool: tool === 'via' ? 'select' : 'via', view: 'bottom' })}>{tool === 'via' ? t('Zakończ wskazywanie', 'Finish picking') : t('Wskaż na rysunku', 'Pick on the drawing')}</button>{c.via.length > 0 && <button onClick={() => cb(c.id, { via: [] }, 'v0')}>{t('Usuń punkty', 'Clear points')}</button>}</div></More>
      {pr.locks.some(l => l.cables.includes(c.id)) && <div className="kinds"><button onClick={() => useStore.getState().clearLocks(c.id)}>{t('Odblokuj trasę', 'Unlock route')}</button></div>}
    </Item>)}</ul>
      <Add label={t('Dodaj kabel', 'Add a cable')} options={[['l', '', () => set({ tool: 'link', sel: null, view: useStore.getState().view === 'top' ? 'top' : 'bottom' })]]} />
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
    <div className="choices" role="group" aria-label={t('Prowadzenie kabli', 'Routing')}>{([['auto', t('Automatycznie', 'Automatic'), t('Kable idą razem, gdy to skraca trasę lub druk.', 'Cables share a channel when it saves length or filament.')], ['together', t('Razem', 'Together'), t('Jak najwięcej wspólnych kanałów.', 'As many shared channels as possible.')], ['separate', t('Każdy osobno', 'Each on its own'), t('Każdy kabel ma własny kanał.', 'Every cable gets its own channel.')]] as const).map(([v, n, d]) => <button key={v} aria-pressed={R.mode === v} onClick={() => r({ mode: v })}><b>{n}</b><span>{d}</span></button>)}</div>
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
