import { describe, expect, it } from 'vitest';
import { sampleProject } from '../src/data/sample';
import { astray } from '../src/engine/ends';
import { solve } from '../src/engine/solve';
import type { Project } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject, randomProject } from './random';

const own = (p: Project, id: string, owned: number | null): Project => ({ ...p, cables: p.cables.map(c => (c.id === id ? { ...c, owned } : c)) });
const strip = (p: Project, x: number, y: number): Project => ({ ...p, devices: p.devices.map(d => (d.id === 'strip' ? { ...d, x, y } : d)) });

describe('kable idą pod blatem, a nie po nim', () => {
  it('przewód głośników za krótki na drogę pod blatem idzie po tylnej krawędzi, nie po wierzchu', () => {
    // po tylnej krawędzi to 2002 mm, pod blatem 2161; krótszy kabel nie sięga krawędzią i musi iść po wierzchu
    const p = own(sampleProject(), 'k11', 2100), s = solve(p, undefined, 2).solutions[0], r = s.routes.find(q => q.id === 'k11')!, t = p.desk.thickness;
    expect(s.ok).toBe(true); expect(validate(p, s, multiboard)).toEqual([]); expect(r.length).toBeLessThanOrEqual(2100);
    const all = [...r.startFree, ...r.endFree]; all.forEach((q, i) => { if (i && Math.abs(q[0] - all[i - 1][0]) > 100) expect(Math.max(q[2], all[i - 1][2])).toBeLessThan(t); });
  });
  it('listwa przy tylnej krawędzi nie wypycha kabli na blat', () => {
    const p = strip(sampleProject(), 1060, 575); for (const s of solve(p, undefined, 2).solutions) { expect(validate(p, s, multiboard)).toEqual([]); for (const r of s.routes) if (!r.direct) expect(astray(p, r).top, `${s.id} ${r.id}`).toBeLessThan(60); }
  });
  it('kabel na styk zostaje pod blatem, a bez kanału idzie tylko taki, który tam nie sięga', () => {
    for (const i of [3, 7, 12, 401]) { const p = mixedProject(i); for (const s of solve(p, undefined, 2).solutions) for (const r of s.routes) if (r.why === 'short') { const c = p.cables.find(q => q.id === r.id)!; expect(c.owned, `biurko ${i} ${r.id}`).not.toBeNull(); } }
  });
  it('kabel o nieznanej długości nigdy nie dostaje zwoju, szpuli ani drogi po blacie z braku długości', () => {
    for (const p of [sampleProject(), randomProject(3), randomProject(11)]) for (const s of solve(p, undefined, 2).solutions) for (const r of s.routes) if (p.cables.find(c => c.id === r.id)!.owned === null) { expect(r.coil).toBeNull(); expect(r.why).not.toBe('short'); }
  });
});
