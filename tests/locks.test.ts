import { describe, expect, it } from 'vitest';
import { printer } from '../src/data/presets';
import { cable, device, smallProject } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
import { buildGrid } from '../src/engine/grid';
import { solve } from '../src/engine/solve';
import type { Lock, Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import type { SystemPack } from '../src/systems/types';

const check = (p: Project, s: Solution, pack: SystemPack = multiboard) => expect(validate(p, s, pack)).toEqual([]);
export const edges = (s: Solution, id: string) => { const n = s.routes.find(r => r.id === id)!.nodes; return new Set(n.slice(1).map((q, i) => [String(n[i]), String(q)].sort().join('|'))); };
export const common = (s: Solution, a: string, b: string) => { const B = edges(s, b); return [...edges(s, a)].filter(e => B.has(e)).length; };

describe('locks', () => {
  it('a locked route and a moved stretch do not change after recomputing', () => {
    const p = benchProject(), s = solve(p, undefined, 3).solutions[0], r = s.routes.find(q => q.id === 'k8')!;
    p.devices = p.devices.map(d => { const q = s.devices.find(x => x.id === d.id)!; return d.zone === 'under' ? { ...d, pinned: true, x: q.rect.x, y: q.rect.y, rot: q.rot } : d; });
    p.locks = [{ id: 'l', kind: 'cable', cables: ['k8'], cells: r.nodes, w: s.width }];
    p.rules.preference = 'filament'; p.cables = p.cables.filter(c => c.id !== 'k7');
    for (const t of solve(p, undefined, 3).solutions) { check(p, t); expect(t.routes.find(q => q.id === 'k8')!.nodes).toEqual(r.nodes); }
  });
  it('a fragment imposed by hand stays in the route', () => {
    const p = smallProject(), lock: Lock = { id: 'l', kind: 'run', cables: ['k2'], cells: Array.from({ length: 6 }, (_, i) => [8 + i, 4] as const), w: 1 };
    p.locks = [lock]; const s = solve(p, undefined, 3).solutions[0]; check(p, s); expect(s.failed).toEqual([]);
    const n = s.routes.find(q => q.id === 'k2')!.nodes.map(String); for (const c of lock.cells) expect(n).toContain(String(c));
  });
});

describe('waypoints and locks outside the grid', () => {
  /** A route with a waypoint outside the desktop must not pass through another, random cell. */
  it.each([[[40, 5]], [[5, 40]]] as [number, number][][])('waypoint %s is a named error with advice', at => {
    const p = smallProject(); p.desk = { ...p.desk, width: 800 }; const g = buildGrid(p, multiboard); expect(at[0] >= g.nx || at[1] >= g.ny).toBe(true);
    p.cables[1].via = [at]; const s = solve(p, undefined, 1).solutions[0], f = s.failed.find(q => q.cable === p.cables[1].id)!; check(p, s);
    expect(f.issue.code).toBe('via'); expect(f.issue.text).toContain(p.cables[1].name); expect(f.issue.fix).toBeTruthy(); expect(s.ok).toBe(false);
  });
  it.each(['cable', 'run'] as const)('a lock (%s) outside the grid is a lock error', kind => {
    const p = smallProject(); p.locks = [{ id: 'l', kind, cables: ['k2'], cells: Array.from({ length: 6 }, (_, i) => [buildGrid(p, multiboard).nx - 2 + i, 4] as const), w: 1 }];
    const s = solve(p, undefined, 1).solutions[0]; check(p, s); expect(s.failed.find(q => q.cable === 'k2')!.issue.code).toBe('lock');
  });
});

describe('impossible layout', () => {
  const wall = (f: (p: Project) => void) => { const p = smallProject(); f(p); const r = solve(p, undefined, 2); return { r, issues: [...r.issues, ...r.solutions[0].issues, ...r.solutions[0].failed.map(q => q.issue)] }; };
  const has = (q: ReturnType<typeof wall>, code: string) => { const i = q.issues.find(x => x.code === code); expect(i, q.issues.map(x => x.code).join()).toBeTruthy(); expect(i!.fix).toBeTruthy(); return i!; };
  it('a cut grid', () => { const q = wall(p => { p.desk.wallGap = 5; p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 1000, y: 480, w: 80, d: 80 }]; for (let j = 0; j < 24; j++) p.removed.push(`32,${j}`); }); expect(has(q, 'blocked').text).toContain('Power strip'); expect(q.r.solutions[0].ok).toBe(false); });
  it('the plug does not pass through the grommet', () => { has(wall(p => { p.desk.wallGap = 5; p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 500, y: 480, w: 20, d: 20 }]; }), 'no-pass'); });
  it('a cable thicker than the channel', () => { has(wall(p => { p.cables[1].diameter = 48; }), 'capacity'); });
  it('a cable that is too stiff', () => { has(wall(p => { p.cables[1].minBend = 400; }), 'bend'); });
  it('an area to avoid cuts off the way', () => { has(wall(p => { p.desk.wallGap = 5; p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 1000, y: 480, w: 80, d: 80 }]; p.avoid = [{ id: 'z', name: 'Z', x: 780, y: 0, w: 60, d: 600, cables: [] }]; }), 'avoid'); });
  it('a printer that is too small', () => { has(wall(p => { p.printer = { ...printer('custom'), x: 25, y: 25, z: 25 }; }), 'printer'); });
  it('a strip plugged into a strip, and overload', () => { const q = wall(p => { p.devices.push(device('strip', 's2', 'Second', 200, 100)); p.cables.push(cable('strip-lead', 'kx', 'x', 'strip.out3', 's2.in')); p.devices[0].stripMax = 40; }); has(q, 'daisy-chain'); has(q, 'overload'); });
});

