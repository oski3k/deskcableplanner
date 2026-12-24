import { describe, expect, it } from 'vitest';
import { printer } from '../src/data/presets';
import { cable, device, emptyProject, smallProject } from '../src/data/sample';
import { benchProject } from './biurko';
import { makeCompat, netsOf, solve, solveWith } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { fits } from '../src/engine/util';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import type { SystemPack } from '../src/systems/types';

const check = (p: Project, s: Solution, pack: SystemPack = multiboard) => expect(validate(p, s, pack)).toEqual([]);
const edges = (s: Solution, id: string) => { const n = s.routes.find(r => r.id === id)!.nodes; return new Set(n.slice(1).map((q, i) => [String(n[i]), String(q)].sort().join('|'))); };
const common = (s: Solution, a: string, b: string) => { const B = edges(s, b); return [...edges(s, a)].filter(e => B.has(e)).length; };

describe('przykładowe biurka', () => {
  it.each([['małe', smallProject], ['przykładowe', benchProject]])('%s: wszystkie kable, poprawny układ, różne warianty', (_, mk) => {
    const p = mk(), r = solve(p, undefined, 4);
    expect(r.solutions.length).toBeGreaterThanOrEqual(2);
    for (const s of r.solutions) { check(p, s); expect(s.failed).toEqual([]); expect(s.ok).toBe(true); }
    const sig = r.solutions.map(s => JSON.stringify(s.channels.map(c => c.cells))); expect(new Set(sig).size).toBe(sig.length);
  });
  it('te same dane dają ten sam wynik', () => { expect(JSON.stringify(solve(benchProject(), undefined, 3))).toBe(JSON.stringify(solve(benchProject(), undefined, 3))); });
});

