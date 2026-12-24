import { useMemo, useState } from 'react';
import { autowire, type Wired } from '../data/autowire';
import { tie, tieOffers } from '../data/connect';
import type { Cable, Project } from '../engine/types';
import { useStore } from '../state/store';
import { Check, More, Pick, Seg, Switch } from './fields';
import { plural, useT } from './i18n';

const FT = 304.8;
/** Krótka lista: tylko nazwa kabla i jego długość. */
function Lengths({ ids }: { ids: string[] }) {
  const { t, unit, lang, metres } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), rows = pr.cables.filter(c => ids.includes(c.id)); if (!rows.length) return null;
  const list = unit === 'in' ? [3, 5, 6, 10, 15].map(v => v * FT) : [500, 1000, 1500, 2000, 3000, 5000], show = (v: number) => (unit === 'in' ? `${Math.round(v / FT)} ft` : `${String(v / 1000).replace('.', lang === 'pl' ? ',' : '.')} m`);
  return <div className="lengths"><span className="lab">{t('Jak długie kable masz?', 'How long are your cables?')}</span>
    {rows.map(c => { const near = list.find(v => c.owned !== null && Math.abs(v - c.owned) < 2); return <Pick key={c.id} label={c.name} value={c.owned === null ? '' : String(near ?? c.owned)} set={v => edit(p => ({ ...p, cables: p.cables.map(x => (x.id === c.id ? { ...x, owned: v ? Number(v) : null } : x)) }))} options={[['', t('Nie znam, policz', 'Not known, work it out')], ...(c.owned !== null && near === undefined ? [[String(c.owned), metres(c.owned)] as [string, string]] : []), ...list.map((v): [string, string] => [String(v), show(v)])]} />; })}
    <p className="note">{t('Inną długość wpiszesz w kroku Kable.', 'Enter any other length in the Cables step.')}</p></div>;
}
/** Przycisk podpinania kabli: dla jednego urządzenia albo dla całego biurka. Najpierw pokazuje, co zrobi. */
export function WireBox({ only }: { only?: string }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), [done, setDone] = useState<Wired | null>(null);
  const plan = useMemo(() => autowire(pr, lang, only), [pr, lang, only]), names = (w: Wired) => w.project.cables.filter(c => w.added.includes(c.id)), mine = done?.added.filter(id => pr.cables.some(c => c.id === id)) ?? [];
  const go = () => { edit(() => plan.project); setDone(plan); };
  if (!plan.added.length && !mine.length) return plan.notes.length ? <div className="wire">{plan.notes.map((n, i) => <p className="note" key={i}>{t(n)}</p>)}</div> : null;
  return <div className="wire">
    {plan.added.length > 0 && <><button type="button" className="second" onClick={go}>{t('Podepnij kable automatycznie', 'Connect cables automatically')}</button><ul aria-label={t('Kable do dodania', 'Cables to add')}>{names(plan).map(c => <li key={c.id}>{c.name}</li>)}</ul>{plan.moved > 0 && <p className="note">{t('Zastąpi kable od stacji dokującej, do której nic nie jest podłączone.', 'This replaces the cables from a dock that has nothing connected to it.')}</p>}</>}
    {mine.length > 0 && done && <><div className="said" role="status"><p>{t('Kable podpięte.', 'Cables connected.')}</p>{done.notes.map((n, i) => <p key={i}>{t(n)}</p>)}</div><Lengths ids={mine} /></>}
  </div>;
}

