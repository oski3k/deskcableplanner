import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../config/brand';
import { namesIn } from '../data/names';
import { emptyProject, sampleProject } from '../data/sample';
import type { Solution } from '../engine/types';
import { encodeProject, readProject } from '../state/io';
import { useSolution, useStale, useStore, type StepId, type Tab, type View } from '../state/store';
import { getSystem } from '../systems';
import { useT } from './i18n';
import Plan from './Plan';
import PrintSheet from './PrintSheet';
import { ResultPanel } from './Result';
import { CablesStep, DevicesStep, DeskStep, GridStep, PrinterStep, RulesStep } from './Steps';

const View3D = lazy(() => import('../three/View3D'));
const save = (name: string, body: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'projekt';
const useNarrow = () => { const m = useRef(matchMedia('(max-width: 759px)')), [n, set] = useState(m.current.matches); useEffect(() => { const q = m.current, f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return n; };

function About({ close }: { close: () => void }) {
  const { t } = useT(), pr = useStore(s => s.project), pack = getSystem(pr.system), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}><div className="dlg"><h2>{t('O aplikacji', 'About')}</h2>
    <p><b>{t(`${BRAND.name} jest narzędziem nieoficjalnym.`, `${BRAND.name} is an unofficial tool.`)}</b> {t('Nie stoją za nim MultiBuild ani autorzy Underware i nie ma tu ich plików. Rysunki i modele 3D są nasze, uproszczone, zbudowane z wymiarów.', 'It is not made or endorsed by MultiBuild or the Underware authors, and it contains none of their files. Drawings and 3D models are our own simplified shapes built from dimensions.')}</p>
    <h3>{t('Źródła wymiarów i licencje części', 'Dimension sources and part licences')}</h3><ul>{Object.values(pack.sources).filter(s => s.url).map(s => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>. {s.author}. {s.licence}.</li>)}</ul>
    <h3>{t('Zanim zaufasz wynikowi', 'Before you trust the result')}</h3><ul>{pack.plannerNotes.map((n, i) => <li key={i}>{t(n)}</li>)}<li>{t('Najpierw wydrukuj zestaw próbny i sprawdź pasowanie.', 'Print the test set first and check the fit.')}</li></ul>
    <p className="note">{t('Projekt zostaje w tej przeglądarce. Link do udostępnienia zawiera cały projekt w swoim adresie i nie wysyła go na serwer.', 'Your project stays in this browser. A share link holds the whole project in its address and does not send it to a server.')}</p><button className="primary" onClick={() => ref.current?.close()}>{t('Zamknij', 'Close')}</button></div></dialog>;
}

function Menu({ print, about }: { print: () => void; about: () => void }) {
  const { t, lang, unit } = useT(), pr = useStore(s => s.project), sol = useSolution(), stale = useStale(), { set, load, solve } = useStore.getState(), ref = useRef<HTMLDetailsElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, []);
  const act = (f: () => void) => () => { if (ref.current) ref.current.open = false; f(); }, ready = sol && !stale;
  const share = async () => { const url = `${location.origin}${location.pathname}#p=${await encodeProject({ ...pr, progress: {} })}`; try { await navigator.clipboard.writeText(url); set({ msg: { pl: 'Skopiowano link z całym projektem.', en: 'Copied a link holding the whole project.' } }); } catch { prompt(t('Skopiuj link', 'Copy the link'), url); } };
  const csv = (s: Solution) => { const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`; save(`${slug(pr.name)}-${t('czesci', 'parts')}.csv`, '\ufeff' + [[t('Część', 'Part'), t('Rozmiar', 'Size'), t('Ilość', 'Quantity'), t('Masa szac. [g]', 'Est. mass [g]'), t('Numery', 'Numbers'), t('Ustawienia', 'Settings'), t('Gdzie', 'Where'), t('Autor', 'Author'), t('Licencja', 'Licence')], ...s.bom.map(r => [t(r.info.name), r.info.size, r.qty, Math.round(r.mass * r.qty), r.ids.join(' '), r.info.settings.map(x => x.join('=')).join('; '), t(r.info.where), r.info.author, r.info.licence])].map(r => r.map(q).join(lang === 'pl' ? ';' : ',')).join('\r\n'), 'text/csv'); };
  const open = async (f?: File) => { if (!f) return; try { load(readProject(JSON.parse(await f.text()))); solve(); } catch { set({ msg: { pl: 'Ten plik nie jest projektem tej aplikacji. Wybierz plik zapisany przez „Zapisz projekt”.', en: 'This file is not a project from this app. Pick a file saved with “Save project”.' } }); } };
  return <details className="menu" ref={ref}><summary>{t('Projekt', 'Project')}</summary><div>
    <button onClick={act(() => { load({ ...emptyProject(), name: t('Nowe biurko', 'New desk') }); set({ step: 'desk' }); })}>{t('Nowe biurko', 'New desk')}</button><button onClick={act(() => { load(namesIn(lang, sampleProject())); solve(); })}>{t('Otwórz przykład', 'Open the example')}</button><hr />
    <button onClick={act(() => save(`${slug(pr.name)}.${BRAND.fileExt}`, JSON.stringify(pr, null, 1), 'application/json'))}>{t('Zapisz projekt', 'Save project')}</button><button onClick={act(() => file.current?.click())}>{t('Wczytaj projekt', 'Load project')}</button><button onClick={act(() => void share())}>{t('Kopiuj link', 'Copy link')}</button><hr />
    <button disabled={!ready} onClick={act(() => csv(sol!))}>{t('Pobierz listę części (CSV)', 'Download part list (CSV)')}</button><button disabled={!ready} onClick={act(print)}>{t('Drukuj listę i instrukcję', 'Print list and instructions')}</button><hr />
    <div className="opts"><div className="seg" role="group" aria-label={t('Język', 'Language')}><button aria-pressed={lang === 'pl'} onClick={() => set({ lang: 'pl' })}>Polski</button><button aria-pressed={lang === 'en'} onClick={() => set({ lang: 'en' })}>English</button></div><div className="seg" role="group" aria-label={t('Jednostki', 'Units')}><button aria-pressed={unit === 'mm'} onClick={() => set({ unit: 'mm' })}>mm</button><button aria-pressed={unit === 'in'} onClick={() => set({ unit: 'in' })}>{t('cale', 'inches')}</button></div></div>
    <button onClick={act(about)}>{t('O aplikacji i licencjach', 'About and licences')}</button></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { void open(e.target.files?.[0]); e.target.value = ''; }} /></details>;
}

export default function App() {
  const { t } = useT(), s = useStore(), sol = useSolution(), stale = useStale(), narrow = useNarrow(), [printing, setPrinting] = useState(false), [about, setAbout] = useState(false), { set, undo, redo, solve, edit } = useStore.getState();
  const [mob, setMob] = useState<'view' | Tab>('view');
  useEffect(() => { if (!s.msg) return; const h = setTimeout(() => set({ msg: null }), 7000); return () => clearTimeout(h); }, [s.msg]);
  useEffect(() => { if (narrow) set({ step: 'result' }); }, [narrow]);
  useEffect(() => { if (!printing) return; const h = setTimeout(() => { window.print(); }, 900), f = () => setPrinting(false); addEventListener('afterprint', f); return () => { clearTimeout(h); removeEventListener('afterprint', f); }; }, [printing]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const inp = (e.target as HTMLElement).matches?.('input,select,textarea'), z = e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey);
      if (z && !(inp && (e.target as HTMLInputElement).type === 'text')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (inp) return; const { sel, step } = useStore.getState();
      if (e.key === 'Escape') set({ sel: null, tool: 'select' });
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && step !== 'result') { e.preventDefault(); if (sel.t === 'device') edit(p => ({ ...p, devices: p.devices.filter(d => d.id !== sel.id), cables: p.cables.filter(c => c.from.device !== sel.id && c.to.device !== sel.id) })); if (sel.t === 'cable') edit(p => ({ ...p, cables: p.cables.filter(c => c.id !== sel.id) })); if (sel.t === 'obstacle') edit(p => ({ ...p, obstacles: p.obstacles.filter(c => c.id !== sel.id) })); if (sel.t === 'cutout') edit(p => ({ ...p, desk: { ...p.desk, cutouts: p.desk.cutouts.filter(c => c.id !== sel.id) } })); if (sel.t === 'avoid') edit(p => ({ ...p, avoid: p.avoid.filter(c => c.id !== sel.id) })); set({ sel: null }); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);
  const steps: [StepId, string][] = [['desk', t('Biurko', 'Desk')], ['grid', t('Siatka', 'Grid')], ['devices', t('Urządzenia', 'Devices')], ['cables', t('Kable', 'Cables')], ['rules', t('Zasady', 'Rules')], ['printer', t('Drukarka', 'Printer')], ['result', t('Wynik', 'Result')]];
  const idx = steps.findIndex(x => x[0] === s.step), go = (k: StepId) => { set({ step: k, tool: 'select', sel: null, stepId: null, ...(s.view === '3d' && k !== 'result' ? { view: 'bottom' } : k === 'devices' && s.view === 'bottom' && false ? { view: 'top' } : {}) }); if (k === 'result' && (stale || !s.result) && !s.running) solve(); };
  const views: [View, string][] = [['bottom', t('Od spodu', 'From below')], ['top', t('Z góry', 'From above')], ['3d', '3D']];
  const canvas = <main className="canvas"><div className="viewbar"><div className="seg" role="group" aria-label={t('Widok', 'View')}>{views.map(([v, n]) => <button key={v} aria-pressed={s.view === v} onClick={() => { set({ view: v }); if (v === '3d') set({ step: 'result' }); }}>{n}</button>)}</div>{s.view !== '3d' && <p className={`side-tag ${s.view}`}>{s.view === 'bottom' ? t('Patrzysz od spodu: lewa i prawa są odbite', 'Looking from below: left and right are mirrored') : t('Patrzysz z góry, jak przy biurku', 'Looking from above, as if seated')}</p>}</div>{s.view === '3d' && !stale && sol ? <Suspense fallback={<p className="empty">{t('Wczytuję widok 3D', 'Loading 3D view')}</p>}><View3D /></Suspense> : s.view === '3d' ? <p className="empty">{s.running ? t('Model pojawi się po ułożeniu kabli.', 'The model appears once the cables are routed.') : t('Ułóż kable, żeby zobaczyć model 3D.', 'Route the cables to see the 3D model.')}</p> : <Plan />}</main>;
  const panels: Record<StepId, React.ReactNode> = { desk: <DeskStep />, grid: <GridStep />, devices: <DevicesStep />, cables: <CablesStep />, rules: <RulesStep />, printer: <PrinterStep />, result: <ResultPanel /> };
  const undoBtns = <div className="undo"><button aria-label={t('Cofnij', 'Undo')} title={t('Cofnij', 'Undo')} disabled={!s.past.length} onClick={undo}><svg viewBox="0 0 24 24"><path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3" transform="translate(0 -3)" /></svg></button><button aria-label={t('Ponów', 'Redo')} title={t('Ponów', 'Redo')} disabled={!s.future.length} onClick={redo}><svg viewBox="0 0 24 24"><path d="m15 7 5 5-5 5M20 12H9a5 5 0 0 0 0 10h3" transform="translate(0 -3)" /></svg></button></div>;
  return <><div className={`app${narrow ? ' narrow' : ''}`}>
    <header className="top"><b className="brand">{BRAND.name}</b><input className="pname-in" aria-label={t('Nazwa projektu', 'Project name')} value={s.project.name} onChange={e => edit(p => ({ ...p, name: e.target.value }), 'pname')} />{!narrow && undoBtns}<span className="gap" /><Menu print={() => setPrinting(true)} about={() => setAbout(true)} />{!narrow && (s.running ? <button className="primary busy-b" onClick={s.cancel}><i style={{ transform: `scaleX(${s.progress})` }} />{t('Przerwij', 'Stop')}</button> : <button className="primary" onClick={solve}>{stale ? t('Ułóż ponownie', 'Route again') : t('Ułóż kable', 'Route cables')}</button>)}</header>
    {narrow ? <><div className="mob">{mob === 'view' ? canvas : <div className="panel"><ResultPanel key={mob} tabs={[mob]} /></div>}</div>
      <nav className="mobnav">{([['view', t('Podgląd', 'Preview')], ['parts', t('Części', 'Parts')], ['cables', t('Kable', 'Cables')], ['assembly', t('Montaż', 'Assembly')]] as ['view' | Tab, string][]).map(([k, n]) => <button key={k} aria-pressed={mob === k} onClick={() => { setMob(k); if (k !== 'view') set({ tab: k }); }}>{n}</button>)}</nav></>
      : <div className="body"><aside className="side"><nav className="stepper" aria-label={t('Kroki', 'Steps')}>{steps.map(([k, n], i) => <button key={k} aria-current={k === s.step ? 'step' : undefined} onClick={() => go(k)}><i>{i + 1}</i>{n}</button>)}</nav>
        <div className="panel" key={s.step}><h2>{steps[idx][1]}</h2>{panels[s.step]}</div>
        {s.step !== 'result' && <div className="next">{idx > 0 && <button onClick={() => go(steps[idx - 1][0])}>{t('Wstecz', 'Back')}</button>}<button className="primary" onClick={() => go(steps[idx + 1][0])}>{steps[idx + 1][0] === 'result' ? t('Ułóż kable', 'Route cables') : t(`Dalej: ${steps[idx + 1][1]}`, `Next: ${steps[idx + 1][1]}`)}</button></div>}
        <p className="unofficial">{t('Nieoficjalne narzędzie, niezwiązane z MultiBuild.', 'Unofficial tool, not affiliated with MultiBuild.')}</p></aside>{canvas}</div>}
    {s.msg && <div className="toast" role="status">{t(s.msg)}<button aria-label={t('Zamknij', 'Close')} onClick={() => set({ msg: null })}>×</button></div>}
    {about && <About close={() => setAbout(false)} />}
  </div>{printing && sol && createPortal(<PrintSheet sol={sol} />, document.body)}</>;
}