describe('warianty', () => {
  it('nazwa wariantu odpowiada liczbom', () => {
    for (const p of [benchProject(), smallProject()]) { const l = solve(p).solutions; for (const s of l) { if (s.title.pl === 'Najkrótsze kable') expect(s.metrics.cableLength).toBeLessThanOrEqual(Math.min(...l.map(q => q.metrics.cableLength)) + 1); if (s.title.pl === 'Najmniej zakrętów') expect(s.metrics.bends).toBe(Math.min(...l.map(q => q.metrics.bends))); if (s.title.pl === 'Najmniej filamentu') expect(s.metrics.filament).toBeLessThanOrEqual(Math.min(...l.map(q => q.metrics.filament)) + 1); } }
  });
});
describe('połączona sieć', () => {
  const kinds = (s: Solution, k: string) => s.channels.filter(c => c.spec.kind === k).length, cuts = (s: Solution) => s.channels.reduce((a, c) => a + (c.spec.cuts?.length ?? 0), 0);
  it('nie ma więcej osobnych sieci niż najkrótszy układ, a rozgałęzia je trójnikami, nie wycięciami', () => {
    let tees = 0, holes = 0; // wycięcie zostaje tylko tam, gdzie T się nie mieści, np. przy krawędzi blatu
    for (const mk of [benchProject, smallProject]) {
      const run = (q: Project['rules']['preference']) => { const p = mk(); p.rules.preference = q; const s = solve(p).solutions[0]; check(p, s); expect(s.failed).toEqual([]); return s; }, tidy = run('tidy'), short = run('shortest');
      expect(tidy.preference).toBe('tidy'); expect(netsOf(tidy.channels)).toBeLessThanOrEqual(netsOf(short.channels)); tees += kinds(tidy, 'T'); holes += cuts(tidy);
    }
    expect(tees).toBeGreaterThan(2); expect(tees).toBeGreaterThan(holes);
  });
  it('cztery kable z czterech stron spotykają się w krzyżaku', () => {
    const p = emptyProject(); p.desk.wallGap = 5; p.rules.separatePower = false;
    p.devices = [device('hub', 'a', 'A', 100, 330, { pinned: true, rot: 90 }), device('hub', 'b', 'B', 1200, 330, { pinned: true, rot: 270 }), device('hub', 'c', 'C', 650, 60, { pinned: true }), device('hub', 'd', 'D', 650, 600, { pinned: true, rot: 180 })];
    p.cables = [cable('usbc', 'c1', '1', 'a.p1', 'b.p1'), cable('usbc', 'c2', '2', 'c.p1', 'd.p1')];
    const l = solve(p, undefined, 4).solutions; for (const s of l) check(p, s); expect(l.some(s => kinds(s, 'X') > 0)).toBe(true);
  });
});
describe('zasady', () => {
  const both = (mode: Project['rules']['mode']) => {
    const p = emptyProject(); p.desk.width = 1500; p.desk.depth = 700; p.rules.mode = mode;
    p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: false, x: 1300, y: 300, w: 80, d: 100 }]; p.desk.wallGap = 5;
    p.devices = [device('hub', 'hub', 'Hub', 200, 300, { pinned: true, rot: 90 }), device('dock', 'a', 'Dok', 1000, 420)];
    p.cables = [cable('usbc', 'c1', 'A', 'hub.p1', 'a.host'), cable('usbc', 'c2', 'B', 'hub.p2', 'a.lan')];
    return p;
  };
  it('osobno: żaden kabel nie dzieli kanału', () => { const p = both('separate'); for (const s of solve(p).solutions) { check(p, s); expect(s.failed).toEqual([]); expect(s.channels.filter(c => c.spec.kind !== 'X').every(c => c.cables.length === 1)).toBe(true); expect(common(s, 'c1', 'c2')).toBe(0); } });
  it('razem: kable dzielą większość trasy', () => { const p = both('together'), s = solve(p).solutions[0]; check(p, s); expect(common(s, 'c1', 'c2')).toBeGreaterThan(edges(s, 'c1').size * 0.6); });
  it('zawsze razem i zawsze osobno mają pierwszeństwo', () => {
    const p = both('together'); p.rules.pairs = [{ a: 'c1', b: 'c2', rule: 'apart' }]; const s = solve(p).solutions[0]; check(p, s); expect(common(s, 'c1', 'c2')).toBe(0);
    const q = both('separate'); q.rules.pairs = [{ a: 'c1', b: 'c2', rule: 'together' }]; const t = solve(q).solutions[0]; check(q, t); expect(common(t, 'c1', 'c2')).toBeGreaterThan(5);
  });
  it('zasilanie nie idzie z danymi', () => { const p = benchProject(), ok = makeCompat(p); for (const s of solve(p, undefined, 3).solutions) for (const a of p.cables) for (const b of p.cables) if (a.id < b.id && !ok(a.id, b.id) && s.routes.find(r => r.id === a.id)?.nodes.length && s.routes.find(r => r.id === b.id)?.nodes.length) expect(common(s, a.id, b.id)).toBe(0); });
  it('mniejsza drukarka zmienia podział, a wszystko się mieści', () => {
    const run = (id: string) => { const p = benchProject(); p.printer = printer(id); const s = solve(p, undefined, 2).solutions[0]; check(p, s); for (const b of s.bom) for (const q of b.prints) expect(fits(q.size, p.printer)).toBe(true); return s; };
    const big = run('bambu-256'), small = run('bambu-a1mini'), len = (s: Solution) => Math.max(...s.channels.filter(c => c.spec.kind === 'I').map(c => c.spec.len!));
    expect(small.plates.length).toBeGreaterThan(big.plates.length); expect(len(small)).toBeLessThanOrEqual(7); expect(len(big)).toBeGreaterThan(7);
    expect(Math.max(...big.plates.map(q => q.spec.nx))).toBe(9); expect(Math.max(...small.plates.map(q => q.spec.nx))).toBeLessThan(8);
  });
});

describe('inny system siatki', () => {
  it('silnik działa na sztucznym pakiecie 28 mm bez zmian w algorytmie', () => {
    const k = 28 / 25, m = multiboard, sz = (q: { x: number; y: number; z: number }) => ({ x: q.x * k, y: q.y * k, z: q.z });
    const pack: SystemPack = { ...m, id: 'test-28', pitch: 28, plate: { ...m.plate, size: s => sz(m.plate.size(s)) }, channel: { ...m.channel, innerWidth: w => w * 28 - 6, innerArea: (w, h) => (w * 28 - 6) * h, curveRadius: (w, r) => 28 * (w / 2 + r - 1), prints: s => { const q = m.channel.prints(s); return { base: sz(q.base), lid: sz(q.lid) }; } } };
    const p = benchProject(), r = solveWith(p, pack, undefined, 2); expect(r.solutions.length).toBeGreaterThan(0);
    for (const s of r.solutions) { check(p, s, pack); expect(s.failed).toEqual([]); }
    expect(Math.max(...r.solutions[0].plates.map(q => q.spec.nx))).toBe(8);
  });
});

