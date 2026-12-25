import { create } from 'zustand';
import { dropRefs, followNames, onWall } from '../data/connect';
import { arrangeIssues, resettle } from '../engine/arrange';
import { freshProject, ownGear } from '../data/guide';
import { SAMPLE, isOldSample, sampleProject } from '../data/sample';
import type { WorkerOut } from '../engine/worker';
import type { Device, Lock, Project, Solution, SolveResult } from '../engine/types';
import { decodeProject, readProject } from './io';
import { keyOf, mark as newMark, read, relabel, seal, setAside, shelf, shelve, stampOf, unshelve, write, type From, type Kept } from './shelf';

export type StepId = 'desk' | 'devices' | 'cables' | 'layout' | 'parts' | 'assembly';
export type View = 'top' | 'bottom' | '3d';
export type Sel = { t: 'device' | 'cable' | 'obstacle' | 'cutout' | 'avoid'; id: string } | { t: 'parts'; ids: string[]; key?: string } | null;
export type Tool = 'select' | 'erase' | 'restore' | 'erase-rect' | 'restore-rect' | 'via' | 'avoid' | 'link';
export type Unit = 'mm' | 'in';
/** Sprawy, które czekają na użytkownika, więc nie znikają same: unsaved: przeglądarka nie zapisuje projektu; noroom: poprzednie biurko nie zmieściło się na półce; unreadable: ostatni zapis jest uszkodzony; clash: inna karta zapisała inną wersję. */
export type Warn = 'unsaved' | 'noroom' | 'unreadable' | 'clash';

interface State {
  project: Project; past: Project[]; future: Project[]; tag: string; tagAt: number;
  step: StepId; view: View; sel: Sel; tool: Tool; stepId: string | null;
  /** czy w kroku Spód blatu widać siatkę do edycji */ mesh: boolean;
  /** ekran powitalny: tylko dla kogoś, kto nie ma jeszcze swojego projektu */ intro: boolean;
  unit: Unit; lids: boolean; msg: string | null; warn: Warn | null;
  result: SolveResult | null; solvedFor: string | null; variant: number; running: boolean; progress: number;
  edit(f: (p: Project) => Project, tag?: string): void; undo(): void; redo(): void; /** Otwiera inne biurko. true: poprzednie leży teraz na półce. */ load(p: Project, line?: string, from?: From | null): boolean;
  set(q: Partial<State>): void; solve(): void; cancel(): void; mark(key: string, field: 'printed' | 'mounted', n: number): void;
  /** zmienia miejsce urządzenia pod blatem; w kroku Układ od razu układa kable od nowa */ place(id: string, q: Partial<Device>, tag?: string): void;
  /** po zatwierdzeniu nowych wymiarów blatu: układa sprzęt od nowa w tym samym kroku cofania, co zmiana od wersji `from` */ refit(from: Project): void;
  addLock(l: Omit<Lock, 'id'>): void; clearLocks(cable?: string): void;
}
const raw0 = read('project'), lost0: string[] = [], saved = (() => { if (!raw0) return null; try { return readProject(JSON.parse(raw0), lost0); } catch { return null; } })();
if (raw0 && !saved) setAside(raw0);

/** Odcisk danych, które wpływają na układ. Odhaczanie, zmiana nazwy projektu, miejsce siedzenia, blokada sprzętu i pełna lub oszczędna siatka (wynik ma obie) nie unieważniają wyniku. */
export const signature = (p: Project) => { let s = signs.get(p); if (s === undefined) signs.set(p, s = JSON.stringify({ ...p, name: '', progress: null, rules: { ...p.rules, minimalGrid: false }, desk: { ...p.desk, seat: null }, devices: p.devices.map(d => ({ ...d, fixed: false })) })); return s; };
/** Projekt nigdy nie zmienia się w miejscu, więc odcisk liczymy raz na wersję, a nie przy każdym rysowaniu. */
const signs = new WeakMap<Project, string>();
/** Projekty z linku lub pliku, których nikt jeszcze nie zmienił. Każda zmiana tworzy nową wersję, a ta znaku nie ma. */
const origin = new WeakMap<Project, From>(), tag = (p: Project, from?: From | null) => { if (from) origin.set(p, from); else origin.delete(p); return p; };
/** Z którego wczytania pochodzi dana wersja projektu. Cofanie nie rusza odhaczonych części, ale tylko w obrębie jednego biurka: po powrocie do poprzedniego wracają jego własne. */
const lines = new WeakMap<Project, string>(), across = (now: Project, to: Project): Project => { const l = lines.get(to), p = lines.get(now) === l ? { ...to, progress: now.progress } : to; if (l) lines.set(p, l); if (p.progress === to.progress) tag(p, origin.get(to)); return p; }, keep = (from: Project, to: Project) => { const l = lines.get(from); if (l) lines.set(to, l); };
let worker: Worker | null = null;
export const newId = (pre: string, taken: { id: string }[]) => { let n = taken.length + 1; while (taken.some(q => q.id === `${pre}${n}`)) n++; return `${pre}${n}`; };

