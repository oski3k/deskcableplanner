import { create } from 'zustand';
import { dropRefs, fitDesk, followNames, onWall } from '../data/connect';
import { freshProject, ownGear, routable } from '../data/guide';
import { SAMPLE, creatorProject, isOldSample, sampleProject } from '../data/sample';
import { isOldTick, isStep, layoutPrint } from '../engine/imprint';
import { wired } from '../engine/outlets';
import type { WorkerOut } from '../engine/worker';
import type { Device, Lock, Project, Solution, SolveResult } from '../engine/types';
import { forget, readyExample, recall, remember } from './cache';
import { decodeProject, readProject } from './io';
import { firstLang, setLang } from '../i18n/lang';
import type { Lang } from '../i18n/both';
import { keyOf, mark as newMark, read, relabel, seal, setAside, shelf, shelve, stampOf, unshelve, write, type From, type Kept } from './shelf';
import { both, nom } from '../i18n/both';

export type StepId = 'desk' | 'devices' | 'cables' | 'layout' | 'parts' | 'assembly';
export type View = 'top' | 'bottom' | '3d';
export type Sel = { t: 'device' | 'cable' | 'obstacle' | 'cutout' | 'avoid'; id: string } | { t: 'parts'; ids: string[]; key?: string } | null;
export type Tool = 'select' | 'erase' | 'restore' | 'erase-rect' | 'restore-rect' | 'via' | 'avoid' | 'link';
export type Unit = 'mm' | 'in';
/** Matters waiting for the user, so they do not disappear by themselves: unsaved: the browser does not save the project; noroom: the previous desk did not fit on the shelf; unreadable: the last save is damaged; clash: another tab saved a different version; moved: after opening a project the layout for which something was ticked is missing; nolink: the browser cannot make a link. */
export type Warn = 'unsaved' | 'noroom' | 'unreadable' | 'clash' | 'moved' | 'nolink';

interface State {
  project: Project; past: Project[]; future: Project[]; tag: string; tagAt: number;
  step: StepId; view: View; sel: Sel; tool: Tool; stepId: string | null;
  /** whether the grid is shown for editing in the Desk underside step */ mesh: boolean;
  /** the welcome screen: only for someone who does not have their own project yet */ intro: boolean;
  unit: Unit; /** the language on the screen; the project does not depend on it */ lang: Lang; lids: boolean; msg: string | null; warn: Warn | null;
  result: SolveResult | null; solvedFor: string | null; variant: number; running: boolean; progress: number;
  edit(f: (p: Project) => Project, tag?: string): void; undo(): void; redo(): void; /** Opens another desk. true: the previous one is now on the shelf. */ load(p: Project, line?: string, from?: From | null): boolean;
  set(q: Partial<State>): void; solve(): void; cancel(): void; /** the choice of variant, remembered in the project */ choose(i: number): void; mark(key: string, field: 'printed' | 'mounted', n: number): void;
  /** changes the place of a device under the desktop; in the Layout step it lays the cables out again at once */ place(id: string, q: Partial<Device>, tag?: string): void;
  /** Enters the owned lengths of cables and lays out again at once. One Undo step, also when two cables are swapped. */ own(q: Record<string, number | null>, msg?: string): void;
  addLock(l: Omit<Lock, 'id'>): void; clearLocks(cable?: string): void;
}
const lang0 = firstLang(read('lang')); setLang(lang0);
const raw0 = read('project'), lost0: string[] = [], saved = (() => { if (!raw0) return null; try { return readProject(JSON.parse(raw0), lost0); } catch { return null; } })();
if (raw0 && !saved) setAside(raw0);

