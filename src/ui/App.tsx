import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../config/brand';
import { namesIn } from '../data/names';
import { emptyProject, sampleProject } from '../data/sample';
import type { Solution } from '../engine/types';
import { encodeProject, readProject } from '../state/io';
import { signature, useSolution, useStale, useStore, type StepId } from '../state/store';
import { getSystem } from '../systems';
import { Pills } from './fields';
import { useT } from './i18n';
import { Icon, Mark } from './icons';
import PlanBody from './Plan';
import PrintSheet from './PrintSheet';
import * as R from './Result';
import * as S from './Steps';

// Każda część sama słucha tego, czego potrzebuje, więc zmiana w stanie nie rysuje od nowa całego okna.
const Plan = memo(PlanBody), AssemblyPanel = memo(R.AssemblyPanel), CableList = memo(R.CableList), LayoutPanel = memo(R.LayoutPanel), PartsPage = memo(R.PartsPage), CablesStep = memo(S.CablesStep), DevicesStep = memo(S.DevicesStep), DeskStep = memo(S.DeskStep);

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
  const { t, lang, unit } = useT(), pr = useStore(s => s.project), sol = useSolution(), stale = useStale(), narrow = useNarrow(), { set, load, solve } = useStore.getState(), ref = useRef<HTMLDetailsElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, []);
  const act = (f: () => void) => () => { if (ref.current) ref.current.open = false; f(); }, ready = sol && !stale;
  const share = async () => { const url = `${location.origin}${location.pathname}#p=${await encodeProject({ ...pr, progress: {} })}`; try { await navigator.clipboard.writeText(url); set({ msg: { pl: 'Skopiowano link z całym projektem.', en: 'Copied a link holding the whole project.' } }); } catch { prompt(t('Skopiuj link', 'Copy the link'), url); } };
  const csv = (s: Solution) => { const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`; save(`${slug(pr.name)}-${t('czesci', 'parts')}.csv`, '\ufeff' + [[t('Część', 'Part'), t('Rozmiar', 'Size'), t('Ilość', 'Quantity'), t('Masa szac. [g]', 'Est. mass [g]'), t('Numery', 'Numbers'), t('Ustawienia', 'Settings'), t('Gdzie', 'Where'), t('Autor', 'Author'), t('Licencja', 'Licence')], ...s.bom.map(r => [t(r.info.name), r.info.size, r.qty, Math.round(r.mass * r.qty), r.ids.join(' '), r.info.settings.map(x => x.join('=')).join('; '), t(r.info.where), r.info.author, r.info.licence])].map(r => r.map(q).join(lang === 'pl' ? ';' : ',')).join('\r\n'), 'text/csv'); };
  const open = async (f?: File) => { if (!f) return; try { load(readProject(JSON.parse(await f.text()))); solve(); } catch { set({ msg: { pl: 'Ten plik nie jest projektem tej aplikacji. Wybierz plik zapisany przez „Zapisz projekt”.', en: 'This file is not a project from this app. Pick a file saved with “Save project”.' } }); } };
  return <details className="menu" ref={ref}><summary>{t('Projekt', 'Project')}</summary><div className="pop">
    {/* na telefonie nie ma edycji biurka, więc puste biurko byłoby ślepą uliczką */}{!narrow && <button onClick={act(() => { load({ ...emptyProject(), name: t('Nowe biurko', 'New desk') }); set({ step: 'desk' }); })}>{t('Nowe biurko', 'New desk')}</button>}<button onClick={act(() => { load(namesIn(lang, sampleProject())); solve(); })}>{t('Otwórz przykład', 'Open the example')}</button><hr />
    <button onClick={act(() => save(`${slug(pr.name)}.${BRAND.fileExt}`, JSON.stringify(pr, null, 1), 'application/json'))}>{t('Zapisz projekt', 'Save project')}</button><button onClick={act(() => file.current?.click())}>{t('Wczytaj projekt', 'Load project')}</button><button onClick={act(() => void share())}>{t('Kopiuj link', 'Copy link')}</button><hr />
    <button disabled={!ready} onClick={act(() => csv(sol!))}>{t('Pobierz listę części (CSV)', 'Download part list (CSV)')}</button><button disabled={!ready} onClick={act(print)}>{t('Drukuj listę i instrukcję', 'Print list and instructions')}</button><hr />
    <div className="opts"><Pills label={t('Język', 'Language')} value={lang} set={v => set({ lang: v })} options={[['pl', 'Polski'], ['en', 'English']]} /><Pills label={t('Jednostki', 'Units')} value={unit} set={v => set({ unit: v })} options={[['mm', 'mm'], ['in', t('cale', 'inches')]]} /></div>
    <button onClick={act(about)}>{t('O aplikacji i licencjach', 'About and licences')}</button></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { void open(e.target.files?.[0]); e.target.value = ''; }} /></details>;
}

const HEAD_STEPS = (t: (a: string, b: string) => string): [StepId, string][] => [['desk', t('Biurko', 'Desk')], ['devices', t('Sprzęt', 'Devices')], ['cables', t('Kable', 'Cables')], ['layout', t('Układ', 'Layout')], ['parts', t('Części', 'Parts')], ['assembly', t('Montaż', 'Assembly')]];
/** Przejście między krokami razem z widokiem, w którym dany krok najlepiej widać. */
const goTo = (k: StepId) => { const s = useStore.getState(), sig = s.result && s.result.solutions.length > 0; s.set({ step: k, tool: 'select', mesh: false, stepId: null, sel: k === 'parts' ? s.sel : null, view: k === 'devices' ? 'top' : k === 'cables' && sig && !isStale() ? '3d' : 'bottom' }); };
const isStale = () => { const s = useStore.getState(); return s.solvedFor === null || signature(s.project) !== s.solvedFor; };

function Phone({ menu }: { menu: React.ReactNode }) {
  const { t, len } = useT(), s = useStore(), sol = useSolution(), stale = useStale(), step = (['desk', 'devices'] as StepId[]).includes(s.step) ? 'layout' : s.step, ready = !!sol && !stale && !s.running;
  const bar = HEAD_STEPS(t).filter(([k]) => k === 'layout' || k === 'cables' || k === 'parts' || k === 'assembly'), order = ['layout', 'cables', 'parts', 'assembly'];
  bar.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  return <div className="phone">
    <header className="top"><Mark /><b>{s.project.name}</b>{menu}</header>
    <main className={`ph-${step}`}>
      {step === 'assembly' && <AssemblyPanel part="top" />}
      <div className="ph-body" hidden={step === 'parts'}><Plan turn bar={step !== 'assembly'} />
        {step === 'assembly' ? <AssemblyPanel part="text" /> : step === 'cables' ? <div className="ph-list">{ready ? <CableList sol={sol} /> : <LayoutPanel narrow />}{ready && <p className="note">{t(`Długości mają ${len(s.project.rules.slack)} zapasu przy każdej wtyczce.`, `Lengths include ${len(s.project.rules.slack)} of slack at each plug.`)}</p>}</div> : <LayoutPanel narrow />}</div>
      {step === 'parts' && <PartsPage />}
      {step === 'assembly' && <AssemblyPanel part="nav" />}
    </main>
    <nav className="tabbar" aria-label={t('Widoki', 'Views')}>{bar.map(([k, n]) => <button key={k} aria-current={k === step ? 'page' : undefined} onClick={() => s.set({ step: k, view: 'bottom', stepId: null, sel: null, tool: 'select', mesh: false })}>{n}</button>)}</nav>
  </div>;
}

export default function App() {
  const { t, lang } = useT(), s = useStore(), sol = useSolution(), stale = useStale(), narrow = useNarrow(), [printing, setPrinting] = useState<number | null>(null), [about, setAbout] = useState(false), { set, undo, redo, solve, edit } = useStore.getState();
  useEffect(() => { if (!s.msg) return; const h = setTimeout(() => set({ msg: null }), 7000); return () => clearTimeout(h); }, [s.msg]);
  useEffect(() => { const f = () => setPrinting(null); addEventListener('afterprint', f); return () => removeEventListener('afterprint', f); }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const inp = (e.target as HTMLElement).matches?.('input,select,textarea'), z = e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey);
      if (z && !(inp && (e.target as HTMLInputElement).type === 'text')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (inp) return; const { sel, step } = useStore.getState();
      if (e.key === 'Escape') set({ sel: null, tool: 'select' });
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && (step === 'desk' || step === 'devices' || step === 'cables')) { e.preventDefault(); if (sel.t === 'device') edit(p => ({ ...p, devices: p.devices.filter(d => d.id !== sel.id), cables: p.cables.filter(c => c.from.device !== sel.id && c.to.device !== sel.id) })); if (sel.t === 'cable') edit(p => ({ ...p, cables: p.cables.filter(c => c.id !== sel.id) })); if (sel.t === 'obstacle') edit(p => ({ ...p, obstacles: p.obstacles.filter(c => c.id !== sel.id) })); if (sel.t === 'cutout') edit(p => ({ ...p, desk: { ...p.desk, cutouts: p.desk.cutouts.filter(c => c.id !== sel.id) } })); if (sel.t === 'avoid') edit(p => ({ ...p, avoid: p.avoid.filter(c => c.id !== sel.id) })); set({ sel: null }); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  const old = stale || !s.result, print = () => { if (sol && !stale) setPrinting(0); }, menu = <Menu print={print} about={() => setAbout(true)} />;
  const next: [string, () => void] | null = s.step === 'desk' ? [t('Dalej', 'Next'), () => goTo('devices')] : s.step === 'devices' ? [t('Dalej', 'Next'), () => goTo('cables')] : s.step === 'cables' ? [t('Ułóż kable', 'Route cables'), () => { if (old) solve(); else goTo('layout'); }] : old ? [s.result ? t('Ułóż ponownie', 'Route again') : t('Ułóż kable', 'Route cables'), solve] : s.step === 'layout' ? (sol ? [t('Zacznij montaż', 'Start assembly'), () => goTo('assembly')] : null) : s.step === 'parts' ? [t('Drukuj listę', 'Print the list'), print] : null;
  const full = s.view === '3d' && s.step === 'layout' && !!sol && !stale && !s.running, panel = s.step === 'desk' ? <DeskStep /> : s.step === 'devices' ? <DevicesStep /> : s.step === 'cables' ? <CablesStep /> : s.step === 'assembly' ? <AssemblyPanel /> : <LayoutPanel />;
  return <><div className={`app${narrow ? ' narrow' : ''}`} lang={lang}>
    {narrow ? <Phone menu={menu} /> : <>
      <header className="top"><div className="brand"><Mark /><strong>{BRAND.name}</strong><input aria-label={t('Nazwa projektu', 'Project name')} value={s.project.name} size={Math.max(8, s.project.name.length)} maxLength={80} onChange={e => edit(p => ({ ...p, name: e.target.value }), 'pname')} /></div>
        <nav aria-label={t('Kroki', 'Steps')}>{HEAD_STEPS(t).map(([k, n]) => <button key={k} aria-current={k === s.step ? 'step' : undefined} onClick={() => goTo(k)}><span data-t={n}>{n}</span></button>)}</nav>
        <div className="acts">{s.past.length > 0 && <button className="icon" aria-label={t('Cofnij', 'Undo')} title={t('Cofnij', 'Undo')} onClick={undo}><Icon n="undo" /></button>}{s.future.length > 0 && <button className="icon" aria-label={t('Ponów', 'Redo')} title={t('Ponów', 'Redo')} onClick={redo}><Icon n="redo" /></button>}{menu}{!s.running && next && <button className="primary" onClick={next[1]}>{next[0]}</button>}{!s.running && s.step === 'assembly' && !old && <button className="quiet strong" onClick={print}>{t('Drukuj', 'Print')}</button>}</div></header>
      <div className={`work${full ? ' full' : ''}${s.step === 'cables' && s.view === '3d' ? ' bleed' : ''}`} hidden={s.step === 'parts'}><aside inert={full}><div className="panel" key={s.step}>{panel}</div><p className="legal">{t('Nieoficjalne narzędzie, niezwiązane z MultiBuild.', 'Unofficial tool, not affiliated with MultiBuild.')}</p></aside><main><Plan /></main></div>
      {s.step === 'parts' && <main className="scroll"><PartsPage /></main>}
    </>}
    {s.msg && <div className="toast" role="status">{t(s.msg)}<button className="icon" aria-label={t('Zamknij', 'Close')} onClick={() => set({ msg: null })}><Icon n="close" /></button></div>}
    {printing !== null && <div className="toast" role="status">{t('Przygotowuję zdjęcia do wydruku', 'Preparing pictures for print')}<span className="mono">{Math.round(printing * 100)}%</span></div>}
    {about && <About close={() => setAbout(false)} />}
  </div>{printing !== null && sol && createPortal(<PrintSheet sol={sol} step={setPrinting} />, document.body)}</>;
}
