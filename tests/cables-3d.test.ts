import { describe, expect, it } from 'vitest';
import { creatorProject, smallProject } from '../src/data/sample';
import { placeDevices } from '../src/engine/devices';
import { buildGrid } from '../src/engine/grid';
import { draftShapes } from '../src/engine/paths';
import { multiboard as pack } from '../src/systems/multiboard';
import { buildScene } from '../src/three/model';
import { benchProject } from './helpers/bench-desk';
import { randomProject } from './helpers/random-desks';

describe.each([['example', creatorProject()], ['test desk', benchProject()], ['small', smallProject()], ['random 3', randomProject(3)]])('cables in 3D without a layout: %s', (_, p) => {
  const g = buildGrid(p, pack), { placed } = placeDevices(p, g, pack, 0), draft = draftShapes(p, placed, g), ends = p.cables.filter(c => placed.has(c.from.device) && placed.has(c.to.device));
  it('every cable whose two devices have a place is in the scene', () => {
    expect(ends.length).toBeGreaterThan(0);
    const root = buildScene(p, null, pack, { at: { devices: [...placed.values()] }, draft, glass: true });
    expect(root.children.filter(o => o.userData.kind === 'cable').map(o => o.userData.cable).sort()).toEqual(ends.map(c => c.id).sort());
  });
  it('a cable crosses the desktop level only in a grommet or outside its outline', () => {
    const D = p.desk, hole = (x: number, y: number) => D.cutouts.some(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.d);
    for (const [id, l] of draft) for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]]; for (const v of a) expect(Number.isFinite(v)).toBe(true); if ((a[2] > 0) === (b[2] > 0)) continue;
      const k = a[2] / (a[2] - b[2]), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k; expect(x < 0 || x > D.width || y > D.depth || y < 0 || hole(x, y), `${id} ${x} ${y}`).toBe(true);
    }
  });
});
