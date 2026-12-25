import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isMains } from '../data/connect';
import { addWired, ownGear } from '../data/guide';
import { ARM, DEVICES, GROUPS, OBSTACLES, PRINTERS } from '../data/presets';
import { arrangeIssues, clampAt, duplicate, keepCentre, settle } from '../engine/arrange';
import { maxStraight } from '../engine/channels';
import { footprint } from '../engine/devices';
import { buildGrid, gridIssues, gridKey } from '../engine/grid';
import { projectSafety } from '../engine/safety';
import type { CableKind, Device, Issue, Port, Project, Side, Zone } from '../engine/types';
import { fits } from '../engine/util';
import { newId, useStore, type View } from '../state/store';
import { getSystem } from '../systems';
import { Check, More, Num, Pick, Row, Seg, Txt } from './fields';
import { useT } from './i18n';
import { Icon } from './icons';
import { calm, Reveal, type Lazy } from './motion';
import { AutoPlace, BrickCables, Outlets, PlaceBox, PowerBox, Turn } from './Place';

export const upd = <T extends { id: string }>(l: T[], id: string, q: Partial<T>) => l.map(o => (o.id === id ? { ...o, ...q } : o));
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <div className="head"><h1>{title}</h1>{children && <p>{children}</p>}</div>;
export const Fact = ({ k, v }: { k: string; v: ReactNode }) => <div><dt>{k}</dt><dd>{v}</dd></div>;
export const Dash = ({ c }: { c: string }) => <i className="dash" style={{ background: c }} aria-hidden="true" />;
/** Pozycja listy: jedna linia, a po wybraniu rozwinięcie między dwiema czarnymi kreskami. */
export function Item({ name, info, on, pick, del, dash, bad, children }: { name: string; info?: string; on: boolean; pick: () => void; del?: () => void; dash?: string; bad?: boolean; children?: Lazy }) {
  const { t } = useT(), ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (!on) return; const h = setTimeout(() => { /* wybrany wiersz w środku przewija się sam */ if (!ref.current?.querySelector('[aria-current]')) ref.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, 260); return () => clearTimeout(h); }, [on]);
  return <li ref={ref} className={`item${on ? ' on' : ''}`}><button className="line" aria-expanded={on} onClick={pick}>{dash && <Dash c={dash} />}<span className="nm">{name || '–'}</span>{info && <span className={`in${bad ? ' bad' : ''}${/\d/.test(info) ? '' : ' txt'}`}>{info}</span>}</button><Reveal open={on}>{() => <div className="item-b">{typeof children === 'function' ? children() : children}{del && <button className="quiet del" onClick={del}>{t('Usuń', 'Delete')}</button>}</div>}</Reveal></li>;
}
/** Pierwsze zdanie jest tytułem, reszta i rada są pod spodem. */
export function Issues({ list }: { list: Issue[] }) {
  const { t, msg } = useT(), pr = useStore(s => s.project), set = useStore(s => s.set);
  const go = (i: Issue) => { const id = i.refs?.[0]; if (!id) return; const c = pr.cables.some(x => x.id === id), d = pr.devices.find(x => x.id === id), hole = pr.desk.cutouts.some(x => x.id === id), ob = pr.obstacles.some(x => x.id === id); set(c ? { step: 'layout', sel: { t: 'cable', id } } : d ? { step: 'devices', view: d.zone === 'top' ? 'top' : 'bottom', sel: { t: 'device', id } } : hole || ob ? { step: 'desk', view: 'bottom', sel: { t: hole ? 'cutout' : 'obstacle', id } } : { step: 'layout', view: 'bottom', sel: { t: 'parts', ids: i.refs! } }); };
  if (!list.length) return null;
  return <ul className="issues">{list.map((i, n) => { const full = msg(i.text), cut = full.length > 90 ? full.indexOf(': ') : -1, [a, ...rest] = cut > 0 ? [full.slice(0, cut), full.slice(cut + 2)] : full.split(/(?<=[^\s.]{3})\.\s+(?=[A-ZŁŚŻĆ„“])/), more = rest.join('. '); return <li key={n} className={i.level}><details open={i.level === 'error'}><summary><Icon n={i.level} size={18} /><span>{a.replace(/\.$/, '')}</span></summary><div>{more && <p>{more}</p>}{i.fix && <p>{msg(i.fix)}</p>}{i.refs?.length ? <button className="link" onClick={() => go(i)}>{t('Pokaż na rysunku', 'Show on the drawing')}</button> : null}</div></details></li>; })}</ul>;
}

