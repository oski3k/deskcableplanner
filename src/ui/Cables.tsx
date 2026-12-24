import { useEffect, useMemo, useRef, useState } from 'react';
import { autowire } from '../data/autowire';
import { addDevice, cableTemplate, connect, guessCable } from '../data/connect';
import { cablesOf, otherEnd, ownGear, rewire, targets, wiredGear } from '../data/guide';
import { CABLES, DEVICES } from '../data/presets';
import type { Cable, CableKind, Device, Project } from '../engine/types';
import { useStore } from '../state/store';
import { getSystem } from '../systems';
import type { Text } from '../systems/types';
import { Check, More, Num, Pick, Row, Seg, Slide, Txt } from './fields';
import { plural, useT } from './i18n';
import { Icon } from './icons';
import { calm, Reveal } from './motion';
import { LengthPick, Notes } from './Place';
import { Dash, Head, Item, upd } from './Steps';
import { BundleBox, CableChannel, ChannelChoice } from './Wire';

const kindOf = (id: string): CableKind => CABLES.find(x => x.id === id)!.kind;
/** Drugi koniec kabla: najpierw sprzęt z biurka, potem to, co można od razu dodać. */
function useEnds() {
  const { t } = useT(), pr = useStore(s => s.project);
  return (d: Device, kind: CableKind, now?: string): [string, string, string?][] => {
    const l = targets(pr, d, kind === 'power'), cur = pr.devices.find(o => o.id === now), here = t('Masz już', 'You have'), more = t('Dodaj nowe', 'Add new');
    return [...(cur && !l.includes(cur) ? [cur, ...l] : l).map((o): [string, string, string] => [o.id, o.name, here]), ...DEVICES.filter(x => x.id !== 'mat' && (x.group === 'power') === (kind === 'power')).map((x): [string, string, string] => [`+${x.id}`, t(x.name), more])];
  };
}
/** Dodaje sprzęt wybrany z grupy „Dodaj nowe”. */
const ready = (p: Project, lang: 'pl' | 'en', to: string) => { if (!to.startsWith('+')) return { p, to }; const r = addDevice(p, lang, to.slice(1)); return { p: r.project, to: r.id }; };

