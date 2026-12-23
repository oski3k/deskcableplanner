import { describe, expect, it } from 'vitest';
import { printer } from '../src/data/presets';
import { cable, device, emptyProject, sampleProject, smallProject } from '../src/data/sample';
import { makeCompat, solve, solveWith } from '../src/engine/solve';
import type { Lock, Project, Solution } from '../src/engine/types';
import { fits } from '../src/engine/util';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import type { SystemPack } from '../src/systems/types';

const check = (p: Project, s: Solution, pack: SystemPack = multiboard) => expect(validate(p, s, pack)).toEqual([]);
const edges = (s: Solution, id: string) => { const n = s.routes.find(r => r.id === id)!.nodes; return new Set(n.slice(1).map((q, i) => [String(n[i]), String(q)].sort().join('|'))); };
const common = (s: Solution, a: string, b: string) => { const B = edges(s, b); return [...edges(s, a)].filter(e => B.has(e)).length; };

describe('przykładowe biurka', () => {
  it.each([['małe', smallProject], ['przykładowe', sampleProject]])('%s: wszystkie kable, poprawny układ, różne warianty', (_, mk) => {
    const p = mk(), r = solve(p, undefined, 4);
    expect(r.solutions.length).toBeGreaterThanOrEqual(2);
    for (const s of r.solutions) { check(p, s); expect(s.failed).toEqual([]); expect(s.ok).toBe(true); }
    const sig = r.solutions.map(s => JSON.stringify(s.channels.map(c => c.cells))); expect(new Set(sig).size).toBe(sig.length);
  });
  it('te same dane dają ten sam wynik', () => { expect(JSON.stringify(solve(sampleProject(), undefined, 3))).toBe(JSON.stringify(solve(sampleProject(), undefined, 3))); });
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
  it('zasilanie nie idzie z danymi', () => { const p = sampleProject(), ok = makeCompat(p); for (const s of solve(p, undefined, 3).solutions) for (const a of p.cables) for (const b of p.cables) if (a.id < b.id && !ok(a.id, b.id) && s.routes.find(r => r.id === a.id)?.nodes.length && s.routes.find(r => r.id === b.id)?.nodes.length) expect(common(s, a.id, b.id)).toBe(0); });
  it('mniejsza drukarka zmienia podział, a wszystko się mieści', () => {
    const run = (id: string) => { const p = sampleProject(); p.printer = printer(id); const s = solve(p, undefined, 2).solutions[0]; check(p, s); for (const b of s.bom) for (const q of b.prints) expect(fits(q.size, p.printer)).toBe(true); return s; };
    const big = run('bambu-256'), small = run('bambu-a1mini'), len = (s: Solution) => Math.max(...s.channels.filter(c => c.spec.kind === 'I').map(c => c.spec.len!));
    expect(small.plates.length).toBeGreaterThan(big.plates.length); expect(len(small)).toBeLessThanOrEqual(7); expect(len(big)).toBeGreaterThan(7);
    expect(Math.max(...big.plates.map(q => q.spec.nx))).toBe(9); expect(Math.max(...small.plates.map(q => q.spec.nx))).toBeLessThan(8);
  });
});

describe('blokady', () => {
  it('zablokowana trasa i przesunięty odcinek nie zmieniają się po przeliczeniu', () => {
    const p = sampleProject(), s = solve(p, undefined, 3).solutions[0], r = s.routes.find(q => q.id === 'k8')!;
    p.devices = p.devices.map(d => { const q = s.devices.find(x => x.id === d.id)!; return d.zone === 'under' ? { ...d, pinned: true, x: q.rect.x, y: q.rect.y, rot: q.rot } : d; });
    p.locks = [{ id: 'l', kind: 'cable', cables: ['k8'], cells: r.nodes, w: s.width }];
    p.rules.preference = 'filament'; p.cables = p.cables.filter(c => c.id !== 'k7');
    for (const t of solve(p, undefined, 3).solutions) { check(p, t); expect(t.routes.find(q => q.id === 'k8')!.nodes).toEqual(r.nodes); }
  });
  it('fragment narzucony ręcznie zostaje w trasie', () => {
    const p = smallProject(), lock: Lock = { id: 'l', kind: 'run', cables: ['k2'], cells: Array.from({ length: 6 }, (_, i) => [8 + i, 4] as const), w: 1 };
    p.locks = [lock]; const s = solve(p, undefined, 3).solutions[0]; check(p, s); expect(s.failed).toEqual([]);
    const n = s.routes.find(q => q.id === 'k2')!.nodes.map(String); for (const c of lock.cells) expect(n).toContain(String(c));
  });
});

