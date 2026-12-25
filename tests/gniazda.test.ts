import { describe, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { placeDevices } from '../src/engine/devices';
import { buildGrid } from '../src/engine/grid';
import { assign, openOutlets, wired } from '../src/engine/outlets';
import { cableShapes } from '../src/engine/paths';
import { plugFit } from '../src/engine/plugs';
import { solve } from '../src/engine/solve';
import type { Cable, Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';

/** Listwa na środku, lampa z prawej w lewym skrajnym gnieździe, a router z lewej w prawym: tak krzyżują się kable podpinane po kolei. */
const desk = (): Project => {
  const p = ['laptop', 'monitor', 'monitor', 'dock', 'lamp', 'router'].reduce((q, t) => addWired(q, t).project, freshProject()), W = p.desk.width, D = p.desk.depth;
  const q: Project = { ...p, devices: p.devices.map(d => (d.strip ? { ...d, pinned: true, rot: 0, x: 420, y: 455 } : d.template === 'lamp' ? { ...d, x: W - d.w - 40, y: D - d.d - 40 } : d.template === 'router' ? { ...d, x: 40, y: D - d.d - 40 } : d)) };
  const l = strip(q).ports.filter(o => o.dir === 'out').sort((a, b) => a.offset - b.offset), put = (q: Project, t: string, port: string): Project => { const c = to(q, t); return { ...q, cables: q.cables.map(o => (o.id === c.id ? { ...o, from: { ...o.from, port } } : o.from.device === c.from.device && o.from.port === port ? { ...o, from: { ...c.from } } : o)) }; };
  return put(put(q, 'lamp', l[0].id), 'router', l[l.length - 1].id);
};
const strip = (p: Project) => p.devices.find(d => d.strip)!, to = (p: Project, t: string) => p.cables.find(c => c.from.device === strip(p).id && c.to.device === p.devices.find(d => d.template === t)!.id)!;
const with1 = (p: Project, id: string, f: (c: Cable) => Cable): Project => ({ ...p, cables: p.cables.map(c => (c.id === id ? f(c) : c)) }), keepAll = (p: Project): Project => ({ ...p, cables: p.cables.map(c => ({ ...c, from: { ...c.from, kept: true as const } })) });
const place = (p: Project) => placeDevices(p, buildGrid(p, pack), pack, 0), at = (p: Project, c: Cable) => strip(p).ports.find(q => q.id === c.from.port)!.offset;

describe('gniazda listwy', () => {
  it('przypisanie jest najtańsze z możliwych', () => {
    let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) % 100, all = (n: number, m: number): number[][] => (n ? all(n - 1, m).flatMap(l => Array.from({ length: m }, (_, k) => k).filter(k => !l.includes(k)).map(k => [...l, k])) : [[]]);
    for (const [n, m] of [[1, 1], [2, 2], [3, 5], [4, 4], [4, 6], [5, 5]]) for (let t = 0; t < 20; t++) {
      const c = Array.from({ length: n }, () => Array.from({ length: m }, rnd)), sum = (l: number[]) => l.reduce((a, k, i) => a + c[i][k], 0), r = assign(c);
      expect(new Set(r).size).toBe(n); expect(sum(r)).toBe(Math.min(...all(n, m).map(sum)));
    }
  });
  it('nieskończony koszt, NaN i brak kolumn nie zapętlają przypisania', () => {
    const X = Infinity, N = NaN; expect(assign([[X, 1], [1, X]])).toEqual([1, 0]); expect(assign([[N, 1], [1, N]])).toEqual([1, 0]); expect(assign([[1e308, 2], [3, 1e308]])).toEqual([1, 0]);
    for (const v of [X, -X, N, 1e308]) { const r = assign([[v, v, v], [v, v, v], [v, v, v]]); expect([...r].sort()).toEqual([0, 1, 2]); }
    expect(assign([])).toEqual([]); expect(assign([[], []])).toEqual([-1, -1]); expect(assign([[1], [2], [3]]).filter(k => k === 0)).toHaveLength(1);
  });
  it('blokada ze skrajnymi polami nie zatrzymuje układania', () => {
    const p = desk(), ids = p.cables.filter(c => c.from.device === strip(p).id).map(c => c.id), n = strip(p).ports.map(q => q.id);
    for (const v of [1e308, Infinity, NaN]) { const q = wired(p, place({ ...p, locks: ids.map((id, i) => ({ id: `l${i}`, kind: 'cable' as const, cables: [id], cells: [[v, v], [v, -v]] as [number, number][], w: 1 })) })), l = q.cables.filter(c => ids.includes(c.id)).map(c => c.from.port); expect(new Set(l).size).toBe(ids.length); expect(l.every(k => n.includes(k))).toBe(true); }
  });
  it('kabel wychodzi po tej stronie, w którą idzie', () => {
    const p = desk(), q = wired(p, place(p)); expect(q).not.toBe(p); expect(at(q, to(q, 'router'))).toBeLessThan(at(q, to(q, 'lamp')));
    const l = q.cables.filter(c => c.from.device === strip(q).id).map(c => c.from.port); expect(new Set(l).size).toBe(l.length);
    expect(place(p).ports).toEqual(place(p).ports); expect(wired(p, place(p))).toBe(q);
    // gniazda już dobrane nie zmieniają się przy następnym układaniu
    expect(place(q).ports).toBeUndefined();
  });
  it('gniazdo wskazane przez osobę, nazwane po swojemu albo wspólne zostaje', () => {
    const p = desk(), id = to(p, 'lamp').id, port = to(p, 'lamp').from.port; expect(place(p).ports).toHaveProperty(id);
    expect(place(with1(p, id, c => ({ ...c, from: { ...c.from, kept: true } }))).ports ?? {}).not.toHaveProperty(id);
    expect(place({ ...p, devices: p.devices.map(d => (d.strip ? { ...d, ports: d.ports.map(q => (q.id === port ? { ...q, name: 'Lamp' } : q)) } : d)) }).ports ?? {}).not.toHaveProperty(id);
    const other = to(p, 'router'), two = with1(p, other.id, c => ({ ...c, from: { ...c.from, port } })), l = openOutlets(two, strip(two)); expect(l.flatMap(q => q.cables.map(c => c.id))).not.toContain(id); expect(l.flatMap(q => q.ports.map(q => q.id))).not.toContain(port);
  });
  const p = desk(), r = solve(p, undefined, 2), fixed = solve(keepAll(p), undefined, 2), len = (s: Solution, id: string) => s.routes.find(q => q.id === id)!.length;
  it('lampa nie okrąża listwy, a układ przechodzi kontrolę', () => {
    for (const s of [...r.solutions, ...r.solutions.map(q => q.twin!)]) expect(validate(p, s, pack)).toEqual([]);
    const id = to(p, 'lamp').id; expect(r.solutions[0].ports).toBeDefined(); expect(fixed.solutions[0].ports).toBeUndefined();
    expect(len(r.solutions[0], id)).toBeLessThan(len(fixed.solutions[0], id)); expect(r.solutions[0].metrics.cableLength).toBeLessThan(fixed.solutions[0].metrics.cableLength);
  });
  it('rysowany kabel zaczyna się w gnieździe z układu', () => {
    const s = r.solutions[0], q = wired(p, s), d = strip(q), l = cableShapes(p, s, buildGrid(p, pack), pack), hung = -(pack.plate.thickness + pack.holder.back);
    for (const c of q.cables.filter(c => c.from.device === d.id)) { const a = l.get(c.id)![0], b = plugFit(q, d, d.ports.find(o => o.id === c.from.port)!, s.devices.find(o => o.id === d.id)!, c.plugA, hung).p; expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(5); }
  });
  it('kontrola odrzuca dubel, obce gniazdo i zmianę wbrew osobie', () => {
    const s = r.solutions[0], a = to(p, 'lamp'), b = to(p, 'router'), port = s.ports?.[b.id] ?? b.from.port, bad = (ports: Record<string, string>, q = p) => validate(q, { ...s, ports }, pack).filter(e => /outlet/.test(e));
    expect(bad({ ...s.ports, [a.id]: port })).not.toEqual([]); expect(bad({ ...s.ports, [a.id]: 'in' })).not.toEqual([]); expect(bad(s.ports!, keepAll(p))).toHaveLength(Object.keys(s.ports!).length);
  });
  it('po zablokowaniu trasy kabel zostaje w tym samym gnieździe', () => {
    const s = r.solutions[0], q = wired(p, s), id = to(p, 'lamp').id, l = s.routes.find(o => o.id === id)!, k: Project = { ...q, locks: [{ id: 'l1', kind: 'cable', cables: [id], cells: l.nodes, w: s.width }] };
    const n = solve(k, undefined, 2).solutions[0]; expect(n.routes.find(o => o.id === id)!.nodes).toEqual(l.nodes); expect(to(wired(k, n), 'lamp').from.port).toBe(to(q, 'lamp').from.port); expect(validate(k, n, pack)).toEqual([]);
  });
});