/** Zmiana zasady dla biurka kasuje wyjątki, żeby wybór znaczył dokładnie to, co widać. */
const setMode = (p: Project, own: boolean): Project => ({ ...p, rules: { ...p.rules, mode: own ? 'separate' : 'auto' }, cables: p.cables.map(({ solo: _, ...c }) => c) });
/** Jedna decyzja przed układaniem: wspólne prowadnice czy osobna dla każdego kabla. */
export function ChannelChoice({ short = false }: { short?: boolean }) {
  const { t } = useT(), pr = useStore(s => s.project), { edit, solve } = useStore.getState(), own = pr.rules.mode === 'separate', odd = pr.cables.filter(c => c.solo !== undefined && c.solo !== own).length;
  const pick = (v: boolean) => { if (v === own && !odd) return; edit(p => setMode(p, v)); if (short) solve(); };
  const but = odd > 0 && <p className="note">{t(`Kable z własnym ustawieniem: ${odd}. Kliknij jeszcze raz wybraną opcję, żeby je wyrównać.`, `Cables with their own setting: ${odd}. Click the chosen option again to reset them.`)}</p>;
  if (short) return <><Seg label={t('Prowadnice', 'Channels')} value={own ? 'own' : 'shared'} set={v => pick(v === 'own')} options={[['shared', t('Wspólne', 'Shared')], ['own', t('Osobna dla kabla', 'One per cable')]]} />{but}</>;
  return <section><h2 className="ask" id="channels">{t('Jak poprowadzić kable?', 'How should cables run?')}</h2><div className="choices" role="group" aria-labelledby="channels">
    <button type="button" aria-pressed={!own} onClick={() => pick(false)}><b>{t('Kilka kabli w jednej prowadnicy', 'Several cables in one channel')}</b><span>{pr.rules.separatePower ? t('Mniej druku. Zasilanie i tak idzie osobno od danych i obrazu.', 'Less to print. Mains still runs apart from data and video.') : t('Mniej druku. Kable rozchodzą się przez kształtki T i X.', 'Less to print. Cables split off through T and X pieces.')}</span></button>
    <button type="button" aria-pressed={own} onClick={() => pick(true)}><b>{t('Każdy kabel ma własną prowadnicę', 'Every cable has its own channel')}</b><span>{t('Więcej druku i miejsca. Prowadnice mogą się tylko krzyżować.', 'More printing and space. Channels may only cross each other.')}</span></button></div>{but}</section>;
}
/** Propozycja spięcia kabli: dla każdego sprzętu na blacie lub podłodze, od którego idą co najmniej dwa. W Układzie od razu liczy od nowa. */
export function BundleBox({ short = false }: { short?: boolean }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), { edit, solve } = useStore.getState(), offers = tieOffers(pr), open = offers.filter(o => !o.on.length); if (!offers.length) return null;
  const go = (f: (p: Project) => Project) => { edit(f); if (short) solve(); }, count = (n: number) => (lang === 'pl' ? plural(n, 'kabel', 'kable', 'kabli') : `${n} cables`);
  const body = <><p className="note">{t('Kable idą w jednym oplocie i mijają blat w jednym miejscu. Rozchodzą się dopiero tam, gdzie zaczynają się kanały.', 'The cables run in one braided sleeve and pass the desktop in one place. They split only where the channels begin.')}</p>
    {offers.map(({ device: d, all, on }) => <div key={d.id} className="tie"><Switch label={`${d.name}: ${on.length && on.length < all.length ? t(`${on.length} z ${count(all.length).replace(/^\d+ kable$/, `${all.length} kabli`)}`, `${on.length} of ${count(all.length)}`) : count(all.length)}`} value={on.length > 0} set={v => go(p => tie(p, d.id, v ? all.map(c => c.id) : []))} />
      {on.length > 0 && all.length > 2 && <div role="group" aria-label={t(`Kable w plecionce: ${d.name}`, `Cables in the braid: ${d.name}`)}>{all.map(c => <Check key={c.id} label={c.name} value={on.includes(c.id)} set={v => go(p => tie(p, d.id, v ? [...on, c.id] : on.filter(x => x !== c.id)))} />)}</div>}</div>)}
    {open.length > 1 && <button type="button" className="second" onClick={() => go(p => open.reduce((q, o) => tie(q, o.device.id, o.all.map(c => c.id)), p))}>{t('Zepnij wszystkie', 'Tie them all')}</button>}</>;
  if (short) return <More title={t('Spięte kable', 'Tied cables') + ` (${offers.length - open.length}/${offers.length})`}><div className="ties">{body}</div></More>;
  return <section><h2>{t('Spiąć kable w plecionkę?', 'Tie cables into a braid?')}</h2><div className="ties">{body}</div></section>;
}
/** Wyjątek od zasady dla jednego kabla. */
export function CableChannel({ c }: { c: Cable }) {
  const { t } = useT(), all = useStore(s => s.project.rules.mode) === 'separate', edit = useStore(s => s.edit), own = c.solo ?? all;
  const set = (v: boolean) => edit(p => ({ ...p, cables: p.cables.map(x => { if (x.id !== c.id) return x; const { solo: _, ...r } = x; return v === all ? r : { ...r, solo: v }; }) }));
  return <><Seg label={t('Prowadnica', 'Channel')} value={own ? 'own' : 'shared'} set={v => set(v === 'own')} options={[['shared', t('Może być wspólna', 'May be shared')], ['own', t('Tylko dla niego', 'Its own')]]} />{all && !own && <p className="note">{t('Połączy się tylko z innym kablem, który też może mieć wspólną.', 'It only joins another cable that may also share.')}</p>}</>;
}
