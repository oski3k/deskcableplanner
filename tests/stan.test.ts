import { beforeEach, describe, expect, it } from 'vitest';
import { freshProject } from '../src/data/guide';
import { sampleProject } from '../src/data/sample';
import { readProject } from '../src/state/io';
import { useStore } from '../src/state/store';

const s = () => useStore.getState();
beforeEach(() => { s().load(sampleProject()); });

describe('stan projektu', () => {
  it('gniazdko w ścianie idzie za tylną krawędzią, gdy zmienia się głębokość blatu lub odstęp', () => {
    s().load(freshProject('pl')); const wall = () => s().project.devices.find(d => d.zone === 'wall')!.y;
    s().edit(p => ({ ...p, desk: { ...p.desk, depth: 800 } })); expect(wall()).toBe(850); s().edit(p => ({ ...p, desk: { ...p.desk, wallGap: 20 } })); expect(wall()).toBe(820);
    const old = { ...s().project, devices: s().project.devices.map(d => (d.zone === 'wall' ? { ...d, y: 750 } : d)) }; expect(readProject(JSON.parse(JSON.stringify(old))).devices.find(d => d.zone === 'wall')!.y).toBe(820);
  });
  it('cofnięcie „Nowego biurka” oddaje odhaczone części, a ponowienie nie przenosi ich na nowe biurko', () => {
    s().mark('snap', 'printed', 7); s().edit(p => ({ ...p, name: 'Moje' })); s().mark('snap', 'mounted', 3);
    s().load(freshProject('pl')); expect(s().project.progress).toEqual({}); s().mark('screw', 'printed', 1);
    s().undo(); expect(s().project.name).toBe('Moje'); expect(s().project.progress).toEqual({ snap: { printed: 7, mounted: 3 } });
    // w obrębie jednego biurka cofanie nie rusza odhaczonych części
    s().undo(); expect(s().project.name).not.toBe('Moje'); expect(s().project.progress.snap).toEqual({ printed: 7, mounted: 3 });
    s().redo(); s().redo(); expect(s().project.devices).toEqual(freshProject('pl').devices); expect(s().project.progress).toEqual({ screw: { printed: 1, mounted: 0 } });
  });
  it('usunięty kabel zabiera swoje blokady, zasady i obszary, więc nowy kabel z tym samym numerem ich nie dziedziczy', () => {
    const [a, b, c] = s().project.cables, dev = c.from.device;
    s().edit(p => ({ ...p, locks: [{ id: 'l1', kind: 'cable', cables: [a.id], cells: [[1, 1], [1, 2]], w: 1 }], rules: { ...p.rules, pairs: [{ a: a.id, b: b.id, rule: 'apart' }, { a: b.id, b: c.id, rule: 'apart' }] }, avoid: [{ id: 'z1', name: 'tylko a', x: 0, y: 0, w: 50, d: 50, cables: [a.id] }, { id: 'z2', name: 'wszystkie', x: 0, y: 0, w: 50, d: 50, cables: [] }], bundles: [{ device: dev, cables: [a.id, b.id, c.id] }] }));
    s().edit(p => ({ ...p, cables: p.cables.filter(q => q.id !== a.id) })); const p = s().project;
    expect(p.locks).toEqual([]); expect(p.rules.pairs).toEqual([{ a: b.id, b: c.id, rule: 'apart' }]); expect(p.avoid.map(z => z.id)).toEqual(['z2']); expect(p.bundles).toEqual([{ device: dev, cables: [b.id, c.id] }]);
    s().undo(); expect(s().project.locks).toHaveLength(1); expect(s().project.avoid).toHaveLength(2);
  });
});
