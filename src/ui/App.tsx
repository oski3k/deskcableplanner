import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../config/brand';
import { freshProject, ownGear } from '../data/guide';
import type { Solution } from '../engine/types';
import { encodeProject, readProject } from '../state/io';
import { openSample, signature, useSolution, useStale, useStore, type StepId } from '../state/store';
import { getSystem } from '../systems';
import { CablesStep as CablesPanel } from './Cables';
import { Pills } from './fields';
import { useT } from './i18n';
import { Icon, Mark } from './icons';
import PlanBody from './Plan';
import PrintSheet from './PrintSheet';
import * as R from './Result';
import * as S from './Steps';

// Każda część sama słucha tego, czego potrzebuje, więc zmiana w stanie nie rysuje od nowa całego okna.
const Plan = memo(PlanBody), AssemblyPanel = memo(R.AssemblyPanel), LayoutPanel = memo(R.LayoutPanel), PartsPage = memo(R.PartsPage), CablesStep = memo(CablesPanel), DevicesStep = memo(S.DevicesStep), DeskStep = memo(S.DeskStep);

const save = (name: string, body: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'projekt';
const useNarrow = () => { const m = useRef(matchMedia('(max-width: 759px)')), [n, set] = useState(m.current.matches); useEffect(() => { const q = m.current, f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return n; };

function About({ close }: { close: () => void }) {
  const { t } = useT(), pr = useStore(s => s.project), pack = getSystem(pr.system), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  return <dialog ref={ref} tabIndex={-1} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}><div className="dlg"><h2>{t('O aplikacji', 'About')}</h2>
    <p><b>{t(`${BRAND.name} jest narzędziem nieoficjalnym.`, `${BRAND.name} is an unofficial tool.`)}</b> {t('Nie stoją za nim MultiBuild ani autorzy Underware i nie ma tu ich plików. Rysunki i modele 3D są nasze, uproszczone, zbudowane z wymiarów.', 'It is not made or endorsed by MultiBuild or the Underware authors, and it contains none of their files. Drawings and 3D models are our own simplified shapes built from dimensions.')}</p>
    <h3>{t('Źródła wymiarów i licencje części', 'Dimension sources and part licences')}</h3><ul>{Object.values(pack.sources).filter(s => s.url).map(s => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>. {s.author}. {s.licence}.</li>)}</ul>
    <h3>{t('Zanim zaufasz wynikowi', 'Before you trust the result')}</h3><ul>{pack.plannerNotes.map((n, i) => <li key={i}>{t(n)}</li>)}<li>{t('Najpierw wydrukuj zestaw próbny i sprawdź pasowanie.', 'Print the test set first and check the fit.')}</li></ul>
    <p className="note">{t('Projekt zostaje w tej przeglądarce. Link do udostępnienia zawiera cały projekt w swoim adresie i nie wysyła go na serwer.', 'Your project stays in this browser. A share link holds the whole project in its address and does not send it to a server.')}</p><button className="primary" onClick={() => ref.current?.close()}>{t('Zamknij', 'Close')}</button></div></dialog>;
}

function Menu({ print, about }: { print: () => void; about: () => void }) {
  const { t, lang, unit } = useT(), pr = useStore(s => s.project), sol = useSolution(), stale = useStale(), { set, load } = useStore.getState(), ref = useRef<HTMLDetailsElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; }; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current?.open) { e.stopImmediatePropagation(); ref.current.open = false; ref.current.querySelector('summary')?.focus(); } }; addEventListener('pointerdown', f); addEventListener('keydown', esc, true); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', esc, true); }; }, []);
  const act = (f: () => void) => () => { if (ref.current) ref.current.open = false; f(); }, ready = sol && !stale;
  const share = async () => { const url = `${location.origin}${location.pathname}#p=${await encodeProject({ ...pr, progress: {} })}`; try { await navigator.clipboard.writeText(url); set({ msg: { pl: 'Skopiowano link z całym projektem.', en: 'Copied a link holding the whole project.' } }); } catch { prompt(t('Skopiuj link', 'Copy the link'), url); } };
  const csv = (s: Solution) => { const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`; save(`${slug(pr.name)}-${t('czesci', 'parts')}.csv`, '\ufeff' + [[t('Część', 'Part'), t('Rozmiar', 'Size'), t('Ilość', 'Quantity'), t('Masa szac. [g]', 'Est. mass [g]'), t('Numery', 'Numbers'), t('Ustawienia', 'Settings'), t('Gdzie', 'Where'), t('Autor', 'Author'), t('Licencja', 'Licence')], ...s.bom.map(r => [t(r.info.name), r.info.size, r.qty, Math.round(r.mass * r.qty), r.ids.join(' '), r.info.settings.map(x => x.join('=')).join('; '), t(r.info.where), r.info.author, r.info.licence])].map(r => r.map(q).join(lang === 'pl' ? ';' : ',')).join('\r\n'), 'text/csv'); };
  const open = async (f?: File) => { if (!f) return; try { const p = readProject(JSON.parse(await f.text())); load(p); goTo(p.cables.length ? 'layout' : 'devices'); } catch { set({ msg: { pl: 'Ten plik nie jest projektem tej aplikacji. Wybierz plik zapisany przez „Zapisz projekt”.', en: 'This file is not a project from this app. Pick a file saved with “Save project”.' } }); } };
  return <details className="menu" ref={ref}><summary>{t('Projekt', 'Project')}</summary><div className="pop">
    <button onClick={act(() => { load(freshProject(lang)); goTo('devices'); })}>{t('Nowe biurko', 'New desk')}</button><button onClick={act(() => { openSample(); goTo('layout'); })}>{t('Otwórz przykład', 'Open the example')}</button><hr />
    <button onClick={act(() => save(`${slug(pr.name)}.${BRAND.fileExt}`, JSON.stringify(pr, null, 1), 'application/json'))}>{t('Zapisz projekt', 'Save project')}</button><button onClick={act(() => file.current?.click())}>{t('Wczytaj projekt', 'Load project')}</button><button onClick={act(() => void share())}>{t('Kopiuj link', 'Copy link')}</button><hr />
    <button disabled={!ready} onClick={act(() => csv(sol!))}>{t('Pobierz listę części (CSV)', 'Download part list (CSV)')}</button><button disabled={!ready} onClick={act(print)}>{t('Drukuj listę i instrukcję', 'Print list and instructions')}</button><hr />
    <div className="opts"><Pills label={t('Język', 'Language')} value={lang} set={v => set({ lang: v })} options={[['pl', 'Polski'], ['en', 'English']]} /><Pills label={t('Jednostki', 'Units')} value={unit} set={v => set({ unit: v })} options={[['mm', 'mm'], ['in', t('cale', 'inches')]]} /></div>
    <button onClick={act(about)}>{t('O aplikacji i licencjach', 'About and licences')}</button></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { void open(e.target.files?.[0]); e.target.value = ''; }} /></details>;
}

/** Trzy etapy, a w nich kroki. W nagłówku widać tylko etapy, kroki bieżącego etapu są nad treścią. */
const PHASES = (t: (a: string, b: string) => string): { name: string; steps: [StepId, string][] }[] => [
  { name: t('Twoje biurko', 'Your desk'), steps: [['devices', t('Sprzęt', 'Devices')], ['cables', t('Kable', 'Cables')], ['desk', t('Spód blatu', 'Underside')]] },
  { name: t('Układ', 'Layout'), steps: [['layout', t('Układ', 'Layout')]] },
  { name: t('Druk i montaż', 'Print and build'), steps: [['parts', t('Części', 'Parts')], ['assembly', t('Montaż', 'Assembly')]] },
];
const ORDER: StepId[] = PHASES(a => a).flatMap(f => f.steps.map(s => s[0]));
/** Ostatnio otwarty krok każdego etapu, żeby powrót do etapu trafiał tam, gdzie się skończyło. */
const visited: Partial<Record<number, StepId>> = {};
function PhaseNav({ className }: { className?: string }) {
  const { t } = useT(), step = useStore(s => s.step), empty = useStore(s => !s.project.cables.length), all = PHASES(t), at = all.findIndex(f => f.steps.some(s => s[0] === step)), why = t('Najpierw dodaj sprzęt i kable.', 'Add devices and cables first.');
  useEffect(() => { visited[at] = step; }, [at, step]);
  return <nav className={className} aria-label={t('Etapy', 'Stages')}>{all.map((f, i) => <button key={f.name} aria-current={i === at ? 'step' : undefined} disabled={i > 0 && i !== at && empty} title={i > 0 && i !== at && empty ? why : undefined} onClick={() => { if (i !== at) goTo(visited[i] ?? f.steps[0][0]); }}><i aria-hidden="true">{i + 1}</i><span data-t={f.name}>{f.name}</span></button>)}</nav>;
}
/** Kroki bieżącego etapu. Etap z jednym krokiem nie potrzebuje podziału. */
function SubSteps() {
  const { t } = useT(), step = useStore(s => s.step), l = PHASES(t).find(f => f.steps.some(s => s[0] === step))!.steps, at = l.findIndex(s => s[0] === step); if (l.length < 2) return null;
  return <nav className="sub" aria-label={t('Kroki etapu', 'Steps of this stage')}>{l.map(([k, n], i) => <button key={k} className={i <= at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined} onClick={() => { if (i !== at) goTo(k); }}>{n}</button>)}</nav>;
}
/** Pierwsza wizyta: co to jest, co się wydarzy i dwa wyjścia. */
function Intro() {
  const { t } = useT(), rows = [[t('Twoje biurko', 'Your desk'), t('Klikasz sprzęt, który masz. Typowe kable dodają się same.', 'Click the devices you have. The usual cables are added for you.')], [t('Układ', 'Layout'), t('Aplikacja szuka tras i mówi, jak długie kable kupić.', 'The app finds the routes and tells you which cable lengths to buy.')], [t('Druk i montaż', 'Print and build'), t('Dostajesz listę wydruków i instrukcję krok po kroku.', 'You get a list of parts to print and step-by-step instructions.')]];
  return <><S.Head title={t('Zaplanuj kable pod biurkiem', 'Plan the cables under your desk')}>{t('Pod blatem, w kanałach z drukarki 3D, na siatce Multiboard.', 'Under the desktop, in 3D-printed channels, on a Multiboard grid.')}</S.Head>
    <ol className="intro">{rows.map(([a, b], i) => <li key={a}><i aria-hidden="true">{i + 1}</i><div><b>{a}</b><p>{b}</p></div></li>)}</ol></>;
}
const IntroFoot = () => { const { t } = useT(); return <div className="foot tall"><div><button className="primary" onClick={() => { useStore.getState().set({ intro: false }); goTo('devices'); }}>{t('Zaplanuj swoje biurko', 'Plan your desk')}</button></div><div><button className="second" onClick={() => { openSample(); goTo('layout'); }}>{t('Zobacz przykład', 'See an example')}</button></div></div>; };
const LATE: StepId[] = ['layout', 'parts', 'assembly'];
/** Przejście między krokami razem z widokiem, w którym dany krok najlepiej widać. Wejście w układ, części lub montaż samo liczy to, co jest nieaktualne. */
const goTo = (k: StepId) => { if (!LATE.includes(k)) useStore.getState().cancel(); const s = useStore.getState(); s.set({ step: k, msg: null, tool: 'select', mesh: false, stepId: null, sel: k === 'parts' ? s.sel : null, view: k === 'devices' || k === 'cables' ? 'top' : 'bottom' }); if (LATE.includes(k) && !s.running && s.project.cables.length && (!s.result || isStale())) s.solve(); };
const isStale = () => { const s = useStore.getState(); return s.solvedFor === null || signature(s.project) !== s.solvedFor; };

/** Jedyny główny przycisk: dokąd dalej. null, gdy krok ma własny (montaż) albo trwa liczenie. */
function useNext(): { label: string; go: () => void; why: string | null } | null {
  const { t } = useT(), pr = useStore(s => s.project), step = useStore(s => s.step), running = useStore(s => s.running), result = useStore(s => s.result), stale = useStale(), sol = useSolution(), old = stale || !result, none = pr.cables.length ? null : t('Najpierw dodaj choć jeden kabel.', 'Add at least one cable first.');
  if (step === 'devices') return { label: t('Dalej: kable', 'Next: cables'), go: () => goTo('cables'), why: ownGear(pr).length ? null : t('Najpierw dodaj choć jedno urządzenie.', 'Add at least one device first.') };
  if (step === 'cables') return { label: t('Dalej: spód blatu', 'Next: underside'), go: () => goTo('desk'), why: none };
  if (step === 'desk') return { label: old ? t('Ułóż kable', 'Route cables') : t('Dalej: układ', 'Next: layout'), go: () => goTo('layout'), why: none };
  if (running) return null;
  if (old) return { label: t('Ułóż kable', 'Route cables'), go: () => useStore.getState().solve(), why: none };
  if (!sol) return null;
  return step === 'layout' ? { label: t('Dalej: części', 'Next: parts'), go: () => goTo('parts'), why: null } : step === 'parts' ? { label: t('Dalej: montaż', 'Next: assembly'), go: () => goTo('assembly'), why: null } : null;
}
function Foot() {
  const { t } = useT(), step = useStore(s => s.step), next = useNext(), sol = useSolution(), back = ORDER[ORDER.indexOf(step) - 1]; if (!next && step === 'assembly' && sol) return null;
  return <div className="foot">{next?.why && <p className="note">{next.why}</p>}<div>{back && <button className="second" onClick={() => goTo(back)}>{t('Wstecz', 'Back')}</button>}{next && <button className="primary" disabled={!!next.why} onClick={next.go}>{next.label}</button>}</div></div>;
}

function ProjectName() {
  const { t } = useT(), name = useStore(s => s.project.name), edit = useStore(s => s.edit);
  return <input aria-label={t('Nazwa projektu', 'Project name')} value={name} size={Math.max(8, name.length)} maxLength={80} onChange={e => edit(p => ({ ...p, name: e.target.value }), 'pname')} />;
}
function History() {
  const { t } = useT(), past = useStore(s => s.past.length > 0), future = useStore(s => s.future.length > 0), { undo, redo } = useStore.getState();
  return <>{past && <button className="icon" aria-label={t('Cofnij', 'Undo')} title={t('Cofnij', 'Undo')} onClick={undo}><Icon n="undo" /></button>}{future && <button className="icon" aria-label={t('Ponów', 'Redo')} title={t('Ponów', 'Redo')} onClick={redo}><Icon n="redo" /></button>}</>;
}

function Phone({ menu }: { menu: React.ReactNode }) {
  const { t } = useT(), s = useStore(), step = s.step, form = step === 'devices' || step === 'cables' || step === 'desk';
  if (s.intro) return <div className="phone"><header className="top"><Mark /><strong>{BRAND.name}</strong>{menu}</header><main className="ph-form"><div className="ph-body"><Plan bar={false} /><div className="ph-panel"><Intro /><p className="legal">{t('Nieoficjalne narzędzie, niezwiązane z MultiBuild.', 'Unofficial tool, not affiliated with MultiBuild.')}</p></div></div><IntroFoot /></main></div>;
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

export default function App() {
  const { t, lang } = useT(), s = useStore(), sol = useSolution(), stale = useStale(), narrow = useNarrow(), [printing, setPrinting] = useState<number | null>(null), [about, setAbout] = useState(false), { set, undo, redo, edit } = useStore.getState();
  useEffect(() => { if (!s.msg) return; const h = setTimeout(() => set({ msg: null }), 7000); return () => clearTimeout(h); }, [s.msg]);
  useEffect(() => { const f = () => setPrinting(null); addEventListener('afterprint', f); return () => removeEventListener('afterprint', f); }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const inp = (e.target as HTMLElement).matches?.('input,select,textarea'), z = e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey);
      if (z && !(inp && ['text', 'search'].includes((e.target as HTMLInputElement).type) && /* pole liczbowe cofa całą zmianę, a nie pojedyncze cyfry */ (e.target as HTMLInputElement).inputMode !== 'decimal')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (inp) return; const { sel, step } = useStore.getState();
      if (e.key === 'Escape') set({ sel: null, tool: 'select' });
      // w kroku Kable zaznaczone urządzenie to tylko otwarta karta, więc klawisz go nie usuwa
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !(step === 'cables' && sel.t === 'device') && (step === 'desk' || step === 'devices' || step === 'cables')) { e.preventDefault(); if (sel.t === 'device') edit(p => ({ ...p, devices: p.devices.filter(d => d.id !== sel.id), cables: p.cables.filter(c => c.from.device !== sel.id && c.to.device !== sel.id) })); if (sel.t === 'cable') edit(p => ({ ...p, cables: p.cables.filter(c => c.id !== sel.id) })); if (sel.t === 'obstacle') edit(p => ({ ...p, obstacles: p.obstacles.filter(c => c.id !== sel.id) })); if (sel.t === 'cutout') edit(p => ({ ...p, desk: { ...p.desk, cutouts: p.desk.cutouts.filter(c => c.id !== sel.id) } })); if (sel.t === 'avoid') edit(p => ({ ...p, avoid: p.avoid.filter(c => c.id !== sel.id) })); set({ sel: null }); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  // przycisk, który zniknął razem z krokiem, zabiera fokus; oddajemy go tytułowi, żeby Tab i czytnik ekranu szły dalej od nowej treści
  useEffect(() => { const a = document.activeElement; if (a && a !== document.body && a.getClientRects().length) return; const h = [...document.querySelectorAll<HTMLElement>('.app h1')].find(q => q.offsetParent); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }, [s.step, s.intro, s.running]);
  const old = stale || !s.result, next = useNext(), print = () => { if (sol && !stale) setPrinting(0); }, menu = <Menu print={print} about={() => setAbout(true)} />;
  const full = s.view === '3d' && s.step === 'layout' && !!sol && !stale && !s.running, panel = s.step === 'desk' ? <DeskStep /> : s.step === 'devices' ? <DevicesStep /> : s.step === 'cables' ? <CablesStep /> : s.step === 'assembly' ? <AssemblyPanel /> : <LayoutPanel />;
  return <><div className={`app${narrow ? ' narrow' : ''}`} lang={lang}>
    {narrow ? <Phone menu={menu} /> : <>
      <header className="top"><div className="brand"><Mark /><strong>{BRAND.name}</strong>{!s.intro && <ProjectName />}</div>
        {s.intro ? <span /> : <PhaseNav />}
        <div className="acts"><History />{menu}{(s.step === 'assembly' || s.step === 'parts') && !s.running && !old && sol && <button className="quiet strong" onClick={print}>{t('Drukuj', 'Print')}</button>}{next && (full || s.step === 'parts') && <button className="primary" disabled={!!next.why} onClick={next.go}>{next.label}</button>}</div></header>
      <div className={`work${full ? ' full' : ''}`} hidden={s.step === 'parts'}><aside inert={full}><div className="scrolls">{!s.intro && <SubSteps />}<div className="panel" key={s.intro ? 'intro' : s.step}>{s.intro ? <Intro /> : panel}</div><p className="legal">{t('Nieoficjalne narzędzie, niezwiązane z MultiBuild.', 'Unofficial tool, not affiliated with MultiBuild.')}</p></div>{s.intro ? <IntroFoot /> : <Foot />}</aside><main><Plan bar={!s.intro} /></main></div>
      {s.step === 'parts' && <main className="scroll"><SubSteps /><PartsPage /></main>}
    </>}
    {s.msg && <div className="toast" role="status">{t(s.msg)}<button className="icon" aria-label={t('Zamknij', 'Close')} onClick={() => set({ msg: null })}><Icon n="close" /></button></div>}
    {printing !== null && <div className="toast" role="status">{t('Przygotowuję zdjęcia do wydruku', 'Preparing pictures for print')}<span className="mono">{Math.round(printing * 100)}%</span></div>}
    {about && <About close={() => setAbout(false)} />}
  </div>{printing !== null && sol && createPortal(<PrintSheet sol={sol} step={setPrinting} />, document.body)}</>;
}
