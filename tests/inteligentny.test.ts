import { describe, expect, it } from 'vitest';
import { cable, device, emptyProject, sampleProject } from '../src/data/sample';
import { cableGroups, mixing } from '../src/engine/groups';
import { solve } from '../src/engine/solve';
import type { Project, Rules } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { multiboard } from '../src/systems/multiboard';
import { benchProject } from './biurko';
import { randomProject } from './random';

const mode = (p: Project, m: Rules['mode']): Project => ({ ...p, rules: { ...p.rules, mode: m } });
/** Ile pól kanałów dzielą kable z różnych stron w najlepszym układzie. Przy okazji sprawdza wszystkie układy. */
const mixed = (p: Project, seeds = 2) => { const r = solve(p, undefined, seeds); expect(r.solutions.length).toBeGreaterThan(0); for (const s of r.solutions) expect(validate(p, s, multiboard), `${p.name} ${s.id}`).toEqual([]); return { ...mixing(cableGroups(p), r.solutions[0].routes), failed: r.solutions[0].failed.length }; };

describe('układ inteligentny', () => {
  it('jest domyślny w nowym projekcie i przechodzi przez zapis, a starsze projekty trzymają swój wybór', () => {
    expect(emptyProject().rules.mode).toBe('smart'); for (const m of ['smart', 'auto', 'together', 'separate'] as const) expect(readProject(JSON.parse(JSON.stringify(mode(benchProject(), m)))).rules.mode).toBe(m);
  });
  it('kabel należy do strony sprzętu, któremu służy, a nie listwy lub komputera', () => {
    const g = cableGroups(sampleProject()), of = (s: string) => [...g].filter(q => q[1] === s).map(q => q[0]);
    expect(of('left')).toEqual(['k3', 'k4', 'k7', 'k11']); expect(of('center')).toEqual(['k5', 'k6', 'k8', 'k16']); expect(of('right')).toEqual(['k1', 'k2', 'k9', 'k10', 'k12', 'k13', 'k14', 'k17', 'k18']);
  });
  it('kable z tej samej strony idą razem, a z różnych stron osobno', () => {
    const p = emptyProject(); p.desk.width = 1800; p.desk.depth = 700;
    p.devices = [device('strip', 's', 'Listwa', 750, 200, { pinned: true }), device('lamp', 'a', 'A', 100, 500), device('lamp', 'b', 'B', 330, 500), device('lamp', 'c', 'C', 1350, 500), device('lamp', 'd', 'D', 1600, 500)];
    p.cables = ['a', 'b', 'c', 'd'].map((d, i) => cable('flat', d, d, `s.out${i + 1}`, `${d}.ac`)); const r = mixed(p); expect(r.failed).toBe(0); expect(r.mixed).toBeLessThanOrEqual(4); expect(r.shared).toBeGreaterThan(8);
  });
  it('na losowych biurkach miesza strony dużo rzadziej niż wspólne prowadnice i nie gubi przez to kabli', () => {
    let smart = 0, plain = 0; for (let i = 0; i < 14; i++) { const p = randomProject(i), a = mixed(mode(p, 'smart'), 3), b = mixed(mode(p, 'auto'), 3); smart += a.mixed; plain += b.mixed; expect(a.failed, p.name).toBeLessThanOrEqual(b.failed); }
    expect(plain).toBeGreaterThan(20); expect(smart).toBeLessThan(plain * 0.4);
  }, 240000);
});
