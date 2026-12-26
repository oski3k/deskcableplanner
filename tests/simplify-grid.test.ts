import { describe, expect, it } from 'vitest';
import { instructions } from '../src/engine/instructions';
import { checked } from '../src/engine/check';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { signature, withGrid } from '../src/state/store';
import { multiboard } from '../src/systems/multiboard';
import { buildGrid, OK } from '../src/engine/grid';
import { thinCells } from '../src/engine/plates';
import { mountAdvice, resultSafety } from '../src/engine/safety';
import { benchProject } from './helpers/bench-desk';
import type { Solution } from '../src/engine/types';
import { randomProject } from './helpers/random-desks';

describe('simplifying the grid', () => {
  const p = benchProject(), q = { ...p, rules: { ...p.rules, minimalGrid: true } }, r = solve(p, undefined, 2);
  it('keeps the routes and removes plates that hold nothing', () => {
    for (const s of r.solutions) {
      const l = withGrid(s, true); expect(l.lean).toBe(true); expect(withGrid(s, false)).toBe(s); expect(validate(q, l, multiboard)).toEqual([]);
      expect(l.routes.map(x => x.nodes)).toEqual(s.routes.map(x => x.nodes)); expect(l.devices).toEqual(s.devices);
      expect(l.cells.length).toBeLessThan(s.cells.length / 2); expect(l.metrics.filament).toBeLessThan(s.metrics.filament); expect(l.title).toEqual(s.title);
    }
  });
  it('the same as laying out with a minimal grid straight away', () => { const o = solve(q, undefined, 2); expect(o.solutions.map(s => ({ ...s, twin: null }))).toEqual(r.solutions.map(s => s.twin)); });
  it('switching does not invalidate the layout', () => { expect(signature(q)).toBe(signature(p)); });
  it('the plates can be screwed down, and separate ones have their place given', () => {
    for (const s of r.solutions) {
      const l = s.twin!; expect(l.plates.filter(x => x.screws.length < multiboard.plate.minScrews).map(x => x.id)).toEqual([]);
      expect(instructions(q, l, multiboard).some(x => x.lines.some(t => t.startsWith('These plates stand apart')))).toBe(true);
    }
  });
  // desks where a plate grew towards its neighbour and the split still gave it the new cells, or a channel went through a passage one cell wide
  it.each([1, 2, 5, 6, 16])('on random desk %i too', n => {
    const p = randomProject(n), l = solve(p, undefined, 2).solutions.map(s => (s.lean ? s : s.twin!)); expect(l.length).toBeGreaterThan(0);
    for (const s of l) { expect(s.plates.filter(x => x.screws.length < multiboard.plate.minScrews).map(x => x.id)).toEqual([]); expect(s.issues.some(x => x.code === 'plate-mount')).toBe(false); }
  });
  it('a passage one cell wide is recognised, and the advice says what narrows it', () => {
    const p = benchProject(), D = p.desk.depth, one = { ...p, desk: { ...p.desk, cutouts: [] }, obstacles: [{ id: 'x', name: 'Beam', kind: 'other' as const, x: 300, y: D - 100, w: 100, d: 60, h: 40, margin: 5 }] }, g = buildGrid(one, multiboard), t = thinCells(g, k => g.s[k] === OK);
    const cells = [...t].flatMap((v, k) => (v ? [k] : [])); expect(cells.length).toBeGreaterThan(0); for (const k of cells) expect(g.oy + ((k / g.nx) | 0) * g.p).toBeGreaterThan(D - 60);
    const [i, j] = [cells[0] % g.nx, (cells[0] / g.nx) | 0], q = resultSafety(one, [], [{ id: 'P1', i, j, screws: [], spec: { nx: 1, ny: 1 } } as never], multiboard).find(x => x.code === 'plate-mount')!;
    expect(q.text).toContain('P1'); expect(q.fix).toContain('move “Beam” away or reduce its margin');
  });
  it('a broken second grid disappears, and the layout stays', () => {
    const [s] = r.solutions, bad = { ...s, twin: { ...s.twin!, plates: s.twin!.plates.slice(1) } };
    expect(checked(p, { ...r, solutions: [bad] }, multiboard).solutions).toEqual([{ ...s, twin: null }]);
  });
  it('the advice for a loose plate is true for this result', () => {
    let seen = 0;
    for (const n of [118, 168]) { const p = randomProject(n); if (n % 3 === 0) p.rules.hide = false; p.cables = p.cables.map((c, i) => (i % 2 ? { ...c, owned: 3000 } : c)); const l = solve(p, undefined, 1).solutions, loose = (s: Solution) => s.issues.some(i => i.code === 'plate-mount'), of = (v: Solution, lean: boolean) => (v.lean === lean ? v : v.twin!);
      for (const v of l) for (const s of [v, v.twin!]) for (const i of s.issues) if (i.code === 'plate-mount') { seen++; expect(i.fix).toBeTruthy(); expect(i.fix!.includes('“Only the grid that is needed”')).toBe(!loose(of(v, !s.lean))); const o = /The variant “(.+?)”/.exec(i.fix!)?.[1]; if (o) expect(loose(of(l.find(q => q.title === o)!, s.lean))).toBe(false); else expect(l.every(q => loose(of(q, s.lean)))).toBe(true); } }
    expect(seen).toBeGreaterThan(0);
    // no layout is better: the advice that promises nothing stays
    const bad = (id: string): Solution => ({ id, title: id, lean: false, twin: null, issues: [{ level: 'warn', code: 'plate-mount', text: 'x' }] }) as never, l = [bad('a'), bad('b')]; mountAdvice(l); expect(l[0].issues[0].fix).toMatch(/^No variant or grid setting here avoids it/);
  }, 60000);
});
