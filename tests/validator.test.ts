import { describe, expect, it } from 'vitest';
import { printer } from '../src/data/presets';
import { benchProject } from './helpers/bench-desk';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { checked } from '../src/engine/check';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';

describe('the validator really detects errors', () => {
  const base = () => { const p = benchProject(); return { p, s: structuredClone(solve(p, undefined, 2).solutions[0]) }; };
  const { p, s } = base();
  const spoil: [string, (s: Solution, p: Project) => void][] = [
    ['missing channel', t => { t.channels.splice(0, 1); }], ['shifted channel', t => { const c = t.channels[0]; c.cells = c.cells.map(q => [q[0], q[1] - 1]); }],
    ['missing plate', t => { t.plates.pop(); }], ['snap in the wrong place', t => { t.channels[0].snaps = [[0, 0]]; }], ['missing mount', t => { t.channels[0].snaps = []; }],
    ['broken route', t => { t.routes.find(r => r.nodes.length > 4)!.nodes.splice(2, 1); }], ['wrong quantity in the list', t => { t.bom[0].qty++; }], ['mirrored bend', t => { t.channels.find(c => c.spec.kind === 'L' || c.spec.kind === 'C')!.dirs.reverse(); }],
    ['overfilled channel', (_, q) => { q.rules.maxFill = 0.05; }], ['radius too small', (_, q) => { q.cables.forEach(c => { c.minBend = 500; }); }], ['printer too small', (_, q) => { q.printer = printer('bambu-a1mini'); }],
    ['forbidden shared channel', (_, q) => { q.rules.mode = 'separate'; }], ['false length', t => { t.routes[0].length -= 40; }], ['a cable that is too short accepted as good', (_, q) => { q.cables[0].owned = 300; }], ['coil in a channel', t => { const c = t.routes.find(x => x.coil?.at)!.coil!, n = t.channels[0].cells[0]; c.box = { x: n[0] * 25, y: n[1] * 25, w: 100, d: 100 }; }],
    ['strip outside the chosen area', (_, q) => { q.devices.find(d => d.id === 'strip')!.area = 'left-front'; }], ['rotated against the ban', (t, q) => { const d = q.devices.find(x => x.id === 'strip')!; d.anyRot = false; d.rot = (((t.devices.find(x => x.id === 'strip')!.rot + 90) % 360) as 0 | 90 | 180 | 270); }],
    ['obstacle on the route', (t, q) => { const c = t.channels[0].cells[0]; q.removed.push(`${c[0]},${c[1]}`); }],
  ];
  it.each(spoil)('%s', (_, f) => { const t = structuredClone(s), q = structuredClone(p); expect(validate(q, t, multiboard)).toEqual([]); f(t, q); expect(validate(q, t, multiboard).length).toBeGreaterThan(0); });
});

describe('validation in the app', () => {
  const p = benchProject(), r = solve(p, undefined, 2), spoil = (s: Solution): Solution => ({ ...structuredClone(s), plates: s.plates.slice(1) });
  it('lets good variants through and rejects a broken one', () => {
    expect(checked(p, r, multiboard).solutions).toEqual(r.solutions);
    expect(checked(p, { ...r, solutions: [spoil(r.solutions[0]), ...r.solutions] }, multiboard).solutions).toEqual(r.solutions);
  });
  it('when everything is broken, forbids printing', () => {
    const s = checked(p, { ...r, solutions: [spoil(r.solutions[0])] }, multiboard).solutions; expect(s).toHaveLength(1); expect(s[0].ok).toBe(false); expect(s[0].issues[0]).toMatchObject({ level: 'error', code: 'check' });
  });
});
