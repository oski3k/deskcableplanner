import { beforeEach, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { sampleProject } from '../src/data/sample';
import type { Project } from '../src/engine/types';
import { additions } from '../src/state/tracking';
import { useStore } from '../src/state/store';

const s = () => useStore.getState(), names = (now: Project, was: Project) => additions(now, was).map(a => a[0]);
/** Through the store, as in the app: an edit also passes the project through its own corrections. */
const add = (preset: string) => { const was = s().project; s().edit(p => addWired(p, preset).project); return additions(s().project, was); };
beforeEach(() => { s().load(freshProject()); });

it('a laptop counts as one added device although its charger comes with it', () => {
  const l = add('laptop'); expect(l.filter(a => a[0] === 'device_added')).toEqual([['device_added', { device_type: 'laptop', came_with: 1 }]]);
  expect(l.some(a => a[0] === 'cable_added')).toBe(true);
});
it('a dock counts although it takes the charger away', () => {
  add('laptop'); expect(add('dock')[0]).toEqual(['device_added', { device_type: 'dock', came_with: 0 }]);
});
it('opening a whole desk, deleting and renaming add nothing', () => {
  const was = s().project; s().load(sampleProject()); expect(names(s().project, was)).toEqual([]);
  const full = s().project; s().edit(p => ({ ...p, cables: p.cables.slice(1) })); expect(names(s().project, full)).toEqual([]);
  const less = s().project; s().edit(p => ({ ...p, name: 'Other' })); expect(names(s().project, less)).toEqual([]);
});
