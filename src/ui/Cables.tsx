import { useEffect, useMemo, useRef, useState } from 'react';
import { autowire } from '../data/autowire';
import { addDevice, cableTemplate, connect, guessCable, guessPorts } from '../data/connect';
import { gaps } from '../data/gaps';
import { cablesOf, fitting, otherEnd, ownGear, rewire, targets, wiredGear } from '../data/guide';
import { CABLES, DEVICES } from '../data/presets';
import { portIn } from '../engine/outlets';
import type { Cable, CableKind, Device, Project } from '../engine/types';
import { useSolution, useStale, useStore } from '../state/store';
import { getSystem } from '../systems';
import { Check, More, Num, Pick, Row, Seg, Slide, Txt } from './fields';
import { useUnits } from './units';
import { Icon } from './icons';
import { calm, Reveal } from './motion';
import { LengthPick, Notes } from './Place';
import { Dash, Head, Item, upd } from './Steps';
import { BundleBox, CableChannel, ChannelChoice } from './Wire';
import { tr, nm, inLang } from '../i18n/lang';
import { plural } from '../i18n/both';
const kindOf = (id: string): CableKind => CABLES.find(x => x.id === id)!.kind;
/** The other end of a cable: first devices from the desk, then what can be added at once, and finally what this cable probably does not fit. */
function useEnds() {
  const pr = useStore(s => s.project);
  return (d: Device, cable: string, now?: string): [string, string, string?][] => {
    const power = kindOf(cable) === 'power', l = targets(pr, d, power), cur = pr.devices.find(o => o.id === now), here = tr('You have', 'Masz'), more = tr('Add new', 'Dodaj nowe'), other = tr('Something else', 'Coś innego');
    const [good, rest] = fitting(d, l, cable), fresh = DEVICES.filter(x => x.id !== 'mat' && (x.group === 'power') === power).map((x): Device => ({ ...x.make(), id: `+${x.id}`, name: x.name, x: 0, y: 0 })), [add, never] = fitting(d, fresh, cable);
    const opt = (list: Device[], group: string, pre = '') => list.map((o): [string, string, string] => [o.id, pre + nm(o.name), group]);
    return [...opt(cur && !good.includes(cur) ? [cur, ...good] : good, here), ...opt(add, more), ...opt(rest.filter(o => o !== cur), other), ...opt(never, other, tr('New: ', 'Nowe: '))];
  };
}
/** Adds a device chosen from the “Add new” group. */
const ready = (p: Project, to: string) => { if (!to.startsWith('+')) return { p, to }; const r = addDevice(p, to.slice(1)); return { p: r.project, to: r.id }; };
/** One cable seen from its device: a row with its target and length. After a click the fields: what kind, where to and how long, and the rest under “Details”. */
function CableRow({ c, d }: { c: Cable; d: Device }) {
  const pr = useStore(s => s.project), sel = useStore(s => s.sel), tool = useStore(s => s.tool), { edit, set } = useStore.getState(), ends = useEnds(), [bad, setBad] = useState<string | null>(null), [said, setSaid] = useState<string[]>([]), [want, setWant] = useState(''), tp = cableTemplate(c)?.id ?? '', to = otherEnd(c, d.id), on = sel?.t === 'cable' && sel.id === c.id, ref = useRef<HTMLLIElement>(null), [more, setMore] = useState(false), via = on && tool === 'via';
  // The selected cable should be visible. Scroll only after the cards have opened and closed, because before that the position still changes.
  useEffect(() => {
    if (!on) return; let off = false;
    const go = async () => { const el = ref.current, box = el?.closest('.scrolls, .ph-panel'); if (!el || !box) return; await Promise.allSettled([...box.querySelectorAll('.reveal')].flatMap(x => x.getAnimations()).map(a => a.finished)); if (!off) el.scrollIntoView({ block: el.offsetHeight + 24 > box.clientHeight ? 'start' : 'nearest', behavior: calm() ? 'auto' : 'smooth' }); };
    const h = setTimeout(() => void go(), 260); return () => { off = true; clearTimeout(h); };
  }, [on, more]);
  const { metres } = useUnits(), pick = () => set({ sel: on ? { t: 'device', id: d.id } : { t: 'cable', id: c.id }, tool: 'select' });
  const cb = (q: Partial<Cable>, tag: string) => edit(p => ({ ...p, cables: upd(p.cables, c.id, q) }), tag && c.id + tag), other = pr.devices.find(o => o.id === to);
  const change = (q: { to?: string; cable?: string }) => { const a = ready(pr, q.to ?? to), r = rewire(a.p, c.id, d.id, { to: a.to, cable: q.cable }); if (!r.ok) { setBad(r.text); setSaid([]); return; } edit(() => r.project); setBad(null); setWant(''); setSaid(r.notes); };
  // from power to signal and back: the current target may not fit, so ask for a new one
  const type = (v: string) => { setBad(null); setSaid([]); if (v === tp) setWant(''); else if (targets(pr, d, kindOf(v) === 'power').some(o => o.id === to)) change({ cable: v }); else setWant(v); };
  const sol = useSolution(), stale = useStale(), now = (e: 'from' | 'to') => (e === 'from' && !stale && sol && portIn(sol, c.id)) || c[e].port;
  const portOf = (o: Device) => (c.from.device === o.id ? 'from' : 'to'), pin = (o: Device) => <Pick label={tr(`Port: ${nm(o.name)}`, `Port: ${nm(o.name)}`)} value={now(portOf(o))} set={v => cb({ [portOf(o)]: { device: o.id, port: v, kept: true } }, 'p')} options={o.ports.map((x): [string, string] => [x.id, nm(x.name)])} />;
  return <li ref={ref} className={`cab-row${on ? ' on' : ''}`} aria-current={on || undefined}>
    <button className="line" aria-expanded={on} onClick={pick}><Dash c={c.color} /><span className="nm">{nm(CABLES.find(x => x.id === tp)?.name ?? c.name)} → {nm(other?.name ?? '')}</span><span className="in">{c.owned === null ? 'auto' : metres(c.owned)}</span></button>
    <Reveal open={on}>{() => <div className="cab-b">
    <Pick label={tr('Which cable', 'Jaki kabel')} value={want || tp} set={v => { if (v) type(v); }} options={[...(tp ? [] : [['', tr('Own dimensions', 'Własne wymiary')] as [string, string]]), ...CABLES.map((x): [string, string] => [x.id, nm(x.name)])]} />
    <div className="cab-to"><Pick label={tr('Where to', 'Dokąd')} value={want ? '' : to} set={v => { if (v) change({ to: v, cable: want || undefined }); }} options={want ? [['', tr('Choose', 'Wybierz')], ...ends(d, want)] : ends(d, tp || guessPorts(d, d.ports.find(x => x.id === c[portOf(d)].port)!, other!, other!.ports.find(x => x.id === c[portOf(other!)].port)!), to)} /><LengthPick value={c.owned} set={(v, typed) => cb({ owned: v }, typed ? 'ol' : '')} /></div>
    {bad && <p className="wrong" role="alert">{inLang(bad)}</p>}<Notes list={said} />
    <More title={tr('Details', 'Szczegóły')} on={more} toggle={setMore}>
      <Txt label={tr('Name', 'Nazwa')} value={c.name} set={v => cb({ name: v }, 'n')} />
      <Row>{pin(d)}{other && pin(other)}</Row>
      {[c.from, c.to].every(e => pr.devices.find(o => o.id === e.device)?.zone !== 'under') && <Seg label={tr('Which way', 'Którędy')} value={c.way} set={v => cb({ way: v }, 'way')} options={[['auto', tr('Under the desk', 'Pod biurkiem')], ['free', tr('Outside the channels', 'Poza kanałami')]]} />}
      {c.way !== 'free' && <CableChannel c={c} />}
      <div><span className="lab">{tr('Waypoints', 'Punkty pośrednie') + (c.via.length ? ` (${c.via.length})` : '')}</span><div className="kinds"><button aria-pressed={via} onClick={() => set(via ? { tool: 'select', view: 'top' } : { tool: 'via', view: 'bottom' })}>{via ? tr('Finish picking', 'Zakończ wskazywanie') : tr('Pick on the drawing', 'Wskaż na rysunku')}</button>{c.via.length > 0 && <button onClick={() => cb({ via: [] }, 'v0')}>{tr('Clear points', 'Wyczyść punkty')}</button>}</div></div>
      {pr.locks.some(l => l.cables.includes(c.id)) && <div className="kinds"><button onClick={() => useStore.getState().clearLocks(c.id)}>{tr('Unlock route', 'Odblokuj trasę')}</button></div>}
    </More>
    <button className="quiet del" onClick={() => { edit(p => ({ ...p, cables: p.cables.filter(x => x.id !== c.id), locks: p.locks.filter(l => !l.cables.includes(c.id)) })); set({ sel: { t: 'device', id: d.id } }); }}>{tr('Delete cable', 'Usuń kabel')}</button></div>}</Reveal></li>;
}
/** A new cable: kind and target. It goes to the list as soon as the target is chosen. */
function NewCable({ d, close }: { d: Device; close: () => void }) {
  const pr = useStore(s => s.project), { edit, set } = useStore.getState(), ends = useEnds(), [cable, setCable] = useState(''), [bad, setBad] = useState<string | null>(null);
  const add = (v: string) => { if (!v) return; const a = ready(pr, v), b = a.p.devices.find(o => o.id === a.to)!, r = connect(a.p, { from: d.id, to: a.to, cable: cable || guessCable(d, b), owned: null }); if (!r.ok) { setBad(r.text); return; } edit(() => r.project); close(); set({ sel: { t: 'cable', id: r.id } }); if (r.notes.length) set({ msg: r.notes.join(' ') }); };
  return <div className="cab-new"><Pick label={tr('Which cable', 'Jaki kabel')} value={cable} set={v => { setCable(v); setBad(null); }} options={[['', tr('Choose', 'Wybierz')], ...CABLES.map((x): [string, string] => [x.id, nm(x.name)])]} />
    {cable && <Pick label={tr('Where to', 'Dokąd')} value="" set={add} options={[['', tr('Choose', 'Wybierz')], ...ends(d, cable)]} />}
    {bad && <p className="wrong" role="alert">{inLang(bad)}</p>}<div className="form-end"><button className="quiet" onClick={close}>{tr('Cancel', 'Anuluj')}</button><button className="link" onClick={() => { close(); set({ tool: 'link', sel: null, view: 'top' }); }}>{tr('Pick ports on the drawing', 'Wskaż porty na rysunku')}</button></div></div>;
}
const WIRELESS = ['keyboard', 'mouse', 'headphones'];
function DeviceCables({ d, next }: { d: Device; next: Device | null }) {
  const pr = useStore(s => s.project), { edit, set } = useStore.getState(), [adding, setAdding] = useState(false), list = cablesOf(pr, d), plan = useMemo(() => autowire(pr, d.id), [pr, d.id]), names = plan.project.cables.filter(c => plan.added.includes(c.id));
  return <>
    {list.length > 0 && <ul className="cabs">{list.map(c => <CableRow key={c.id} c={c} d={d} />)}</ul>}
    {!list.length && <p className="note">{WIRELESS.includes(d.template) ? tr('Wireless? Leave this empty.', 'Bezprzewodowe? Zostaw puste.') : tr('No cables here yet.', 'Nie ma tu jeszcze kabli.')}</p>}
    {d.strip && <p className="note">{tr('This is the lead of the strip itself. Cables plugged into it are listed with their devices.', 'To przewód samej listwy. Kable wpięte w nią są przy swoich urządzeniach.')}</p>}
    {names.length > 0 && <div className="wire"><button className="second" onClick={() => { edit(() => plan.project); if (plan.notes.length) set({ msg: plan.notes.join(' ') }); }}>{tr('Add the usual cables', 'Dodaj typowe kable')}</button><ul>{names.map(c => <li key={c.id}>{nm(c.name)}</li>)}</ul></div>}
    {adding ? <NewCable d={d} close={() => setAdding(false)} /> : <div className="cab-end"><button className="quiet strong" onClick={() => setAdding(true)}>{tr('+ Add a cable', '+ Dodaj kabel')}</button>{next && <button className="second" onClick={() => set({ sel: { t: 'device', id: next.id }, tool: 'select' })}>{tr('Next one', 'Następne')}<Icon n="next" size={16} /></button>}</div>}
  </>;
}
export function CablesStep() {
  const { len } = useUnits(), pr = useStore(s => s.project), sel = useStore(s => s.sel), tool = useStore(s => s.tool), { edit, set } = useStore.getState(), gear = wiredGear(pr);
  const cable = sel?.t === 'cable' ? pr.cables.find(c => c.id === sel.id) : undefined, [last, setLast] = useState<string | null>(null), zone = sel?.t === 'avoid', [opts, setOpts] = useState(false), [zones, setZones] = useState(false);
  // an area picked in the drawing opens its list
  useEffect(() => { if (zone) { setOpts(true); setZones(true); } }, [zone]);
  // a cable picked in the drawing opens the card of the device it is listed with
  const open = sel?.t === 'device' ? sel.id : cable ? (gear.find(d => d.id === last && cablesOf(pr, d).includes(cable)) ?? gear.find(d => cablesOf(pr, d).includes(cable)))?.id ?? null : null;
  useEffect(() => { if (open) setLast(open); }, [open]);
  useEffect(() => { if (!useStore.getState().sel && gear.length) set({ sel: { t: 'device', id: gear[0].id } }); }, []);
  const missing = useMemo(() => gaps(pr), [pr]);
  const count = (n: number) => (!n ? tr('no cables', 'bez kabli') : tr(`${n} ${n === 1 ? 'cable' : 'cables'}`, `${n} ${plural(n, 'kabel', 'kable', 'kabli')}`));
  return <>
    <Head title={tr('What connects to what?', 'Co z czym się łączy?')}>{ownGear(pr).length ? `${missing.length ? tr('Not everything is connected yet: see the list below.', 'Nie wszystko jest jeszcze podłączone, zobacz listę poniżej.') : tr('The usual cables are already here.', 'Typowe kable już tu są.')}${tr(' Click a cable to change where it goes or enter its length. With “auto” the app works out what to buy.', ' Kliknij kabel, żeby zmienić, dokąd prowadzi, albo wpisać jego długość. Przy „auto” aplikacja sama policzy, jaki kupić.')}` : tr('Add devices in the Devices step first.', 'Najpierw dodaj urządzenia w kroku Urządzenia.')}</Head>
    {missing.length > 0 && <section aria-label={tr('Not connected yet', 'Jeszcze niepodłączone')}><h2>{tr('Not connected yet ', 'Jeszcze niepodłączone ')}<span>{missing.length}</span></h2><ul className="issues">{missing.map((g, i) => <li key={i} className="warn"><details><summary><Icon n="warn" size={18} /><span>{inLang(g.text)}</span></summary><div><button className="link" onClick={() => set({ sel: { t: 'device', id: g.device }, tool: 'select' })}>{tr('Show its cables', 'Pokaż kable')}</button></div></details></li>)}</ul></section>}
    <ul className="list" aria-label={tr('Devices and their cables', 'Urządzenia i ich kable')}>{gear.map((d, i) => { const on = open === d.id; return <Item key={d.id} name={nm(d.name)} info={count(cablesOf(pr, d).length)} on={on} pick={() => set({ sel: on ? null : { t: 'device', id: d.id }, tool: 'select' })}>{() => <DeviceCables d={d} next={gear[i + 1] ?? null} />}</Item>; })}</ul>
    {tool === 'link' && <p className="note">{tr('Pick two port dots on the drawing. ', 'Wskaż na rysunku dwie kropki portów. ')}<button className="link" onClick={() => set({ tool: 'select' })}>{tr('Finish', 'Zakończ')}</button></p>}
    {pr.cables.length > 0 && <div className="mores"><More title={tr('More settings', 'Więcej ustawień')} on={opts} toggle={setOpts}><div><More title={tr('Shared channels and braids', 'Wspólne kanały i wiązki')}><ChannelChoice /><BundleBox /></More>
      <More title={tr('Routing rules', 'Zasady prowadzenia')}><Rules /></More>
      <More title={tr('Areas to avoid', 'Omijane obszary') + (pr.avoid.length ? ` (${pr.avoid.length})` : '')} on={zones} toggle={setZones}><p className="note">{tr('Mark places on the drawing where you want no cables.', 'Zaznacz na rysunku miejsca, w których nie chcesz kabli.')}</p><ul className="list">
        {pr.avoid.map(z => <Item key={z.id} name={nm(z.name)} info={`${len(z.w)} × ${len(z.d)}`} on={sel?.t === 'avoid' && sel.id === z.id} pick={() => set({ sel: sel?.t === 'avoid' && sel.id === z.id ? null : { t: 'avoid', id: z.id }, view: 'bottom' })} del={() => edit(p => ({ ...p, avoid: p.avoid.filter(x => x.id !== z.id) }))}>
          <Txt label={tr('Name', 'Nazwa')} value={z.name} set={v => edit(p => ({ ...p, avoid: upd(p.avoid, z.id, { name: v }) }), z.id)} /><p className="note">{tr('Leave all unticked to apply to every cable.', 'Zostaw wszystko odznaczone, żeby dotyczyło każdego kabla.')}</p>
          {pr.cables.map(c => <Check key={c.id} label={nm(c.name)} value={z.cables.includes(c.id)} set={v => edit(p => ({ ...p, avoid: upd(p.avoid, z.id, { cables: v ? [...z.cables, c.id] : z.cables.filter(x => x !== c.id) }) }))} />)}
        </Item>)}</ul>
        <button className="quiet strong" aria-pressed={tool === 'avoid'} onClick={() => set({ tool: tool === 'avoid' ? 'select' : 'avoid', view: 'bottom' })}>{tool === 'avoid' ? tr('Cancel drawing', 'Anuluj rysowanie') : tr('+ Draw an area', '+ Narysuj obszar')}</button></More></div></More></div>}
  </>;
}
function Rules() {
  const { len } = useUnits(), pr = useStore(s => s.project), edit = useStore(s => s.edit), R = pr.rules, pack = getSystem(pr.system), r = (q: Partial<Project['rules']>, tag = '') => edit(p => ({ ...p, rules: { ...p.rules, ...q } }), tag);
  const cabs = pr.cables.map((c): [string, string] => [c.id, nm(c.name)]);
  return <>
    {(R.mode === 'auto' || R.mode === 'together') && <Check label={tr('As many shared channels as possible', 'Jak najwięcej wspólnych kanałów')} hint={tr('Even if a cable takes a longer way.', 'Nawet jeśli kabel pójdzie dłuższą drogą.')} value={R.mode === 'together'} set={v => r({ mode: v ? 'together' : 'auto' })} />}
    <Check label={tr('Keep power away from data and video', 'Zasilanie z dala od danych i obrazu')} hint={tr('Mains cables get their own channels.', 'Kable zasilające dostają własne kanały.')} value={R.separatePower} set={v => r({ separatePower: v })} />
    <Pick label={tr('What matters most', 'Co jest najważniejsze')} value={R.preference} set={v => r({ preference: v })} options={[['tidy', tr('Connected network with branches', 'Jedna sieć z odgałęzieniami')], ['shortest', tr('Shortest cables', 'Najkrótsze kable')], ['bends', tr('Fewest bends', 'Najmniej zakrętów')], ['filament', tr('Least filament', 'Najmniej filamentu')], ['easy', tr('Easiest assembly', 'Najłatwiejszy montaż')]]} />
    <p className="note">{tr('You will still see the other approaches as variants.', 'Inne podejścia i tak zobaczysz jako warianty.')}</p>
    <Slide label={tr('Room for another cable', 'Miejsce na kolejny kabel')} value={R.spare} min={0} max={0.6} step={0.05} show={`${Math.round(R.spare * 100)}%`} set={v => r({ spare: v }, 'sp')} />
    <Num label={tr('Slack at each plug', 'Luz przy każdej wtyczce')} value={R.slack} max={2000} set={v => r({ slack: v }, 'sl')} />
    <h3>{tr('Cable pairs', 'Pary kabli')}</h3>
    {R.pairs.map((q, i) => { const s = (o: Partial<typeof q>) => r({ pairs: R.pairs.map((x, k) => (k === i ? { ...x, ...o } : x)) }); return <div key={i} className="pair"><Pick label={tr('Cable', 'Kabel')} value={q.a} set={v => s({ a: v })} options={cabs} /><Pick label={tr('Rule', 'Zasada')} value={q.rule} set={v => s({ rule: v })} options={[['together', tr('always with', 'zawsze razem z')], ['apart', tr('never with', 'nigdy razem z')]]} /><Pick label={tr('Cable', 'Kabel')} value={q.b} set={v => s({ b: v })} options={cabs} /><button className="quiet del" onClick={() => r({ pairs: R.pairs.filter((_, k) => k !== i) })}>{tr('Delete', 'Usuń')}</button></div>; })}
    <div className="kinds"><button disabled={pr.cables.length < 2} onClick={() => r({ pairs: [...R.pairs, { a: pr.cables[0].id, b: pr.cables[1].id, rule: 'apart' }] })}>{tr('Add a pair', 'Dodaj parę')}</button></div>
    <h3>{tr('Advanced', 'Zaawansowane')}</h3><Slide label={tr('Maximum channel fill', 'Maksymalne wypełnienie kanału')} value={R.maxFill} min={0.2} max={1} step={0.05} show={`${Math.round(R.maxFill * 100)}%`} set={v => r({ maxFill: v }, 'mf')} />
      <Pick label={tr('Tallest channel (inside)', 'Najwyższy kanał (w środku)')} value={String(R.maxHeight)} set={v => r({ maxHeight: Number(v) })} options={pack.channel.heights.map((h): [string, string] => [String(h), len(h)])} />
  </>;
}