const STEPS: readonly StepId[] = ['devices', 'cables', 'desk', 'layout', 'parts', 'assembly'];
/** Wracamy tam, gdzie ktoś skończył. Bez kabli nie ma czego układać, więc zaczynamy od sprzętu. */
const step0: StepId = !saved ? 'devices' : (s => (s && (saved.cables.length || s === 'devices') ? s : ownGear(saved).length && saved.cables.length ? 'layout' : 'devices'))(STEPS.find(k => k === read('step')));
const project0 = saved ?? freshProject(); if (saved) tag(saved, stampOf(raw0).from); lines.set(project0, saved ? stampOf(raw0).line : newMark());
export const useStore = create<State>((set, get) => ({
  project: project0, past: [], future: [], tag: '', tagAt: 0,
  step: step0, view: step0 === 'devices' || step0 === 'cables' ? 'top' : 'bottom', sel: null, tool: 'select', stepId: null, mesh: false, intro: !read('intro') && !(saved && (saved.cables.length || ownGear(saved).length)),
  unit: (read('unit') as Unit) || 'mm', lids: false, msg: null, warn: raw0 && !saved ? 'unreadable' : null,
  result: null, solvedFor: null, variant: 0, running: false, progress: 0,
  edit(f, tag = '') {
    const s = get(), q = dropRefs(s.project, followNames(s.project, f(s.project))), n = q.desk === s.project.desk ? q : onWall(q); if (n === s.project) return;
    // przeciąganie i pisanie w jednym polu to jeden krok cofania
    const merge = tag !== '' && tag === s.tag && Date.now() - s.tagAt < 1200;
    keep(s.project, n); set({ project: n, past: merge ? s.past : [...s.past.slice(-99), s.project], future: [], tag, tagAt: Date.now() });
  },
  undo() { const s = get(), p = s.past[s.past.length - 1]; if (p) set({ project: across(s.project, p), past: s.past.slice(0, -1), future: [s.project, ...s.future], tag: '', sel: null, msg: null }); },
  redo() { const s = get(), p = s.future[0]; if (p) set({ project: across(s.project, p), past: [...s.past, s.project], future: s.future.slice(1), tag: '', sel: null, msg: null }); },
  load(p, line = newMark(), from = 'file') { const s = get(); s.cancel(); left = false; tag(p, from); lines.set(p, line); set({ project: p, past: [...s.past.slice(-99), s.project], future: [], tag: '', sel: null, result: null, solvedFor: null, variant: 0, stepId: null }); s.set({ intro: false }); return left; },
  set(q) { set(q); if (q.unit) write('unit', q.unit); if (q.intro === false) write('intro', '1'); },
  solve() {
    get().cancel(); const p = get().project, sig = signature(p);
    worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
    const { step, view } = get(), stay = step === 'layout' || step === 'parts' || step === 'assembly';
    set({ running: true, progress: 0, step: stay ? step : 'layout', view: stay ? view : 'bottom', sel: null, tool: 'select' });
    const stop = () => { worker?.terminate(); worker = null; };
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      if (e.data.type === 'progress') set({ progress: e.data.value });
      else if (e.data.type === 'done') { stop(); set({ running: false, result: e.data.result, solvedFor: sig, variant: 0 }); }
      else { stop(); set({ running: false, msg: `The calculation hit an error: ${e.data.message}. Undo the last change and try again.` }); }
    };
    worker.onerror = () => { stop(); set({ running: false, msg: 'The calculation could not start. Reload the page.' }); };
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
  refit(from) {
    const s = get(), i = s.past.lastIndexOf(from), was = from.desk, now = s.project.desk; if (i < 0 || JSON.stringify({ ...was, seat: null }) === JSON.stringify({ ...now, seat: null })) return;
    const n = resettle(s.project); if (n !== s.project) keep(s.project, n);
    const off = arrangeIssues(n).some(q => q.code === 'off-desk' || q.code === 'edge' || q.code === 'clash');
    set({ project: n, past: s.past.slice(0, i + 1), tag: '', ...(off ? { msg: 'Some devices do not fit on this desk. They are marked in the Devices step.' } : {}) });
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

/** last: wersja, którą widział zapis. rev: znak ostatniego zapisu, który ta karta zna. touched: ta karta coś zmieniła od wczytania. fork: gdy inna karta zapisała inną wersję, nasza czeka na półce pod tym znakiem, aż użytkownik wybierze. */
let last = project0, lastStep: StepId | null = null, rev = stampOf(raw0).rev, touched = false, fork: string | null = null, left = false;
let saving: ReturnType<typeof setTimeout> | 0 = 0;
const later = () => { clearTimeout(saving); saving = setTimeout(flush, 250); };
const print = (p: Project) => JSON.stringify(readProject(JSON.parse(JSON.stringify(p))));
/** Czy jest co chronić: nietknięty przykład i puste biurko startowe można zawsze otworzyć od nowa. Nietknięty projekt z linku też nie: obca strona mogłaby takimi wypchnąć z półki pracę użytkownika. */
const own = (p: Project) => { if (origin.get(p) === 'link') return false; const s = print(p); return s !== print(sampleProject()) && s !== print(freshProject()); };
const keepOld = (line: string, p: Project) => { if (!own(p)) return false; const ok = shelve(line, p, origin.get(p)); if (ok === false) useStore.setState({ warn: 'noroom' }); return !!ok; };
let told = false;
const stamp = (rev: string) => { const from = origin.get(last); return { rev, line: lines.get(last)!, ...(from ? { from } : {}) }; };
function flush() {
  if (!saving) return; clearTimeout(saving); saving = 0;
  if (fork) { keepOld(fork, last); useStore.setState({ warn: 'clash', msg: null }); return; }
  // karta uśpiona przez przeglądarkę mogła nie dostać wiadomości o nowszym zapisie, więc pytamy pamięć tuż przed swoim
  const raw = read('project'); if (raw && stampOf(raw).rev !== rev) { clash(raw); return; }
  const next = newMark(); if (write('project', seal(last, stamp(next)))) rev = next; else if (!told) { told = true; useStore.setState({ warn: 'unsaved', msg: null }); }
}
/** Dwie karty zmieniły projekt niezależnie. Zapis zostaje, jaki jest, nasza wersja idzie na półkę, a użytkownik wybiera. */
function clash(raw: string) {
  clearTimeout(saving); saving = 0; const s = stampOf(raw); if (raw === seal(last, s)) { rev = s.rev; return; }
  fork = newMark(); keepOld(fork, last); useStore.setState({ warn: 'clash', msg: null });
}
/** Bierze wersję zapisaną przez inną kartę. */
function adopt(raw: string) {
  const s = stampOf(raw), st = useStore.getState(), line = lines.get(last)!; let p: Project; try { p = tag(readProject(JSON.parse(raw)), s.from); } catch { return false; }
  // inna karta sama odkłada biurko, z którego wychodzi, i ma jego nowszą wersję
  if (s.line !== line && !shelf().some(k => k.id === line)) keepOld(line, last);
  const same = signature(p) === signature(last), was = last; lines.set(p, s.line); rev = s.rev; touched = false; last = p; if (!same) st.cancel();
  useStore.setState({ project: p, past: [...st.past.slice(-99), was], future: [], tag: '', sel: null, stepId: null, intro: st.intro && !p.cables.length && !ownGear(p).length, ...(s.line !== line ? { result: null, solvedFor: null, variant: 0 } : {}), ...(!p.cables.length && st.step !== 'devices' ? { step: 'devices', view: 'top' } as const : {}), msg: 'Updated with the changes from your other tab.' });
  return true;
}
/** Inna karta coś zapisała. Jej wersja powstała z naszej, bo każda karta sprawdza pamięć przed zapisem, więc bez własnych niezapisanych zmian można ją po prostu wziąć. O zamianę całego biurka na inne pytamy, gdy ktoś w tej karcie pracował. */
const heard = (raw: string | null) => { if (!raw || fork) return; const s = stampOf(raw); if (s.rev === rev) return; if (!saving && (s.line === lines.get(last) || !touched)) adopt(raw); else clash(raw); };
/** Odpowiedź na `clash`. Druga wersja zostaje na półce. */
export function settle(mine: boolean) {
  const raw = read('project'), line = lines.get(last)!, id = fork; useStore.setState({ warn: null }); if (!id) return;
  if (!mine && raw) { flush(); fork = null; if (adopt(raw)) return; }
  if (raw) { const s = stampOf(raw); rev = s.rev; try { keepOld(s.line === line ? newMark() : s.line, tag(readProject(JSON.parse(raw)), s.from)); } catch { /* nieczytelnej wersji nie ma jak odłożyć */ } }
  fork = null; unshelve(id); later(); flush();
}
/** Zapis czeka na chwilę spokoju, żeby nie wstrzymywać przeciągania. Zamknięcie lub schowanie karty zapisuje od razu. Zapisuje tylko zmianę projektu, a biurko, z którego wychodzimy, najpierw idzie na półkę. */
useStore.subscribe(s => {
  if (s.step !== lastStep) { lastStep = s.step; write('step', s.step); }
  if (s.project === last) return; const from = last, line = lines.get(from)!; last = s.project; touched = true; later(); if (line !== lines.get(last)) left = keepOld(line, from);
});
if (typeof document !== 'undefined') {
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else heard(read('project')); });
  addEventListener('storage', e => { if (e.key === keyOf('project')) heard(e.newValue); });
}
/** Poprzednie biurka, bez tego, które jest otwarte. */
export const earlier = () => { const id = lines.get(useStore.getState().project); return shelf().filter(k => k.id !== id); };
/** Otwiera biurko z półki. Zwraca nazwy kabli, których nie dało się wczytać. Rzuca, gdy zapis jest nieczytelny. */
export function reopen(k: Kept) { const lost: string[] = [], p = readProject(k.project, lost), id = newMark(); /* nowy znak, bo w historii cofania mogą być starsze wersje tego biurka */ relabel(k.id, id); useStore.getState().load(p, id, k.from ?? null); return lost; }

/** Układ z siatką wybraną w projekcie. Gdy tej drugiej nie ma, zostaje policzona. */
export const withGrid = (s: Solution, lean: boolean): Solution => (s.lean === lean ? s : s.twin ?? s);
export const useSolution = () => useStore(s => { const v = s.result?.solutions[s.variant]; return v ? withGrid(v, s.project.rules.minimalGrid) : null; });
export const useStale = () => { const p = useStore(s => s.project), f = useStore(s => s.solvedFor); return f !== null && signature(p) !== f; };

/** Wczytuje przykład i zapamiętuje jego wersję, żeby przeróbek użytkownika nie brać później za stary przykład. */
export const openSample = () => { write('sample', SAMPLE); return useStore.getState().load(sampleProject()); };

export const KEPT = 'Your previous desk is in the Project menu.';
/** Co powiedzieć o kablach, które odrzucił `readProject`. */
export const leftOut = (lost: string[]) => (lost.length ? `Left out ${lost.length === 1 ? 'a cable' : `${lost.length} cables`} with a missing device or port: ${lost.slice(0, 3).join(', ')}${lost.length > 3 ? '…' : ''}.` : '');
const LATE: readonly StepId[] = ['layout', 'parts', 'assembly'];

/** Projekt z linku, przy starcie i po wklejeniu linku w otwartej karcie. true: otwarto inne biurko. */
async function openLink() {
  const m = location.hash.match(/^#p=(.+)$/), s = useStore.getState(); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const lost: string[] = [], p = await decodeProject(m[1], lost), bare = (q: Project) => print({ ...q, progress: {} });
    // ten sam link otwarty drugi raz: zostają odhaczone części
    if (bare(p) === bare(useStore.getState().project)) { s.set({ intro: false, msg: 'This link holds the desk you already have open.' }); return false; }
    const kept = s.load(p, undefined, 'link'); s.set({ step: p.cables.length ? 'layout' : 'devices', view: p.cables.length ? 'bottom' : 'top', msg: ['Opened the project from the link.', leftOut(lost), kept ? KEPT : ''].filter(Boolean).join(' ') }); return true;
  } catch { s.set({ msg: 'The link is damaged or incomplete. Showing your last project.' }); return false; }
}
const solveLate = () => { if (LATE.includes(useStore.getState().step)) useStore.getState().solve(); };
export async function start() {
  const s = useStore.getState();
  addEventListener('hashchange', () => void openLink().then(ok => { if (ok) solveLate(); }));
  // braki nie wrócą, więc zapisujemy projekt już bez nich i mówimy o tym raz
  if (lost0.length) { later(); s.set({ msg: leftOut(lost0) }); }
  if (/^#p=./.test(location.hash)) await openLink();
  else if (isOldSample(s.project) && read('sample') !== SAMPLE) {
    // raz: kto woli stary przykład, ten znajdzie go na półce
    const kept = openSample();
    s.set({ msg: `The example desk has a new version.${kept ? ' Your previous one is in the Project menu.' : ''}` });
  }
  // w krokach z formularzem nic nie liczymy, dopóki ktoś nie poprosi o układ
  solveLate();
}
