import { describe, expect, it } from 'vitest';
import { instructions } from '../src/engine/instructions';
import { checked } from '../src/engine/check';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { signature, withGrid } from '../src/state/store';
import { multiboard } from '../src/systems/multiboard';
import { benchProject } from './biurko';

describe('uproszczenie siatki', () => {
  const p = benchProject(), q = { ...p, rules: { ...p.rules, minimalGrid: true } }, r = solve(p, undefined, 2);
  it('zostawia trasy, a usuwa płytki, które nic nie trzymają', () => {
    for (const s of r.solutions) {
      const l = withGrid(s, true); expect(l.lean).toBe(true); expect(withGrid(s, false)).toBe(s); expect(validate(q, l, multiboard)).toEqual([]);
      expect(l.routes.map(x => x.nodes)).toEqual(s.routes.map(x => x.nodes)); expect(l.devices).toEqual(s.devices);
      expect(l.cells.length).toBeLessThan(s.cells.length / 2); expect(l.metrics.filament).toBeLessThan(s.metrics.filament); expect(l.title).toEqual(s.title);
    }
  });
  it('to samo, co układanie od razu z oszczędną siatką', () => { const o = solve(q, undefined, 2); expect(o.solutions.map(s => ({ ...s, twin: null }))).toEqual(r.solutions.map(s => s.twin)); });
  it('przełączenie nie unieważnia układu', () => { expect(signature(q)).toBe(signature(p)); });
  it('płytki da się przykręcić, a osobne mają podane miejsce', () => {
    for (const s of r.solutions) {
      const l = s.twin!; expect(l.plates.filter(x => x.screws.length < multiboard.plate.minScrews).map(x => x.id)).toEqual([]);
      expect(instructions(q, l, multiboard).some(x => x.lines.some(t => t.pl.startsWith('Te płytki stoją osobno')))).toBe(true);
    }
  });
  it('zepsuta druga siatka znika, a układ zostaje', () => {
    const [s] = r.solutions, bad = { ...s, twin: { ...s.twin!, plates: s.twin!.plates.slice(1) } };
    expect(checked(p, { ...r, solutions: [bad] }, multiboard).solutions).toEqual([{ ...s, twin: null }]);
  });
});