function DeskSize() {
  const { t } = useT(), D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag: string) => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <Row><Num label={t('Szerokość blatu', 'Desk width')} value={D.width} min={100} max={4000} set={v => d({ width: v }, 'w')} /><Num label={t('Głębokość blatu', 'Desk depth')} value={D.depth} min={100} max={3000} set={v => d({ depth: v }, 'd')} /></Row>;
}
/** Wysokość blatu nad podłogą: jedna albo zakres przy biurku regulowanym. */
function Heights() {
  const { t } = useT(), D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag: string) => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <Row><Num label={D.sitStand ? t('Najniżej', 'Lowest') : t('Wysokość biurka', 'Desk height')} value={D.heightMin} min={300} max={1500} set={v => d({ heightMin: v, heightMax: D.sitStand ? Math.max(D.heightMax, v) : v }, 'hm')} />{D.sitStand && <Num label={t('Najwyżej', 'Highest')} value={D.heightMax} min={D.heightMin} max={1500} set={v => d({ heightMax: v }, 'hx')} />}</Row>;
}
function DeskShape() {
  const { t } = useT(), D = useStore(s => s.project.desk), edit = useStore(s => s.edit), d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag);
  return <>
    <Seg label={t('Kształt', 'Shape')} value={D.shape} set={v => d({ shape: v, notch: { ...D.notch, w: Math.min(D.notch.w, D.width - 200), d: Math.min(D.notch.d, D.depth - 200) } })} options={[['rect', t('Prostokąt', 'Rectangle')], ['L', t('Kształt L', 'L-shape')]]} />
    {D.shape === 'L' && <><p className="note">{t('Wymiary biurka to cały obrys. Podaj róg, którego brakuje z przodu.', 'The desk size is the whole outline. Enter the missing front corner.')}</p><Seg label={t('Brakujący róg', 'Missing corner')} value={D.notch.side} set={v => d({ notch: { ...D.notch, side: v } })} options={[['left', t('Po lewej', 'Left')], ['right', t('Po prawej', 'Right')]]} /><Row><Num label={t('Szerokość rogu', 'Corner width')} value={D.notch.w} max={D.width - 100} set={v => d({ notch: { ...D.notch, w: v } }, 'nw')} /><Num label={t('Głębokość rogu', 'Corner depth')} value={D.notch.d} max={D.depth - 100} set={v => d({ notch: { ...D.notch, d: v } }, 'nd')} /></Row></>}
    <Row><Num label={t('Grubość blatu', 'Thickness')} value={D.thickness} min={5} max={100} set={v => d({ thickness: v }, 't')} /><Num label={t('Odstęp od ściany', 'Gap to the wall')} value={D.wallGap} max={1000} set={v => d({ wallGap: v }, 'wg')} /></Row>
    {!D.sitStand && <Heights />}
  </>;
}
export function DeskStep() {
  const { t, len, lang } = useT(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), sel = useStore(s => s.sel), mesh = useStore(s => s.mesh), tool = useStore(s => s.tool), D = pr.desk, pack = getSystem(pr.system), g = useMemo(() => buildGrid(pr, pack), [pr.desk, pr.removed, pr.obstacles, gridKey(pr), pack]);
  const d = (q: Partial<Project['desk']>, tag = '') => edit(p => ({ ...p, desk: { ...p.desk, ...q } }), tag), cut = (id: string, q: object, tag: string) => d({ cutouts: upd(D.cutouts, id, q) }, id + tag), ob = (id: string, q: object, tag: string) => edit(p => ({ ...p, obstacles: upd(p.obstacles, id, q) }), id + tag);
  const hole = (kind: 'grommet' | 'cutout') => { const id = newId('g', D.cutouts), w = kind === 'grommet' ? 80 : 200, mid = Math.round(D.width / 2 - w / 2), y = Math.round(D.depth - 120), taken = (x: number) => D.cutouts.some(c => Math.abs(c.x - x) < c.w + 20) || arrangeIssues({ ...pr, desk: { ...D, cutouts: [{ id, name: '', kind: 'grommet', round: true, x, y, w, d: 80 }] } }).some(i => i.code === 'covered'), /* pierwsze miejsce od środka, którego nic nie zasłania */ x = [...Array(40)].map((_, n) => mid + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 40).find(v => v >= 20 && v + w <= D.width - 20 && !taken(v)) ?? mid; d({ cutouts: [...D.cutouts, { id, kind, name: kind === 'grommet' ? t('Przelotka', 'Grommet') + ` ${D.cutouts.length + 1}` : t('Wycięcie', 'Cutout') + ` ${D.cutouts.length + 1}`, round: kind === 'grommet', x, y, w, d: 80 }] }); set({ sel: null, tool: 'select', view: 'bottom' }); };
  /** Kolejne nogi trafiają w kolejne rogi, reszta na środek. */
  const block = (o: (typeof OBSTACLES)[number]) => { const id = newId('o', pr.obstacles), w = Math.min(o.w, D.width - 100), nth = pr.obstacles.filter(q => q.kind === o.kind).length, gap = 40, leg = o.kind === 'leg' && nth < 4, x = leg ? (nth % 2 ? D.width - w - gap : gap) : Math.round((D.width - w) / 2), y = leg ? (nth < 2 ? D.depth - o.d - gap : gap) : Math.round((D.depth - o.d) / 2); edit(p => ({ ...p, obstacles: [...p.obstacles, { id, kind: o.kind, name: o.name[lang] + (nth ? ` ${nth + 1}` : ''), w, d: o.d, h: o.h, margin: o.margin, x, y }] })); set({ sel: null, tool: 'select', view: 'bottom' }); };
  const [rare, setRare] = useState(false), [open, setOpen] = useState(mesh), [bed, setBed] = useState(false), common = ['leg', 'beam'], tile = (o: (typeof OBSTACLES)[number]) => <button key={o.kind} onClick={() => block(o)}>+ {t(o.name)}</button>;
  const pick = (k: 'cutout' | 'obstacle', id: string) => () => set({ sel: sel?.t === k && sel.id === id ? null : { t: k, id }, tool: 'select' }), short = (v: number) => len(v).replace(' mm', ''), tools = [['select', t('Wskazuj', 'Select')], ['erase', t('Usuń pola', 'Erase cells')], ['erase-rect', t('Usuń prostokąt', 'Erase area')], ['restore', t('Przywróć pola', 'Restore cells')], ['restore-rect', t('Przywróć prostokąt', 'Restore area')]] as const;
  return <>
    <Head title={t('Co jest pod blatem?', 'What is under the desk?')}>{t('Dodaj to, co kanały mają ominąć, i przeciągnij na miejsce. Nic tam nie ma? Idź dalej.', 'Add what the channels must avoid and drag it into place. Nothing there? Move on.')}</Head>
    <section><div className="kinds" role="group" aria-label={t('Dodaj przeszkodę lub otwór', 'Add an obstacle or a hole')}>{OBSTACLES.filter(o => common.includes(o.kind)).map(tile)}<button onClick={() => hole('grommet')}>+ {t('Przelotka', 'Grommet')}</button>{rare && <>{OBSTACLES.filter(o => !common.includes(o.kind)).map(tile)}<button onClick={() => hole('cutout')}>+ {t('Wycięcie w blacie', 'Desktop cutout')}</button></>}<button aria-expanded={rare} className="other" onClick={() => setRare(!rare)}>{rare ? t('Mniej', 'Fewer') : t('Coś innego', 'Something else')}</button></div><ul className="list">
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
    </section>
    <section><Check label={t('Biurko regulowane', 'Height-adjustable desk')} hint={t('Kable do podłogi i ściany dostaną długość na najwyższe położenie.', 'Floor and wall cables get enough length for the highest position.')} value={D.sitStand} set={v => d({ sitStand: v, heightMax: v ? Math.max(D.heightMax, D.heightMin + 400) : D.heightMin })} />{D.sitStand && <Heights />}</section>
    <PrinterPick custom={() => { setOpen(true); setBed(true); }} />
    <Issues list={gridIssues(pr, g, pack)} />
    <div className="mores"><More title={t('Więcej ustawień', 'More settings')} on={open} toggle={v => { setOpen(v); if (!v && mesh) set({ mesh: false, tool: 'select' }); }}><div>
      <More title={t('Siatka pod blatem', 'Grid under the desk')} on={mesh} toggle={v => set({ mesh: v, tool: 'select', sel: null, ...(v ? { view: 'bottom' } : {}) })}>
        <p className="note">{t('Płytki pokryją cały wolny spód. Usuń miejsca, w których ich nie chcesz.', 'Plates cover the whole free underside. Remove the places where you do not want them.')}</p>
        <div className="kinds" role="group" aria-label={t('Narzędzia siatki', 'Grid tools')}>{tools.map(([k, l]) => <button key={k} aria-pressed={tool === k} onClick={() => set({ tool: k, view: 'bottom' })}>{l}</button>)}</div>
        {pr.removed.length > 0 && <p className="note">{t(`Usunięte pola: ${pr.removed.length}.`, `Removed cells: ${pr.removed.length}.`)} <button className="link" onClick={() => edit(p => ({ ...p, removed: [] }))}>{t('Przywróć wszystkie', 'Restore all')}</button></p>}
        <Seg label={t('Położenie w poziomie', 'Horizontal position')} value={D.alignX} set={v => d({ alignX: v })} options={[['left', t('Do lewej', 'Left')], ['center', t('Środek', 'Centre')], ['right', t('Do prawej', 'Right')]]} />
        <Seg label={t('Położenie w głąb', 'Depth position')} value={D.alignY} set={v => d({ alignY: v })} options={[['front', t('Do przodu', 'Front')], ['center', t('Środek', 'Centre')], ['back', t('Do tyłu', 'Back')]]} />
        <p className="note">{D.width % pack.pitch || D.depth % pack.pitch ? t(`Poza siatką zostaje: z lewej ${len(g.rest.left)}, z prawej ${len(g.rest.right)}, z przodu ${len(g.rest.front)}, z tyłu ${len(g.rest.back)}.`, `Left outside the grid: left ${len(g.rest.left)}, right ${len(g.rest.right)}, front ${len(g.rest.front)}, back ${len(g.rest.back)}.`) : t('Siatka wypełnia blat bez reszty.', 'The grid fills the desktop exactly.')}</p>
        <Check label={t('Schowaj zapas i zejścia kabli', 'Hide spare cable and drops')} hint={t('Kable biegną w kanałach od wtyczki do wtyczki, a nadmiar nawija się na szpule, każda na jeden kabel. Kable do podłogi i ściany idą we wspólnej osłonie lub łańcuchu. Więcej druku, mniej kabli na widoku.', 'Cables run in channels from plug to plug, and spare cable winds onto spools, one cable per spool. Cables to the floor and wall share a sleeve or chain. More printing, fewer cables in sight.')} value={pr.rules.hide} set={v => edit(p => ({ ...p, rules: { ...p.rules, hide: v } }))} />
        <Check label={t('Tylko potrzebna siatka', 'Only the grid that is needed')} hint={t('Płytki powstaną tylko pod kanałami i uchwytami. Mniej druku, ale trudniej coś później dołożyć.', 'Plates only under channels and holders. Less printing, but harder to extend later.')} value={pr.rules.minimalGrid} set={v => edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } }))} />
      </More>
      <More title={t('Wymiary i ustawienia drukarki', 'Printer size and settings')} on={bed} toggle={setBed}><PrinterForm /></More>
    </div></More></div>
  </>;
}

