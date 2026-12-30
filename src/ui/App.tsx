import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../config/brand';
import { grab, paste, type Clip } from '../data/copy';
import { freshProject, ownGear, routable } from '../data/guide';
import type { Project, Solution } from '../engine/types';
import { encodeProject, LIMIT, readProject } from '../state/io';
import { useFeedback } from '../state/feedback';
import { unreadable, type Kept } from '../state/shelf';
import { earlier, KEPT, leftOut, openSample, reopen, settle, signature, openCreator, useSolution, useStale, useStore, type StepId, type Warn } from '../state/store';
import { getSystem } from '../systems';
import { CablesStep as CablesPanel } from './Cables';
import { Pills } from './fields';
import { useUnits } from './units';
import { Credit } from './Credit';
import { Feedback } from './Feedback';
import { Icon, Mark } from './icons';
import PlanBody from './Plan';
import PrintSheet from './PrintSheet';
import { partsCsv } from './shopping';
import * as R from './Result';
import * as S from './Steps';
// Every part listens only to what it needs, so a change in the state does not redraw the whole window.
const Plan = memo(PlanBody), AssemblyPanel = memo(R.AssemblyPanel), LayoutPanel = memo(R.LayoutPanel), PartsPage = memo(R.PartsPage), CablesStep = memo(CablesPanel), DevicesStep = memo(S.DevicesStep), DeskStep = memo(S.DeskStep);
const save = (name: string, body: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'project';
export const saveProject = (p: Project) => save(`${slug(p.name)}.${BRAND.fileExt}`, JSON.stringify(p, null, 1), 'application/json');
const useNarrow = () => { const m = useRef(matchMedia('(max-width: 759px)')), [n, set] = useState(m.current.matches); useEffect(() => { const q = m.current, f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return n; };
function About({ close }: { close: () => void }) {
  const pr = useStore(s => s.project), pack = getSystem(pr.system), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  return <dialog ref={ref} tabIndex={-1} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}><div className="dlg"><h2>About</h2>
    <p><b>{`${BRAND.name} is an unofficial tool.`}</b> It is not made or endorsed by MultiBuild or the Underware authors, and it contains none of their files. Drawings and 3D models are our own simplified shapes built from dimensions.</p>
    <h3>Dimension sources and part licences</h3><ul>{Object.values(pack.sources).filter(s => s.url).map(s => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>. {s.author}. {s.licence}.</li>)}</ul>
    <h3>Before you trust the result</h3><ul>{pack.plannerNotes.map((n, i) => <li key={i}>{n}</li>)}<li>Print the parts under “Print these first” in the part list before the rest, and check the fit.</li></ul>
    <p className="note">Made by oski3k. The code is open on <a href={BRAND.github} target="_blank" rel="noreferrer">GitHub</a>, you can say hi on <a href={BRAND.instagram} target="_blank" rel="noreferrer">Instagram</a>, and see more work in the <a href={BRAND.portfolio} target="_blank" rel="noreferrer">portfolio</a>.</p>
    <p className="note">Your project stays in this browser. A share link holds the whole project in its address and does not send it to a server.</p>
    <p className="note">Google Analytics counts visits, clicks and how far people get. Names you type and your project are not sent.</p>
    <p className="note">“Share an idea” sends what you write to the author by email through Web3Forms. Your desk goes with it only if you attach it.</p><button className="primary" onClick={() => ref.current?.close()}>Close</button></div></dialog>;
}
const saveBroken = () => save(`damaged.${BRAND.fileExt}`, unreadable() ?? '', 'application/json');
function Menu({ print, about }: { print: () => void; about: () => void }) {
  const { unit, metres, msg } = useUnits(), pr = useStore(s => s.project), sol = useSolution(), stale = useStale(), { set, load } = useStore.getState(), ref = useRef<HTMLDetailsElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; }; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current?.open) { e.stopImmediatePropagation(); ref.current.open = false; ref.current.querySelector('summary')?.focus(); } }; addEventListener('pointerdown', f); addEventListener('keydown', esc, true); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', esc, true); }; }, []);
  const act = (f: () => void) => () => { if (ref.current) ref.current.open = false; f(); }, ready = sol && !stale;
  const share = async () => { let url: string; try { url = `${location.origin}${location.pathname}#p=${await encodeProject({ ...pr, progress: {}, built: undefined })}`; } catch { return set({ warn: 'nolink', msg: null }); } try { await navigator.clipboard.writeText(url); set({ msg: 'Copied a link holding the whole project.' }); } catch { prompt('Copy the link', url); } };
  const csv = (s: Solution) => save(`${slug(pr.name)}-parts.csv`, partsCsv(pr, s, metres, msg), 'text/csv');
  const shown = (p: Project, kept: boolean, lost: string[] = [], step: StepId = routable(p) ? 'layout' : 'devices') => { goTo(step); const msg = [leftOut(lost), kept ? KEPT : ''].filter(Boolean).join(' '); if (msg) set({ msg }); };
  const open = async (f?: File) => { if (!f) return; if (f.size > LIMIT) return set({ msg: 'This file is too large to be a project from this app.' }); try { const lost: string[] = [], p = readProject(JSON.parse(await f.text()), lost); shown(p, load(p), lost); } catch { set({ msg: 'This file is not a project from this app. Pick a file saved with “Save project”.' }); } };
  const [old, setOld] = useState<Kept[]>([]), back = (k: Kept) => { try { const lost = reopen(k); shown(useStore.getState().project, false, lost); } catch { set({ msg: 'This desk could not be read.' }); } };
  return <details className="menu" ref={ref} onToggle={() => { if (ref.current?.open) setOld(earlier()); }}><summary>Project</summary><div className="pop">
    <button onClick={act(() => { const p = freshProject(); shown(p, load(p), [], 'devices'); })}>New desk</button><button onClick={act(() => { const kept = openSample(); shown(useStore.getState().project, kept, [], 'devices'); })}>Open the example</button><button onClick={act(() => { const kept = openCreator(); shown(useStore.getState().project, kept, [], 'layout'); })}>Open the creator's desk</button>
    {old.length > 0 && <><hr /><p className="lab">Previous desks</p>{old.map(k => <button key={k.id} className="kept" onClick={act(() => back(k))}><span>{k.name || 'Unnamed desk'}</span><small>{new Date(k.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></button>)}</>}
    {unreadable() && <button onClick={act(saveBroken)}>Download damaged project</button>}<hr />
    <button onClick={act(() => saveProject(pr))}>Save project</button><button onClick={act(() => file.current?.click())}>Load project</button><button onClick={act(() => void share())}>Copy link</button><hr />
    <button disabled={!ready} onClick={act(() => csv(sol!))}>Download part list (CSV)</button><button disabled={!ready} onClick={act(print)}>Print list and instructions</button><hr />
    <div className="opts"><Pills label="Units" value={unit} set={v => set({ unit: v })} options={[['mm', 'mm'], ['in', 'inches']]} /></div>
    <button onClick={act(() => useFeedback.getState().open())}>Share an idea</button><button onClick={act(about)}>About and licences</button></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { void open(e.target.files?.[0]); e.target.value = ''; }} /></details>;
}
/** Three phases with steps inside them. The header shows only the phases, and the steps of the current phase are above the content. */
const PHASES: { name: string; steps: [StepId, string][] }[] = [
  { name: 'Your desk', steps: [['devices', 'Devices'], ['cables', 'Cables'], ['desk', 'Underside']] },
  { name: 'Layout', steps: [['layout', 'Layout']] },
  { name: 'Print and build', steps: [['parts', 'Parts'], ['assembly', 'Assembly']] },
];
const ORDER: StepId[] = PHASES.flatMap(f => f.steps.map(s => s[0]));
/** The last open step of each phase, so that returning to a phase leads to where the person left off. */
const visited: Partial<Record<number, StepId>> = {};
function PhaseNav({ className }: { className?: string }) {
  const step = useStore(s => s.step), empty = useStore(s => !routable(s.project)), all = PHASES, at = all.findIndex(f => f.steps.some(s => s[0] === step)), why = 'Add devices and cables first.';
  useEffect(() => { visited[at] = step; }, [at, step]);
  return <nav className={className} aria-label="Stages">{all.map((f, i) => <button key={f.name} aria-current={i === at ? 'step' : undefined} disabled={i > 0 && i !== at && empty} title={i > 0 && i !== at && empty ? why : undefined} onClick={() => { if (i !== at) goTo(visited[i] ?? f.steps[0][0]); }}><i aria-hidden="true">{i + 1}</i><span data-t={f.name}>{f.name}</span></button>)}</nav>;
}
/** The steps of the current phase. A phase with one step needs no division. */
function SubSteps() {
  const step = useStore(s => s.step), l = PHASES.find(f => f.steps.some(s => s[0] === step))!.steps, at = l.findIndex(s => s[0] === step); if (l.length < 2) return null;
  return <nav className="sub" aria-label="Steps of this stage">{l.map(([k, n], i) => <button key={k} className={i <= at ? 'ok' : ''} aria-current={i === at ? 'step' : undefined} onClick={() => { if (i !== at) goTo(k); }}>{n}</button>)}</nav>;
}
/** First visit: what this is, what will happen and two ways out. */
function Intro() {
  const rows = [['Your desk', 'Click the devices you have. The usual cables are added for you.'], ['Layout', 'The app finds the routes and tells you which cable lengths to buy.'], ['Print and build', 'You get a list of parts to print and step-by-step instructions.']];
  return <><S.Head title="Plan the cables under your desk">Under the desktop, in 3D-printed channels, on a Multiboard grid. You need a 3D printer, and you make the grid plates in MultiBuild’s own online generator.</S.Head>
    <ol className="intro">{rows.map(([a, b], i) => <li key={a}><i aria-hidden="true">{i + 1}</i><div><b>{a}</b><p>{b}</p></div></li>)}</ol></>;
}
const IntroFoot = () => { return <div className="foot tall"><div><button className="primary" onClick={() => { useStore.getState().set({ intro: false }); goTo('devices'); }}>Plan your desk</button></div><div><button className="second" onClick={() => { openSample(); goTo('layout'); }}>See an example</button></div></div>; };
const LATE: StepId[] = ['layout', 'parts', 'assembly'];
/** Moving between steps together with the view in which a step is seen best. Entering the layout, parts or assembly computes whatever is out of date by itself, and without the user's own devices leads to the Devices step. */
const goTo = (to: StepId) => { const k = LATE.includes(to) && !routable(useStore.getState().project) ? 'devices' : to; if (!LATE.includes(k)) useStore.getState().cancel(); const s = useStore.getState(); s.set({ step: k, msg: null, tool: 'select', mesh: false, stepId: null, sel: k === 'parts' ? s.sel : null, view: k === 'devices' || k === 'cables' ? 'top' : 'bottom' }); if (LATE.includes(k) && !s.running && (!s.result || isStale())) s.solve(); };
const isStale = () => { const s = useStore.getState(); return s.solvedFor === null || signature(s.project) !== s.solvedFor; };
/** The only primary button: where to go next. null when the step has its own (assembly) or a computation is running. */
function useNext(): { label: string; go: () => void; why: string | null } | null {
  const pr = useStore(s => s.project), step = useStore(s => s.step), running = useStore(s => s.running), result = useStore(s => s.result), stale = useStale(), sol = useSolution(), old = stale || !result, none = !ownGear(pr).length ? 'Add at least one device first.' : pr.cables.length ? null : 'Add at least one cable first.';
  if (step === 'devices') return { label: 'Next: cables', go: () => goTo('cables'), why: ownGear(pr).length ? null : 'Add at least one device first.' };
  if (step === 'cables') return { label: 'Next: underside', go: () => goTo('desk'), why: none };
  if (step === 'desk') return { label: old ? 'Route cables' : 'Next: layout', go: () => goTo('layout'), why: none };
  if (running) return null;
  if (old) return { label: 'Route cables', go: () => useStore.getState().solve(), why: none };
  if (!sol) return null;
  return step === 'layout' ? { label: 'Next: parts', go: () => goTo('parts'), why: null } : step === 'parts' ? { label: 'Next: assembly', go: () => goTo('assembly'), why: null } : null;
}
function Foot() {
  const step = useStore(s => s.step), next = useNext(), sol = useSolution(), back = ORDER[ORDER.indexOf(step) - 1]; if (!next && step === 'assembly' && sol) return null;
  return <div className="foot">{next?.why && <p className="note">{next.why}</p>}<div>{back && <button className="second" onClick={() => goTo(back)}>Back</button>}{next && <button className="primary" disabled={!!next.why} onClick={next.go}>{next.label}</button>}</div></div>;
}
function ProjectName() {
  const name = useStore(s => s.project.name), edit = useStore(s => s.edit);
  return <input aria-label="Project name" value={name} size={Math.max(8, name.length)} maxLength={80} onChange={e => edit(p => ({ ...p, name: e.target.value }), 'pname')} />;
}
function History() {
  const past = useStore(s => s.past.length > 0), future = useStore(s => s.future.length > 0), { undo, redo } = useStore.getState();
  return <>{past && <button className="icon" aria-label="Undo" title="Undo" onClick={undo}><Icon n="undo" /></button>}{future && <button className="icon" aria-label="Redo" title="Redo" onClick={redo}><Icon n="redo" /></button>}</>;
}
function Phone({ menu }: { menu: React.ReactNode }) {
  const s = useStore(), step = s.step, form = step === 'devices' || step === 'cables' || step === 'desk';
  if (s.intro) return <div className="phone"><header className="top"><Mark /><strong>{BRAND.name}</strong>{menu}</header><main className="ph-form"><div className="ph-body"><Plan bar={false} /><div className="ph-panel"><Intro /><Credit /></div></div><IntroFoot /></main></div>;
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
  if (warn === 'clash') return <div className="toast ask" role="alert"><span>This desk was also changed in another tab. The version you do not pick stays in the Project menu.</span><div><button className="act" onClick={() => settle(true)}>Keep this one</button><button className="act" onClick={() => settle(false)}>Use the other</button></div></div>;
  const [text, label, go] = warn === 'unsaved' ? ['This browser cannot save your desk. Save it as a file before you close the page.', 'Save project', () => saveProject(useStore.getState().project)] as const
    : warn === 'noroom' ? ['There is no room in this browser to keep your previous desk. Go back to it and save it as a file.', 'Go back', () => useStore.getState().undo()] as const
    : warn === 'nolink' ? ['This browser could not make the link. Save the desk as a file and share that instead.', 'Save project', () => saveProject(useStore.getState().project)] as const
    : warn === 'moved' ? ['The layout you were building could not be found again, so this one is different. Check the parts and steps before you go on.', 'OK', () => {}] as const
    : ['Your last desk is damaged and could not be opened. You can download what is left of it.', 'Download', saveBroken] as const;
  return <div className="toast ask" role="alert"><span>{text}</span><div><button className="act" onClick={() => { go(); close(); }}>{label}</button></div><button className="icon" aria-label="Close" onClick={close}><Icon n="close" /></button></div>;
}
/** The clipboard of the app. After pasting it holds the new piece, so another Ctrl+V puts the next one beside it. */
let clip: Clip | null = null;
/** true: the shortcut was handled. The browser copies selected text. */
function clipboard(key: string): boolean {
  const s = useStore.getState(); if (s.intro) return false;
  if (key === 'c') { const c = String(getSelection() ?? '') ? null : grab(s.project, s.sel); if (c) clip = c; return !!c; }
  if (!clip || s.step === 'parts' || s.step === 'assembly') return false;
  const t = clip.t, r = paste(s.project, clip), sel = { t, id: r.id }; s.edit(() => r.project); const zone = clip.t === 'device' ? clip.o.zone : 'under'; clip = grab(useStore.getState().project, sel);
  s.set({ sel, tool: 'select', ...(s.view === '3d' || zone === 'floor' || zone === 'wall' ? {} : { view: zone === 'top' ? 'top' : 'bottom' }) }); return true;
}
export default function App() {
  const s = useStore(), sol = useSolution(), stale = useStale(), narrow = useNarrow(), [job, setJob] = useState<{ sol: Solution; k: number } | null>(null), [about, setAbout] = useState(false), { set, undo, redo, edit } = useStore.getState();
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
  const old = stale || !s.result, next = useNext(), print = () => { if (sol && !stale && !job) { set({ msg: null }); setJob({ sol, k: 0 }); } }, menu = <Menu print={print} about={() => setAbout(true)} />;
  // a print belongs to one layout: when that changes or disappears, the preparation ends
  const paper = job && job.sol === sol && !stale ? job : null; useEffect(() => { if (!job || paper) return; setJob(null); if (!useStore.getState().msg) set({ msg: 'Printing stopped because the layout changed.' }); }, [job, paper]);
  const full = s.view === '3d' && s.step === 'layout' && !!sol && !stale && !s.running, panel = s.step === 'desk' ? <DeskStep /> : s.step === 'devices' ? <DevicesStep /> : s.step === 'cables' ? <CablesStep /> : s.step === 'assembly' ? <AssemblyPanel /> : <LayoutPanel />;
  return <><div className={`app${narrow ? ' narrow' : ''}`}>
    {narrow ? <Phone menu={menu} /> : <>
      <header className="top"><div className="brand"><Mark /><strong>{BRAND.name}</strong>{!s.intro && <ProjectName />}</div>
        {s.intro ? <span /> : <PhaseNav />}
        <div className="acts"><History />{menu}{(s.step === 'assembly' || s.step === 'parts') && !s.running && !old && sol && <button className="quiet strong" onClick={print}>Print</button>}{next && (full || s.step === 'parts') && <button className="primary" disabled={!!next.why} onClick={next.go}>{next.label}</button>}</div></header>
      <div className={`work${full ? ' full' : ''}`} hidden={s.step === 'parts'}><aside inert={full}><div className="scrolls">{!s.intro && <SubSteps />}<div className="panel" key={s.intro ? 'intro' : s.step}>{s.intro ? <Intro /> : panel}</div><Credit /></div>{s.intro ? <IntroFoot /> : <Foot />}</aside><main><Plan bar={!s.intro} /></main></div>
      {s.step === 'parts' && <main className="scroll"><SubSteps /><PartsPage /></main>}
    </>}
    {s.msg ? <div className="toast" role="status">{s.msg}<button className="icon" aria-label="Close" onClick={() => set({ msg: null })}><Icon n="close" /></button></div>
      : paper ? <div className="toast" role="status">Preparing pictures for print<span className="mono">{Math.round(paper.k * 100)}%</span><button className="act" onClick={() => setJob(null)}>Cancel</button></div> : s.warn && <Warning warn={s.warn} />}
    {about && <About close={() => setAbout(false)} />}<Feedback />
  </div>{paper && createPortal(<PrintSheet sol={paper.sol} step={k => setJob(j => j && { ...j, k })} fail={() => { setJob(null); set({ msg: 'The print could not be prepared. Please try again.' }); }} />, document.body)}</>;
}