/** Fingerprint of the data that affects the layout. Ticking, the choice of variant, renaming the project, the seat position, a device lock and the full or minimal grid (the result has both) do not invalidate the result. */
export const signature = (p: Project) => { let s = signs.get(p); if (s === undefined) signs.set(p, s = JSON.stringify({ ...p, name: '', progress: null, chosen: undefined, built: undefined, rules: { ...p.rules, minimalGrid: false }, desk: { ...p.desk, seat: null }, devices: p.devices.map(d => ({ ...d, fixed: false })) })); return s; };
/** A project never changes in place, so the fingerprint is computed once per version rather than at every render. */
const signs = new WeakMap<Project, string>();
/** The same fingerprint after passing through a save: the order of fields and the defaults are as after a page refresh. */
const savedAs = (p: Project) => signature(readProject(JSON.parse(JSON.stringify(p))));
/** Projects from a link or file that nobody has changed yet. Every change makes a new version, and that one has no mark. */
const origin = new WeakMap<Project, From>(), tag = (p: Project, from?: From | null) => { if (from) origin.set(p, from); else origin.delete(p); return p; };
/** Which load a given version of the project comes from. Undo leaves the ticked parts alone, but only within one desk: on returning to the previous desk its own come back. */
const lines = new WeakMap<Project, string>(), across = (now: Project, to: Project): Project => { const l = lines.get(to), p = lines.get(now) === l ? { ...to, progress: now.progress, built: now.built, /* the choice of variant belongs to the data it was computed for */ chosen: signature(now) === signature(to) ? now.chosen : to.chosen } : to; if (l) lines.set(p, l); if (p.progress === to.progress) tag(p, origin.get(to)); return p; }, keep = (from: Project, to: Project) => { const l = lines.get(from); if (l) lines.set(to, l); };
/** The version of the project for which the layout from `built` was made, ticked now or before a refresh: the way back to it. */
let site: Project | null = null;
/** Fingerprint of the project right after opening, until the first computation. */
let opened: string | null = null;
const at = (r: SolveResult, layout?: string) => (layout ? r.solutions.findIndex(s => layoutPrint(s) === layout) : -1);
/** The variant chosen by the person, then the one being built, and finally the best one. */
const pick = (r: SolveResult, p: Project) => { const i = at(r, p.chosen); return Math.max(0, i < 0 ? at(r, p.built?.layout) : i); };
/** turn: number of the request. A read from the cache ends later, so it checks whether someone has replaced or stopped it in the meantime. */
let worker: Worker | null = null, turn = 0;
export const newId = (pre: string, taken: { id: string }[]) => { let n = taken.length + 1; while (taken.some(q => q.id === `${pre}${n}`)) n++; return `${pre}${n}`; };

