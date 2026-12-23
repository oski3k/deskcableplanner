import { describe, expect, it } from 'vitest';
import { printer } from '../src/data/presets';
import { sampleProject } from '../src/data/sample';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { checked } from '../src/engine/check';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';

describe('walidator naprawdę wykrywa błędy', () => {
  const base = () => { const p = sampleProject(); return { p, s: structuredClone(solve(p, undefined, 2).solutions[0]) }; };
  const { p, s } = base();
  const spoil: [string, (s: Solution, p: Project) => void][] = [
    ['brakujący kanał', t => { t.channels.splice(0, 1); }], ['przesunięty kanał', t => { const c = t.channels[0]; c.cells = c.cells.map(q => [q[0], q[1] - 1]); }],
    ['brak płytki', t => { t.plates.pop(); }], ['snap w złym miejscu', t => { t.channels[0].snaps = [[0, 0]]; }], ['brak mocowania', t => { t.channels[0].snaps = []; }],
    ['przerwana trasa', t => { t.routes.find(r => r.nodes.length > 4)!.nodes.splice(2, 1); }], ['zła ilość na liście', t => { t.bom[0].qty++; }], ['lustrzany zakręt', t => { t.channels.find(c => c.spec.kind === 'L' || c.spec.kind === 'C')!.dirs.reverse(); }],
    ['przepełniony kanał', (_, q) => { q.rules.maxFill = 0.05; }], ['za mały promień', (_, q) => { q.cables.forEach(c => { c.minBend = 500; }); }], ['za mała drukarka', (_, q) => { q.printer = printer('bambu-a1mini'); }],
    ['zakaz wspólnego kanału', (_, q) => { q.rules.mode = 'separate'; }], ['fałszywa długość', t => { t.routes[0].length -= 40; }], ['za krótki kabel uznany za dobry', (_, q) => { q.cables[0].owned = 300; }], ['zwój w kanale', t => { const c = t.routes.find(x => x.coil?.at)!.coil!, n = t.channels[0].cells[0]; c.box = { x: n[0] * 25, y: n[1] * 25, w: 100, d: 100 }; }],
    ['listwa poza wskazanym rejonem', (_, q) => { q.devices.find(d => d.id === 'strip')!.area = 'left-front'; }], ['obrócona wbrew zakazowi', (t, q) => { const d = q.devices.find(x => x.id === 'strip')!; d.anyRot = false; d.rot = (((t.devices.find(x => x.id === 'strip')!.rot + 90) % 360) as 0 | 90 | 180 | 270); }],
    ['przeszkoda na trasie', (t, q) => { const c = t.channels[0].cells[0]; q.removed.push(`${c[0]},${c[1]}`); }],
  ];
  it.each(spoil)('%s', (_, f) => { const t = structuredClone(s), q = structuredClone(p); expect(validate(q, t, multiboard)).toEqual([]); f(t, q); expect(validate(q, t, multiboard).length).toBeGreaterThan(0); });
});

describe('kontrola w aplikacji', () => {
  const p = sampleProject(), r = solve(p, undefined, 2), spoil = (s: Solution): Solution => ({ ...structuredClone(s), plates: s.plates.slice(1) });
  it('przepuszcza dobre warianty i odrzuca zepsuty', () => {
    expect(checked(p, r, multiboard).solutions).toEqual(r.solutions);
    expect(checked(p, { ...r, solutions: [spoil(r.solutions[0]), ...r.solutions] }, multiboard).solutions).toEqual(r.solutions);
  });
  it('gdy wszystko jest zepsute, zabrania druku', () => {
    const s = checked(p, { ...r, solutions: [spoil(r.solutions[0])] }, multiboard).solutions; expect(s).toHaveLength(1); expect(s[0].ok).toBe(false); expect(s[0].issues[0]).toMatchObject({ level: 'error', code: 'check' });
  });
});
