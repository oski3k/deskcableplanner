import { tie, tieOffers } from '../data/connect';
import type { Cable, Project, Rules } from '../engine/types';
import { useStore } from '../state/store';
import { Check, More, Seg, Switch } from './fields';
import { plural, useT } from './i18n';

type Way = 'smart' | 'shared' | 'own';
const wayOf = (m: Rules['mode']): Way => (m === 'smart' ? 'smart' : m === 'separate' ? 'own' : 'shared');
/** Zmiana zasady dla biurka kasuje wyjątki, żeby wybór znaczył dokładnie to, co widać. */
const setMode = (p: Project, way: Way): Project => ({ ...p, rules: { ...p.rules, mode: way === 'smart' ? 'smart' : way === 'own' ? 'separate' : 'auto' }, cables: p.cables.map(({ solo: _, ...c }) => c) });
/** Jedna decyzja przed układaniem: podział na strony biurka, wspólne prowadnice bez podziału czy osobna dla każdego kabla. */
export function ChannelChoice({ short = false }: { short?: boolean }) {
  const { t } = useT(), pr = useStore(s => s.project), { edit, solve } = useStore.getState(), way = wayOf(pr.rules.mode), odd = pr.cables.filter(c => c.solo !== undefined && c.solo !== (way === 'own')).length;
  const pick = (v: Way) => { if (v === way && !odd) return; edit(p => setMode(p, v)); if (short) solve(); };
  const but = odd > 0 && <p className="note">{t(`Kable z własnym ustawieniem: ${odd}. Kliknij jeszcze raz wybraną opcję, żeby je wyrównać.`, `Cables with their own setting: ${odd}. Click the chosen option again to reset them.`)}</p>;
  if (short) return <><Seg label={t('Prowadnice', 'Channels')} value={way} set={pick} options={[['smart', t('Inteligentnie', 'Smart')], ['shared', t('Wspólne', 'Shared')], ['own', t('Osobne', 'Separate')]]} />{but}</>;
  const option = (v: Way, name: string, info: string) => <button type="button" aria-pressed={way === v} onClick={() => pick(v)}><b>{name}</b><span>{info}</span></button>;
  return <section><h2 className="ask" id="channels">{t('Jak poprowadzić kable?', 'How should cables run?')}</h2><div className="choices" role="group" aria-labelledby="channels">
    {option('smart', t('Inteligentnie, stronami biurka', 'Smart, by side of the desk'), t('Kable z lewej, ze środka i z prawej idą osobnymi grupami. Łączą się tylko tam, gdzie brakuje miejsca.', 'Cables on the left, in the middle and on the right run as separate groups. They join only where space is tight.'))}
    {option('shared', t('Kilka kabli w jednej prowadnicy', 'Several cables in one channel'), pr.rules.separatePower ? t('Mniej druku. Zasilanie i tak idzie osobno od danych i obrazu.', 'Less to print. Mains still runs apart from data and video.') : t('Mniej druku. Kable rozchodzą się przez kształtki T i X.', 'Less to print. Cables split off through T and X pieces.'))}
    {option('own', t('Każdy kabel ma własną prowadnicę', 'Every cable has its own channel'), t('Więcej druku i miejsca. Prowadnice mogą się tylko krzyżować.', 'More printing and space. Channels may only cross each other.'))}</div>{but}</section>;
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
