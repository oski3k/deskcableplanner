import { useState, type ReactNode } from 'react';
import { addDevice, connect, freeOutlets, guessCable, isMains, withOutlets, withoutStrip, withStrip } from '../data/connect';
import { portsIn } from '../data/names';
import { CABLES, DEVICES } from '../data/presets';
import { facing, turned } from '../engine/arrange';
import { inArea, placedNow } from '../engine/devices';
import { quarter } from '../engine/shape';
import type { Area, Device, Project, Rect } from '../engine/types';
import { useSolution, useStore } from '../state/store';
import { getSystem } from '../systems';
import type { Text } from '../systems/types';
import { Num, Pick, Row, Seg } from './fields';
import { useT } from './i18n';
import { Icon } from './icons';

type Tx = (a: string, b: string) => string;
const SIDES = ['left', 'center', 'right'] as const, DEPTHS = ['back', 'center', 'front'] as const;
/** Nazwa rejonu oczami osoby siedzącej przy biurku. */
export const areaName = (a: Area, t: Tx) => {
  const [s, d] = a.split('-'), side = s === 'left' ? t('lewa strona', 'left side') : s === 'right' ? t('prawa strona', 'right side') : t('środek', 'centre');
  if (s === 'center') return d === 'back' ? t('środek, z tyłu', 'centre, at the back') : d === 'front' ? t('środek, z przodu', 'centre, at the front') : side;
  return d === 'back' ? (s === 'left' ? t('lewy tylny róg', 'left rear corner') : t('prawy tylny róg', 'right rear corner')) : d === 'front' ? (s === 'left' ? t('lewy przedni róg', 'left front corner') : t('prawy przedni róg', 'right front corner')) : side;
};
const areaAt = (pr: Project, r: Rect): Area => SIDES.flatMap(s => DEPTHS.map((d): Area => `${s}-${d}`)).find(a => inArea(pr, r, a)) ?? 'center-back';
export const placeInfo = (d: Device, t: Tx) => (d.pinned ? t('na stałe', 'fixed') : d.area ? areaName(d.area, t) : t('dowolnie', 'anywhere'));

