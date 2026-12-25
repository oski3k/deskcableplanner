import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProject } from '../src/data/guide';
import { sampleProject } from '../src/data/sample';
import { readProject } from '../src/state/io';
import { useStore } from '../src/state/store';

const s = () => useStore.getState();
beforeEach(() => { s().load(sampleProject()); });

describe('stan projektu', () => {
  it('gniazdko w ścianie idzie za tylną krawędzią, gdy zmienia się głębokość blatu lub odstęp', () => {
    s().load(freshProject()); const wall = () => s().project.devices.find(d => d.zone === 'wall')!.y;
    s().edit(p => ({ ...p, desk: { ...p.desk, depth: 800 } })); expect(wall()).toBe(850); s().edit(p => ({ ...p, desk: { ...p.desk, wallGap: 20 } })); expect(wall()).toBe(820);
    const old = { ...s().project, devices: s().project.devices.map(d => (d.zone === 'wall' ? { ...d, y: 750 } : d)) }; expect(readProject(JSON.parse(JSON.stringify(old))).devices.find(d => d.zone === 'wall')!.y).toBe(820);
  });
  it('cofnięcie „Nowego biurka” oddaje odhaczone części, a ponowienie nie przenosi ich na nowe biurko', () => {
    s().mark('snap', 'printed', 7); s().edit(p => ({ ...p, name: 'Moje' })); s().mark('snap', 'mounted', 3);
    s().load(freshProject()); expect(s().project.progress).toEqual({}); s().mark('screw', 'printed', 1);
    s().undo(); expect(s().project.name).toBe('Moje'); expect(s().project.progress).toEqual({ snap: { printed: 7, mounted: 3 } });
    // w obrębie jednego biurka cofanie nie rusza odhaczonych części
    s().undo(); expect(s().project.name).not.toBe('Moje'); expect(s().project.progress.snap).toEqual({ printed: 7, mounted: 3 });
    s().redo(); s().redo(); expect(s().project.devices).toEqual(freshProject().devices); expect(s().project.progress).toEqual({ screw: { printed: 1, mounted: 0 } });
  });
  it('usunięty kabel zabiera swoje blokady, zasady i obszary, więc nowy kabel z tym samym numerem ich nie dziedziczy', () => {
    const [a, b, c] = s().project.cables, dev = c.from.device;
    s().edit(p => ({ ...p, locks: [{ id: 'l1', kind: 'cable', cables: [a.id], cells: [[1, 1], [1, 2]], w: 1 }], rules: { ...p.rules, pairs: [{ a: a.id, b: b.id, rule: 'apart' }, { a: b.id, b: c.id, rule: 'apart' }] }, avoid: [{ id: 'z1', name: 'tylko a', x: 0, y: 0, w: 50, d: 50, cables: [a.id] }, { id: 'z2', name: 'wszystkie', x: 0, y: 0, w: 50, d: 50, cables: [] }], bundles: [{ device: dev, cables: [a.id, b.id, c.id] }] }));
    s().edit(p => ({ ...p, cables: p.cables.filter(q => q.id !== a.id) })); const p = s().project;
    expect(p.locks).toEqual([]); expect(p.rules.pairs).toEqual([{ a: b.id, b: c.id, rule: 'apart' }]); expect(p.avoid.map(z => z.id)).toEqual(['z2']); expect(p.bundles).toEqual([{ device: dev, cables: [b.id, c.id] }]);
    s().undo(); expect(s().project.locks).toHaveLength(1); expect(s().project.avoid).toHaveLength(2);
  });
  it('zamiana dwóch kabli i poprawka długości to po jednym kroku Cofnij, a układ liczy się od nowa', () => {
    const [a, b] = s().project.cables, own = () => [a, b].map(c => s().project.cables.find(q => q.id === c.id)!.owned), was = own(), runs = vi.spyOn(s(), 'solve').mockImplementation(() => {}), n = s().past.length;
    s().own({ [a.id]: 3000, [b.id]: 1000 }, 'Swapped.'); expect(own()).toEqual([3000, 1000]); expect(s().past.length).toBe(n + 1); expect(s().msg).toBe('Swapped.'); expect(runs).toHaveBeenCalledTimes(1); s().undo(); expect(own()).toEqual(was);
    s().own({ [a.id]: null }); expect(own()).toEqual([null, was[1]]); expect(runs).toHaveBeenCalledTimes(2); runs.mockRestore();
  });
  it('węższe biurko zabiera punkty i blokady spoza siatki i mówi o tym, a pisanie w polu niczego nie kasuje po drodze', () => {
    const [a, b] = s().project.cables, w = s().project.desk.width, size = (v: number, tag = '') => s().edit(p => ({ ...p, desk: { ...p.desk, width: v } }), tag);
    s().edit(p => ({ ...p, cables: p.cables.map(c => (c.id === a.id ? { ...c, via: [[3, 5], [Math.floor(w / 25) - 1, 5]] } : c)), locks: [{ id: 'l1', kind: 'cable', cables: [b.id], cells: [[30, 5], [Math.floor(w / 25) - 1, 5]], w: 1 }] }));
    const before = s().project; size(w - 1, 'w'); size(130, 'w'); expect(s().project.locks).toEqual([]); size(w, 'w'); expect(s().project.cables).toEqual(before.cables); expect(s().project.locks).toEqual(before.locks); expect(s().msg).toBeNull();
    size(w - 200); expect(s().project.cables.find(c => c.id === a.id)!.via).toEqual([[3, 5]]); expect(s().project.locks).toEqual([]); expect(s().msg).toContain(a.name); expect(s().msg).toContain(b.name); expect(s().msg).toContain('1 waypoint');
    s().undo(); expect(s().project.locks).toHaveLength(1);
  });
});