const LATE: readonly StepId[] = ['layout', 'parts', 'assembly'];
/** Without the user's own devices there is no layout, so later steps go back to devices. */
const home = (p: Project, step: StepId) => (LATE.includes(step) && !routable(p) ? { step: 'devices', view: 'top' } as const : {});
const STEPS: readonly StepId[] = ['devices', 'cables', 'desk', 'layout', 'parts', 'assembly'];
/** Return to where the person left off. Without cables there is nothing to lay out, so start with devices. */
const step0: StepId = !saved ? 'devices' : (s => (s && (LATE.includes(s) ? routable(saved) : saved.cables.length || s === 'devices') ? s : routable(saved) ? 'layout' : 'devices'))(STEPS.find(k => k === read('step')));
const project0 = saved ?? freshProject(); opened = signature(project0); if (saved) tag(saved, stampOf(raw0).from); lines.set(project0, saved ? stampOf(raw0).line : newMark());
export const useStore = create<State>((set, get) => ({
  project: project0, past: [], future: [], tag: '', tagAt: 0,
  step: step0, view: step0 === 'devices' || step0 === 'cables' ? 'top' : 'bottom', sel: null, tool: 'select', stepId: null, mesh: false, intro: !read('intro') && !(saved && (saved.cables.length || ownGear(saved).length)),
  unit: (read('unit') as Unit) || 'mm', lang: lang0, lids: false, msg: null, warn: raw0 && !saved ? 'unreadable' : null,
  result: null, solvedFor: null, variant: 0, running: false, progress: 0,
  edit(f, tag = '') {
    const s = get(), q = onWall(dropRefs(s.project, followNames(s.project, f(s.project)))), moved = q.desk !== s.project.desk; if (q === s.project) return;
    // dragging and typing in one field are a single undo step
    const merge = tag !== '' && tag === s.tag && Date.now() - s.tagAt < 1200, fit = moved ? fitDesk(q, merge ? s.past[s.past.length - 1] : undefined) : null, n = fit?.project ?? q;
    keep(s.project, n); set({ project: n, past: merge ? s.past : [...s.past.slice(-99), s.project], future: [], tag, tagAt: Date.now(), ...(fit && (fit.note || merge) ? { msg: fit.note || null } : {}) });
  },
  undo() { const s = get(), p = s.past[s.past.length - 1]; if (p) set({ project: across(s.project, p), past: s.past.slice(0, -1), future: [s.project, ...s.future], tag: '', sel: null, msg: null, ...home(p, s.step) }); },
  redo() { const s = get(), p = s.future[0]; if (p) set({ project: across(s.project, p), past: [...s.past, s.project], future: s.future.slice(1), tag: '', sel: null, msg: null, ...home(p, s.step) }); },
  load(p, line = newMark(), from = 'file') { const s = get(); s.cancel(); left = false; tag(p, from); lines.set(p, line); opened = signature(p); set({ project: p, past: [...s.past.slice(-99), s.project], future: [], tag: '', sel: null, result: null, solvedFor: null, variant: 0, stepId: null, ...home(p, s.step) }); s.set({ intro: false }); return left; },
  set(q) { if (q.lang) { setLang(q.lang); write('lang', q.lang); } set(q); if (q.unit) write('unit', q.unit); if (q.intro === false) write('intro', '1'); },
  solve() {
    get().cancel(); const p = get().project, sig = signature(p), job = turn;
    const { step, view } = get(), stay = step === 'layout' || step === 'parts' || step === 'assembly';
    set({ running: true, progress: 0, step: stay ? step : 'layout', view: stay ? view : 'bottom', sel: null, tool: 'select' });
    const stop = () => { worker?.terminate(); worker = null; };
    const done = (result: SolveResult) => {
      const now = get().project, found = at(result, now.built?.layout) >= 0, same = signature(now) === sig, lost = opened === sig && !!now.built && !found && !now.built.gone; opened = null;
      if (found && same) site = now;
      // a missing layout is mentioned once, and not at all after the user changes the desk: that can be seen in Assembly
      if (now.built && same && !found !== !!now.built.gone) { const { gone: _, ...b } = now.built, q = tag({ ...now, built: found ? b : { ...b, gone: true as const } }, origin.get(now)); keep(now, q); if (found) site = q; set({ project: q }); }
      // a step opened on the previous result could mean something else, so Assembly chooses it again
      set({ running: false, stepId: null, result, solvedFor: sig, variant: pick(result, now), ...(lost && !get().warn ? { warn: 'moved' } as const : {}) });
    };
    const count = () => {
      worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<WorkerOut>) => {
        if (e.data.type === 'progress') set({ progress: e.data.value });
        else if (e.data.type === 'done') { stop(); done(e.data.result); void remember(savedAs(p), e.data.result); }
        else { stop(); set({ running: false, msg: both(`The calculation hit an error: ${e.data.message}. Undo the last change and try again.`, `Obliczenia przerwał błąd: ${e.data.message}. Cofnij ostatnią zmianę i spróbuj ponownie.`) }); }
      };
      worker.onerror = () => { stop(); set({ running: false, msg: both('The calculation could not start. Reload the page.', 'Nie udało się uruchomić obliczeń. Odśwież stronę.') }); };
      worker.postMessage(p);
    };
    const key = savedAs(p), old = (key === savedAs(sampleProject()) && readyExample()) || recall(key); if (!old) count(); else void old.then(r => { if (job === turn) { if (r) done(r); else count(); } });
  },
  cancel() { turn++; worker?.terminate(); worker = null; if (get().running) set({ running: false }); },
  choose(i) {
    const s = get(), sol = s.result?.solutions[i]; if (!sol) return; const p = s.project, chosen = layoutPrint(sol);
    // merely viewing a variant of someone else's project does not make it the user's own work
    if (p.chosen !== chosen && s.solvedFor === signature(p)) { const q = tag({ ...p, chosen }, origin.get(p)); keep(p, q); set({ project: q }); }
    set({ variant: i, sel: null, stepId: null });
  },
  mark(key, field, n) {
    const s = get(), p = s.project, o = p.progress[key] ?? { printed: 0, mounted: 0 }, step = isStep(key), sol = n > 0 && s.solvedFor === signature(p) ? s.result?.solutions[s.variant] : null;
    // the first step ticked the new way settles the matter of old ticks
    const was = step && n > 0 ? Object.fromEntries(Object.entries(p.progress).filter(([k]) => !k.startsWith('krok:')).map(([k, v]) => [k, isOldTick(k, v) ? { ...v, mounted: 0 } : v])) : p.progress, q: Project = { ...p, progress: { ...was, [key]: { ...o, [field]: Math.max(0, n) } } };
    // the layout being built is given by the steps and, until one is ticked, also by the printed parts
    if (sol && (step || !Object.entries(p.progress).some(([k, v]) => isStep(k) && v.mounted))) { q.chosen = layoutPrint(sol); q.built = { layout: q.chosen, lean: withGrid(sol, p.rules.minimalGrid).lean }; site = q; }
    keep(p, q); set({ project: q });
  },
  place(id, q, tag = '') {
    // a locked whole route does not fit a device in a new place
    const own = new Set(get().project.cables.filter(c => c.from.device === id || c.to.device === id).map(c => c.id));
    get().edit(p => ({ ...p, devices: p.devices.map(d => (d.id === id ? { ...d, ...q } : d)), locks: p.locks.filter(l => l.kind !== 'cable' || !l.cables.some(c => own.has(c))) }), tag && id + tag);
    if (get().step === 'layout') { get().solve(); set({ sel: { t: 'device', id } }); }
  },
  own(q, msg) {
    const { sel } = get(); get().edit(p => ({ ...p, cables: p.cables.map(c => (c.id in q ? { ...c, owned: q[c.id] } : c)) }));
    get().solve(); set({ ...(get().step === 'layout' ? { sel } : {}), ...(msg ? { msg } : {}) });
  },
  addLock(l) {
    const s = get(), sol = s.result?.solutions[s.variant]; if (!sol) return;
    s.edit(p => {
      const hit = (o: Lock) => o.cables.some(c => l.cables.includes(c)) && (l.kind === 'cable' || o.kind === 'cable' || o.w !== l.w);
      return { ...wired(p, sol), devices: pinned(p, sol), locks: [...p.locks.filter(o => !hit(o)), { ...l, id: newId('l', p.locks) }] };
    });
  },
  clearLocks(cable) { get().edit(p => ({ ...p, locks: cable ? p.locks.filter(l => !l.cables.includes(cable)) : [] })); },
}));
/** A route lock makes sense only with the devices in the same places. */
const pinned = (p: Project, s: Solution) => p.devices.map(d => { const q = d.zone === 'under' && !d.pinned ? s.devices.find(x => x.id === d.id) : null; return q ? { ...d, pinned: true, x: q.rect.x, y: q.rect.y, rot: q.rot } : d; });

