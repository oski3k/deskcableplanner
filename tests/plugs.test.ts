import { expect, it } from 'vitest';
import { DEVICES } from '../src/data/presets';
import { creatorProject, smallProject } from '../src/data/sample';
import { socketOn } from '../src/engine/plugs';
import { randomProject } from './helpers/random-desks';
import { plugTests } from './helpers/plug-suites';

plugTests('small', smallProject()); plugTests('random 3', randomProject(3)); plugTests('example', creatorProject());

it('the port of every device template lies on its outline', () => {
  for (const t of DEVICES) { const d = { ...t.make(), id: 'd', name: '', x: 0, y: 0 }; for (const port of d.ports) { const { p: q, u } = socketOn(d, port), z = d.zone === 'under' ? [-d.h, 0] : [0, d.h]; expect(q[0] >= 0 && q[0] <= d.w && q[1] >= 0 && q[1] <= d.d && q[2] >= z[0] && q[2] <= z[1], `${t.id} ${port.id} ${q}`).toBe(true); expect(Math.hypot(...u)).toBeCloseTo(1); } }
});
