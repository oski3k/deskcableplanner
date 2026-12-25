import { create } from 'zustand';
import { dropRefs, fitDesk, followNames, onWall } from '../data/connect';
import { freshProject, ownGear, routable } from '../data/guide';
import { SAMPLE, isOldSample, sampleProject } from '../data/sample';
import { isOldTick, isStep, layoutPrint } from '../engine/imprint';
import { wired } from '../engine/outlets';
import type { WorkerOut } from '../engine/worker';
import type { Device, Lock, Project, Solution, SolveResult } from '../engine/types';
import { forget, recall, remember } from './cache';
import { decodeProject, readProject } from './io';
import { keyOf, mark as newMark, read, relabel, seal, setAside, shelf, shelve, stampOf, unshelve, write, type From, type Kept } from './shelf';

export type StepId = 'desk' | 'devices' | 'cables' | 'layout' | 'parts' | 'assembly';
export type View = 'top' | 'bottom' | '3d';
export type Sel = { t: 'device' | 'cable' | 'obstacle' | 'cutout' | 'avoid'; id: string } | { t: 'parts'; ids: string[]; key?: string } | null;
export type Tool = 'select' | 'erase' | 'restore' | 'erase-rect' | 'restore-rect' | 'via' | 'avoid' | 'link';
export type Unit = 'mm' | 'in';
/** Sprawy, które czekają na użytkownika, więc nie znikają same: unsaved: przeglądarka nie zapisuje projektu; noroom: poprzednie biurko nie zmieściło się na półce; unreadable: ostatni zapis jest uszkodzony; clash: inna karta zapisała inną wersję; moved: po otwarciu projektu nie ma układu, przy którym coś odhaczono; nolink: przeglądarka nie umie zrobić linku. */
export type Warn = 'unsaved' | 'noroom' | 'unreadable' | 'clash' | 'moved' | 'nolink';

interface State {
  project: Project; past: Project[]; future: Project[]; tag: string; tagAt: number;
  step: StepId; view: View; sel: Sel; tool: Tool; stepId: string | null;
  /** czy w kroku Spód blatu widać siatkę do edycji */ mesh: boolean;
  /** ekran powitalny: tylko dla kogoś, kto nie ma jeszcze swojego projektu */ intro: boolean;
  unit: Unit; lids: boolean; msg: string | null; warn: Warn | null;
  result: SolveResult | null; solvedFor: string | null; variant: number; running: boolean; progress: number;
  edit(f: (p: Project) => Project, tag?: string): void; undo(): void; redo(): void; /** Otwiera inne biurko. true: poprzednie leży teraz na półce. */ load(p: Project, line?: string, from?: From | null): boolean;
  set(q: Partial<State>): void; solve(): void; cancel(): void; /** wybór wariantu, zapamiętany w projekcie */ choose(i: number): void; mark(key: string, field: 'printed' | 'mounted', n: number): void;
  /** zmienia miejsce urządzenia pod blatem; w kroku Układ od razu układa kable od nowa */ place(id: string, q: Partial<Device>, tag?: string): void;
  /** Wpisuje posiadane długości kabli i od razu układa od nowa. Jeden krok Cofnij, także przy zamianie dwóch kabli. */ own(q: Record<string, number | null>, msg?: string): void;
  addLock(l: Omit<Lock, 'id'>): void; clearLocks(cable?: string): void;
}
const raw0 = read('project'), lost0: string[] = [], saved = (() => { if (!raw0) return null; try { return readProject(JSON.parse(raw0), lost0); } catch { return null; } })();
if (raw0 && !saved) setAside(raw0);