/** last: the version the save saw. rev: stamp of the last save this tab knows. touched: this tab has changed something since loading. fork: when another tab saved a different version, ours waits on the shelf under this stamp until the user chooses. */
let last = project0, lastStep: StepId | null = null, rev = stampOf(raw0).rev, touched = false, fork: string | null = null, left = false;
let saving: ReturnType<typeof setTimeout> | 0 = 0;
const later = () => { clearTimeout(saving); saving = setTimeout(flush, 250); };
const print = (p: Project) => JSON.stringify(readProject(JSON.parse(JSON.stringify(p))));
/** Whether there is anything to protect: the untouched example and the empty starting desk can always be opened again. Nor is an untouched project from a link: a foreign site could push the user's work off the shelf with such ones. */
const own = (p: Project) => { if (origin.get(p) === 'link') return false; const s = print({ ...p, chosen: undefined }); return s !== print(sampleProject()) && s !== print(creatorProject()) && s !== print(freshProject()); };
const keepOld = (line: string, p: Project) => { if (!own(p)) return false; const ok = shelve(line, p, origin.get(p)); if (ok === false) useStore.setState({ warn: 'noroom' }); return !!ok; };
let told = false;
const stamp = (rev: string) => { const from = origin.get(last); return { rev, line: lines.get(last)!, ...(from ? { from } : {}) }; };
function flush() {
  if (!saving) return; clearTimeout(saving); saving = 0;
  if (fork) { keepOld(fork, last); useStore.setState({ warn: 'clash', msg: null }); return; }
  // a tab put to sleep by the browser may not have received the message about a newer save, so ask the storage right before our own
  const raw = read('project'); if (raw && stampOf(raw).rev !== rev) { clash(raw); return; }
  const next = newMark(); if (write('project', seal(last, stamp(next)))) rev = next; else if (!told) { told = true; useStore.setState({ warn: 'unsaved', msg: null }); }
}
/** Two tabs changed the project independently. The save stays as it is, our version goes to the shelf, and the user chooses. */
function clash(raw: string) {
  clearTimeout(saving); saving = 0; const s = stampOf(raw); if (raw === seal(last, s)) { rev = s.rev; return; }
  fork = newMark(); keepOld(fork, last); useStore.setState({ warn: 'clash', msg: null });
}
/** Takes the version saved by another tab. */
function adopt(raw: string) {
  const s = stampOf(raw), st = useStore.getState(), line = lines.get(last)!; let p: Project; try { p = tag(readProject(JSON.parse(raw)), s.from); } catch { return false; }
  // the other tab shelves the desk it leaves by itself and has its newer version
  if (s.line !== line && !shelf().some(k => k.id === line)) keepOld(line, last);
  const same = signature(p) === signature(last), was = last; lines.set(p, s.line); rev = s.rev; touched = false; last = p; if (!same) st.cancel();
  useStore.setState({ project: p, past: [...st.past.slice(-99), was], future: [], tag: '', sel: null, stepId: null, intro: st.intro && !p.cables.length && !ownGear(p).length, ...(s.line !== line ? { result: null, solvedFor: null, variant: 0 } : {}), ...(same && st.result && st.solvedFor === signature(p) ? { variant: pick(st.result, p) } : {}), ...(!p.cables.length && st.step !== 'devices' ? { step: 'devices', view: 'top' } as const : home(p, st.step)), msg: both('Updated with the changes from your other tab.', 'Wczytano zmiany z drugiej karty.') });
  return true;
}
/** Another tab saved something. Its version comes from ours, because every tab checks the storage before saving, so without unsaved changes of our own it can simply be taken. Replacing the whole desk with another is asked about when someone was working in this tab. */
const heard = (raw: string | null) => { if (!raw || fork) return; const s = stampOf(raw); if (s.rev === rev) return; if (!saving && (s.line === lines.get(last) || !touched)) adopt(raw); else clash(raw); };
/** The answer to `clash`. The other version stays on the shelf. */
export function settle(mine: boolean) {
  const raw = read('project'), line = lines.get(last)!, id = fork; useStore.setState({ warn: null }); if (!id) return;
  if (!mine && raw) { flush(); fork = null; if (adopt(raw)) return; }
  if (raw) { const s = stampOf(raw); rev = s.rev; try { keepOld(s.line === line ? newMark() : s.line, tag(readProject(JSON.parse(raw)), s.from)); } catch { /* an unreadable version cannot be shelved */ } }
  fork = null; unshelve(id); later(); flush();
}
/** Saving waits for a quiet moment so that it does not hold up dragging. Closing or hiding the tab saves at once. It saves only a change of the project, and the desk being left goes to the shelf first. */
useStore.subscribe(s => {
  if (s.step !== lastStep) { lastStep = s.step; write('step', s.step); }
  if (s.project === last) return; const from = last, line = lines.get(from)!; last = s.project; touched = true; later(); if (line !== lines.get(last)) left = keepOld(line, from);
});
if (typeof document !== 'undefined') {
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else heard(read('project')); });
  addEventListener('storage', e => { if (e.key === keyOf('project')) heard(e.newValue); });
}
/** Previous desks, without the one that is open. */
export const earlier = () => { const id = lines.get(useStore.getState().project); return shelf().filter(k => k.id !== id); };
/** Opens a desk from the shelf. Returns the names of cables that could not be read. Throws when the save is unreadable. */
export function reopen(k: Kept) { const lost: string[] = [], p = readProject(k.project, lost), id = newMark(); /* a new stamp, because the undo history may hold older versions of this desk */ relabel(k.id, id); useStore.getState().load(p, id, k.from ?? null); return lost; }

