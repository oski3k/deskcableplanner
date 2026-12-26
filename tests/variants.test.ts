import { describe, expect, it } from 'vitest';
import { smallProject } from '../src/data/sample';
import { firstOf, nameThem, solve } from '../src/engine/solve';
import type { Preference, Solution } from '../src/engine/types';

/** A finished layout reduced to the numbers that decide its choice and name. */
const v = (preference: Preference, q: { parts?: number; filament?: number; cable?: number; bends?: number; nets?: number; warnings?: number; exposed?: number; ok?: boolean }): Solution => ({ preference, width: 1, title: '', ok: q.ok ?? true, failed: [], twin: null, warnings: q.warnings ?? 0, exposed: q.exposed ?? 1500, channels: Array.from({ length: q.nets ?? 3 }, (_, comp) => ({ comp })), metrics: { parts: q.parts ?? 80, filament: q.filament ?? 2500, cableLength: q.cable ?? 15000, bends: q.bends ?? 20 } }) as never;

describe('choosing the best variant', () => {
  it('a clearly lighter layout with fewer warnings wins', () => {
    const l = [v('tidy', { parts: 116, filament: 3110, warnings: 4, exposed: 1900 }), v('bends', { parts: 73, filament: 2340, warnings: 2, exposed: 1500, nets: 7 })]; expect(firstOf(l, [100, 95])).toBe(1); expect(firstOf(l, [100, 105])).toBe(1);
  });
  it('with similar layouts the person\'s goal decides', () => { const l = [v('tidy', { parts: 80 }), v('easy', { parts: 77, filament: 2450 })]; expect(firstOf(l, [100, 105])).toBe(0); expect(firstOf(l, [100, 95])).toBe(0); });
  it('fewer parts are not enough when the goal is much worse, the cable more visible, the warnings more numerous or the layout incomplete', () => {
    const a = v('tidy', { parts: 116, filament: 3110 }), b = { parts: 60, filament: 2000 };
    expect(firstOf([a, v('bends', b)], [100, 130])).toBe(0); expect(firstOf([a, v('bends', { ...b, exposed: 3000 })], [100, 90])).toBe(0); expect(firstOf([a, v('bends', { ...b, warnings: 1 })], [100, 90])).toBe(0); expect(firstOf([a, v('bends', { ...b, ok: false })], [100, 90])).toBe(0);
  });
  it('a layout worse with the other grid does not get ahead', () => { const a = { ...v('tidy', { parts: 116 }), twin: v('tidy', { parts: 100 }) }, b = { ...v('bends', { parts: 73 }), twin: v('bends', { parts: 100, warnings: 1 }) }; expect(firstOf([a, b], [100, 95])).toBe(0); });
});
describe('variant names', () => {
  const names = (l: Solution[]) => { nameThem(l); return l.map(s => s.title); };
  it('describe a real difference and do not repeat', () => {
    expect(names([v('tidy', { nets: 2, parts: 90 }), v('shortest', { cable: 15500, parts: 70, bends: 25 }), v('bends', { cable: 14000, bends: 24, parts: 85 })])).toEqual(['Connected network', 'Fewest parts', 'Shortest cables']);
    const l = names([v('tidy', { nets: 2, parts: 60, cable: 14000, bends: 10, filament: 2000 }), v('shortest', {}), v('bends', {}), v('easy', {})]); expect(l[0]).toBe('Connected network'); expect(new Set(l).size).toBe(4);
  });
  it('in a real result the numbers for comparison agree with the notes', () => {
    const r = solve(smallProject(), undefined, 2).solutions; expect(new Set(r.map(s => s.title)).size).toBe(r.length); expect(r.map(s => s.id)).toEqual(r.map((_, i) => `v${i + 1}`));
    for (const s of r) for (const q of [s, s.twin!]) { expect(q.warnings).toBe(q.issues.filter(i => i.level !== 'info').length); expect(q.exposed).toBeGreaterThanOrEqual(0); expect(q.title).toBe(s.title); }
  });
});