/** Odcisk danych, które wpływają na układ. Odhaczanie, wybór wariantu, zmiana nazwy projektu, miejsce siedzenia, blokada sprzętu i pełna lub oszczędna siatka (wynik ma obie) nie unieważniają wyniku. */
export const signature = (p: Project) => { let s = signs.get(p); if (s === undefined) signs.set(p, s = JSON.stringify({ ...p, name: '', progress: null, chosen: undefined, built: undefined, rules: { ...p.rules, minimalGrid: false }, desk: { ...p.desk, seat: null }, devices: p.devices.map(d => ({ ...d, fixed: false })) })); return s; };
/** Projekt nigdy nie zmienia się w miejscu, więc odcisk liczymy raz na wersję, a nie przy każdym rysowaniu. */
const signs = new WeakMap<Project, string>();
/** Ten sam odcisk po przejściu przez zapis: kolejność pól i wartości domyślne są takie, jak po odświeżeniu strony. */
const savedAs = (p: Project) => signature(readProject(JSON.parse(JSON.stringify(p))));
/** Projekty z linku lub pliku, których nikt jeszcze nie zmienił. Każda zmiana tworzy nową wersję, a ta znaku nie ma. */
const origin = new WeakMap<Project, From>(), tag = (p: Project, from?: From | null) => { if (from) origin.set(p, from); else origin.delete(p); return p; };
/** Z którego wczytania pochodzi dana wersja projektu. Cofanie nie rusza odhaczonych części, ale tylko w obrębie jednego biurka: po powrocie do poprzedniego wracają jego własne. */
const lines = new WeakMap<Project, string>(), across = (now: Project, to: Project): Project => { const l = lines.get(to), p = lines.get(now) === l ? { ...to, progress: now.progress, built: now.built, /* wybór wariantu należy do danych, dla których go policzono */ chosen: signature(now) === signature(to) ? now.chosen : to.chosen } : to; if (l) lines.set(p, l); if (p.progress === to.progress) tag(p, origin.get(to)); return p; }, keep = (from: Project, to: Project) => { const l = lines.get(from); if (l) lines.set(to, l); };
/** Wersja projektu, dla której powstał układ z `built`, odhaczany teraz albo przed odświeżeniem: droga powrotu do niego. */
let site: Project | null = null;
/** Odcisk projektu zaraz po otwarciu, do pierwszego policzenia. */
let opened: string | null = null;
const at = (r: SolveResult, layout?: string) => (layout ? r.solutions.findIndex(s => layoutPrint(s) === layout) : -1);
/** Wariant wybrany przez osobę, potem ten, który budowała, a na końcu najlepszy. */
const pick = (r: SolveResult, p: Project) => { const i = at(r, p.chosen); return Math.max(0, i < 0 ? at(r, p.built?.layout) : i); };
/** turn: numer zlecenia. Odczyt z pamięci kończy się później, więc sprawdza, czy ktoś go w tym czasie nie zastąpił albo nie zatrzymał. */
let worker: Worker | null = null, turn = 0;
export const newId = (pre: string, taken: { id: string }[]) => { let n = taken.length + 1; while (taken.some(q => q.id === `${pre}${n}`)) n++; return `${pre}${n}`; };

