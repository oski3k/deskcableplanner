import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../src/config/brand';
import { freshProject } from '../src/data/guide';
import { sampleProject, smallProject } from '../src/data/sample';
import { encodeProject } from '../src/state/io';
import type { Project } from '../src/engine/types';

/** Wspólna pamięć kart i karty udające okna przeglądarki: każda ma własny, świeży stan. */
const key = (k: string) => `${BRAND.storageKey}:${k}`;
let mem: Map<string, string>, full: boolean, tabs: Map<string, ((e: unknown) => void)[]>[], cur: (typeof tabs)[number];
const flushAll = (t: (typeof tabs)[number]) => t.get('pagehide')?.forEach(f => f({}));
beforeEach(() => { mem = new Map(); full = false; tabs = []; vi.stubGlobal('Worker', class { postMessage() {} terminate() {} }); vi.stubGlobal('history', { replaceState() { (globalThis as { location: { hash: string } }).location.hash = ''; } }); vi.stubGlobal('location', { hash: '', pathname: '/', search: '' }); });
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
async function tab() {
  const on = new Map<string, ((e: unknown) => void)[]>(), add = (k: string, f: (e: unknown) => void) => on.set(k, [...(on.get(k) ?? []), f]); tabs.push(on); cur = on;
  const set = (k: string, v: string) => { if (full) throw new Error('QuotaExceededError'); mem.set(k, v); tabs.filter(t => t !== cur).forEach(t => t.get('storage')?.forEach(f => f({ key: k, newValue: v }))); };
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: set, removeItem: (k: string) => mem.delete(k) }); vi.stubGlobal('addEventListener', add); vi.stubGlobal('document', { hidden: false, addEventListener: add });
  vi.resetModules(); const st = await import('../src/state/store');
  return { ...st, s: () => st.useStore.getState(), settle: (own: boolean) => { cur = on; st.settle(own); }, save: () => { cur = on; flushAll(on); }, name: (n: string) => st.useStore.getState().edit(p => ({ ...p, name: n })), go: (h: string) => { location.hash = h; on.get('hashchange')?.forEach(f => f({})); } };
}
const stored = () => JSON.parse(mem.get(key('project'))!) as Project, put = (p: Project) => mem.set(key('project'), JSON.stringify(p)), mine = (): Project => ({ ...smallProject(), name: 'Mine' });
const names = (t: { earlier: () => { name: string }[] }) => t.earlier().map(k => k.name);

