import { describe, expect, it } from 'vitest';
import { benchProject } from './helpers/bench-desk';
import { solve } from '../src/engine/solve';
import type { Project } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { getSystem } from '../src/systems';

const pack = getSystem(benchProject().system);
const run = (f: (p: Project) => Project) => { const p = f(benchProject()), s = solve(p, undefined, 2).solutions[0]; expect(validate(p, s, pack)).toEqual([]); return s; };
const solo = (p: Project, ids: string[], v: boolean): Project => ({ ...p, cables: p.cables.map(c => (ids.includes(c.id) ? { ...c, solo: v } : c)) });
const mates = (s: ReturnType<typeof run>, id: string) => new Set(s.channels.filter(c => c.spec.kind !== 'X' && c.cables.includes(id)).flatMap(c => c.cables).filter(c => c !== id));

describe('shared and separate channels', () => {
  it('a cable with its own channel shares it with no one, and the rest still may', () => {
    const s = run(p => solo(p, ['k2'], true)); expect(mates(s, 'k2').size).toBe(0); expect(s.channels.some(c => c.cables.length > 1)).toBe(true);
  });
  it('the “each separately” rule gives channels with one cable', () => { const s = run(p => ({ ...p, rules: { ...p.rules, mode: 'separate' } })); expect(s.channels.every(c => c.spec.kind === 'X' || c.cables.length === 1)).toBe(true); });
  it('the example needs no holes in the walls', () => { for (const preference of ['tidy', 'shortest'] as const) expect(run(p => ({ ...p, rules: { ...p.rules, preference } })).channels.some(c => c.spec.cuts?.length)).toBe(false); });
  it('the cable setting survives saving the project', () => { const p = readProject(JSON.parse(JSON.stringify(solo(solo(benchProject(), ['k2'], true), ['k3'], false)))); expect(p.cables.map(c => c.solo).slice(0, 4)).toEqual([undefined, true, false, undefined]); });
});