const LATE: readonly StepId[] = ['layout', 'parts', 'assembly'];
/** Bez własnego sprzętu nie ma układu, więc późniejsze kroki wracają do sprzętu. */
const home = (p: Project, step: StepId) => (LATE.includes(step) && !routable(p) ? { step: 'devices', view: 'top' } as const : {});
const STEPS: readonly StepId[] = ['devices', 'cables', 'desk', 'layout', 'parts', 'assembly'];
/** Wracamy tam, gdzie ktoś skończył. Bez kabli nie ma czego układać, więc zaczynamy od sprzętu. */
const step0: StepId = !saved ? 'devices' : (s => (s && (LATE.includes(s) ? routable(saved) : saved.cables.length || s === 'devices') ? s : routable(saved) ? 'layout' : 'devices'))(STEPS.find(k => k === read('step')));
const project0 = saved ?? freshProject(); opened = signature(project0); if (saved) tag(saved, stampOf(raw0).from); lines.set(project0, saved ? stampOf(raw0).line : newMark());
export const useStore = create<State>((set, get) => ({
  project: project0, past: [], future: [], tag: '', tagAt: 0,
  step: step0, view: step0 === 'devices' || step0 === 'cables' ? 'top' : 'bottom', sel: null, tool: 'select', stepId: null, mesh: false, intro: !read('intro') && !(saved && (saved.cables.length || ownGear(saved).length)),
  unit: (read('unit') as Unit) || 'mm', lids: false, msg: null, warn: raw0 && !saved ? 'unreadable' : null,
  result: null, solvedFor: null, variant: 0, running: false, progress: 0,
  edit(f, tag = '') {
    const s = get(), q = dropRefs(s.project, followNames(s.project, f(s.project))), moved = q.desk !== s.project.desk; if (q === s.project) return;
    // przeciąganie i pisanie w jednym polu to jeden krok cofania
    const merge = tag !== '' && tag === s.tag && Date.now() - s.tagAt < 1200, fit = moved ? fitDesk(onWall(q), merge ? s.past[s.past.length - 1] : undefined) : null, n = fit?.project ?? q;
    keep(s.project, n); set({ project: n, past: merge ? s.past : [...s.past.slice(-99), s.project], future: [], tag, tagAt: Date.now(), ...(fit && (fit.note || merge) ? { msg: fit.note || null } : {}) });
  },
  undo() { const s = get(), p = s.past[s.past.length - 1]; if (p) set({ project: across(s.project, p), past: s.past.slice(0, -1), future: [s.project, ...s.future], tag: '', sel: null, msg: null, ...home(p, s.step) }); },
  redo() { const s = get(), p = s.future[0]; if (p) set({ project: across(s.project, p), past: [...s.past, s.project], future: s.future.slice(1), tag: '', sel: null, msg: null, ...home(p, s.step) }); },
  load(p, line = newMark(), from = 'file') { const s = get(); s.cancel(); left = false; tag(p, from); lines.set(p, line); opened = signature(p); set({ project: p, past: [...s.past.slice(-99), s.project], future: [], tag: '', sel: null, result: null, solvedFor: null, variant: 0, stepId: null, ...home(p, s.step) }); s.set({ intro: false }); return left; },
  set(q) { set(q); if (q.unit) write('unit', q.unit); if (q.intro === false) write('intro', '1'); },
  solve() {
    get().cancel(); const p = get().project, sig = signature(p), job = turn;
    const { step, view } = get(), stay = step === 'layout' || step === 'parts' || step === 'assembly';
    set({ running: true, progress: 0, step: stay ? step : 'layout', view: stay ? view : 'bottom', sel: null, tool: 'select' });
    const stop = () => { worker?.terminate(); worker = null; };
    const done = (result: SolveResult) => {
      const now = get().project, found = at(result, now.built?.layout) >= 0, same = signature(now) === sig, lost = opened === sig && !!now.built && !found && !now.built.gone; opened = null;
      if (found && same) site = now;
      // o brakującym układzie mówimy raz, a po zmianie biurka przez użytkownika wcale: to widać w Montażu
      if (now.built && same && !found !== !!now.built.gone) { const { gone: _, ...b } = now.built, q = tag({ ...now, built: found ? b : { ...b, gone: true as const } }, origin.get(now)); keep(now, q); if (found) site = q; set({ project: q }); }
      // krok otwarty na poprzednim wyniku mógł znaczyć co innego, więc Montaż wybiera go od nowa
      set({ running: false, stepId: null, result, solvedFor: sig, variant: pick(result, now), ...(lost && !get().warn ? { warn: 'moved' } as const : {}) });
    };
    const count = () => {
      worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<WorkerOut>) => {
        if (e.data.type === 'progress') set({ progress: e.data.value });
        else if (e.data.type === 'done') { stop(); done(e.data.result); void remember(savedAs(p), e.data.result); }
        else { stop(); set({ running: false, msg: `The calculation hit an error: ${e.data.message}. Undo the last change and try again.` }); }
      };
      worker.onerror = () => { stop(); set({ running: false, msg: 'The calculation could not start. Reload the page.' }); };
      worker.postMessage(p);
    };
    const old = recall(savedAs(p)); if (!old) count(); else void old.then(r => { if (job === turn) { if (r) done(r); else count(); } });
  },
  cancel() { turn++; worker?.terminate(); worker = null; if (get().running) set({ running: false }); },
  choose(i) {
    const s = get(), sol = s.result?.solutions[i]; if (!sol) return; const p = s.project, chosen = layoutPrint(sol);
    // samo obejrzenie wariantu cudzego projektu nie robi z niego własnej pracy
    if (p.chosen !== chosen && s.solvedFor === signature(p)) { const q = tag({ ...p, chosen }, origin.get(p)); keep(p, q); set({ project: q }); }
    set({ variant: i, sel: null, stepId: null });
  },
  mark(key, field, n) {
    const s = get(), p = s.project, o = p.progress[key] ?? { printed: 0, mounted: 0 }, step = isStep(key), sol = n > 0 && s.solvedFor === signature(p) ? s.result?.solutions[s.variant] : null;
    // pierwszy krok odhaczony po nowemu kończy sprawę dawnych odhaczeń
    const was = step && n > 0 ? Object.fromEntries(Object.entries(p.progress).filter(([k]) => !k.startsWith('krok:')).map(([k, v]) => [k, isOldTick(k, v) ? { ...v, mounted: 0 } : v])) : p.progress, q: Project = { ...p, progress: { ...was, [key]: { ...o, [field]: Math.max(0, n) } } };
    // budowany układ wskazują kroki, a dopóki żaden nie jest odhaczony, także wydrukowane części
    if (sol && (step || !Object.entries(p.progress).some(([k, v]) => isStep(k) && v.mounted))) { q.chosen = layoutPrint(sol); q.built = { layout: q.chosen, lean: withGrid(sol, p.rules.minimalGrid).lean }; site = q; }
    keep(p, q); set({ project: q });
  },
  place(id, q, tag = '') {
    // zablokowana cała trasa nie pasuje do urządzenia w nowym miejscu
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
/** Blokada trasy ma sens tylko razem z urządzeniami w tych samych miejscach. */
const pinned = (p: Project, s: Solution) => p.devices.map(d => { const q = d.zone === 'under' && !d.pinned ? s.devices.find(x => x.id === d.id) : null; return q ? { ...d, pinned: true, x: q.rect.x, y: q.rect.y, rot: q.rot } : d; });

/** last: wersja, którą widział zapis. rev: znak ostatniego zapisu, który ta karta zna. touched: ta karta coś zmieniła od wczytania. fork: gdy inna karta zapisała inną wersję, nasza czeka na półce pod tym znakiem, aż użytkownik wybierze. */
let last = project0, lastStep: StepId | null = null, rev = stampOf(raw0).rev, touched = false, fork: string | null = null, left = false;
let saving: ReturnType<typeof setTimeout> | 0 = 0;
const later = () => { clearTimeout(saving); saving = setTimeout(flush, 250); };
const print = (p: Project) => JSON.stringify(readProject(JSON.parse(JSON.stringify(p))));
/** Czy jest co chronić: nietknięty przykład i puste biurko startowe można zawsze otworzyć od nowa. Nietknięty projekt z linku też nie: obca strona mogłaby takimi wypchnąć z półki pracę użytkownika. */
const own = (p: Project) => { if (origin.get(p) === 'link') return false; const s = print({ ...p, chosen: undefined }); return s !== print(sampleProject()) && s !== print(freshProject()); };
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
  useStore.setState({ project: p, past: [...st.past.slice(-99), was], future: [], tag: '', sel: null, stepId: null, intro: st.intro && !p.cables.length && !ownGear(p).length, ...(s.line !== line ? { result: null, solvedFor: null, variant: 0 } : {}), ...(same && st.result && st.solvedFor === signature(p) ? { variant: pick(st.result, p) } : {}), ...(!p.cables.length && st.step !== 'devices' ? { step: 'devices', view: 'top' } as const : home(p, st.step)), msg: 'Updated with the changes from your other tab.' });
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

/** Skąd wziąć układ, przy którym ostatnio coś odhaczono: z wariantów na ekranie albo z wcześniejszej wersji biurka. null: już go nie ma. */
const trail = (s: State): number | Project | null => {
  const b = s.project.built; if (!b) return null; const i = s.result && s.solvedFor === signature(s.project) ? at(s.result, b.layout) : -1; if (i >= 0) return i;
  return site && site.built?.layout === b.layout && lines.get(site) === lines.get(s.project) ? site : null;
};
/** Układ, na którym wywrócił się widok, nie może wrócić z pamięci po odświeżeniu. */
export const dropResult = () => forget(savedAs(useStore.getState().project));
export const useWayBack = () => useStore(s => trail(s) !== null);
/** Wraca do budowanego układu. Zmiany biurka zrobione po drodze oddaje Cofnij. */
export function backToBuilt() {
  const s = useStore.getState(), b = s.project.built, t = trail(s); if (!b || t === null) return;
  if (typeof t === 'number') { s.choose(t); if (s.project.rules.minimalGrid !== b.lean) s.edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: b.lean } })); return; }
  const p: Project = { ...t, name: s.project.name, progress: s.project.progress, built: b, chosen: b.layout, rules: { ...t.rules, minimalGrid: b.lean } }; keep(s.project, p);
  useStore.setState({ project: p, past: [...s.past.slice(-99), s.project], future: [], tag: '', sel: null, stepId: null }); useStore.getState().solve();
}