describe('układ niemożliwy', () => {
  const wall = (f: (p: Project) => void) => { const p = smallProject(); f(p); const r = solve(p, undefined, 2); return { r, issues: [...r.issues, ...r.solutions[0].issues, ...r.solutions[0].failed.map(q => q.issue)] }; };
  const has = (q: ReturnType<typeof wall>, code: string) => { const i = q.issues.find(x => x.code === code); expect(i, q.issues.map(x => x.code).join()).toBeTruthy(); expect(i!.fix).toBeTruthy(); return i!; };
  it('przecięta siatka', () => { const q = wall(p => { p.desk.wallGap = 5; p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 1000, y: 480, w: 80, d: 80 }]; for (let j = 0; j < 24; j++) p.removed.push(`32,${j}`); }); expect(has(q, 'blocked').text.pl).toContain('Listwa'); expect(q.r.solutions[0].ok).toBe(false); });
  it('wtyczka nie przejdzie przez przelotkę', () => { has(wall(p => { p.desk.wallGap = 5; p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 500, y: 480, w: 20, d: 20 }]; }), 'no-pass'); });
  it('kabel grubszy niż kanał', () => { has(wall(p => { p.cables[1].diameter = 48; }), 'capacity'); });
  it('za sztywny kabel', () => { has(wall(p => { p.cables[1].minBend = 400; }), 'bend'); });
  it('obszar do omijania odcina drogę', () => { has(wall(p => { p.desk.wallGap = 5; p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 1000, y: 480, w: 80, d: 80 }]; p.avoid = [{ id: 'z', name: 'Z', x: 780, y: 0, w: 60, d: 600, cables: [] }]; }), 'avoid'); });
  it('drukarka za mała', () => { has(wall(p => { p.printer = { ...printer('custom'), x: 25, y: 25, z: 25 }; }), 'printer'); });
  it('listwa w listwie i przeciążenie', () => { const q = wall(p => { p.devices.push(device('strip', 's2', 'Druga', 200, 100)); p.cables.push(cable('strip-lead', 'kx', 'x', 'strip.out3', 's2.in')); p.devices[0].stripMax = 40; }); has(q, 'daisy-chain'); has(q, 'overload'); });
});

describe('inny system siatki', () => {
  it('silnik działa na sztucznym pakiecie 28 mm bez zmian w algorytmie', () => {
    const k = 28 / 25, m = multiboard, sz = (q: { x: number; y: number; z: number }) => ({ x: q.x * k, y: q.y * k, z: q.z });
    const pack: SystemPack = { ...m, id: 'test-28', pitch: 28, plate: { ...m.plate, size: s => sz(m.plate.size(s)) }, channel: { ...m.channel, innerWidth: w => w * 28 - 6, innerArea: (w, h) => (w * 28 - 6) * h, curveRadius: (w, r) => 28 * (w / 2 + r - 1), prints: s => { const q = m.channel.prints(s); return { base: sz(q.base), lid: sz(q.lid) }; } } };
    const p = sampleProject(), r = solveWith(p, pack, undefined, 2); expect(r.solutions.length).toBeGreaterThan(0);
    for (const s of r.solutions) { check(p, s, pack); expect(s.failed).toEqual([]); }
    expect(Math.max(...r.solutions[0].plates.map(q => q.spec.nx))).toBe(8);
  });
});

describe('walidator naprawdę wykrywa błędy', () => {
  const base = () => { const p = sampleProject(); return { p, s: structuredClone(solve(p, undefined, 2).solutions[0]) }; };
  const { p, s } = base();
  const spoil: [string, (s: Solution, p: Project) => void][] = [
    ['brakujący kanał', t => { t.channels.splice(0, 1); }], ['przesunięty kanał', t => { const c = t.channels[0]; c.cells = c.cells.map(q => [q[0], q[1] - 1]); }],
    ['brak płytki', t => { t.plates.pop(); }], ['snap w złym miejscu', t => { t.channels[0].snaps = [[0, 0]]; }], ['brak mocowania', t => { t.channels[0].snaps = []; }],
    ['przerwana trasa', t => { t.routes.find(r => r.nodes.length > 4)!.nodes.splice(2, 1); }], ['zła ilość na liście', t => { t.bom[0].qty++; }], ['lustrzany zakręt', t => { t.channels.find(c => c.spec.kind === 'L' || c.spec.kind === 'C')!.dirs.reverse(); }],
    ['przepełniony kanał', (_, q) => { q.rules.maxFill = 0.05; }], ['za mały promień', (_, q) => { q.cables.forEach(c => { c.minBend = 500; }); }], ['za mała drukarka', (_, q) => { q.printer = printer('bambu-a1mini'); }],
    ['zakaz wspólnego kanału', (_, q) => { q.rules.mode = 'separate'; }], ['przeszkoda na trasie', (t, q) => { const c = t.channels[0].cells[0]; q.removed.push(`${c[0]},${c[1]}`); }],
  ];
  it.each(spoil)('%s', (_, f) => { const t = structuredClone(s), q = structuredClone(p); expect(validate(q, t, multiboard)).toEqual([]); f(t, q); expect(validate(q, t, multiboard).length).toBeGreaterThan(0); });
});
