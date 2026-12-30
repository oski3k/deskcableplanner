import { tie, tieOffers } from '../data/connect';
import type { Cable, Project, Rules } from '../engine/types';
import { useStore } from '../state/store';
import { Check, More, Seg, Switch } from './fields';
import { tr, nm } from '../i18n/lang';
import { plural } from '../i18n/both';
type Way = 'smart' | 'shared' | 'own';
const wayOf = (m: Rules['mode']): Way => (m === 'smart' ? 'smart' : m === 'separate' ? 'own' : 'shared');
/** Changing the rule for the desk clears the exceptions, so that the choice means exactly what is shown. */
const setMode = (p: Project, way: Way): Project => ({ ...p, rules: { ...p.rules, mode: way === 'smart' ? 'smart' : way === 'own' ? 'separate' : 'auto' }, cables: p.cables.map(({ solo: _, ...c }) => c) });
/** One decision before laying out: division by the sides of the desk, shared channels without a division, or a separate one for every cable. */
export function ChannelChoice({ short = false }: { short?: boolean }) {
  const pr = useStore(s => s.project), { edit, solve } = useStore.getState(), way = wayOf(pr.rules.mode), odd = pr.cables.filter(c => c.solo !== undefined && c.solo !== (way === 'own')).length;
  const pick = (v: Way) => { if (v === way && !odd) return; edit(p => setMode(p, v)); if (short) solve(); };
  const but = odd > 0 && <p className="note">{tr(`Cables with their own setting: ${odd}. Click the chosen option again to reset them.`, `Kable z własnym ustawieniem: ${odd}. Kliknij wybraną opcję jeszcze raz, żeby je wyzerować.`)}</p>;
  if (short) return <><Seg label={tr('Channels', 'Kanały')} value={way} set={pick} options={[['smart', tr('Smart', 'Według stron')], ['shared', tr('Shared', 'Wspólne')], ['own', tr('Separate', 'Osobne')]]} />{but}</>;
  const option = (v: Way, name: string, info: string) => <button type="button" aria-pressed={way === v} onClick={() => pick(v)}><b>{name}</b><span>{info}</span></button>;
  return <section><h2 className="ask" id="channels">{tr('How should cables run?', 'Jak mają biec kable?')}</h2><div className="choices" role="group" aria-labelledby="channels">
    {option('smart', tr('Smart, by side of the desk', 'Z podziałem na strony biurka'), tr('Cables on the left, in the middle and on the right run as separate groups. They join only where space is tight.', 'Kable z lewej, ze środka i z prawej biegną w osobnych grupach. Łączą się tylko tam, gdzie jest ciasno.'))}
    {option('shared', tr('Several cables in one channel', 'Kilka kabli w jednym kanale'), pr.rules.separatePower ? tr('Less to print. Mains still runs apart from data and video.', 'Mniej druku. Zasilanie i tak biegnie osobno od danych i obrazu.') : tr('Less to print. Cables split off through T and X pieces.', 'Mniej druku. Kable rozdzielają się na trójnikach i krzyżakach.'))}
    {option('own', tr('Every cable has its own channel', 'Każdy kabel we własnym kanale'), tr('More printing and space. Channels may only cross each other.', 'Więcej druku i miejsca. Kanały mogą się tylko krzyżować.'))}</div>{but}</section>;
}
/** An offer to tie cables together: for every device on the desktop or floor with at least two. In Layout it computes again at once. */
export function BundleBox({ short = false }: { short?: boolean }) {
  const pr = useStore(s => s.project), { edit, solve } = useStore.getState(), offers = tieOffers(pr), open = offers.filter(o => !o.on.length); if (!offers.length) return null;
  const go = (f: (p: Project) => Project) => { edit(f); if (short) solve(); }, count = (n: number) => (tr(`${n} cables`, `${n} ${plural(n, 'kabel', 'kable', 'kabli')}`));
  const body = <><p className="note">{tr('The cables run in one braided sleeve and pass the desktop in one place. They split only where the channels begin.', 'Kable biegną w jednym oplocie i przechodzą pod blat w jednym miejscu. Rozdzielają się dopiero tam, gdzie zaczynają się kanały.')}</p>
    {offers.map(({ device: d, all, on }) => <div key={d.id} className="tie"><Switch label={`${nm(d.name)}: ${on.length && on.length < all.length ? tr(`${on.length} of ${count(all.length)}`, `${on.length} z ${all.length} kabli`) : count(all.length)}`} value={on.length > 0} set={v => go(p => tie(p, d.id, v ? all.map(c => c.id) : []))} />
      {on.length > 0 && all.length > 2 && <div role="group" aria-label={tr(`Cables in the braid: ${nm(d.name)}`, `Kable w wiązce: ${nm(d.name)}`)}>{all.map(c => <Check key={c.id} label={nm(c.name)} value={on.includes(c.id)} set={v => go(p => tie(p, d.id, v ? [...on, c.id] : on.filter(x => x !== c.id)))} />)}</div>}</div>)}
    {open.length > 1 && <button type="button" className="second" onClick={() => go(p => open.reduce((q, o) => tie(q, o.device.id, o.all.map(c => c.id)), p))}>{tr('Tie them all', 'Zepnij wszystkie')}</button>}</>;
  if (short) return <More title={tr(`Tied cables (${offers.length - open.length}/${offers.length})`, `Spięte kable (${offers.length - open.length}/${offers.length})`)}><div className="ties">{body}</div></More>;
  return <section><h2>{tr('Tie cables into a braid?', 'Spiąć kable w wiązkę?')}</h2><div className="ties">{body}</div></section>;
}
/** An exception to the rule for one cable. */
export function CableChannel({ c }: { c: Cable }) {
  const all = useStore(s => s.project.rules.mode) === 'separate', edit = useStore(s => s.edit), own = c.solo ?? all;
  const set = (v: boolean) => edit(p => ({ ...p, cables: p.cables.map(x => { if (x.id !== c.id) return x; const { solo: _, ...r } = x; return v === all ? r : { ...r, solo: v }; }) }));
  return <><Seg label={tr('Channel', 'Kanał')} value={own ? 'own' : 'shared'} set={v => set(v === 'own')} options={[['shared', tr('May be shared', 'Może być wspólny')], ['own', tr('Its own', 'Własny')]]} />{all && !own && <p className="note">{tr('It only joins another cable that may also share.', 'Połączy się tylko z kablem, który też może dzielić kanał.')}</p>}</>;
}