export const KINDS = (t: (a: string, b: string) => string): [CableKind, string][] => [['power', t('Zasilanie', 'Power')], ['data', t('Dane', 'Data')], ['video', t('Obraz', 'Video')], ['audio', t('Dźwięk', 'Audio')]];
/** Sprzęt ogląda się z tej strony blatu, po której jest. */
const side = (d: { zone: Zone }): { view?: View } => (d.zone === 'top' ? { view: 'top' } : d.zone === 'under' ? { view: 'bottom' } : {});
/** Najczęstszy sprzęt pod ręką, cała lista po rozwinięciu. Kolejne kliknięcia dodają kolejne sztuki. */
const COMMON = ['monitor', 'laptop', 'pc-floor', 'pc-desk', 'dock', 'keyboard', 'mouse', 'speaker', 'lamp'];
function AddDevice({ add }: { add: (id: string) => void }) {
  const { t, lang } = useT(), [open, setOpen] = useState(false), [q, setQ] = useState(''), plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l'), ask = plain(q.trim()), hit = DEVICES.filter(x => (ask ? plain(`${x.name.pl} ${x.name.en} ${x.find ?? ''}`).includes(ask) : !COMMON.includes(x.id))), tile = (x: (typeof DEVICES)[number]) => <button key={x.id} onClick={() => add(x.id)}>+ {x.name[lang]}</button>;
  return <div className="pickdev"><div className="kinds" role="group" aria-label={t('Najczęstszy sprzęt', 'Common devices')}>{COMMON.map(k => tile(DEVICES.find(x => x.id === k)!))}<button aria-expanded={open} className="other" onClick={() => setOpen(!open)}>{open ? t('Mniej', 'Fewer') : t('Coś innego', 'Something else')}</button></div>
    <Reveal open={open}>{() => <div className="pickdev">
      <div className="field"><input type="search" aria-label={t('Szukaj urządzenia', 'Search devices')} placeholder={t('Szukaj, np. router', 'Search, e.g. router')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && ask && hit.length) { add(hit[0].id); setQ(''); } }} /></div>
      {GROUPS.map(([g, n]) => { const l = hit.filter(x => x.group === g); return l.length > 0 && <div key={g} role="group" aria-label={n[lang]}><span className="lab">{n[lang]}</span><div className="kinds">{l.map(tile)}</div></div>; })}
      {!hit.length && <div className="none"><p className="note">{t('Nie ma takiego wzoru. Dodaj własne urządzenie i wpisz jego wymiary.', 'No such preset. Add a custom device and enter its size.')}</p><div className="kinds"><button onClick={() => add('custom')}>+ {t('Własne urządzenie', 'Custom device')}</button></div></div>}
    </div>}</Reveal></div>;
}
/** Jedno urządzenie na liście: od razu miejsce i rozmiar, reszta pod „Więcej”. */
function DeviceItem({ d, hit }: { d: Device; hit: boolean }) {
  const { t } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), { edit, set } = useStore.getState();
  const dv = (id: string, q: Partial<Device>, tag: string) => edit(p => ({ ...p, devices: upd(p.devices, id, q) }), id + tag), zones: [Zone, string][] = [['top', t('Na biurku', 'On the desk')], ['under', t('Pod blatem', 'Under the desk')], ['floor', t('Na podłodze', 'On the floor')], ['wall', t('Na ścianie', 'On the wall')]], sides: [Side, string][] = [['front', t('przód', 'front')], ['back', t('tył', 'back')], ['left', t('lewy bok', 'left')], ['right', t('prawy bok', 'right')], ['bottom', t('spód', 'bottom')]];
  const copy = (d: Device) => { const id = newId('d', pr.devices), stem = d.name.replace(/ \d+$/, ''); let n = 2; while (pr.devices.some(o => o.name === `${stem} ${n}`)) n++; edit(p => ({ ...p, devices: [...p.devices, duplicate(p, d, id, `${stem} ${n}`)] })); set({ sel: { t: 'device', id } }); };
  /** Zmiana strefy: sprzęt trafia tam, gdzie da się go postawić, a uchwyt pod blatem i ściana prostują kąt. */
  const move = (d: Device, zone: Zone) => { edit(p => { const q: Device = { ...d, zone, pinned: zone !== 'under' || d.pinned, z: zone === 'wall' ? 300 : 0, lift: 0, arm: null }; return { ...p, devices: upd(p.devices, d.id, zone === 'wall' ? { ...q, rot: 0, y: p.desk.depth + p.desk.wallGap } : d.zone === 'wall' ? settle(p, q) : { ...q, ...keepCentre(d, { zone }) }) }; }, d.id + 'z'); set(side({ zone })); };
  /** Ekran na bok: panel zamienia szerokość z wysokością, stopa zostaje, a porty trzymają się środka. */
  const pivot = (d: Device) => { const r = (v: number) => Math.round(v * 10) / 10, w = r(d.h * 0.77), h = r(d.w / 0.77); dv(d.id, { ...keepCentre(d, { w }), h, ports: d.ports.map(o => ({ ...o, offset: r(w / 2 + (o.offset - d.w / 2) * w / d.w) })) }, 'pv'); };
  const whole = (d: Device, v: number) => (d.rot % 90 ? Math.round(v) : v);
  const port = (d: Device, id: string, q: Partial<Port>, tag: string) => dv(d.id, { ports: upd(d.ports, id, q) }, 'p' + id + tag);
  const on = sel?.t === 'device' && sel.id === d.id;
  return <Item name={d.name} info={hit ? t('kolizja', 'clash') : d.zone === 'top' ? '' : zones.find(z => z[0] === d.zone)![1].toLowerCase()} bad={hit} on={on} pick={() => set(on ? { sel: null } : { sel: { t: 'device', id: d.id }, ...side(d) })} del={() => { edit(p => ({ ...p, devices: p.devices.filter(x => x.id !== d.id), cables: p.cables.filter(c => c.from.device !== d.id && c.to.device !== d.id) })); set({ sel: null }); }}>{() => <>
      {d.template === 'custom' && <Txt label={t('Nazwa', 'Name')} value={d.name} set={v => dv(d.id, { name: v }, 'n')} />}
      <Pick label={t('Gdzie stoi', 'Where it is')} value={d.zone} set={v => move(d, v)} options={zones} />
      {d.zone === 'under' && <><AutoPlace d={d} />{d.pinned && <PlaceBox d={d} />}</>}
      <BrickCables d={d} />
      {d.zone === 'wall' && <Row><Num label={t('Od lewej', 'From left')} value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label={t('Nad podłogą', 'Above floor')} value={d.z} set={v => dv(d.id, { z: v }, 'zz')} /></Row>}
      <Outlets d={d} />
      <Row n={3}><Num label={t('Szerokość', 'Width')} value={d.w} min={5} max={3000} set={v => dv(d.id, { w: v }, 'w')} /><Num label={t('Głębokość', 'Depth')} value={d.d} min={5} max={3000} set={v => dv(d.id, { d: v }, 'd')} /><Num label={t('Wysokość', 'Height')} value={d.h} min={2} max={3000} set={v => dv(d.id, { h: v }, 'h')} /></Row>
      {d.template === 'custom' && <Seg label={t('Kształt', 'Shape')} value={d.round ? 1 : 0} set={v => dv(d.id, { round: v === 1 }, 'ro')} options={[[0, t('Prostokątny', 'Rectangular')], [1, t('Okrągły', 'Round')]]} />}
      <More title={t('Więcej', 'More')}>
        {d.template !== 'custom' && <Txt label={t('Nazwa', 'Name')} value={d.name} set={v => dv(d.id, { name: v }, 'n')} />}
        {d.template === 'monitor' && d.zone === 'top' && <><Seg label={t('Ekran', 'Screen')} value={d.w < d.h * 0.77 ? 1 : 0} set={v => { if (v !== (d.w < d.h * 0.77 ? 1 : 0)) pivot(d); }} options={[[0, t('Poziomo', 'Landscape')], [1, t('Pionowo', 'Portrait')]]} />
        <Seg label={t('Mocowanie', 'Mount')} value={d.arm ? 1 : 0} set={v => dv(d.id, v ? clampAt(pr, { ...d, arm: d.arm ?? { x: 0, ...ARM } }, d.x + footprint(d).w / 2) : { arm: null }, 'arm')} options={[[0, t('Na stopie', 'On a foot')], [1, t('Na ramieniu', 'On an arm')]]} /></>}
        {d.zone === 'under' ? !d.pinned && <PlaceBox d={d} /> : <>{d.zone !== 'wall' && <Row><Num label={t('Od lewej', 'From left')} value={whole(d, d.x)} min={-3000} set={v => dv(d.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={whole(d, d.y)} min={-3000} set={v => dv(d.id, { y: v }, 'y')} /></Row>}
      <Turn d={d} now={d.rot} put={(q, tag) => dv(d.id, q, tag)} />
      {d.arm && <><span className="lab">{t('Zacisk ramienia', 'Arm clamp')}</span><Row n={3}><Num label={t('Od lewej', 'From left')} value={d.arm.x} max={pr.desk.width} set={v => dv(d.id, { arm: { ...d.arm!, x: v } }, 'ax')} /><Num label={t('Szerokość', 'Width')} value={d.arm.w} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, w: v } }, 'aw')} /><Num label={t('Głębokość', 'Depth')} value={d.arm.d} min={10} max={400} set={v => dv(d.id, { arm: { ...d.arm!, d: v } }, 'ad')} /></Row><p className="note">{t('Zacisk trzyma tylną krawędź i zajmuje też miejsce pod blatem, więc kanały go ominą. Rozmiar jest typowy, zmierz swój.', 'The clamp grips the rear edge and also takes space under the desk, so channels avoid it. The size is typical; measure yours.')}</p></>}</>}
        {d.zone === 'top' && <Row><Num label={t('Wyżej nad blatem', 'Raised above desk')} value={d.lift} max={2000} set={v => dv(d.id, { lift: v }, 'li')} />{d.template === 'monitor' && <Num label={t('Krzywizna, 0 to płaski', 'Curve, 0 is flat')} value={d.curve} max={10000} set={v => dv(d.id, { curve: v }, 'cu')} />}</Row>}
        <Row><Num label={t('Waga', 'Weight')} unit="g" value={d.weight} set={v => dv(d.id, { weight: v }, 'g')} />{d.strip ? <Num label={t('Limit listwy', 'Strip limit')} unit="W" value={d.stripMax} set={v => dv(d.id, { stripMax: v }, 'sm')} /> : <Num label={t('Pobór mocy', 'Power draw')} unit="W" value={d.watts} set={v => dv(d.id, { watts: v }, 'wt')} />}</Row>
        <More title={t('Porty', 'Ports') + ` (${d.ports.length})`}>{d.ports.map(o => <div key={o.id} className="port-ed"><Txt label={t('Nazwa', 'Name')} value={o.name} set={v => port(d, o.id, { name: v }, 'n')} /><Row><Pick label={t('Rodzaj', 'Type')} value={o.kind} set={v => port(d, o.id, { kind: v }, 'k')} options={KINDS(t)} /><Pick label={t('Kierunek', 'Direction')} value={o.dir} set={v => port(d, o.id, { dir: v }, 'd')} options={[['in', t('wejście', 'input')], ['out', t('wyjście', 'output')], ['both', t('oba', 'both')]]} /></Row><Row><Pick label={t('Ścianka', 'Side')} value={o.side} set={v => port(d, o.id, { side: v }, 's')} options={sides} /><Num label={t('Od krawędzi', 'From edge')} value={o.offset} max={3000} set={v => port(d, o.id, { offset: v }, 'o')} /></Row><button className="quiet del" onClick={() => edit(p => ({ ...p, devices: upd(p.devices, d.id, { ports: d.ports.filter(x => x.id !== o.id) }), cables: p.cables.filter(c => !(c.from.device === d.id && c.from.port === o.id) && !(c.to.device === d.id && c.to.port === o.id)) }))}>{t('Usuń port', 'Delete port')}</button></div>)}<div className="kinds"><button onClick={() => dv(d.id, { ports: [...d.ports, { id: newId('p', d.ports), name: `Port ${d.ports.length + 1}`, kind: 'data', dir: 'both', side: 'back', offset: Math.round(d.w / 2) }] }, 'pa')}>{t('Dodaj port', 'Add a port')}</button></div></More>
        {d.zone === 'under' && <More title={t('Mocowanie i chłodzenie', 'Mounting and cooling')}><Seg value={d.mount} set={v => dv(d.id, d.pinned ? keepCentre(d, { mount: v }) : { mount: v }, 'mt')} options={[['holder', t('Drukowany uchwyt', 'Printed holder')], ['own', t('Mocuję po swojemu', 'My own mounting')]]} /><Num label={t('Wolne miejsce na chłodzenie', 'Free space for cooling')} value={d.airGap} max={300} set={v => dv(d.id, { airGap: v }, 'ag')} /><Check label={t('To jest listwa zasilająca', 'This is a power strip')} value={d.strip} set={v => dv(d.id, { strip: v }, 'st')} /></More>}
        {(d.pinned || d.zone !== 'under') && <Check label={t('Zablokuj miejsce', 'Lock position')} hint={t('Nie przesuniesz go przypadkiem na rysunku.', 'It cannot be moved by accident on the drawing.')} value={d.fixed} set={v => dv(d.id, { fixed: v }, 'fx')} />}
        <button className="quiet strong" onClick={() => copy(d)}>{t('Duplikuj', 'Duplicate')}</button>
      </More>
    </>}</Item>;
}
export function DevicesStep() {
  const { t, lang } = useT(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), pack = getSystem(pr.system), own = ownGear(pr), mains = pr.devices.filter(isMains), strip = mains.some(d => d.strip), source = useStore(s => s.sel?.t === 'device' && mains.some(d => d.id === (s.sel as { id: string }).id)), [power, setPower] = useState(source), hit = new Set(arrangeIssues(pr).filter(i => i.code === 'clash').flatMap(i => i.refs ?? []));
  // listwa lub gniazdko wskazane na rysunku otwiera swoją listę
  useEffect(() => { if (source) setPower(true); }, [source]);
  const add = (id: string) => { const r = addWired(useStore.getState().project, lang, id); edit(() => r.project); set({ sel: null, ...side(r.project.devices.find(d => d.id === r.id)!), msg: r.notes.length ? { pl: r.notes.map(n => n.pl).join(' '), en: r.notes.map(n => n.en).join(' ') } : null }); };
  return <>
    <Head title={t('Co masz na biurku?', 'What is on your desk?')}>{t('Klikaj, co masz. Potem przeciągnij rzeczy na rysunku tam, gdzie stoją.', 'Click what you have. Then drag things on the drawing to where they stand.')}</Head>
    <DeskSize />
    <AddDevice add={add} />
    {own.length > 0 && <section><h2>{t('Twój sprzęt', 'Your devices')} <span>{own.length}</span></h2><ul className="list" aria-label={t('Urządzenia', 'Devices')}>{own.map(d => <DeviceItem key={d.id} d={d} hit={hit.has(d.id)} />)}</ul></section>}
    <Issues list={projectSafety(pr).filter(i => i.level !== 'info')} />
    <div className="mores"><More title={t('Kształt i grubość blatu', 'Desk shape and thickness')}><DeskShape /></More>
      <More title={strip ? t('Prąd: z listwy', 'Power: from a strip') : t('Prąd: prosto z gniazdka', 'Power: straight from the wall')} on={power} toggle={setPower}><PowerBox />{mains.length > 0 && <ul className="list">{mains.map(d => <DeviceItem key={d.id} d={d} hit={hit.has(d.id)} />)}</ul>}</More></div>
    {own.length > 0 && <p className="note">{t('Wymiary sprzętu są typowe. Kliknij urządzenie, żeby wpisać swoje.', 'Device sizes are typical. Click a device to enter yours.')} {pack.plannerNotes[1] && t(pack.plannerNotes[1])}</p>}
  </>;
}
function PrinterPick({ custom }: { custom: () => void }) {
  const { t } = useT(), P = useStore(s => s.project.printer), edit = useStore(s => s.edit);
  return <Pick label={t('Drukarka', 'Printer')} value={P.id} set={v => { const q = PRINTERS.find(x => x.id === v)!; edit(p => ({ ...p, printer: { ...p.printer, id: v, name: q.name, ...(v === 'custom' ? {} : { x: q.x, y: q.y, z: q.z }) } })); if (v === 'custom') custom(); }} options={PRINTERS.map(q => [q.id, q.id === 'custom' ? t('Inna, podam wymiary niżej', 'Other, I will enter the size below') : q.name])} />;
}
function PrinterForm() {
  const { t, lang, len } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), P = pr.printer, pack = getSystem(pr.system), s = (q: Partial<Project['printer']>, tag = '') => edit(p => ({ ...p, printer: { ...p.printer, ...q } }), tag);
  const best = useMemo(() => { let b = [0, 0]; for (let x = 1; x <= pack.plate.maxCells; x++) for (let y = 1; y <= x; y++) if (x * y > b[0] * b[1] && fits(pack.plate.size({ nx: x, ny: y, borders: { top: false, right: false, bottom: false, left: false }, custom: false }), P)) b = [x, y]; return b; }, [P, pack]), run = maxStraight(pack, 1, pack.channel.heights[0], P);
  return <>
    <Row n={3}><Num label={t('Szerokość X', 'Width X')} value={P.x} min={20} max={2000} set={v => s({ x: v, id: 'custom', name: t('Własna', 'Custom') }, 'x')} /><Num label={t('Głębokość Y', 'Depth Y')} value={P.y} min={20} max={2000} set={v => s({ y: v, id: 'custom', name: t('Własna', 'Custom') }, 'y')} /><Num label={t('Wysokość Z', 'Height Z')} value={P.z} min={10} max={2000} set={v => s({ z: v, id: 'custom', name: t('Własna', 'Custom') }, 'z')} /></Row>
    <Num label={t('Margines od krawędzi stołu', 'Margin from the bed edge')} value={P.margin} max={50} set={v => s({ margin: v }, 'm')} />
    <Check label={t('Wolno drukować po skosie', 'Diagonal printing is fine')} hint={t('Pozwala na dłuższe kanały na małym stole.', 'Allows longer channels on a small bed.')} value={P.diagonal} set={v => s({ diagonal: v })} />
    <dl className="facts"><Fact k={t('Największa płytka', 'Largest plate')} v={best[0] ? `${best[0]} × ${best[1]}` : t('żadna się nie mieści', 'none fits')} /><Fact k={t('Najdłuższy prosty kanał', 'Longest straight channel')} v={run ? len(run * pack.pitch) : t('żaden się nie mieści', 'none fits')} /></dl>
    <p className="note">{lang === 'pl' ? 'Zaczepy płytek są wliczone w rozmiar. Wartości stołu pochodzą od producentów, a część slicerów odejmuje jeszcze strefy czyszczenia dyszy.' : 'Plate teeth are included in the size. Bed sizes come from the makers; some slicers also reserve purge zones.'}</p>
  </>;
}
