import { create } from 'zustand';
import { BRAND } from '../config/brand';
import { dropRefs, followNames, onWall } from '../data/connect';
import { freshProject, ownGear } from '../data/guide';
import { namesIn } from '../data/names';
import { SAMPLE, isOldSample, sampleProject } from '../data/sample';
import type { WorkerOut } from '../engine/worker';
import type { Device, Lock, Project, Solution, SolveResult } from '../engine/types';
import { decodeProject, readProject } from './io';

export type StepId = 'desk' | 'devices' | 'cables' | 'layout' | 'parts' | 'assembly';
export type View = 'top' | 'bottom' | '3d';
export type Sel = { t: 'device' | 'cable' | 'obstacle' | 'cutout' | 'avoid'; id: string } | { t: 'parts'; ids: string[]; key?: string } | null;
export type Tool = 'select' | 'erase' | 'restore' | 'erase-rect' | 'restore-rect' | 'via' | 'avoid' | 'link';
export type Lang = 'pl' | 'en'; export type Unit = 'mm' | 'in';

interface State {
  project: Project; past: Project[]; future: Project[]; tag: string; tagAt: number;
  step: StepId; view: View; sel: Sel; tool: Tool; stepId: string | null;
  /** czy w kroku Spód blatu widać siatkę do edycji */ mesh: boolean;
  /** ekran powitalny: tylko dla kogoś, kto nie ma jeszcze swojego projektu */ intro: boolean;
  lang: Lang; unit: Unit; lids: boolean; msg: { pl: string; en: string } | null;
  result: SolveResult | null; solvedFor: string | null; variant: number; running: boolean; progress: number;
  edit(f: (p: Project) => Project, tag?: string): void; undo(): void; redo(): void; load(p: Project): void;
  set(q: Partial<State>): void; solve(): void; cancel(): void; mark(key: string, field: 'printed' | 'mounted', n: number): void;
  /** zmienia miejsce urządzenia pod blatem; w kroku Układ od razu układa kable od nowa */ place(id: string, q: Partial<Device>, tag?: string): void;
  addLock(l: Omit<Lock, 'id'>): void; clearLocks(cable?: string): void;
}
const K = BRAND.storageKey;
const read = (k: string) => { try { return localStorage.getItem(`${K}:${k}`); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(`${K}:${k}`, v); } catch { /* prywatny tryb: działamy bez zapisu */ } };
const saved = (() => { const s = read('project'); if (!s) return null; try { return readProject(JSON.parse(s)); } catch { return null; } })();

/** Odcisk danych, które wpływają na układ. Odhaczanie, zmiana nazwy projektu, miejsce siedzenia, blokada sprzętu i pełna lub oszczędna siatka (wynik ma obie) nie unieważniają wyniku. */
export const signature = (p: Project) => { let s = signs.get(p); if (s === undefined) signs.set(p, s = JSON.stringify({ ...p, name: '', progress: null, rules: { ...p.rules, minimalGrid: false }, desk: { ...p.desk, seat: null }, devices: p.devices.map(d => ({ ...d, fixed: false })) })); return s; };
/** Projekt nigdy nie zmienia się w miejscu, więc odcisk liczymy raz na wersję, a nie przy każdym rysowaniu. */
const signs = new WeakMap<Project, string>();
/** Z którego wczytania pochodzi dana wersja projektu. Cofanie nie rusza odhaczonych części, ale tylko w obrębie jednego biurka: po powrocie do poprzedniego wracają jego własne. */
const lines = new WeakMap<Project, object>(), across = (now: Project, to: Project): Project => { const l = lines.get(to), p = lines.get(now) === l ? { ...to, progress: now.progress } : to; if (l) lines.set(p, l); return p; }, keep = (from: Project, to: Project) => { const l = lines.get(from); if (l) lines.set(to, l); };
let worker: Worker | null = null;
export const newId = (pre: string, taken: { id: string }[]) => { let n = taken.length + 1; while (taken.some(q => q.id === `${pre}${n}`)) n++; return `${pre}${n}`; };