/** Jeden kabel widziany od strony urządzenia: wiersz z celem i długością. Po kliknięciu pola: jaki, dokąd i jak długi, a reszta pod „Szczegóły”. */
function CableRow({ c, d }: { c: Cable; d: Device }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), tool = useStore(s => s.tool), { edit, set } = useStore.getState(), ends = useEnds(), [bad, setBad] = useState<Text | null>(null), [said, setSaid] = useState<Text[]>([]), [want, setWant] = useState(''), tp = cableTemplate(c)?.id ?? '', to = otherEnd(c, d.id), on = sel?.t === 'cable' && sel.id === c.id, ref = useRef<HTMLLIElement>(null), [more, setMore] = useState(false), via = on && tool === 'via';
  // Wybrany kabel ma być widoczny. Przewijamy dopiero po rozwinięciu i zwinięciu kart, bo wcześniej położenie jeszcze się zmienia.
  useEffect(() => {
    if (!on) return; let off = false;
    const go = async () => { const el = ref.current, box = el?.closest('.scrolls, .ph-panel'); if (!el || !box) return; await Promise.allSettled([...box.querySelectorAll('.reveal')].flatMap(x => x.getAnimations()).map(a => a.finished)); if (!off) el.scrollIntoView({ block: el.offsetHeight + 24 > box.clientHeight ? 'start' : 'nearest', behavior: calm() ? 'auto' : 'smooth' }); };
    const h = setTimeout(() => void go(), 260); return () => { off = true; clearTimeout(h); };
  }, [on, more]);
  const { metres } = useT(), pick = () => set({ sel: on ? { t: 'device', id: d.id } : { t: 'cable', id: c.id }, tool: 'select' });
  const cb = (q: Partial<Cable>, tag: string) => edit(p => ({ ...p, cables: upd(p.cables, c.id, q) }), tag && c.id + tag), other = pr.devices.find(o => o.id === to);
  const change = (q: { to?: string; cable?: string }) => { const a = ready(pr, lang, q.to ?? to), r = rewire(a.p, lang, c.id, d.id, { to: a.to, cable: q.cable }); if (!r.ok) { setBad(r.text); setSaid([]); return; } edit(() => r.project); setBad(null); setWant(''); setSaid(r.notes); };
  // z prądu na sygnał i odwrotnie: dotychczasowy cel może nie pasować, wtedy pytamy o nowy
  const type = (v: string) => { setBad(null); setSaid([]); if (v === tp) setWant(''); else if (targets(pr, d, kindOf(v) === 'power').some(o => o.id === to)) change({ cable: v }); else setWant(v); };
  const portOf = (o: Device) => (c.from.device === o.id ? 'from' : 'to'), pin = (o: Device) => <Pick label={t(`Port: ${o.name}`, `Port: ${o.name}`)} value={c[portOf(o)].port} set={v => cb({ [portOf(o)]: { device: o.id, port: v } }, 'p')} options={o.ports.map((x): [string, string] => [x.id, x.name])} />;
  return <li ref={ref} className={`cab-row${on ? ' on' : ''}`} aria-current={on || undefined}>
    <button className="line" aria-expanded={on} onClick={pick}><Dash c={c.color} /><span className="nm">{CABLES.find(x => x.id === tp)?.name[lang] ?? c.name} → {other?.name}</span><span className="in">{c.owned === null ? 'auto' : metres(c.owned)}</span></button>
    <Reveal open={on}>{() => <div className="cab-b">
    <Pick label={t('Jaki kabel', 'Which cable')} value={want || tp} set={v => { if (v) type(v); }} options={[...(tp ? [] : [['', t('Własne wymiary', 'Own dimensions')] as [string, string]]), ...CABLES.map((x): [string, string] => [x.id, x.name[lang]])]} />
    <div className="cab-to"><Pick label={t('Dokąd', 'Where to')} value={want ? '' : to} set={v => { if (v) change({ to: v, cable: want || undefined }); }} options={want ? [['', t('Wybierz', 'Choose')], ...ends(d, kindOf(want))] : ends(d, c.kind, to)} /><LengthPick value={c.owned} set={(v, typed) => cb({ owned: v }, typed ? 'ol' : '')} /></div>
    {bad && <p className="wrong" role="alert">{t(bad)}</p>}<Notes list={said} />
    <More title={t('Szczegóły', 'Details')} on={more} toggle={setMore}>
      <Txt label={t('Nazwa', 'Name')} value={c.name} set={v => cb({ name: v }, 'n')} />
      <Row>{pin(d)}{other && pin(other)}</Row>
      {[c.from, c.to].every(e => pr.devices.find(o => o.id === e.device)?.zone !== 'under') && <Seg label={t('Którędy', 'Which way')} value={c.way} set={v => cb({ way: v }, 'way')} options={[['auto', t('Pod blatem', 'Under the desk')], ['free', t('Poza kanałami', 'Outside the channels')]]} />}
      {c.way !== 'free' && <CableChannel c={c} />}
      <div><span className="lab">{t('Punkty przejścia', 'Waypoints') + (c.via.length ? ` (${c.via.length})` : '')}</span><div className="kinds"><button aria-pressed={via} onClick={() => set(via ? { tool: 'select', view: 'top' } : { tool: 'via', view: 'bottom' })}>{via ? t('Zakończ wskazywanie', 'Finish picking') : t('Wskaż na rysunku', 'Pick on the drawing')}</button>{c.via.length > 0 && <button onClick={() => cb({ via: [] }, 'v0')}>{t('Usuń punkty', 'Clear points')}</button>}</div></div>
      {pr.locks.some(l => l.cables.includes(c.id)) && <div className="kinds"><button onClick={() => useStore.getState().clearLocks(c.id)}>{t('Odblokuj trasę', 'Unlock route')}</button></div>}
    </More>
    <button className="quiet del" onClick={() => { edit(p => ({ ...p, cables: p.cables.filter(x => x.id !== c.id), locks: p.locks.filter(l => !l.cables.includes(c.id)) })); set({ sel: { t: 'device', id: d.id } }); }}>{t('Usuń kabel', 'Delete cable')}</button></div>}</Reveal></li>;
}