/** Blat podzielony na dziewięć części, ułożony tak samo jak rysunek obok. */
function AreaPick({ value, set }: { value: Area; set: (a: Area) => void }) {
  const { t } = useT(), below = useStore(s => s.view) === 'bottom', cols = below ? [...SIDES].reverse() : SIDES;
  return <div className="area"><small>{t('tył, przy ścianie', 'back, by the wall')}</small>
    <div role="group" aria-label={t('Rejon pod blatem', 'Area under the desk')}>{DEPTHS.flatMap(d => cols.map(s => { const a: Area = `${s}-${d}`; return <button key={a} type="button" aria-pressed={a === value} aria-label={areaName(a, t)} title={areaName(a, t)} onClick={() => set(a)} />; }))}</div>
    <small className="lr"><span>{below ? t('prawa', 'right') : t('lewa', 'left')}</span><span>{t('przód, tu siedzisz', 'front, you sit here')}</span><span>{below ? t('lewa', 'left') : t('prawa', 'right')}</span></small></div>;
}
/** Obrót: w uchwycie pod blatem i na ścianie co 90°, wszędzie indziej o dowolny kąt. */
export function Turn({ d, now, put }: { d: Device; now: number; put: (q: Partial<Device>, tag: string) => void }) {
  const { t } = useT(), pr = useStore(s => s.project), held = d.zone === 'under' && d.mount === 'holder';
  if (held || d.zone === 'wall') return <><Seg label={t('Obrót', 'Rotation')} value={quarter(now)} set={v => put(turned(d, v), 'r')} options={[[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']]} />{held && <p className="note">{t('Drukowany uchwyt musi trafić w siatkę, więc obraca się co 90°. Dowolny kąt daje „Mocuję po swojemu”.', 'A printed holder has to line up with the grid, so it turns by 90°. “My own mounting” allows any angle.')}</p>}</>;
  const me = facing(pr, d);
  return <div className="turnf"><Num label={t('Obrót', 'Rotation')} unit="°" value={d.rot} min={-360} max={360} set={v => put(turned(d, v), 'r')} /><div className="kinds"><button aria-label={t('Obróć o 45° w lewo', 'Turn 45° left')} onClick={() => put(turned(d, d.rot + 45), 'r+')}><Icon n="left" size={16} />45°</button><button aria-label={t('Obróć o 45° w prawo', 'Turn 45° right')} onClick={() => put(turned(d, d.rot - 45), 'r-')}><Icon n="right" size={16} />45°</button>{d.zone === 'top' && <button aria-pressed={me === d.rot} onClick={() => put(turned(d, me), 'me')}>{t('Skieruj do mnie', 'Face me')}</button>}</div></div>;
}
/** Kto decyduje o miejscu urządzenia pod blatem. W kroku Układ zmiana od razu układa kable od nowa. */
export function PlaceBox({ d }: { d: Device }) {
  const { t, len } = useT(), pr = useStore(s => s.project), sol = useSolution(), step = useStore(s => s.step), { place } = useStore.getState(), now = placedNow(d, sol), mode = d.pinned ? 'here' : d.area ? 'area' : 'any', near = getSystem(pr.system).pitch / 2, layout = step === 'layout';
  const pick = (m: typeof mode) => { if (m === mode) return; place(d.id, m === 'any' ? { pinned: false, area: null, anyRot: true } : m === 'area' ? { pinned: false, area: d.area ?? (now ? areaAt(pr, now.rect) : 'center-back') } : { pinned: true, ...(now ? { x: Math.round(now.rect.x), y: Math.round(now.rect.y), rot: now.rot } : {}) }); };
  const turn = <Turn d={d} now={d.rot} put={(q, tag) => place(d.id, q, tag)} />;
  return <><Seg label={t('Miejsce', 'Position')} value={mode} set={pick} options={[['any', t('Dowolne', 'Anywhere')], ['area', t('W rejonie', 'In an area')], ['here', t('Na stałe', 'Fixed')]]} />
    {mode === 'any' && <p className="note">{t('Aplikacja wybierze miejsce, przy którym kable wyjdą najlepiej.', 'The app picks the place that suits the cables best.')}</p>}
    {mode === 'area' && <><AreaPick value={d.area!} set={a => place(d.id, { area: a })} /><p className="note">{t(`Wybrane: ${areaName(d.area!, t)}, patrząc od strony krzesła. Aplikacja nie wyjdzie poza ten rejon, chyba że sprzęt się w nim nie zmieści. Wtedy o tym powie.`, `Chosen: ${areaName(d.area!, t)}, as seen from your chair. The app stays inside this area unless the device does not fit. It will tell you if so.`)}</p></>}
    {mode !== 'here' && <><Seg label={t('Kto wybiera obrót', 'Who picks the rotation')} value={d.anyRot ? 1 : 0} set={v => { if (v !== (d.anyRot ? 1 : 0)) place(d.id, v ? { anyRot: true } : { anyRot: false, rot: now?.rot ?? d.rot }); }} options={[[1, t('Aplikacja', 'The app')], [0, t('Ja', 'Me')]]} />{!d.anyRot && turn}</>}
    {mode === 'here' && <>{layout ? <p className="note">{t(`Od lewej ${len(d.x)}, od przodu ${len(d.y)}. Przeciągnij urządzenie na rysunku, żeby je przenieść.`, `${len(d.x)} from the left, ${len(d.y)} from the front. Drag the device on the drawing to move it.`)}</p> : <Row><Num label={t('Od lewej', 'From left')} value={d.x} min={-3000} set={v => place(d.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={d.y} min={-3000} set={v => place(d.id, { y: v }, 'y')} /></Row>}
      {turn}
      {d.mount === 'holder' && <p className="note">{t(`Aplikacja tego nie zmieni. Uchwyt trafia tylko w pola siatki, więc może się przesunąć najwyżej o ${len(near)}.`, `The app will not change this. The holder only fits grid cells, so it may shift by up to ${len(near)}.`)}</p>}</>}
  </>;
}

const Notes = ({ list }: { list: Text[] }) => { const { t } = useT(); return list.length ? <div className="said" role="status">{list.map((n, i) => <p key={i}>{t(n)}</p>)}</div> : null; };
/** Listwa pod blatem albo wszystko prosto do ściany. */
export function PowerBox() {
  const { t, lang } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), set = useStore(s => s.set), [said, setSaid] = useState<Text[]>([]), strip = pr.devices.some(d => d.strip);
  const pick = (v: 'strip' | 'wall') => { if ((v === 'strip') === strip) return; const r = v === 'strip' ? withStrip(pr, lang) : withoutStrip(pr, lang); edit(() => r.project); set({ sel: null }); setSaid(r.notes); };
  return <section><Seg label={t('Skąd bierzesz prąd', 'Where power comes from')} value={strip ? 'strip' : 'wall'} set={pick} options={[['strip', t('Z listwy', 'A power strip')], ['wall', t('Prosto z gniazdka', 'Straight from the wall')]]} /><Notes list={said} /></section>;
}
export function Outlets({ d }: { d: Device }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit); if (!isMains(d)) return null; const all = d.ports.filter(p => p.kind === 'power' && p.dir === 'out').length, busy = all - freeOutlets(pr, d).length;
  return <><Num label={t('Liczba gniazd', 'Number of sockets')} unit="" value={all} min={Math.max(1, busy)} max={20} set={v => edit(p => ({ ...p, devices: p.devices.map(x => (x.id === d.id ? withOutlets(p, x, Math.round(v), lang) : x)) }), `${d.id}out`)} />{busy > 0 && <p className="note">{t(`Zajęte: ${busy}. Mniej nie da się ustawić bez usunięcia kabla.`, `In use: ${busy}. To go lower, delete a cable first.`)}</p>}</>;
}

const FT = 304.8;
/** Długość kabla, który ktoś ma: typowe długości jednym kliknięciem, inna w polu obok. null: jeszcze nieznana. */
export function LengthPick({ value, set }: { value: number | null; set: (v: number | null, typed?: boolean) => void }) {
  const { t, unit, lang } = useT(), list = unit === 'in' ? [3, 5, 6, 10, 15].map(v => v * FT) : [500, 1000, 1500, 2000, 3000, 5000], same = (a: number) => value !== null && Math.abs(a - value) < 2, [own, setOwn] = useState(false), other = value !== null && (own || !list.some(same)), show = (v: number) => (unit === 'in' ? `${Math.round(v / FT)} ft` : `${String(v / 1000).replace('.', lang === 'pl' ? ',' : '.')} m`);
  return <div className="field"><span className="lab">{t('Długość kabla, który masz', 'Length of the cable you have')}</span><div className="kinds" role="group" aria-label={t('Długość kabla', 'Cable length')}>
    <button type="button" aria-pressed={value === null} onClick={() => { setOwn(false); set(null); }}>{t('Nie znam', 'Not known')}</button>{list.map(v => <button type="button" key={v} aria-pressed={!other && same(v)} onClick={() => { setOwn(false); set(v); }}>{show(v)}</button>)}<button type="button" aria-pressed={other} onClick={() => { setOwn(true); if (value === null) set(list[2]); }}>{t('Inna', 'Other')}</button></div>
    {other && <Num label={t('Dokładnie', 'Exactly')} unit="m" value={value!} min={50} max={30000} set={v => set(v, true)} />}
    {value === null && <p className="note">{t('Aplikacja policzy, jak długi kabel kupić.', 'The app will work out how long a cable to buy.')}</p>}</div>;
}

/** Formularz: od czego, do czego, jaki kabel i jak długi. Porty dobiera aplikacja, można je potem zmienić. */
export function CableForm({ link }: { link: ReactNode }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), set = useStore(s => s.set);
  const first = pr.devices.find(d => ['pc-floor', 'pc-under', 'laptop'].includes(d.template)) ?? pr.devices[0], [from, setFrom] = useState(first?.id ?? ''), [to, setTo] = useState(''), [kind, setKind] = useState(''), [owned, setOwned] = useState<number | null>(null), [said, setSaid] = useState<Text[]>([]), [bad, setBad] = useState<Text | null>(null);
  const stub = (v: string): Device | undefined => (v.startsWith('+') ? { ...portsIn(lang, DEVICES.find(d => d.id === v.slice(1))!.make()), id: v, name: '', x: 0, y: 0 } : pr.devices.find(d => d.id === v));
  const a = stub(from), b = stub(to), cable = kind || (a && b ? guessCable(a, b) : ''), here = t('Na tym biurku', 'On this desk'), more = t('Dodaj nowe', 'Add new');
  const opts: [string, string, string?][] = [['', t('Wybierz', 'Choose')], ...pr.devices.map((d): [string, string, string] => [d.id, d.name, here]), ...DEVICES.map((d): [string, string, string] => [`+${d.id}`, t(d.name), more])];
  const add = () => {
    let p = pr, A = from, B = to; const make = (v: string) => { if (!v.startsWith('+')) return v; const r = addDevice(p, lang, v.slice(1)); p = r.project; return r.id; };
    if (from && to) { A = make(from); B = make(to); }
    const r = connect(p, lang, { from: A, to: B, cable: cable || 'usba', owned }); if (!r.ok) { setBad(r.text); setSaid([]); return; }
    const c = r.project.cables.find(x => x.id === r.id)!; edit(() => r.project); set({ sel: null, tool: 'select' }); setBad(null); setFrom(A); setTo(''); setKind(''); setOwned(null);
    setSaid([{ pl: `Dodano: ${c.name}.`, en: `Added: ${c.name}.` }, ...r.notes, ...(from.startsWith('+') || to.startsWith('+') ? [{ pl: 'Miejsce nowego sprzętu wybrała aplikacja. Popraw je w kroku Sprzęt.', en: 'The app picked a place for the new device. Correct it in the Devices step.' }] : [])]);
  };
  return <form className="cable-form" onSubmit={e => { e.preventDefault(); add(); }}>
    <Pick label={t('Od', 'From')} value={from} set={v => { setFrom(v); setKind(''); setBad(null); }} options={opts} /><Pick label={t('Do', 'To')} value={to} set={v => { setTo(v); setKind(''); setBad(null); }} options={opts} />
    <Pick label={t('Jaki kabel', 'Cable type')} value={cable} set={setKind} options={[...(cable ? [] : [['', t('Najpierw wybierz oba końce', 'Choose both ends first')] as [string, string]]), ...CABLES.map((x): [string, string] => [x.id, x.name[lang]])]} />
    <LengthPick value={owned} set={v => setOwned(v)} />
    {bad && <p className="wrong" role="alert">{t(bad)}</p>}<div className="form-end"><button className="second" type="submit" disabled={!from || !to}>{t('Dodaj ten kabel', 'Add this cable')}</button>{link}</div><Notes list={said} />
  </form>;
}