const lang0: Lang = (read('lang') as Lang) || (navigator.language.startsWith('pl') ? 'pl' : 'en');
const STEPS: readonly StepId[] = ['devices', 'cables', 'desk', 'layout', 'parts', 'assembly'];
/** Wracamy tam, gdzie ktoś skończył. Bez kabli nie ma czego układać, więc zaczynamy od sprzętu. */
const step0: StepId = !saved ? 'devices' : (s => (s && (saved.cables.length || s === 'devices') ? s : ownGear(saved).length && saved.cables.length ? 'layout' : 'devices'))(STEPS.find(k => k === read('step')));
export const useStore = create<State>((set, get) => ({
  project: saved ?? freshProject(lang0), past: [], future: [], tag: '', tagAt: 0,
  step: step0, view: step0 === 'devices' || step0 === 'cables' ? 'top' : 'bottom', sel: null, tool: 'select', stepId: null, mesh: false, intro: !read('intro') && !(saved && (saved.cables.length || ownGear(saved).length)),
  lang: lang0, unit: (read('unit') as Unit) || 'mm', lids: true, msg: null,
  result: null, solvedFor: null, variant: 0, running: false, progress: 0,
  edit(f, tag = '') {
    const s = get(), q = dropRefs(s.project, followNames(s.project, f(s.project))), n = q.desk === s.project.desk ? q : onWall(q); if (n === s.project) return;
    // przeciąganie i pisanie w jednym polu to jeden krok cofania
    const merge = tag !== '' && tag === s.tag && Date.now() - s.tagAt < 1200;
    keep(s.project, n); set({ project: n, past: merge ? s.past : [...s.past.slice(-99), s.project], future: [], tag, tagAt: Date.now() });
  },
  undo() { const s = get(), p = s.past[s.past.length - 1]; if (p) set({ project: across(s.project, p), past: s.past.slice(0, -1), future: [s.project, ...s.future], tag: '', sel: null, msg: null }); },
  redo() { const s = get(), p = s.future[0]; if (p) set({ project: across(s.project, p), past: [...s.past, s.project], future: s.future.slice(1), tag: '', sel: null, msg: null }); },
  load(p) { const s = get(); s.cancel(); lines.set(p, {}); set({ project: p, past: [...s.past.slice(-99), s.project], future: [], tag: '', sel: null, result: null, solvedFor: null, variant: 0, stepId: null }); s.set({ intro: false }); },
  set(q) { set(q); if (q.lang) { write('lang', q.lang); document.documentElement.lang = q.lang; } if (q.unit) write('unit', q.unit); if (q.intro === false) write('intro', '1'); },
  solve() {
    get().cancel(); const p = get().project, sig = signature(p);
    worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
    const { step, view } = get(), stay = step === 'layout' || step === 'parts' || step === 'assembly';
    set({ running: true, progress: 0, step: stay ? step : 'layout', view: stay ? view : 'bottom', sel: null, tool: 'select' });
    const stop = () => { worker?.terminate(); worker = null; };
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      if (e.data.type === 'progress') set({ progress: e.data.value });
      else if (e.data.type === 'done') { stop(); set({ running: false, result: e.data.result, solvedFor: sig, variant: 0 }); }
      else { stop(); set({ running: false, msg: { pl: `Obliczenia przerwał błąd: ${e.data.message}. Cofnij ostatnią zmianę i spróbuj ponownie.`, en: `The calculation hit an error: ${e.data.message}. Undo the last change and try again.` } }); }
    };
    worker.onerror = () => { stop(); set({ running: false, msg: { pl: 'Nie udało się uruchomić obliczeń. Odśwież stronę.', en: 'The calculation could not start. Reload the page.' } }); };
    worker.postMessage(p);
  },
  cancel() { worker?.terminate(); worker = null; if (get().running) set({ running: false }); },
  mark(key, field, n) { const p = get().project, o = p.progress[key] ?? { printed: 0, mounted: 0 }, q = { ...p, progress: { ...p.progress, [key]: { ...o, [field]: Math.max(0, n) } } }; keep(p, q); set({ project: q }); },
  place(id, q, tag = '') {
    // zablokowana cała trasa nie pasuje do urządzenia w nowym miejscu
    const own = new Set(get().project.cables.filter(c => c.from.device === id || c.to.device === id).map(c => c.id));
    get().edit(p => ({ ...p, devices: p.devices.map(d => (d.id === id ? { ...d, ...q } : d)), locks: p.locks.filter(l => l.kind !== 'cable' || !l.cables.some(c => own.has(c))) }), tag && id + tag);
    if (get().step === 'layout') { get().solve(); set({ sel: { t: 'device', id } }); }
  },
  addLock(l) {
    const s = get(), sol = s.result?.solutions[s.variant]; if (!sol) return;
    s.edit(p => {
      const hit = (o: Lock) => o.cables.some(c => l.cables.includes(c)) && (l.kind === 'cable' || o.kind === 'cable' || o.w !== l.w);
      return { ...p, devices: pinned(p, sol), locks: [...p.locks.filter(o => !hit(o)), { ...l, id: newId('l', p.locks) }] };
    });
  },
  clearLocks(cable) { get().edit(p => ({ ...p, locks: cable ? p.locks.filter(l => !l.cables.includes(cable)) : [] })); },
}));
/** Blokada trasy ma sens tylko razem z urządzeniami w tych samych miejscach. */
const pinned = (p: Project, s: Solution) => p.devices.map(d => { const q = d.zone === 'under' && !d.pinned ? s.devices.find(x => x.id === d.id) : null; return q ? { ...d, pinned: true, x: q.rect.x, y: q.rect.y, rot: q.rot } : d; });

