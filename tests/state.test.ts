import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProject } from '../src/data/guide';
import { creatorProject } from '../src/data/sample';
import { readProject } from '../src/state/io';
import { useStore } from '../src/state/store';

const s = () => useStore.getState();
beforeEach(() => { s().load(creatorProject()); });

describe('project state', () => {
  it('a wall outlet follows the back edge when the desktop depth or the gap changes', () => {
    s().load(freshProject()); const wall = () => s().project.devices.find(d => d.zone === 'wall')!.y;
    s().edit(p => ({ ...p, desk: { ...p.desk, depth: 800 } })); expect(wall()).toBe(850); s().edit(p => ({ ...p, desk: { ...p.desk, wallGap: 20 } })); expect(wall()).toBe(820);
    const old = { ...s().project, devices: s().project.devices.map(d => (d.zone === 'wall' ? { ...d, y: 750 } : d)) }; expect(readProject(JSON.parse(JSON.stringify(old))).devices.find(d => d.zone === 'wall')!.y).toBe(820);
  });
  it('undoing “New desk” returns the ticked parts, and redoing does not carry them to the new desk', () => {
    s().mark('snap', 'printed', 7); s().edit(p => ({ ...p, name: 'Mine' })); s().mark('snap', 'mounted', 3);
    s().load(freshProject()); expect(s().project.progress).toEqual({}); s().mark('screw', 'printed', 1);
    s().undo(); expect(s().project.name).toBe('Mine'); expect(s().project.progress).toEqual({ snap: { printed: 7, mounted: 3 } });
    // within one desk undo leaves the ticked parts alone
    s().undo(); expect(s().project.name).not.toBe('Mine'); expect(s().project.progress.snap).toEqual({ printed: 7, mounted: 3 });
    s().redo(); s().redo(); expect(s().project.devices).toEqual(freshProject().devices); expect(s().project.progress).toEqual({ screw: { printed: 1, mounted: 0 } });
  });
  it('a deleted cable takes its locks, rules and areas with it, so a new cable with the same number does not inherit them', () => {
    const [a, b, c] = s().project.cables, dev = c.from.device;
    s().edit(p => ({ ...p, locks: [{ id: 'l1', kind: 'cable', cables: [a.id], cells: [[1, 1], [1, 2]], w: 1 }], rules: { ...p.rules, pairs: [{ a: a.id, b: b.id, rule: 'apart' }, { a: b.id, b: c.id, rule: 'apart' }] }, avoid: [{ id: 'z1', name: 'only a', x: 0, y: 0, w: 50, d: 50, cables: [a.id] }, { id: 'z2', name: 'all', x: 0, y: 0, w: 50, d: 50, cables: [] }], bundles: [{ device: dev, cables: [a.id, b.id, c.id] }] }));
    s().edit(p => ({ ...p, cables: p.cables.filter(q => q.id !== a.id) })); const p = s().project;
    expect(p.locks).toEqual([]); expect(p.rules.pairs).toEqual([{ a: b.id, b: c.id, rule: 'apart' }]); expect(p.avoid.map(z => z.id)).toEqual(['z2']); expect(p.bundles).toEqual([{ device: dev, cables: [b.id, c.id] }]);
    s().undo(); expect(s().project.locks).toHaveLength(1); expect(s().project.avoid).toHaveLength(2);
  });
  it('swapping two cables and correcting a length are one Undo step each, and the layout is computed again', () => {
    const [a, b] = s().project.cables, own = () => [a, b].map(c => s().project.cables.find(q => q.id === c.id)!.owned), was = own(), runs = vi.spyOn(s(), 'solve').mockImplementation(() => {}), n = s().past.length;
    s().own({ [a.id]: 3000, [b.id]: 1000 }, 'Swapped.'); expect(own()).toEqual([3000, 1000]); expect(s().past.length).toBe(n + 1); expect(s().msg).toBe('Swapped.'); expect(runs).toHaveBeenCalledTimes(1); s().undo(); expect(own()).toEqual(was);
    s().own({ [a.id]: null }); expect(own()).toEqual([null, was[1]]); expect(runs).toHaveBeenCalledTimes(2); runs.mockRestore();
  });
  it('a narrower desk removes waypoints and locks outside the grid and says so, and typing in a field deletes nothing on the way', () => {
    const [a, b] = s().project.cables, w = s().project.desk.width, size = (v: number, tag = '') => s().edit(p => ({ ...p, desk: { ...p.desk, width: v } }), tag);
    s().edit(p => ({ ...p, cables: p.cables.map(c => (c.id === a.id ? { ...c, via: [[3, 5], [Math.floor(w / 25) - 1, 5]] } : c)), locks: [{ id: 'l1', kind: 'cable', cables: [b.id], cells: [[30, 5], [Math.floor(w / 25) - 1, 5]], w: 1 }] }));
    const before = s().project; size(w - 1, 'w'); size(130, 'w'); expect(s().project.locks).toEqual([]); size(w, 'w'); expect(s().project.cables).toEqual(before.cables); expect(s().project.locks).toEqual(before.locks); expect(s().msg).toBeNull();
    size(w - 200); expect(s().project.cables.find(c => c.id === a.id)!.via).toEqual([[3, 5]]); expect(s().project.locks).toEqual([]); expect(s().msg).toContain(a.name); expect(s().msg).toContain(b.name); expect(s().msg).toContain('1 waypoint');
    s().undo(); expect(s().project.locks).toHaveLength(1);
  });
});
