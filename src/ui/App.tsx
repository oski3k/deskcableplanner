import { memo, useEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../config/brand';
import { grab, paste, type Clip } from '../data/copy';
import { freshProject, ownGear, routable } from '../data/guide';
import type { Project, Solution } from '../engine/types';
import { seenFrom } from '../engine/heights';
import { encodeProject, LIMIT, readProject } from '../state/io';
import { useFeedback } from '../state/feedback';
import { unreadable, type Kept } from '../state/shelf';
import { earlier, KEPT, leftOut, openSample, reopen, settle, signature, openCreator, useSolution, useStale, useStore, type StepId, type Warn } from '../state/store';
import { getSystem } from '../systems';
import { CablesStep as CablesPanel } from './Cables';
import { Pills, useName } from './fields';
import { LangPills, LangSwitch } from './LangSwitch';
import { useUnits } from './units';
import { Credit } from './Credit';
import { TourGate } from './Tour';
import { useTour } from '../state/tour';
import example from '../assets/example.webp';
import { Feedback } from './Feedback';
import { Icon, Mark } from './icons';
import PlanBody from './Plan';
import PrintSheet from './PrintSheet';
import { partsCsv } from './shopping';
import * as R from './Result';
import * as S from './Steps';
import { tr, nm, inLang } from '../i18n/lang';
import { both } from '../i18n/both';
// Every part listens only to what it needs, so a change in the state does not redraw the whole window.
/** A part that also redraws after a change of the language. */
const live = <P extends object>(C: ComponentType<P>) => memo((p: P) => { useStore(s => s.lang); return <C {...p} />; }) as unknown as ComponentType<P>;
const Plan = live(PlanBody), AssemblyPanel = live(R.AssemblyPanel), LayoutPanel = live(R.LayoutPanel), PartsPage = live(R.PartsPage), CablesStep = live(CablesPanel), DevicesStep = live(S.DevicesStep), DeskStep = live(S.DeskStep);
const save = (name: string, body: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'project';
export const saveProject = (p: Project) => save(`${slug(nm(p.name))}.${BRAND.fileExt}`, JSON.stringify(p, null, 1), 'application/json');
const useNarrow = () => { const m = useRef(matchMedia('(max-width: 759px)')), [n, set] = useState(m.current.matches); useEffect(() => { const q = m.current, f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return n; };
function About({ close }: { close: () => void }) {
  const pr = useStore(s => s.project), pack = getSystem(pr.system), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  return <dialog ref={ref} tabIndex={-1} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}><div className="dlg"><h2>{tr('About', 'O programie')}</h2>
    <p><b>{BRAND.name}{tr(' is an unofficial tool.', ' to narzędzie nieoficjalne.')}</b>{tr(' It is not made or endorsed by MultiBuild or the Underware authors, and it contains none of their files. Drawings and 3D models are our own simplified shapes built from dimensions.', ' Nie stworzyli go ani nie wspierają MultiBuild i autorzy Underware, nie ma tu też żadnych ich plików. Rysunki i modele 3D to nasze własne, uproszczone kształty zbudowane z wymiarów.')}</p>
    <h3>{tr('Dimension sources and part licences', 'Źródła wymiarów i licencje części')}</h3><ul>{Object.values(pack.sources).filter(s => s.url).map(s => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{inLang(s.title)}</a>. {inLang(s.author)}. {inLang(s.licence)}.</li>)}</ul>
    <h3>{tr('Before you trust the result', 'Zanim zaufasz wynikowi')}</h3><ul>{pack.plannerNotes.map((n, i) => <li key={i}>{inLang(n)}</li>)}<li>{tr('Print the parts under “Print these first” in the part list before the rest, and check the fit.', 'Zacznij od części z listy „Wydrukuj najpierw” i sprawdź, czy do siebie pasują.')}</li></ul>
    <p className="note">{tr('Made by oski3k. The code is open on ', 'Autor: oski3k. Kod jest otwarty na ')}<a href={BRAND.github} target="_blank" rel="noreferrer">{tr('GitHub', 'GitHubie')}</a>{tr(', you can say hi on ', ', przywitać się możesz na ')}<a href={BRAND.instagram} target="_blank" rel="noreferrer">{tr('Instagram', 'Instagramie')}</a>{tr(', and see more work in the ', ', a więcej prac znajdziesz w ')}<a href={BRAND.portfolio} target="_blank" rel="noreferrer">portfolio</a>.</p>
    <p className="note">{tr('Your project stays in this browser. A share link holds the whole project in its address and does not send it to a server.', 'Projekt zostaje w tej przeglądarce. Link do udostępnienia zawiera cały projekt w adresie i nie wysyła go na serwer.')}</p>
    <p className="note">{tr('Google Analytics counts visits, clicks and how far people get. Names you type and your project are not sent.', 'Google Analytics zlicza wizyty, kliknięcia i to, do którego kroku dochodzą użytkownicy. Wpisane nazwy i projekt nie są wysyłane.')}</p>
    <p className="note">{tr('“Share an idea” sends what you write to the author by email through Web3Forms. Your desk goes with it only if you attach it.', '„Podziel się pomysłem” wysyła to, co napiszesz, e-mailem do autora przez Web3Forms. Biurko trafia do wiadomości tylko wtedy, gdy je dołączysz.')}</p><button className="primary" onClick={() => ref.current?.close()}>{tr('Close', 'Zamknij')}</button></div></dialog>;
}
const saveBroken = () => save(`damaged.${BRAND.fileExt}`, unreadable() ?? '', 'application/json');
function Menu({ print, about, lang }: { print: () => void; about: () => void; /** the header has no room for the language */ lang: boolean }) {
  const { unit, metres, msg } = useUnits(), pr = useStore(s => s.project), sol = useSolution(), stale = useStale(), { set, load } = useStore.getState(), ref = useRef<HTMLDetailsElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; }; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current?.open) { e.stopImmediatePropagation(); ref.current.open = false; ref.current.querySelector('summary')?.focus(); } }; addEventListener('pointerdown', f); addEventListener('keydown', esc, true); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', esc, true); }; }, []);
  const act = (f: () => void) => () => { if (ref.current) ref.current.open = false; f(); }, ready = sol && !stale;
  const share = async () => { let url: string; try { url = `${location.origin}${location.pathname}#p=${await encodeProject({ ...pr, progress: {}, built: undefined })}`; } catch { return set({ warn: 'nolink', msg: null }); } try { await navigator.clipboard.writeText(url); set({ msg: both('Copied a link holding the whole project.', 'Skopiowano link z całym projektem.') }); } catch { prompt(tr('Copy the link', 'Skopiuj link'), url); } };
  const csv = (s: Solution) => save(`${slug(nm(pr.name))}-${tr('parts', 'czesci')}.csv`, partsCsv(pr, s, metres, msg), 'text/csv');
  const shown = (p: Project, kept: boolean, lost: string[] = [], step: StepId = routable(p) ? 'layout' : 'devices') => { goTo(step); const msg = [leftOut(lost), kept ? KEPT : ''].filter(Boolean).join(' '); if (msg) set({ msg }); };
  const open = async (f?: File) => { if (!f) return; if (f.size > LIMIT) return set({ msg: both('This file is too large to be a project from this app.', 'Ten plik jest za duży na projekt z tej aplikacji.') }); try { const lost: string[] = [], p = readProject(JSON.parse(await f.text()), lost); shown(p, load(p), lost); } catch { set({ msg: both('This file is not a project from this app. Pick a file saved with “Save project”.', 'To nie jest projekt z tej aplikacji. Wybierz plik zapisany przez „Zapisz projekt”.') }); } };
  const [old, setOld] = useState<Kept[]>([]), back = (k: Kept) => { try { const lost = reopen(k); shown(useStore.getState().project, false, lost); } catch { set({ msg: both('This desk could not be read.', 'Nie udało się odczytać tego biurka.') }); } };
  return <details className="menu" ref={ref} onToggle={() => { if (ref.current?.open) setOld(earlier()); }}><summary>{tr('Project', 'Projekt')}</summary><div className="pop">
    <button onClick={act(() => { const p = freshProject(); shown(p, load(p), [], 'devices'); })}>{tr('New desk', 'Nowe biurko')}</button><button onClick={act(() => { const kept = openSample(); shown(useStore.getState().project, kept, [], 'devices'); })}>{tr('Open the example', 'Otwórz przykład')}</button><button onClick={act(() => { const kept = openCreator(); shown(useStore.getState().project, kept, [], 'layout'); })}>{tr("Open the creator's desk", 'Otwórz biurko autora')}</button>
    {old.length > 0 && <><hr /><p className="lab">{tr('Previous desks', 'Poprzednie biurka')}</p>{old.map(k => <button key={k.id} className="kept" onClick={act(() => back(k))}><span>{nm(k.name) || tr('Unnamed desk', 'Biurko bez nazwy')}</span><small>{new Date(k.at).toLocaleString(tr('en-GB', 'pl-PL'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></button>)}</>}
    {unreadable() && <button onClick={act(saveBroken)}>{tr('Download damaged project', 'Pobierz uszkodzony projekt')}</button>}<hr />
    <button onClick={act(() => saveProject(pr))}>{tr('Save project', 'Zapisz projekt')}</button><button onClick={act(() => file.current?.click())}>{tr('Load project', 'Wczytaj projekt')}</button><button onClick={act(() => void share())}>{tr('Copy link', 'Kopiuj link')}</button><hr />
    <button disabled={!ready} onClick={act(() => csv(sol!))}>{tr('Download part list (CSV)', 'Pobierz listę części (CSV)')}</button><button disabled={!ready} onClick={act(print)}>{tr('Print list and instructions', 'Drukuj listę i instrukcję')}</button><hr />
    <div className="opts"><Pills label={tr('Units', 'Jednostki')} value={unit} set={v => set({ unit: v })} options={[['mm', 'mm'], ['in', tr('inches', 'cale')]]} />{lang && <LangPills />}</div>
    <button onClick={act(() => { if (!routable(pr)) openSample(); useTour.getState().want(); })}>{tr('Show the tour', 'Pokaż samouczek')}</button><button onClick={act(() => useFeedback.getState().open())}>{tr('Share an idea', 'Podziel się pomysłem')}</button><button onClick={act(about)}>{tr('About and licences', 'O programie i licencje')}</button></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { void open(e.target.files?.[0]); e.target.value = ''; }} /></details>;
}
/** Three phases with steps inside them. The header shows only the phases, and the steps of the current phase are above the content. */
const PHASES: { name: string; steps: [StepId, string][] }[] = [
  { name: both('Your desk', 'Twoje biurko'), steps: [['devices', both('Devices', 'Urządzenia')], ['cables', both('Cables', 'Kable')], ['desk', both('Underside', 'Spód blatu')]] },
  { name: both('Layout', 'Układ'), steps: [['layout', both('Layout', 'Układ')]] },
  { name: both('Print and build', 'Druk i montaż'), steps: [['parts', both('Parts', 'Części')], ['assembly', both('Assembly', 'Montaż')]] },
];
const ORDER: StepId[] = PHASES.flatMap(f => f.steps.map(s => s[0]));
/** The last open step of each phase, so that returning to a phase leads to where the person left off. */
const visited: Partial<Record<number, StepId>> = {};
function PhaseNav({ className }: { className?: string }) {
  const step = useStore(s => s.step), empty = useStore(s => !routable(s.project)), all = PHASES, at = all.findIndex(f => f.steps.some(s => s[0] === step)), why = tr('Add devices and cables first.', 'Najpierw dodaj urządzenia i kable.');
  useEffect(() => { visited[at] = step; }, [at, step]);
  return <nav className={className} aria-label={tr('Stages', 'Etapy')}>{all.map((f, i) => <button key={f.name} aria-current={i === at ? 'step' : undefined} disabled={i > 0 && i !== at && empty} title={i > 0 && i !== at && empty ? why : undefined} onClick={() => { if (i !== at) goTo(visited[i] ?? f.steps[0][0]); }}><i aria-hidden="true">{i + 1}</i><span data-t={inLang(f.name)}>{inLang(f.name)}</span></button>)}</nav>;
}
/** The steps of the current phase. A phase with one step needs no division. */
function SubSteps() {
  const step = useStore(s => s.step), l = PHASES.find(f => f.steps.some(s => s[0] === step))!.steps, at = l.findIndex(s => s[0] === step); if (l.length < 2) return null;
  return <nav className="sub" aria-label={tr('Steps of this stage', 'Kroki tego etapu')}>{l.map(([k, n], i) => <button key={k} className={i <= at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined} onClick={() => { if (i !== at) goTo(k); }}>{inLang(n)}</button>)}</nav>;
}
/** First visit: what this is, what will happen and two ways out. */
function Intro() {
  const rows = [[inLang(PHASES[0].name), tr('Click the devices you have. The usual cables are added for you.', 'Kliknij urządzenia, które masz. Typowe kable dodadzą się same.')], [inLang(PHASES[1].name), tr('The app finds the routes and tells you which cable lengths to buy.', 'Aplikacja znajdzie trasy i podpowie, jakiej długości kable kupić.')], [inLang(PHASES[2].name), tr('You get a list of parts to print and step-by-step instructions.', 'Dostaniesz listę części do druku i instrukcję krok po kroku.')]];
  return <><S.Head title={tr('Plan the cables under your desk', 'Zaplanuj kable pod biurkiem')}>{tr('Under the desktop, in 3D-printed channels, on a Multiboard grid. You need a 3D printer, and you make the grid plates in MultiBuild’s own online generator.', 'Pod blatem, w kanałach z drukarki 3D, na siatce Multiboard. Potrzebujesz drukarki 3D, a płytki siatki przygotujesz w internetowym generatorze MultiBuild.')}</S.Head>
    <ol className="intro">{rows.map(([a, b], i) => <li key={a}><i aria-hidden="true">{i + 1}</i><div><b>{a}</b><p>{b}</p></div></li>)}</ol></>;
}
const IntroFoot = () => { return <div className="foot tall"><div><button className="primary" onClick={() => { useStore.getState().set({ intro: false }); goTo('devices'); }}>{tr('Plan your desk', 'Zaplanuj swoje biurko')}</button></div><div><button className="second" onClick={() => { openSample(); goTo('layout'); }}>{tr('See an example', 'Zobacz przykład')}</button></div></div>; };
/** The welcome screen shows what comes out at the end, not an empty desktop. A picture, so it is there before the 3D model could load; how to make a new one is in docs/status.md. */
const Hero = () => <button className="hero" onClick={() => { openSample(); goTo('layout'); }}><img src={example} width={2300} height={1360} alt={tr('The example desk from below: cables in white channels on a dark grid, next to a power strip', 'Przykładowe biurko od spodu: kable w białych kanałach na ciemnej siatce, obok listwa zasilająca')} /><span>{tr('Open this example', 'Otwórz ten przykład')}<Icon n="next" size={16} /></span></button>;
const LATE: StepId[] = ['layout', 'parts', 'assembly'];
/** Moving between steps together with the view in which a step is seen best. Entering the layout, parts or assembly computes whatever is out of date by itself, and without the user's own devices leads to the Devices step. */
const goTo = (to: StepId) => { const k = LATE.includes(to) && !routable(useStore.getState().project) ? 'devices' : to; if (!LATE.includes(k)) useStore.getState().cancel(); const s = useStore.getState(); s.set({ step: k, msg: null, tool: 'select', mesh: false, stepId: null, sel: k === 'parts' ? s.sel : null, view: k === 'devices' || k === 'cables' ? 'top' : 'bottom' }); if (LATE.includes(k) && !s.running && (!s.result || isStale())) s.solve(); };
const isStale = () => { const s = useStore.getState(); return s.solvedFor === null || signature(s.project) !== s.solvedFor; };
/** The only primary button: where to go next. null when the step has its own (assembly) or a computation is running. */
function useNext(): { label: string; go: () => void; why: string | null } | null {
  const pr = useStore(s => s.project), step = useStore(s => s.step), running = useStore(s => s.running), result = useStore(s => s.result), stale = useStale(), sol = useSolution(), old = stale || !result, none = !ownGear(pr).length ? tr('Add at least one device first.', 'Najpierw dodaj choć jedno urządzenie.') : pr.cables.length ? null : tr('Add at least one cable first.', 'Najpierw dodaj choć jeden kabel.');
  if (step === 'devices') return { label: tr('Next: cables', 'Dalej: kable'), go: () => goTo('cables'), why: ownGear(pr).length ? null : tr('Add at least one device first.', 'Najpierw dodaj choć jedno urządzenie.') };
  if (step === 'cables') return { label: tr('Next: underside', 'Dalej: spód blatu'), go: () => goTo('desk'), why: none };
  if (step === 'desk') return { label: old ? tr('Route cables', 'Wyznacz trasy') : tr('Next: layout', 'Dalej: układ'), go: () => goTo('layout'), why: none };
  if (running) return null;
  if (old) return { label: tr('Route cables', 'Wyznacz trasy'), go: () => useStore.getState().solve(), why: none };
  if (!sol) return null;
  return step === 'layout' ? { label: tr('Next: parts', 'Dalej: części'), go: () => goTo('parts'), why: null } : step === 'parts' ? { label: tr('Next: assembly', 'Dalej: montaż'), go: () => goTo('assembly'), why: null } : null;
}
function Foot() {
  const step = useStore(s => s.step), next = useNext(), sol = useSolution(), back = ORDER[ORDER.indexOf(step) - 1]; if (!next && step === 'assembly' && sol) return null;
  return <div className="foot">{next?.why && <p className="note">{next.why}</p>}<div>{back && <button className="second" onClick={() => goTo(back)}>{tr('Back', 'Wstecz')}</button>}{next && <button className="primary" disabled={!!next.why} onClick={next.go}>{next.label}</button>}</div></div>;
}
function ProjectName() {
  const name = useStore(s => s.project.name), edit = useStore(s => s.edit), field = useName(name, v => edit(p => ({ ...p, name: v }), 'pname'));
  return <input aria-label={tr('Project name', 'Nazwa projektu')} {...field} size={Math.max(8, field.value.length)} maxLength={80} />;
}
function History() {
  const past = useStore(s => s.past.length > 0), future = useStore(s => s.future.length > 0), { undo, redo } = useStore.getState();
  return <>{past && <button className="icon" aria-label={tr('Undo', 'Cofnij')} title={tr('Undo', 'Cofnij')} onClick={undo}><Icon n="undo" /></button>}{future && <button className="icon" aria-label={tr('Redo', 'Ponów')} title={tr('Redo', 'Ponów')} onClick={redo}><Icon n="redo" /></button>}</>;
}
function Phone({ menu }: { menu: React.ReactNode }) {
  const s = useStore(), step = s.step, form = step === 'devices' || step === 'cables' || step === 'desk';
  if (s.intro) return <div className="phone"><header className="top"><Mark /><strong>{BRAND.name}</strong>{menu}<LangSwitch /></header><main className="ph-form"><div className="ph-body"><Hero /><div className="ph-panel"><Intro /><Credit /></div></div><IntroFoot /></main></div>;
  return <div className="phone">
    <header className="top"><Mark /><ProjectName /><History />{menu}</header>
    <SubSteps />
    <main className={form ? 'ph-form' : `ph-${step}`}>
      {step === 'assembly' && <AssemblyPanel part="top" />}
      <div className="ph-body" hidden={step === 'parts'}><Plan turn={!form} bar={!form && step !== 'assembly'} />
        {form ? <div className="ph-panel" key={step}>{step === 'devices' ? <DevicesStep /> : step === 'cables' ? <CablesStep /> : <DeskStep />}</div> : step === 'assembly' ? <AssemblyPanel part="text" /> : <LayoutPanel narrow />}</div>
      {step === 'parts' && <PartsPage />}
      {step === 'assembly' && <AssemblyPanel part="nav" />}
      <Foot />
    </main>
    <PhaseNav className="tabbar" />
  </div>;
}
/** A message waiting for a decision. Ordinary ones disappear by themselves after a while. */
function Warning({ warn }: { warn: Warn }) {
  const { set } = useStore.getState(), close = () => set({ warn: null });
  if (warn === 'clash') return <div className="toast ask" role="alert"><span>{tr('This desk was also changed in another tab. The version you do not pick stays in the Project menu.', 'To biurko zmieniono też w innej karcie. Wersja, której nie wybierzesz, zostanie w menu Projekt.')}</span><div><button className="act" onClick={() => settle(true)}>{tr('Keep this one', 'Zostaw tę')}</button><button className="act" onClick={() => settle(false)}>{tr('Use the other', 'Weź tamtą')}</button></div></div>;
  const [text, label, go] = warn === 'unsaved' ? [tr('This browser cannot save your desk. Save it as a file before you close the page.', 'Ta przeglądarka nie może zapisać Twojego biurka. Zapisz je do pliku, zanim zamkniesz stronę.'), tr('Save project', 'Zapisz projekt'), () => saveProject(useStore.getState().project)] as const
    : warn === 'noroom' ? [tr('There is no room in this browser to keep your previous desk. Go back to it and save it as a file.', 'W przeglądarce brakuje miejsca na Twoje poprzednie biurko. Wróć do niego i zapisz je do pliku.'), tr('Go back', 'Wróć'), () => useStore.getState().undo()] as const
    : warn === 'nolink' ? [tr('This browser could not make the link. Save the desk as a file and share that instead.', 'Ta przeglądarka nie zdołała utworzyć linku. Zapisz biurko do pliku i udostępnij plik.'), tr('Save project', 'Zapisz projekt'), () => saveProject(useStore.getState().project)] as const
    : warn === 'moved' ? [tr('The layout you were building could not be found again, so this one is different. Check the parts and steps before you go on.', 'Nie udało się odtworzyć układu, który budujesz, więc ten jest inny. Zanim ruszysz dalej, sprawdź części i kroki.'), 'OK', () => {}] as const
    : [tr('Your last desk is damaged and could not be opened. You can download what is left of it.', 'Twoje ostatnie biurko jest uszkodzone i nie dało się go otworzyć. Możesz pobrać to, co z niego zostało.'), tr('Download', 'Pobierz'), saveBroken] as const;
  return <div className="toast ask" role="alert"><span>{text}</span><div><button className="act" onClick={() => { go(); close(); }}>{label}</button></div><button className="icon" aria-label={tr('Close', 'Zamknij')} onClick={close}><Icon n="close" /></button></div>;
}
/** The clipboard of the app. After pasting it holds the new piece, so another Ctrl+V puts the next one beside it. */
let clip: Clip | null = null;
/** true: the shortcut was handled. The browser copies selected text. */
function clipboard(key: string): boolean {
  const s = useStore.getState(); if (s.intro) return false;
  if (key === 'c') { const c = String(getSelection() ?? '') ? null : grab(s.project, s.sel); if (c) clip = c; return !!c; }
  if (!clip || s.step === 'parts' || s.step === 'assembly') return false;
  const t = clip.t, r = paste(s.project, clip), sel = { t, id: r.id }; s.edit(() => r.project); const zone = clip.t === 'device' ? seenFrom(s.project, clip.o) : 'under'; clip = grab(useStore.getState().project, sel);
  s.set({ sel, tool: 'select', ...(s.view === '3d' || zone === 'floor' || zone === 'wall' ? {} : { view: zone === 'top' ? 'top' : 'bottom' }) }); return true;
}
export default function App() {
  const s = useStore(), sol = useSolution(), stale = useStale(), narrow = useNarrow(), [job, setJob] = useState<{ sol: Solution; k: number } | null>(null), [about, setAbout] = useState(false), { set, undo, redo, edit } = useStore.getState();
  useEffect(() => { document.title = tr(BRAND.title, BRAND.titlePl); document.querySelector('meta[name=description]')?.setAttribute('content', tr(BRAND.description, BRAND.descriptionPl)); }, [s.lang]);
  useEffect(() => { if (!s.msg) return; const h = setTimeout(() => set({ msg: null }), 7000); return () => clearTimeout(h); }, [s.msg]);
  useEffect(() => { const f = () => setJob(null); addEventListener('afterprint', f); return () => removeEventListener('afterprint', f); }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const inp = (e.target as HTMLElement).matches?.('input,select,textarea'), z = e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey);
      if (z && !(inp && ['text', 'search'].includes((e.target as HTMLInputElement).type) && /* a number field undoes the whole change, not single digits */ (e.target as HTMLInputElement).inputMode !== 'decimal')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      // a checkbox and a list have no text to copy, so the shortcut works from them too
      const text = inp && !(e.target as HTMLElement).matches('select,[type=checkbox],[type=range]'), k = e.key.toLowerCase(); if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (k === 'c' || k === 'v') && !text) { if (!document.querySelector('dialog[open]') && clipboard(k)) e.preventDefault(); return; }
      if (inp) return; const { sel, step } = useStore.getState();
      if (e.key === 'Escape') set({ sel: null, tool: 'select' });
      // in the Cables step a selected device is only an open card, so the key does not delete it
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !(step === 'cables' && sel.t === 'device') && (step === 'desk' || step === 'devices' || step === 'cables')) { e.preventDefault(); if (sel.t === 'device') edit(p => ({ ...p, devices: p.devices.filter(d => d.id !== sel.id), cables: p.cables.filter(c => c.from.device !== sel.id && c.to.device !== sel.id) })); if (sel.t === 'cable') edit(p => ({ ...p, cables: p.cables.filter(c => c.id !== sel.id) })); if (sel.t === 'obstacle') edit(p => ({ ...p, obstacles: p.obstacles.filter(c => c.id !== sel.id) })); if (sel.t === 'cutout') edit(p => ({ ...p, desk: { ...p.desk, cutouts: p.desk.cutouts.filter(c => c.id !== sel.id) } })); if (sel.t === 'avoid') edit(p => ({ ...p, avoid: p.avoid.filter(c => c.id !== sel.id) })); set({ sel: null }); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  // a button that disappeared with its step takes the focus away; give it to the title, so that Tab and a screen reader go on from the new content
  useEffect(() => { const a = document.activeElement; if (a && a !== document.body && a.getClientRects().length) return; const h = [...document.querySelectorAll<HTMLElement>('.app h1')].find(q => q.offsetParent); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }, [s.step, s.intro, s.running]);
  const old = stale || !s.result, next = useNext(), print = () => { if (sol && !stale && !job) { set({ msg: null }); setJob({ sol, k: 0 }); } }, menu = <Menu print={print} about={() => setAbout(true)} lang={narrow && !s.intro} />;
  // a print belongs to one layout: when that changes or disappears, the preparation ends
  const paper = job && job.sol === sol && !stale ? job : null; useEffect(() => { if (!job || paper) return; setJob(null); if (!useStore.getState().msg) set({ msg: both('Printing stopped because the layout changed.', 'Przerwano drukowanie, bo układ się zmienił.') }); }, [job, paper]);
  const full = s.view === '3d' && s.step === 'layout' && !!sol && !stale && !s.running, panel = s.step === 'desk' ? <DeskStep /> : s.step === 'devices' ? <DevicesStep /> : s.step === 'cables' ? <CablesStep /> : s.step === 'assembly' ? <AssemblyPanel /> : <LayoutPanel />;
  return <><div className={`app${narrow ? ' narrow' : ''}`}>
    {narrow ? <Phone menu={menu} /> : <>
      <header className="top"><div className="brand"><Mark /><strong>{BRAND.name}</strong>{!s.intro && <ProjectName />}</div>
        {s.intro ? <span /> : <PhaseNav />}
        <div className="acts"><History />{menu}{(s.step === 'assembly' || s.step === 'parts') && !s.running && !old && sol && <button className="quiet strong" onClick={print}>{tr('Print', 'Drukuj')}</button>}{next && (full || s.step === 'parts') && <button className="primary" disabled={!!next.why} onClick={next.go}>{next.label}</button>}<LangSwitch /></div></header>
      <div className={`work${full ? ' full' : ''}`} hidden={s.step === 'parts'}><aside inert={full}><div className="scrolls">{!s.intro && <SubSteps />}<div className="panel" key={s.intro ? 'intro' : s.step}>{s.intro ? <Intro /> : panel}</div><Credit /></div>{s.intro ? <IntroFoot /> : <Foot />}</aside><main>{s.intro ? <Hero /> : <Plan />}</main></div>
      {s.step === 'parts' && <main className="scroll"><SubSteps /><PartsPage /></main>}
    </>}
    {s.msg ? <div className="toast" role="status">{inLang(s.msg)}<button className="icon" aria-label={tr('Close', 'Zamknij')} onClick={() => set({ msg: null })}><Icon n="close" /></button></div>
      : paper ? <div className="toast" role="status">{tr('Preparing pictures for print', 'Przygotowuję rysunki do druku')}<span className="mono">{Math.round(paper.k * 100)}%</span><button className="act" onClick={() => setJob(null)}>{tr('Cancel', 'Anuluj')}</button></div> : s.warn && <Warning warn={s.warn} />}
    {about && <About close={() => setAbout(false)} />}<Feedback /><TourGate goTo={goTo} ready={!old && !s.running && !!sol} narrow={narrow} />
  </div>{paper && createPortal(<PrintSheet sol={paper.sol} step={k => setJob(j => j && { ...j, k })} fail={() => { setJob(null); set({ msg: both('The print could not be prepared. Please try again.', 'Nie udało się przygotować wydruku. Spróbuj ponownie.') }); }} />, document.body)}</>;
}