/** The layout with the grid chosen in the project. When the other one does not exist, the computed one stays. */
export const withGrid = (s: Solution, lean: boolean): Solution => (s.lean === lean ? s : s.twin ?? s);
export const useSolution = () => useStore(s => { const v = s.result?.solutions[s.variant]; return v ? withGrid(v, s.project.rules.minimalGrid) : null; });
export const useStale = () => { const p = useStore(s => s.project), f = useStore(s => s.solvedFor); return f !== null && signature(p) !== f; };

/** Where to take the layout for which something was last ticked: from the variants on the screen or from an earlier version of the desk. null: it no longer exists. */
const trail = (s: State): number | Project | null => {
  const b = s.project.built; if (!b) return null; const i = s.result && s.solvedFor === signature(s.project) ? at(s.result, b.layout) : -1; if (i >= 0) return i;
  return site && site.built?.layout === b.layout && lines.get(site) === lines.get(s.project) ? site : null;
};
/** A layout that crashed the view must not come back from the cache after a refresh. */
export const dropResult = () => forget(savedAs(useStore.getState().project));
export const useWayBack = () => useStore(s => trail(s) !== null);
/** Returns to the layout being built. Undo restores the desk changes made on the way. */
export function backToBuilt() {
  const s = useStore.getState(), b = s.project.built, t = trail(s); if (!b || t === null) return;
  if (typeof t === 'number') { s.choose(t); if (s.project.rules.minimalGrid !== b.lean) s.edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: b.lean } })); return; }
  const p: Project = { ...t, name: s.project.name, progress: s.project.progress, built: b, chosen: b.layout, rules: { ...t.rules, minimalGrid: b.lean } }; keep(s.project, p);
  useStore.setState({ project: p, past: [...s.past.slice(-99), s.project], future: [], tag: '', sel: null, stepId: null }); useStore.getState().solve();
}