/** Nowy kabel: rodzaj i cel. Po wybraniu celu od razu trafia na listę. */
function NewCable({ d, close }: { d: Device; close: () => void }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), ends = useEnds(), [cable, setCable] = useState(''), [bad, setBad] = useState<Text | null>(null);
  const add = (v: string) => { if (!v) return; const a = ready(pr, lang, v), b = a.p.devices.find(o => o.id === a.to)!, r = connect(a.p, lang, { from: d.id, to: a.to, cable: cable || guessCable(d, b), owned: null }); if (!r.ok) { setBad(r.text); return; } edit(() => r.project); close(); set({ sel: { t: 'cable', id: r.id } }); if (r.notes.length) set({ msg: { pl: r.notes.map(n => n.pl).join(' '), en: r.notes.map(n => n.en).join(' ') } }); };
  return <div className="cab-new"><Pick label={t('Jaki kabel', 'Which cable')} value={cable} set={v => { setCable(v); setBad(null); }} options={[['', t('Wybierz', 'Choose')], ...CABLES.map((x): [string, string] => [x.id, x.name[lang]])]} />
    {cable && <Pick label={t('Dokąd', 'Where to')} value="" set={add} options={[['', t('Wybierz', 'Choose')], ...ends(d, kindOf(cable))]} />}
    {bad && <p className="wrong" role="alert">{t(bad)}</p>}<div className="form-end"><button className="quiet" onClick={close}>{t('Anuluj', 'Cancel')}</button><button className="link" onClick={() => { close(); set({ tool: 'link', sel: null, view: 'top' }); }}>{t('Wskaż porty na rysunku', 'Pick ports on the drawing')}</button></div></div>;
}

const WIRELESS = ['keyboard', 'mouse', 'headphones'];
function DeviceCables({ d, next }: { d: Device; next: Device | null }) {
  const { t, lang } = useT(), pr = useStore(s => s.project), { edit, set } = useStore.getState(), [adding, setAdding] = useState(false), list = cablesOf(pr, d), plan = useMemo(() => autowire(pr, lang, d.id), [pr, lang, d.id]), names = plan.project.cables.filter(c => plan.added.includes(c.id));
  return <>
    {list.length > 0 && <ul className="cabs">{list.map(c => <CableRow key={c.id} c={c} d={d} />)}</ul>}
    {!list.length && <p className="note">{WIRELESS.includes(d.template) ? t('Bezprzewodowe? Nic tu nie dodawaj.', 'Wireless? Leave this empty.') : t('Nie ma tu jeszcze kabli.', 'No cables here yet.')}</p>}
    {d.strip && <p className="note">{t('To przewód samej listwy. Kable, które są w nią wpięte, znajdziesz przy urządzeniach.', 'This is the lead of the strip itself. Cables plugged into it are listed with their devices.')}</p>}
    {!names.length && plan.notes.map((n, i) => <p className="note" key={i}>{t(n)}</p>)}
    {names.length > 0 && <div className="wire"><button className="second" onClick={() => edit(() => plan.project)}>{t('Dodaj typowe kable', 'Add the usual cables')}</button><ul>{names.map(c => <li key={c.id}>{c.name}</li>)}</ul></div>}
    {adding ? <NewCable d={d} close={() => setAdding(false)} /> : <div className="cab-end"><button className="quiet strong" onClick={() => setAdding(true)}>+ {t('Dodaj kabel', 'Add a cable')}</button>{next && <button className="second" onClick={() => set({ sel: { t: 'device', id: next.id }, tool: 'select' })}>{t('Następne', 'Next one')}<Icon n="next" size={16} /></button>}</div>}
  </>;
}