describe('poprzednie biurka', () => {
  it('link zostawia własny projekt na półce, także po ponownym wczytaniu', async () => {
    put(mine()); location.hash = '#p=' + await encodeProject({ ...sampleProject(), name: 'Theirs' }); const a = await tab(); await a.start(); a.save();
    expect(stored().name).toBe('Theirs'); expect(a.s().msg).toContain('Project menu'); expect(location.hash).toBe('');
    const b = await tab(); expect(b.s().project.name).toBe('Theirs'); expect(names(b)).toEqual(['Mine']);
    expect(b.reopen(b.earlier()[0])).toEqual([]); b.save(); expect(b.s().project).toEqual(mine()); expect(stored().name).toBe('Mine'); expect(names(b)).toEqual(['Theirs']);
  });
  it('nowe biurko, przykład i cofnięcie też odkładają własną pracę, a nietknięty przykład i puste biurko nie zajmują miejsca', async () => {
    put(mine()); const a = await tab(); expect(a.s().load(freshProject())).toBe(true); expect(a.openSample()).toBe(false); expect(a.s().load(freshProject())).toBe(false); expect(names(a)).toEqual(['Mine']);
    a.openSample(); a.name('Changed example'); a.s().undo(); a.s().undo(); expect(a.s().project.name).toBe('My desk'); expect(names(a)).toEqual(['Mine']);
    a.name('Second'); a.s().undo(); a.s().redo(); a.s().undo(); a.s().undo(); expect(names(a)).toEqual(['Mine']);
  });
  it('powrót cofaniem do poprzedniego biurka odkłada to, z którego się wraca', async () => {
    put(mine()); const a = await tab(); a.s().load(freshProject()); a.name('New one'); a.s().undo(); a.s().redo(); a.s().load(sampleProject()); expect(names(a)).toEqual(['New one', 'Mine']);
  });
  it('półka ma ograniczoną długość i jedno miejsce na biurko', async () => {
    const a = await tab(); for (let i = 0; i < 9; i++) a.s().load({ ...smallProject(), name: `Desk ${i}` }); expect(names(a)).toEqual([7, 6, 5, 4, 3, 2].map(i => `Desk ${i}`));
    a.s().undo(); a.s().redo(); a.s().undo(); expect(names(a).filter(n => n === 'Desk 7').length).toBe(0); expect(names(a)[0]).toBe('Desk 8');
  });
  it('link wklejony w otwartej karcie działa jak przy starcie, a ten sam drugi raz zostawia odhaczone części', async () => {
    put(mine()); const a = await tab(), code = '#p=' + await encodeProject({ ...smallProject(), name: 'Theirs' }); await a.start();
    a.go(code); await vi.waitFor(() => expect(a.s().project.name).toBe('Theirs')); expect(a.s().step).toBe('layout'); expect(a.s().running).toBe(true); expect(names(a)).toEqual(['Mine']);
    a.s().mark('snap', 'printed', 3); a.go(code); await vi.waitFor(() => expect(a.s().msg).toContain('already')); expect(a.s().project.progress.snap.printed).toBe(3);
    a.go('#p=zzz'); await vi.waitFor(() => expect(a.s().msg).toContain('damaged')); expect(a.s().project.name).toBe('Theirs');
  });
});
describe('zapis', () => {
  it('sama zmiana kroku nie zapisuje projektu', async () => { put(mine()); const a = await tab(), was = mem.get(key('project')); a.s().set({ step: 'cables' }); a.save(); expect(mem.get(key('project'))).toBe(was); });
  it('pełna pamięć daje jeden komunikat', async () => {
    const a = await tab(); full = true; a.name('x'); a.save(); expect(a.s().warn).toBe('unsaved'); a.s().set({ warn: null }); a.name('y'); a.save(); expect(a.s().warn).toBeNull();
    a.s().load(sampleProject()); expect(a.s().warn).toBe('noroom'); a.s().undo(); expect(a.s().project.name).toBe('y');
  });
  it('nieczytelny zapis zostaje pod osobnym kluczem', async () => {
    const raw = JSON.stringify(mine()).slice(0, -20); mem.set(key('project'), raw); const a = await tab(); expect(a.s().warn).toBe('unreadable'); a.name('x'); a.save(); expect(mem.get(key('unreadable'))).toBe(raw); expect(stored().name).toBe('x');
    expect((await tab()).s().warn).toBeNull();
  });
  it('kabel bez sprzętu znika z zapisu i mówimy o tym raz', async () => {
    const p = mine(); p.cables[1].from.device = 'brak'; put(p); const a = await tab(); await a.start(); expect(a.s().msg).toBe('Left out a cable with a missing device or port: Monitor.'); a.save(); expect(stored().cables).toHaveLength(2);
    const b = await tab(); await b.start(); expect(b.s().msg).toBeNull();
  });
});
describe('dwie karty', () => {
  it('karta bez własnych zmian przejmuje nowszą wersję, także gdy nie dostała wiadomości', async () => {
    put(mine()); const a = await tab(), b = await tab(); a.name('A1'); a.save(); expect(b.s().project.name).toBe('A1'); b.name('B1'); b.save(); expect(a.s().project.name).toBe('B1'); expect([a.s().warn, b.s().warn]).toEqual([null, null]);
    // uśpiona karta b: zapis a do niej nie dotarł
    const deaf = tabs[1].get('storage')!; tabs[1].set('storage', []); a.name('A2'); a.save(); tabs[1].set('storage', deaf); b.name('B2'); b.save(); expect(stored().name).toBe('A2'); expect(b.s().warn).toBe('clash');
  });
  it.each([true, false])('sprzeczne zmiany: wybór (własna: %s), a druga wersja zostaje na półce', async own => {
    put(mine()); const a = await tab(), b = await tab(); b.name('B1'); a.name('A1'); a.save(); expect(b.s().warn).toBe('clash'); expect(stored().name).toBe('A1'); b.name('B2'); b.save(); expect(stored().name).toBe('A1'); expect(names(b)).toEqual(['B2']);
    b.settle(own); expect(b.s().warn).toBeNull(); expect([b.s().project.name, a.s().project.name, stored().name]).toEqual(own ? ['B2', 'B2', 'B2'] : ['A1', 'A1', 'A1']); expect(names(b)).toEqual([own ? 'A1' : 'B2']);
    b.name('B3'); b.save(); expect(stored().name).toBe('B3'); expect(a.s().project.name).toBe('B3');
  });
  it('nowe biurko w innej karcie nie zabiera tego, nad którym ktoś tu pracował', async () => {
    put(mine()); const a = await tab(), b = await tab(); b.name('Edited'); b.save(); a.s().load(freshProject()); a.name('Other'); a.save(); expect(b.s().warn).toBe('clash'); expect(b.s().project.name).toBe('Edited');
    b.settle(false); expect(b.s().project.name).toBe('Other'); expect(names(b)).toEqual(['Edited']);
  });
});