let last: Project | null = null, lastStep: StepId | null = null;
let saving: ReturnType<typeof setTimeout> | 0 = 0;
const flush = () => { if (saving) { clearTimeout(saving); saving = 0; write('project', JSON.stringify(last)); } };
/** Zapis czeka na chwilę spokoju, żeby nie wstrzymywać przeciągania. Zamknięcie lub schowanie karty zapisuje od razu. */
useStore.subscribe(s => { if (s.step !== lastStep) { lastStep = s.step; write('step', s.step); } if (s.project !== last) { last = s.project; clearTimeout(saving); saving = setTimeout(flush, 250); } });
if (typeof document !== 'undefined') { addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); }

/** Układ z siatką wybraną w projekcie. Gdy tej drugiej nie ma, zostaje policzona. */
export const withGrid = (s: Solution, lean: boolean): Solution => (s.lean === lean ? s : s.twin ?? s);
export const useSolution = () => useStore(s => { const v = s.result?.solutions[s.variant]; return v ? withGrid(v, s.project.rules.minimalGrid) : null; });
export const useStale = () => { const p = useStore(s => s.project), f = useStore(s => s.solvedFor); return f !== null && signature(p) !== f; };

/** Wczytuje przykład i zapamiętuje jego wersję, żeby przeróbek użytkownika nie brać później za stary przykład. */
export const openSample = () => { const s = useStore.getState(); write('sample', SAMPLE); s.load(namesIn(s.lang, sampleProject())); };

export async function start() {
  const s = useStore.getState(); document.documentElement.lang = s.lang;
  const m = location.hash.match(/^#p=(.+)$/);
  if (m) {
    try { const p = await decodeProject(m[1]); s.load(p); s.set({ step: p.cables.length ? 'layout' : 'devices', view: p.cables.length ? 'bottom' : 'top' }); s.set({ msg: { pl: 'Otwarto projekt z linku. Poprzedni wróci po naciśnięciu Cofnij.', en: 'Opened the project from the link. Undo brings back your previous one.' } }); }
    catch { s.set({ msg: { pl: 'Link jest uszkodzony lub niepełny. Pokazuję Twój ostatni projekt.', en: 'The link is damaged or incomplete. Showing your last project.' } }); }
    history.replaceState(null, '', location.pathname + location.search);
  } else if (isOldSample(s.project) && read('sample') !== SAMPLE) {
    // raz: kto po Cofnij woli stary przykład, ten go zachowa
    openSample();
    s.set({ msg: { pl: 'Przykładowe biurko ma nową wersję. Poprzednia wróci po naciśnięciu Cofnij.', en: 'The example desk has a new version. Undo brings back the previous one.' } });
  }
  // w krokach z formularzem nic nie liczymy, dopóki ktoś nie poprosi o układ
  if (['layout', 'parts', 'assembly'].includes(useStore.getState().step)) useStore.getState().solve();
}
