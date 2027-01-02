import { useState } from 'react';
import { freeOutlets, isMains, withOutlets, withoutStrip, withStrip } from '../data/connect';
import { facing, turned } from '../engine/arrange';
import { flush } from '../engine/heights';
import { inArea, placedNow } from '../engine/devices';
import { quarter } from '../engine/shape';
import type { Area, Cable, Device, Project, Rect } from '../engine/types';
import { useSolution, useStore } from '../state/store';
import { getSystem } from '../systems';
import { Check, Num, Pick, Row, Seg } from './fields';
import { useUnits } from './units';
import { Icon } from './icons';
import { tr, nm, inLang, dec } from '../i18n/lang';
const SIDES = ['left', 'center', 'right'] as const, DEPTHS = ['back', 'center', 'front'] as const;
/** The name of an area as seen by the person at the desk. */
export const areaName = (a: Area) => {
  const [s, d] = a.split('-'), side = s === 'left' ? tr('left side', 'lewa strona') : s === 'right' ? tr('right side', 'prawa strona') : tr('centre', 'środek');
  if (s === 'center') return d === 'back' ? tr('centre, at the back', 'środek, z tyłu') : d === 'front' ? tr('centre, at the front', 'środek, z przodu') : side;
  return d === 'back' ? (s === 'left' ? tr('left rear corner', 'lewy tylny róg') : tr('right rear corner', 'prawy tylny róg')) : d === 'front' ? (s === 'left' ? tr('left front corner', 'lewy przedni róg') : tr('right front corner', 'prawy przedni róg')) : side;
};
const areaAt = (pr: Project, r: Rect): Area => SIDES.flatMap(s => DEPTHS.map((d): Area => `${s}-${d}`)).find(a => inArea(pr, r, a)) ?? 'center-back';
export const placeInfo = (d: Device) => (d.pinned ? tr('fixed', 'stałe') : d.area ? areaName(d.area) : tr('automatic', 'automatyczne'));
/** The desktop divided into nine parts, arranged the same way as the drawing next to it. */
function AreaPick({ value, set }: { value: Area; set: (a: Area) => void }) {
  const below = useStore(s => s.view) === 'bottom', cols = below ? [...SIDES].reverse() : SIDES;
  return <div className="area"><small>{tr('back, by the wall', 'tył, przy ścianie')}</small>
    <div role="group" aria-label={tr('Area under the desk', 'Obszar pod biurkiem')}>{DEPTHS.flatMap(d => cols.map(s => { const a: Area = `${s}-${d}`; return <button key={a} type="button" aria-pressed={a === value} aria-label={areaName(a)} title={areaName(a)} onClick={() => set(a)} />; }))}</div>
    <small className="lr"><span>{below ? tr('right', 'prawa') : tr('left', 'lewa')}</span><span>{tr('front, you sit here', 'przód, tu siedzisz')}</span><span>{below ? tr('left', 'lewa') : tr('right', 'prawa')}</span></small></div>;
}
/** Rotation: in a holder under the desktop and on the wall every 90°, anywhere else by any angle. */
export function Turn({ d, now, put }: { d: Device; now: number; put: (q: Partial<Device>, tag: string) => void }) {
  const pr = useStore(s => s.project), held = d.zone === 'under' && d.mount === 'holder';
  if (held || flush(d)) return <><Seg label={tr('Rotation', 'Obrót')} value={quarter(now)} set={v => put(turned(d, v), 'r')} options={[[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']]} />{held && <p className="note">{tr('A printed holder has to line up with the grid, so it turns by 90°. “My own mounting” allows any angle.', 'Drukowany uchwyt musi pasować do siatki, więc obraca się co 90°. „Własne mocowanie” pozwala na dowolny kąt.')}</p>}</>;
  const me = facing(pr, d);
  return <div className="turnf"><Num label={tr('Rotation', 'Obrót')} unit="°" value={d.rot} min={-360} max={360} set={v => put(turned(d, v), 'r')} /><div className="kinds"><button aria-label={tr('Turn 45° left', 'Obróć o 45° w lewo')} onClick={() => put(turned(d, d.rot + 45), 'r+')}><Icon n="left" size={16} />45°</button><button aria-label={tr('Turn 45° right', 'Obróć o 45° w prawo')} onClick={() => put(turned(d, d.rot - 45), 'r-')}><Icon n="right" size={16} />45°</button>{d.zone === 'top' && <button aria-pressed={me === d.rot} onClick={() => put(turned(d, me), 'me')}>{tr('Face me', 'Przodem do mnie')}</button>}</div></div>;
}
/** Whether the app chooses the place under the desktop. Unticking keeps the device where it stands now. In the Layout step the change lays the cables out again at once. */
export function AutoPlace({ d }: { d: Device }) {
  const sol = useSolution(), { place } = useStore.getState(), now = placedNow(d, sol);
  return <Check label={tr('Set the place automatically', 'Dobierz miejsce automatycznie')} hint={d.pinned ? tr('Now it stays where you put it.', 'Teraz zostaje tam, gdzie je postawisz.') : tr('The app looks for the place and rotation together with the cable routes.', 'Aplikacja dobiera miejsce i obrót razem z trasami kabli.')} value={!d.pinned} set={v => place(d.id, v ? { pinned: false, area: null, anyRot: true } : { pinned: true, ...(now ? { x: Math.round(now.rect.x), y: Math.round(now.rect.y), rot: now.rot } : {}) })} />;
}
/** A power brick with a cable on both sides: the length of the one from the power and the one to the device. */
export const isBrick = (d: Device) => d.template === 'psu' || d.template === 'charger';
export function BrickCables({ d }: { d: Device }) {
  const pr = useStore(s => s.project), edit = useStore(s => s.edit), name = (id: string) => nm(pr.devices.find(o => o.id === id)?.name ?? '–'), l = pr.cables.filter(c => c.to.device === d.id || c.from.device === d.id).sort((a, b) => Number(b.to.device === d.id) - Number(a.to.device === d.id)); if (!isBrick(d) || !l.length) return null;
  const own = (c: Cable, v: number | null, typed?: boolean) => edit(p => ({ ...p, cables: p.cables.map(o => (o.id === c.id ? { ...o, owned: v } : o)) }), typed ? `${c.id}own` : '');
  return <><span className="lab">{tr('Cable lengths', 'Długości kabli')}</span>{l.map(c => <LengthPick key={c.id} label={c.to.device === d.id ? tr(`${name(c.from.device)} → power brick`, `${name(c.from.device)} → zasilacz`) : tr(`Power brick → ${name(c.to.device)}`, `Zasilacz → ${name(c.to.device)}`)} value={c.owned} set={(v, typed) => own(c, v, typed)} />)}</>;
}
/** The exact place of a device under the desktop and, for an automatic one: its area and rotation. */
export function PlaceBox({ d }: { d: Device }) {
  const { len } = useUnits(), pr = useStore(s => s.project), sol = useSolution(), step = useStore(s => s.step), { place } = useStore.getState(), now = placedNow(d, sol), mode = d.area ? 'area' : 'any', near = getSystem(pr.system).pitch / 2, layout = step === 'layout';
  const pick = (m: typeof mode) => { if (m === mode) return; place(d.id, { area: m === 'any' ? null : now ? areaAt(pr, now.rect) : 'center-back' }); };
  const turn = <Turn d={d} now={d.rot} put={(q, tag) => place(d.id, q, tag)} />;
  if (!d.pinned) return <><Seg label={tr('Where to look for a place', 'Gdzie szukać miejsca')} value={mode} set={pick} options={[['any', tr('The whole desk', 'Całe biurko')], ['area', tr('In an area', 'W obszarze')]]} />
    {mode === 'area' && <><AreaPick value={d.area!} set={a => place(d.id, { area: a })} /><p className="note">{tr(`Chosen: ${areaName(d.area!)}, as seen from your chair. The app stays inside this area unless the device does not fit. It will tell you if so.`, `Wybrano: ${areaName(d.area!)}, patrząc z krzesła. Aplikacja trzyma się tego obszaru, chyba że urządzenie się nie zmieści. Wtedy da Ci znać.`)}</p></>}
    <Seg label={tr('Who picks the rotation', 'Kto wybiera obrót')} value={d.anyRot ? 1 : 0} set={v => { if (v !== (d.anyRot ? 1 : 0)) place(d.id, v ? { anyRot: true } : { anyRot: false, rot: now?.rot ?? d.rot }); }} options={[[1, tr('The app', 'Aplikacja')], [0, tr('Me', 'Ja')]]} />{!d.anyRot && turn}</>;
  return <>{layout ? <p className="note">{tr(`${len(d.x)} from the left, ${len(d.y)} from the front. Drag the device on the drawing to move it.`, `${len(d.x)} od lewej, ${len(d.y)} od przodu. Przeciągnij urządzenie na rysunku, żeby je przesunąć.`)}</p> : <Row><Num label={tr('From left', 'Od lewej')} value={d.x} min={-3000} set={v => place(d.id, { x: v }, 'x')} /><Num label={tr('From front', 'Od przodu')} value={d.y} min={-3000} set={v => place(d.id, { y: v }, 'y')} /></Row>}
      {turn}
      {d.mount === 'holder' && <p className="note">{tr(`The app will not change this. The holder only fits grid cells, so it may shift by up to ${len(near)}.`, `Aplikacja tego nie zmieni. Uchwyt pasuje tylko do pól siatki, więc może się przesunąć o najwyżej ${len(near)}.`)}</p>}
    </>;
}
export const Notes = ({ list }: { list: string[] }) => { return list.length ? <div className="said" role="status">{list.map((n, i) => <p key={i}>{inLang(n)}</p>)}</div> : null; };
/** A strip under the desktop, or everything straight into the wall. */
export function PowerBox() {
  const pr = useStore(s => s.project), edit = useStore(s => s.edit), set = useStore(s => s.set), [said, setSaid] = useState<string[]>([]), strip = pr.devices.some(d => d.strip);
  const pick = (v: 'strip' | 'wall') => { if ((v === 'strip') === strip) return; const r = v === 'strip' ? withStrip(pr) : withoutStrip(pr); edit(() => r.project); set({ sel: null }); setSaid(r.notes); };
  return <section><Seg label={tr('Where power comes from', 'Skąd bierze się zasilanie')} value={strip ? 'strip' : 'wall'} set={pick} options={[['strip', tr('A power strip', 'Z listwy')], ['wall', tr('Straight from the wall', 'Prosto ze ściany')]]} /><Notes list={said} /></section>;
}
export function Outlets({ d }: { d: Device }) {
  const pr = useStore(s => s.project), edit = useStore(s => s.edit); if (!isMains(d)) return null; const all = d.ports.filter(p => p.kind === 'power' && p.dir === 'out').length, busy = all - freeOutlets(pr, d).length;
  return <><Num label={tr('Number of sockets', 'Liczba gniazd')} unit="" value={all} min={Math.max(1, busy)} max={20} set={v => edit(p => ({ ...p, devices: p.devices.map(x => (x.id === d.id ? withOutlets(p, x, Math.round(v)) : x)) }), `${d.id}out`)} />{busy > 0 && <p className="note">{tr(`In use: ${busy}. To go lower, delete a cable first.`, `Zajęte: ${busy}. Żeby zmniejszyć liczbę, najpierw usuń kabel.`)}</p>}</>;
}
const FT = 304.8;
/** Length of the cable someone has: a typical one from the list or one entered exactly. null: unknown, the app will compute it. */
export function LengthPick({ value, set, label }: { label?: string; value: number | null; set: (v: number | null, typed?: boolean) => void }) {
  const { unit } = useUnits(), list = unit === 'in' ? [3, 5, 6, 10, 15].map(v => v * FT) : [500, 1000, 1500, 2000, 3000, 5000], near = list.find(v => value !== null && Math.abs(v - value) < 2), [own, setOwn] = useState(false), other = value !== null && (own || near === undefined), show = (v: number) => (unit === 'in' ? `${Math.round(v / FT)} ft` : `${dec(v / 1000)} m`);
  return <><Pick label={label ?? tr('Length', 'Długość')} value={value === null ? '' : other ? 'x' : String(near)} set={v => { setOwn(v === 'x'); if (v === 'x') { if (value === null) set(list[2]); } else set(v ? Number(v) : null); }} options={[['', tr('Not sure', 'Nie wiem')], ...list.map((v): [string, string] => [String(v), show(v)]), ['x', tr('Other', 'Inna')]]} />
    {other && <Num label={tr('Exact length', 'Dokładna długość')} unit="m" value={value!} min={50} max={30000} set={v => set(v, true)} />}</>;
}