/** Wczytuje przykład i zapamiętuje jego wersję, żeby przeróbek użytkownika nie brać później za stary przykład. */
export const openSample = () => { write('sample', SAMPLE); return useStore.getState().load(sampleProject()); };

export const KEPT = 'Your previous desk is in the Project menu.';
/** Co powiedzieć o kablach, które odrzucił `readProject`. */
export const leftOut = (lost: string[]) => (lost.length ? `Left out ${lost.length === 1 ? 'a cable' : `${lost.length} cables`} with a missing device or port: ${lost.slice(0, 3).join(', ')}${lost.length > 3 ? '…' : ''}.` : '');

/** Projekt z linku, przy starcie i po wklejeniu linku w otwartej karcie. true: otwarto inne biurko. */
async function openLink() {
  const m = location.hash.match(/^#p=(.+)$/), s = useStore.getState(); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const lost: string[] = [], p = await decodeProject(m[1], lost), bare = (q: Project) => print({ ...q, progress: {}, chosen: undefined, built: undefined });
    // ten sam link otwarty drugi raz: zostają odhaczone części
    if (bare(p) === bare(useStore.getState().project)) { s.set({ intro: false, msg: 'This link holds the desk you already have open.' }); return false; }
    const kept = s.load(p, undefined, 'link'); s.set({ step: routable(p) ? 'layout' : 'devices', view: routable(p) ? 'bottom' : 'top', msg: ['Opened the project from the link.', leftOut(lost), kept ? KEPT : ''].filter(Boolean).join(' ') }); return true;
  } catch { s.set({ msg: 'The link is damaged or incomplete. Showing your last project.' }); return false; }
}
const solveLate = () => { const s = useStore.getState(); if (LATE.includes(s.step) && routable(s.project)) s.solve(); };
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
