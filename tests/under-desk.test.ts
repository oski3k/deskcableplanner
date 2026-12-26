import { describe, expect, it } from 'vitest';
import { creatorProject } from '../src/data/sample';
import { astray } from '../src/engine/ends';
import { solve } from '../src/engine/solve';
import type { Project } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject, randomProject } from './helpers/random-desks';

const own = (p: Project, id: string, owned: number | null): Project => ({ ...p, cables: p.cables.map(c => (c.id === id ? { ...c, owned } : c)) });
const strip = (p: Project, x: number, y: number): Project => ({ ...p, devices: p.devices.map(d => (d.id === 'strip' ? { ...d, x, y } : d)) });

describe('cables run under the desktop, not over it', () => {
  it('a speaker cable too short to go under the desktop runs along the back edge, not over the top', () => {
    // 2002 mm along the back edge, 2161 under the desktop; a shorter cable does not reach along the edge and has to go over the top
    const p = own(creatorProject(), 'k11', 2100), s = solve(p, undefined, 2).solutions[0], r = s.routes.find(q => q.id === 'k11')!, t = p.desk.thickness;
    expect(s.ok).toBe(true); expect(validate(p, s, multiboard)).toEqual([]); expect(r.length).toBeLessThanOrEqual(2100);
    const all = [...r.startFree, ...r.endFree]; all.forEach((q, i) => { if (i && Math.abs(q[0] - all[i - 1][0]) > 100) expect(Math.max(q[2], all[i - 1][2])).toBeLessThan(t); });
  });
  it('a strip at the back edge does not push cables onto the desktop', () => {
    const p = strip(creatorProject(), 1060, 575); for (const s of solve(p, undefined, 2).solutions) { expect(validate(p, s, multiboard)).toEqual([]); for (const r of s.routes) if (!r.direct) expect(astray(p, r).top, `${s.id} ${r.id}`).toBeLessThan(60); }
  });
  it('a cable that only just reaches stays under the desktop, and only one that does not reach there runs without a channel', () => {
    for (const i of [3, 7, 12, 401]) { const p = mixedProject(i); for (const s of solve(p, undefined, 2).solutions) for (const r of s.routes) if (r.why === 'short') { const c = p.cables.find(q => q.id === r.id)!; expect(c.owned, `desk ${i} ${r.id}`).not.toBeNull(); } }
  });
  it('a cable of unknown length never gets a coil, a spool or a path over the desktop for lack of length', () => {
    for (const p of [creatorProject(), randomProject(3), randomProject(11)]) for (const s of solve(p, undefined, 2).solutions) for (const r of s.routes) if (p.cables.find(c => c.id === r.id)!.owned === null) { expect(r.coil).toBeNull(); expect(r.why).not.toBe('short'); }
  });
});