export function CablesStep() {
  const { t, lang, len } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), tool = useStore(s => s.tool), { edit, set } = useStore.getState(), gear = wiredGear(pr);
  const cable = sel?.t === 'cable' ? pr.cables.find(c => c.id === sel.id) : undefined, [last, setLast] = useState<string | null>(null), zone = sel?.t === 'avoid', [opts, setOpts] = useState(false), [zones, setZones] = useState(false);
  // obszar wskazany na rysunku otwiera swoją listę
  useEffect(() => { if (zone) { setOpts(true); setZones(true); } }, [zone]);
  // kabel wskazany na rysunku otwiera kartę urządzenia, przy którym jest na liście
  const open = sel?.t === 'device' ? sel.id : cable ? (gear.find(d => d.id === last && cablesOf(pr, d).includes(cable)) ?? gear.find(d => cablesOf(pr, d).includes(cable)))?.id ?? null : null;
  useEffect(() => { if (open) setLast(open); }, [open]);
  useEffect(() => { if (!useStore.getState().sel && gear.length) set({ sel: { t: 'device', id: gear[0].id } }); }, []);
  const count = (n: number) => (!n ? t('bez kabli', 'no cables') : lang === 'pl' ? plural(n, 'kabel', 'kable', 'kabli') : `${n} ${n === 1 ? 'cable' : 'cables'}`);
  return <>
    <Head title={t('Co z czym łączysz?', 'What connects to what?')}>{ownGear(pr).length ? t('Typowe kable już tu są. Kliknij kabel, żeby zmienić cel albo wpisać długość. Przy „auto” aplikacja policzy, jaki kupić.', 'The usual cables are already here. Click a cable to change where it goes or enter its length. With “auto” the app works out what to buy.') : t('Najpierw dodaj urządzenia w kroku Sprzęt.', 'Add devices in the Devices step first.')}</Head>
    <ul className="list" aria-label={t('Urządzenia i ich kable', 'Devices and their cables')}>{gear.map((d, i) => { const on = open === d.id; return <Item key={d.id} name={d.name} info={count(cablesOf(pr, d).length)} on={on} pick={() => set({ sel: on ? null : { t: 'device', id: d.id }, tool: 'select' })}>{() => <DeviceCables d={d} next={gear[i + 1] ?? null} />}</Item>; })}</ul>
    {tool === 'link' && <p className="note">{t('Wskaż na rysunku dwie kropki portów.', 'Pick two port dots on the drawing.')} <button className="link" onClick={() => set({ tool: 'select' })}>{t('Zakończ', 'Finish')}</button></p>}
    {pr.cables.length > 0 && <div className="mores"><More title={t('Więcej ustawień', 'More settings')} on={opts} toggle={setOpts}><div><More title={t('Wspólne prowadnice i plecionki', 'Shared channels and braids')}><ChannelChoice /><BundleBox /></More>
      <More title={t('Zasady układania', 'Routing rules')}><Rules /></More>
      <More title={t('Obszary do omijania', 'Areas to avoid') + (pr.avoid.length ? ` (${pr.avoid.length})` : '')} on={zones} toggle={setZones}><p className="note">{t('Zaznacz na rysunku miejsca, w których nie chcesz kabli.', 'Mark places on the drawing where you want no cables.')}</p><ul className="list">
        {pr.avoid.map(z => <Item key={z.id} name={z.name} info={`${len(z.w)} × ${len(z.d)}`} on={sel?.t === 'avoid' && sel.id === z.id} pick={() => set({ sel: sel?.t === 'avoid' && sel.id === z.id ? null : { t: 'avoid', id: z.id }, view: 'bottom' })} del={() => edit(p => ({ ...p, avoid: p.avoid.filter(x => x.id !== z.id) }))}>
          <Txt label={t('Nazwa', 'Name')} value={z.name} set={v => edit(p => ({ ...p, avoid: upd(p.avoid, z.id, { name: v }) }), z.id)} /><p className="note">{t('Nie zaznaczaj nic, żeby omijały go wszystkie kable.', 'Leave all unticked to apply to every cable.')}</p>
          {pr.cables.map(c => <Check key={c.id} label={c.name} value={z.cables.includes(c.id)} set={v => edit(p => ({ ...p, avoid: upd(p.avoid, z.id, { cables: v ? [...z.cables, c.id] : z.cables.filter(x => x !== c.id) }) }))} />)}
        </Item>)}</ul>
        <button className="quiet strong" aria-pressed={tool === 'avoid'} onClick={() => set({ tool: tool === 'avoid' ? 'select' : 'avoid', view: 'bottom' })}>{tool === 'avoid' ? t('Anuluj zaznaczanie', 'Cancel drawing') : t('+ Zaznacz obszar', '+ Draw an area')}</button></More></div></More></div>}
  </>;
}

function Rules() {
  const { t, len } = useT(), pr = useStore(s => s.project), edit = useStore(s => s.edit), R = pr.rules, pack = getSystem(pr.system), r = (q: Partial<Project['rules']>, tag = '') => edit(p => ({ ...p, rules: { ...p.rules, ...q } }), tag);
  const cabs = pr.cables.map((c): [string, string] => [c.id, c.name]);
  return <>
    {(R.mode === 'auto' || R.mode === 'together') && <Check label={t('Jak najwięcej wspólnych prowadnic', 'As many shared channels as possible')} hint={t('Nawet gdy kabel pójdzie przez to dłuższą drogą.', 'Even if a cable takes a longer way.')} value={R.mode === 'together'} set={v => r({ mode: v ? 'together' : 'auto' })} />}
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