/** Loads the example and remembers its version, so that the user's modifications are not later taken for the old example. */
export const openSample = () => { write('sample', SAMPLE); return useStore.getState().load(sampleProject()); };
/** Opens the creator's desk. */
export const openCreator = () => useStore.getState().load(creatorProject());

export const KEPT = both('Your previous desk is in the Project menu.', 'Poprzednie biurko znajdziesz w menu Projekt.');
/** What to say about the cables that `readProject` rejected. */
export const leftOut = (lost: string[]) => (lost.length ? both(`Left out ${lost.length === 1 ? 'a cable' : `${lost.length} cables`} with a missing device or port: ${lost.slice(0, 3).join(', ')}${lost.length > 3 ? '…' : ''}.`, `Pominięto kable bez urządzenia lub portu (${lost.length}): ${lost.slice(0, 3).map(nom).join(', ')}${lost.length > 3 ? '…' : ''}.`) : '');

/** A project from a link, at start and after a link is pasted in an open tab. true: another desk was opened. */
async function openLink() {
  const m = location.hash.match(/^#p=(.+)$/), s = useStore.getState(); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const lost: string[] = [], p = await decodeProject(m[1], lost), bare = (q: Project) => print({ ...q, progress: {}, chosen: undefined, built: undefined });
    // the same link opened a second time: the ticked parts stay
    if (bare(p) === bare(useStore.getState().project)) { s.set({ intro: false, msg: both('This link holds the desk you already have open.', 'Ten link prowadzi do biurka, które masz już otwarte.') }); return false; }
    const kept = s.load(p, undefined, 'link'); s.set({ step: routable(p) ? 'layout' : 'devices', view: routable(p) ? 'bottom' : 'top', msg: [both('Opened the project from the link.', 'Otwarto projekt z linku.'), leftOut(lost), kept ? KEPT : ''].filter(Boolean).join(' ') }); return true;
  } catch { s.set({ msg: both('The link is damaged or incomplete. Showing your last project.', 'Link jest uszkodzony lub niepełny. Oto Twój ostatni projekt.') }); return false; }
}
const solveLate = () => { const s = useStore.getState(); if (LATE.includes(s.step) && routable(s.project)) s.solve(); };
export async function start() {
  const s = useStore.getState();
  addEventListener('hashchange', () => void openLink().then(ok => { if (ok) solveLate(); }));
  // the missing ones will not come back, so save the project without them and mention it once
  if (lost0.length) { later(); s.set({ msg: leftOut(lost0) }); }
  if (/^#p=./.test(location.hash)) await openLink();
  else if (isOldSample(s.project) && read('sample') !== SAMPLE) {
    // once: whoever prefers the old example will find it on the shelf
    const kept = openSample();
    s.set({ msg: `${both('The example desk has a new version.', 'Przykładowe biurko ma nową wersję.')}${kept ? both(' Your previous one is in the Project menu.', ' Poprzednią znajdziesz w menu Projekt.') : ''}` });
  }
  // in the steps with a form nothing is computed until someone asks for a layout
  solveLate();
}
