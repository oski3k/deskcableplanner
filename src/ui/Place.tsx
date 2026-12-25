import { useState } from 'react';
import { freeOutlets, isMains, withOutlets, withoutStrip, withStrip } from '../data/connect';
import { facing, turned } from '../engine/arrange';
import { inArea, placedNow } from '../engine/devices';
import { quarter } from '../engine/shape';
import type { Area, Cable, Device, Project, Rect } from '../engine/types';
import { useSolution, useStore } from '../state/store';
import { getSystem } from '../systems';
import type { Text } from '../systems/types';
import { Check, Num, Pick, Row, Seg } from './fields';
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
export const placeInfo = (d: Device, t: Tx) => (d.pinned ? t('na stałe', 'fixed') : d.area ? areaName(d.area, t) : t('automatycznie', 'automatic'));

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
/** Czy miejsce pod blatem wybiera aplikacja. Odznaczenie zatrzymuje sprzęt tam, gdzie stoi teraz. W kroku Układ zmiana od razu układa kable od nowa. */
export function AutoPlace({ d }: { d: Device }) {
  const { t } = useT(), sol = useSolution(), { place } = useStore.getState(), now = placedNow(d, sol);
  return <Check label={t('Ustal miejsce automatycznie', 'Set the place automatically')} hint={d.pinned ? t('Teraz stoi tam, gdzie go ustawisz.', 'Now it stays where you put it.') : t('Aplikacja szuka miejsca i obrotu razem z trasami kabli.', 'The app looks for the place and rotation together with the cable routes.')} value={!d.pinned} set={v => place(d.id, v ? { pinned: false, area: null, anyRot: true } : { pinned: true, ...(now ? { x: Math.round(now.rect.x), y: Math.round(now.rect.y), rot: now.rot } : {}) })} />;
}
/** Zasilacz z kablem po obu stronach: długość tego od prądu i tego do sprzętu. */
export const isBrick = (d: Device) => d.template === 'psu' || d.template === 'charger';
export function BrickCables({ d }: { d: Device }) {
  const { t } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), name = (id: string) => pr.devices.find(o => o.id === id)?.name ?? '–', l = pr.cables.filter(c => c.to.device === d.id || c.from.device === d.id).sort((a, b) => Number(b.to.device === d.id) - Number(a.to.device === d.id)); if (!isBrick(d) || !l.length) return null;
  const own = (c: Cable, v: number | null, typed?: boolean) => edit(p => ({ ...p, cables: p.cables.map(o => (o.id === c.id ? { ...o, owned: v } : o)) }), typed ? `${c.id}own` : '');
  return <><span className="lab">{t('Długość kabli', 'Cable lengths')}</span>{l.map(c => <LengthPick key={c.id} label={c.to.device === d.id ? `${name(c.from.device)} → ${t('zasilacz', 'power brick')}` : `${t('Zasilacz', 'Power brick')} → ${name(c.to.device)}`} value={c.owned} set={(v, typed) => own(c, v, typed)} />)}</>;
}
/** Dokładne miejsce urządzenia pod blatem, a przy automatycznym: rejon i obrót. */
export function PlaceBox({ d }: { d: Device }) {
  const { t, len } = useT(), pr = useStore(s => s.project), sol = useSolution(), step = useStore(s => s.step), { place } = useStore.getState(), now = placedNow(d, sol), mode = d.area ? 'area' : 'any', near = getSystem(pr.system).pitch / 2, layout = step === 'layout';
  const pick = (m: typeof mode) => { if (m === mode) return; place(d.id, { area: m === 'any' ? null : now ? areaAt(pr, now.rect) : 'center-back' }); };
  const turn = <Turn d={d} now={d.rot} put={(q, tag) => place(d.id, q, tag)} />;
  if (!d.pinned) return <><Seg label={t('Gdzie szukać miejsca', 'Where to look for a place')} value={mode} set={pick} options={[['any', t('Pod całym blatem', 'The whole desk')], ['area', t('W rejonie', 'In an area')]]} />
    {mode === 'area' && <><AreaPick value={d.area!} set={a => place(d.id, { area: a })} /><p className="note">{t(`Wybrane: ${areaName(d.area!, t)}, patrząc od strony krzesła. Aplikacja nie wyjdzie poza ten rejon, chyba że sprzęt się w nim nie zmieści. Wtedy o tym powie.`, `Chosen: ${areaName(d.area!, t)}, as seen from your chair. The app stays inside this area unless the device does not fit. It will tell you if so.`)}</p></>}
    <Seg label={t('Kto wybiera obrót', 'Who picks the rotation')} value={d.anyRot ? 1 : 0} set={v => { if (v !== (d.anyRot ? 1 : 0)) place(d.id, v ? { anyRot: true } : { anyRot: false, rot: now?.rot ?? d.rot }); }} options={[[1, t('Aplikacja', 'The app')], [0, t('Ja', 'Me')]]} />{!d.anyRot && turn}</>;
  return <>{layout ? <p className="note">{t(`Od lewej ${len(d.x)}, od przodu ${len(d.y)}. Przeciągnij urządzenie na rysunku, żeby je przenieść.`, `${len(d.x)} from the left, ${len(d.y)} from the front. Drag the device on the drawing to move it.`)}</p> : <Row><Num label={t('Od lewej', 'From left')} value={d.x} min={-3000} set={v => place(d.id, { x: v }, 'x')} /><Num label={t('Od przodu', 'From front')} value={d.y} min={-3000} set={v => place(d.id, { y: v }, 'y')} /></Row>}
      {turn}
      {d.mount === 'holder' && <p className="note">{t(`Aplikacja tego nie zmieni. Uchwyt trafia tylko w pola siatki, więc może się przesunąć najwyżej o ${len(near)}.`, `The app will not change this. The holder only fits grid cells, so it may shift by up to ${len(near)}.`)}</p>}
  </>;
}

export const Notes = ({ list }: { list: Text[] }) => { const { t } = useT(); return list.length ? <div className="said" role="status">{list.map((n, i) => <p key={i}>{t(n)}</p>)}</div> : null; };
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
/** Długość kabla, który ktoś ma: typowa z listy albo wpisana dokładnie. null: nieznana, policzy ją aplikacja. */
export function LengthPick({ value, set, label }: { label?: string; value: number | null; set: (v: number | null, typed?: boolean) => void }) {
  const { t, unit, lang } = useT(), list = unit === 'in' ? [3, 5, 6, 10, 15].map(v => v * FT) : [500, 1000, 1500, 2000, 3000, 5000], near = list.find(v => value !== null && Math.abs(v - value) < 2), [own, setOwn] = useState(false), other = value !== null && (own || near === undefined), show = (v: number) => (unit === 'in' ? `${Math.round(v / FT)} ft` : `${String(v / 1000).replace('.', lang === 'pl' ? ',' : '.')} m`);
  return <><Pick label={label ?? t('Długość', 'Length')} value={value === null ? '' : other ? 'x' : String(near)} set={v => { setOwn(v === 'x'); if (v === 'x') { if (value === null) set(list[2]); } else set(v ? Number(v) : null); }} options={[['', t('Nie wiem', 'Not sure')], ...list.map((v): [string, string] => [String(v), show(v)]), ['x', t('Inna', 'Other')]]} />
    {other && <Num label={t('Dokładna długość', 'Exact length')} unit="m" value={value!} min={50} max={30000} set={v => set(v, true)} />}</>;
}
