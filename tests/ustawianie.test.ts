import { describe, expect, it } from 'vitest';
import { Box3 } from 'three';
import { resettle, arrangeIssues, besideMonitor, clash, clashParts, duplicate, facing, freeSpot, magnet, seatOf, settle, turned } from '../src/engine/arrange';
import { device, emptyProject, cable } from '../src/data/sample';
import { benchProject } from './biurko';
import { addWired, freshProject } from '../src/data/guide';
import { dropRefs } from '../src/data/connect';
import { DEVICES } from '../src/data/presets';
import { footprint, placeDevices, portWorld } from '../src/engine/devices';
import { buildGrid, OBSTACLE } from '../src/engine/grid';
import { depth, outline, placedSolids, rectPoly, segPoly, solids } from '../src/engine/shape';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { signature } from '../src/state/store';
import { buildScene } from '../src/three/model';
import { multiboard } from '../src/systems/multiboard';
import type { Device, Project } from '../src/engine/types';

const mid = (d: Device) => { const f = footprint(d); return [d.x + f.w / 2, d.y + f.d / 2]; };
const desk = (devices: Device[]): Project => { const p = emptyProject(); p.desk.width = 1600; p.desk.depth = 800; p.devices = devices; return p; };
const codes = (p: Project) => arrangeIssues(p).map(i => i.code);

describe('dowolny kąt', () => {
  it('ćwiartki dają te same liczby co dawniej, a 45° prawdziwy obrys', () => {
    const d = device('monitor', 'm', 'M', 100, 200);
    expect(footprint({ ...d, rot: 90 })).toEqual({ w: 200, d: 610 }); expect(footprint({ ...d, rot: 180 })).toEqual({ w: 610, d: 200 });
    const f = footprint({ ...d, rot: 45 }); expect(f.w).toBeCloseTo((610 + 200) * Math.SQRT1_2, 6); expect(f.d).toBeCloseTo(f.w, 6);
  });
  it('obrót nie przesuwa środka, także po pełnym kole', () => {
    let d = device('monitor', 'm', 'M', 300, 200); const [x, y] = mid(d); for (let i = 0; i < 24; i++) d = { ...d, ...turned(d, d.rot + 15) };
    expect(d.rot).toBe(0); expect(mid(d)[0]).toBeCloseTo(x, 0); expect(mid(d)[1]).toBeCloseTo(y, 0);
  });
  it('port i kierunek wtyczki przechodzą płynnie przez wszystkie kąty', () => {
    const d = device('monitor', 'm', 'M', 0, 0), o = d.ports[0];
    for (let r = 0; r < 360; r++) {
      const at = (q: number) => { const f = footprint(d, q), rect = { x: 500 - f.w / 2, y: 400 - f.d / 2, ...f }; return portWorld(d, o, rect, q); }, a = at(r), b = at((r + 1) % 360);
      expect(Math.hypot(a.x - b.x, a.y - b.y), `${r}`).toBeLessThan(3); expect(Math.hypot(...a.u!)).toBeCloseTo(1, 9); expect(a.u![0] * b.u![0] + a.u![1] * b.u![1]).toBeGreaterThan(0.999);
    }
  });
  it('zapis zachowuje kąt i nowe pola, a stary projekt czyta się bez zmian', () => {
    const p = desk([device('monitor', 'm', 'M', 1, 2, { rot: 37, lift: 40, fixed: true, curve: 1500, arm: { x: 700, w: 55, d: 80 } })]); p.desk.seat = { x: 650, y: -300 };
    expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const old = JSON.parse(JSON.stringify(benchProject())); delete old.desk.seat; for (const d of old.devices) for (const k of ['lift', 'fixed', 'round', 'curve', 'arm']) delete d[k];
    expect(readProject(old)).toEqual(benchProject());
    expect(readProject({ ...old, devices: [{ ...old.devices[0], rot: -45 }, { ...old.devices[1], rot: 'x' }] }).devices.map(d => d.rot)).toEqual([315, 0]);
  });
  it('miejsce siedzenia i blokada nie unieważniają układu, a kąt tak', () => {
    const p = benchProject(), s = signature(p); expect(signature({ ...p, desk: { ...p.desk, seat: { x: 1, y: 2 } } })).toBe(s); expect(signature({ ...p, devices: p.devices.map(d => ({ ...d, fixed: true })) })).toBe(s);
    expect(signature({ ...p, devices: p.devices.map(d => ({ ...d, rot: 45 })) })).not.toBe(s);
  });
});

describe('wielokąty', () => {
  it('styk to nie kolizja, a wejście liczy się w milimetrach', () => {
    const a = rectPoly({ x: 0, y: 0, w: 10, d: 10 }); expect(depth(a, rectPoly({ x: 10, y: 0, w: 5, d: 5 }))).toBe(0); expect(depth(a, rectPoly({ x: 7, y: 0, w: 9, d: 9 }))).toBeCloseTo(3, 9);
    const o = outline({ w: 100, d: 10 }, { x: 0, y: 0, ...footprint(device('custom', 'c', 'C', 0, 0, { w: 100, d: 10 }), 45) }, 45); expect(segPoly(0, 77, 40, 40, o)).toBe(true); expect(segPoly(0, 77, 20, 60, o)).toBe(false);
  });
});

describe('ustawianie', () => {
  it('monitor po lewej skierowany do osoby stoi pod kątem dodatnim, po prawej lustrzanie', () => {
    const l = device('monitor', 'l', 'L', 0, 400), r = device('monitor', 'r', 'R', 990, 400), p = desk([l, r]); const a = facing(p, l), b = facing(p, r); expect(a).toBeGreaterThan(20); expect(a).toBeLessThan(70); expect(a + b).toBe(360);
    expect(facing({ ...p, desk: { ...p.desk, seat: { x: 305, y: -250 } } }, l)).toBe(0); expect(seatOf(p)).toEqual({ x: 800, y: -250 });
  });
  it('drugi i trzeci monitor stają obok, stykają się rogami i na nic nie wchodzą', () => {
    let p = desk([]); for (const id of ['a', 'b', 'c']) p = { ...p, devices: [...p.devices, settle(p, device('monitor', id, id, 0, 0, { w: 540 }))] };
    expect(p.devices[0].rot).toBe(0); expect(new Set(p.devices.slice(1).map(d => (d.rot > 180 ? 'prawy' : 'lewy'))).size).toBe(2); expect(codes(p)).toEqual([]);
    expect(besideMonitor(desk([]), p.devices[0])).toBeNull();
  });
  it('kolizje uwzględniają wysokość', () => {
    const m = device('monitor', 'm', 'M', 500, 500), key = device('keyboard', 'k', 'K', 520, 375), box = device('custom', 'b', 'B', 730, 560, { h: 60 });
    expect(clash(m, key)).toBe(false); expect(clash(m, box)).toBe(true); expect(clash(m, { ...box, x: 520 })).toBe(false);
    expect(codes(desk([device('speaker', 'a', 'A', 300, 400), device('speaker', 'b', 'B', 300, 400)]))).toEqual(['clash']);
    expect(codes(desk([device('mat', 'p', 'P', 400, 20), device('keyboard', 'k', 'K', 520, 60), device('mouse', 'y', 'Y', 1000, 80)]))).toEqual([]);
    expect(codes(benchProject())).toEqual([]);
  });
  it('ostrzega o krawędzi, ścianie, przelotce i zacisku', () => {
    expect(codes(desk([device('speaker', 'a', 'A', -60, 300)]))).toEqual(['edge']); expect(codes(desk([device('speaker', 'a', 'A', -400, 300)]))).toEqual(['off-desk']);
    expect(codes(desk([device('speaker', 'a', 'A', 300, 640, { lift: 100, h: 60, d: 260 })]))).toEqual(['wall']);
    const p = desk([device('speaker', 'a', 'A', 300, 500)]); p.desk.cutouts = [{ id: 'g', name: 'G', kind: 'grommet', round: true, x: 330, y: 560, w: 60, d: 60 }]; expect(codes(p)).toEqual(['covered']);
    expect(codes(desk([device('monitor', 'a', 'A', 300, 500, { arm: { x: 10, w: 60, d: 90 } })]))).toEqual(['clamp']);
  });
  it('każdy wzór dodany po kolei do pustego dużego biurka znajduje miejsce bez kolizji', () => {
    let p = desk([]); p.desk.width = 2400; p.desk.depth = 1000; for (const t of DEVICES) p = { ...p, devices: [...p.devices, settle(p, { ...t.make(), id: t.id, name: t.id, x: 0, y: 0 })] };
    expect(arrangeIssues(p).map(i => i.code + i.refs)).toEqual([]);
  });
  it('kopia staje obok, a przyciąganie dosuwa do krawędzi, osi i rogu', () => {
    const a = device('speaker', 'a', 'A', 300, 400), p = desk([a]), b = duplicate(p, a, 'b', 'B'); expect(clash(a, b)).toBe(false); expect(b.id).toBe('b');
    expect(magnet(p, b, 453, 404, 10)).toMatchObject({ x: 450, y: 400 }); expect(magnet(p, b, 722, 300, 10).x).toBe(725); expect(magnet(p, b, 4, 300, 10).x).toBe(0); expect(magnet(p, b, 600, 200, 10)).toMatchObject({ x: 600, y: 200, guides: [] });
    expect(freeSpot(p, { ...b, x: 300, y: 400 })).not.toMatchObject({ x: 300, y: 400 });
  });
});

describe('silnik pod kątem', () => {
  it('ramię blokuje siatkę pod zaciskiem', () => {
    const p = desk([device('monitor', 'm', 'M', 500, 500, { arm: { x: 800, w: 60, d: 90 } })]), g = buildGrid(p, multiboard), i = Math.floor((800 - g.ox) / g.p); expect(g.s[(g.ny - 1) * g.nx + i]).toBe(OBSTACLE); expect(g.s[(g.ny - 6) * g.nx + i]).not.toBe(OBSTACLE);
  });
  it('uchwyt drukowany zna tylko ćwiartki, własne mocowanie każdy kąt', () => {
    const p = desk([device('hub', 'a', 'A', 300, 300, { pinned: true, rot: 40 }), device('hub', 'b', 'B', 800, 300, { pinned: true, rot: 40, mount: 'own' })]), r = placeDevices(p, buildGrid(p, multiboard), multiboard, 0);
    expect(r.issues).toEqual([]); expect(r.placed.get('a')!.rot).toBe(0); expect(r.placed.get('b')!.rot).toBe(40);
  });
  it('układ z monitorami, zasilaczem i listwą pod kątem przechodzi kontrolę', () => {
    for (const rot of [15, 45, 133, 250, 315]) {
      const p = desk([device('strip', 's', 'Listwa', 700, 300, { pinned: true, rot, mount: 'own' }), device('wall-power', 'w', 'Gniazdko', 1200, 850), device('monitor', 'm', 'Monitor', 100, 250, { rot: 45 }), device('monitor', 'n', 'Na ramieniu', 800, 500, { rot, arm: { x: 1100, w: 60, d: 90 } }), device('hub', 'h', 'Hub', 300, 500, { pinned: true, rot, mount: 'own' }), device('psu', 'z', 'Zasilacz', 0, 0)]);
      p.cables = [cable('strip-lead', 'k1', 'Listwa', 'w.o1', 's.in'), cable('c13', 'k2', 'M', 's.out1', 'm.ac'), cable('c13', 'k3', 'N', 's.out2', 'n.ac'), cable('usbc', 'k4', 'H', 'h.p1', 'm.usb'), cable('flat', 'k5', 'Z', 's.out4', 'z.ac')];
      const r = solve(p, undefined, 2); expect(r.solutions.length).toBeGreaterThan(0); for (const s of r.solutions) { expect(validate(p, s, multiboard), `${rot}`).toEqual([]); expect(s.failed.map(f => f.issue.text), `${rot}`).toEqual([]); }
    }
  }, 60000);
  it('bryły każdego wzoru są wypukłe i obiegane w jedną stronę', () => {
    for (const t of DEVICES) for (const s of solids({ ...t.make(), id: 'x', name: 'x', x: 0, y: 0 })) { expect(s.z1).toBeGreaterThan(s.z0); s.p.forEach((a, i) => { const b = s.p[(i + 1) % s.p.length], c = s.p[(i + 2) % s.p.length]; expect((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), t.id).toBeGreaterThanOrEqual(-1e-6); }); }
  });
});

describe('nowe zachowania', () => {
  it('zaznacza tylko części, które na siebie wchodzą', () => {
    const m = device('monitor', 'm', 'M', 500, 500), p = desk([m, device('custom', 'b', 'B', 730, 560, { h: 60 }), device('speaker', 's', 'S', 100, 100)]), c = clashParts(p);
    expect([...c.keys()].sort()).toEqual(['b', 'm']); expect(c.get('m')!.length).toBeLessThan(solids(m).length); expect(clashParts(benchProject()).size).toBe(0);
  });
  it('wysoki sprzęt nie staje sam przed ekranem ani na podkładce', () => {
    let p = desk([]); p.desk.width = 1800; for (const [i, id] of ['monitor', 'mat', 'pc-desk', 'headphones', 'nas', 'mic'].entries()) { const t = DEVICES.find(x => x.id === id)!; p = { ...p, devices: [...p.devices, settle(p, { ...t.make(), id: `${i}`, name: id, x: 0, y: 0 })] }; }
    const [m, mat, ...rest] = p.devices, box = (d: Device) => { const f = footprint(d); return rectPoly({ x: d.x, y: d.y, ...f }); };
    for (const d of rest) { expect(depth(box(d), box(mat)), d.name).toBeLessThan(2); const [x, y] = mid(d); expect(y < mid(m)[1] && x > m.x && x < m.x + footprint(m).w, d.name).toBe(false); }
  });
  it('sprzęt na blacie w modelu 3D mieści się w swoim obrysie, a ramię sięga ekranu', () => {
    // Lampa i router celowo wystają: ramię i anteny są tylko w modelu.
    for (const t of DEVICES.filter(x => x.make().zone === 'top' && !['lamp', 'router'].includes(x.id))) for (const rot of [0, 45, 200]) {
      const d: Device = { ...t.make(), id: 'q', name: 'q', x: 500, y: 250, rot, lift: t.id === 'nas' ? 80 : 0 }, p = desk([d.arm ? { ...d, arm: { ...d.arm, x: 700 } } : d]), root = buildScene(p, null, multiboard, { gear: true }), f = footprint(d), own = root.children.filter(o => o.userData.device === 'q');
      expect(own.length, t.id).toBeGreaterThan(0); const b = new Box3(); own.forEach(o => b.expandByObject(o, true)); const P = placedSolids(d, { x: d.x, y: d.y, ...f }, rot), X = P.flatMap(q => q.p.map(v => v[0])), Y = P.flatMap(q => q.p.map(v => v[1])), x0 = Math.min(500, ...X), x1 = Math.max(500 + f.w, ...X), y0 = Math.min(250, ...Y), y1 = Math.max(250 + f.d, ...Y), top = Math.max(d.lift + d.h, ...P.map(q => q.z1)); const slack = d.lift ? 16 : t.id === 'printer' ? 62 : 6;
      expect(b.min.x, `${t.id} ${rot}`).toBeGreaterThan(x0 - slack); expect(b.max.x, `${t.id} ${rot}`).toBeLessThan(x1 + slack); expect(b.min.y, `${t.id} ${rot}`).toBeGreaterThan(y0 - slack); expect(b.max.y, `${t.id} ${rot}`).toBeLessThan(y1 + slack);
      expect(b.max.z, t.id).toBeLessThan(p.desk.thickness + top + 6); expect(root.children.some(o => o.userData.arm === 'q')).toBe(!!d.arm);
    }
  });
});

describe('monitory po dodaniu', () => {
  const build = (width: number, list: string[]) => list.reduce((r, t) => { const a = addWired(r.p, t); return { p: a.project, notes: [...r.notes, ...a.notes] }; }, { p: { ...freshProject(), desk: { ...freshProject().desk, width } }, notes: [] as string[] });
  const tops = (p: Project) => p.devices.filter(d => d.zone === 'top'), within = (p: Project, d: Device) => { const f = footprint(d); return d.x >= -0.5 && d.y >= -0.5 && d.x + f.w <= p.desk.width + 0.5 && d.y + f.d <= p.desk.depth + 0.5; };
  const turn = (d: Device) => Math.min(d.rot, 360 - d.rot);
  it('dwa monitory 610 mm obok siebie, lekko do osoby, w każdej kolejności i przy każdej szerokości', () => {
    for (const w of [1400, 1600, 2000]) for (const l of [['laptop', 'dock', 'monitor', 'monitor'], ['dock', 'lamp', 'monitor', 'laptop', 'monitor'], ['monitor', 'speaker', 'speaker', 'router', 'monitor', 'dock']]) {
      const { p, notes } = build(w, l), m = tops(p).filter(d => d.template === 'monitor').sort((a, b) => a.x - b.x), at = `${w} ${l}`;
      for (const d of tops(p)) expect(within(p, d), `${at} ${d.name}`).toBe(true); for (const d of m) expect(turn(d), at).toBeLessThanOrEqual(20);
      expect(mid(m[0])[0] + mid(m[1])[0], at).toBeCloseTo(w, -1); expect(Math.abs(mid(m[0])[1] - mid(m[1])[1]), at).toBeLessThan(2);
      expect(codes(p), at).toEqual([]); expect(notes.join(), at).not.toMatch(/not enough room|no free spot/);
    }
  });
  it('ruszony przez użytkownika sprzęt i monitor zostają na miejscu', () => {
    const a = build(1600, ['lamp', 'monitor']).p, moved = { ...a, devices: a.devices.map(d => (d.template === 'lamp' ? { ...d, pinned: true, x: 700, y: 450 } : d)) }, b = addWired(moved, 'monitor').project;
    expect(b.devices.find(d => d.template === 'lamp')).toMatchObject({ x: 700, y: 450 }); expect(codes(b)).toEqual([]);
    const own = { ...a, devices: a.devices.map(d => (d.template === 'monitor' ? { ...d, pinned: true, x: 100, y: 450 } : d)) }, c = addWired(own, 'monitor').project; expect(c.devices.find(d => d.template === 'monitor')).toMatchObject({ x: 100, y: 450 });
  });
  it('wpisanie miejsca w polu liczbowym przypina sprzęt, a zmiana wymiarów nie', () => {
    const a = build(1600, ['monitor']).p, edit = (q: Partial<Device>) => dropRefs(a, { ...a, devices: a.devices.map(d => (d.template === 'monitor' ? { ...d, ...q } : d)) }).devices.find(d => d.template === 'monitor')!;
    expect(edit({ x: 100 }).pinned).toBe(true); expect(edit({ w: 540, x: 530 }).pinned).toBe(false);
  });
  it('gdy brakuje miejsca, nic nie wystaje za blat i aplikacja to mówi', () => {
    for (const [w, n] of [[1000, 2], [1400, 3]]) { const { p, notes } = build(w, Array(n).fill('monitor')); for (const d of tops(p)) expect(within(p, d), `${w}`).toBe(true); expect(notes.join(), `${w}`).toContain('not enough room'); }
  });
});

describe('po zmianie blatu i głośniki', () => {
  const build = (list: string[], desk: Partial<Project['desk']> = {}) => list.reduce((p, t) => addWired(p, t).project, { ...freshProject(), desk: { ...freshProject().desk, ...desk } });
  const resize = (p: Project, desk: Partial<Project['desk']>) => resettle({ ...p, desk: { ...p.desk, ...desk } }), tops = (p: Project) => p.devices.filter(d => d.zone === 'top');
  const within = (p: Project, d: Device) => { const f = footprint(d); return d.x >= -5 && d.y >= -5 && d.x + f.w <= p.desk.width + 5 && d.y + f.d <= p.desk.depth + 5; };
  const list = ['laptop', 'monitor', 'monitor', 'lamp'];
  it('mniejszy blat: sprzęt ustawiony przez aplikację wraca na blat, większy też go porządkuje', () => {
    const p = build(list);
    for (const q of [{ width: 900 }, { depth: 500 }, { shape: 'L' as const, notch: { side: 'left' as const, w: 500, d: 350 } }, { width: 2000 }]) {
      const r = resize(p, q); for (const d of tops(r).filter(o => o.template !== 'monitor' || r.desk.width >= 1200)) expect(within(r, d), `${JSON.stringify(q)} ${d.name}`).toBe(true); expect(codes(r).filter(c => c === 'off-desk' || c === 'edge'), JSON.stringify(q)).toEqual([]);
    }
    const wide = resize(p, { width: 2000 }), m = tops(wide).filter(d => d.template === 'monitor'); expect(mid(m[0])[0] + mid(m[1])[0]).toBeCloseTo(2000, -1);
    expect(resettle(p)).toBe(p);
  });
  it('sprzęt przesunięty ręcznie zostaje i dostaje ostrzeżenie', () => {
    const a = build(list), p = { ...a, devices: a.devices.map(d => (d.template === 'lamp' ? { ...d, pinned: true, x: 1200, y: 400 } : d)) }, r = resize(p, { width: 900 });
    expect(r.devices.find(d => d.template === 'lamp')).toMatchObject({ x: 1200, y: 400 }); expect(arrangeIssues(r).filter(i => i.code === 'off-desk').map(i => i.refs![0])).toEqual([r.devices.find(d => d.template === 'lamp')!.id]);
  });
  it('dwa głośniki stoją lustrzanie z tyłu w każdej kolejności, a reszta im ustępuje', () => {
    const set = ['monitor', 'monitor', 'lamp', 'router', 'speaker', 'speaker'], seen = new Set<string>();
    for (const l of [set, ['speaker', 'speaker', 'lamp', 'router', 'monitor', 'monitor'], ['lamp', 'speaker', 'monitor', 'router', 'speaker', 'monitor'], ['router', 'monitor', 'speaker', 'lamp', 'monitor', 'speaker']]) {
      const p = build(l), s = tops(p).filter(d => d.template === 'speaker').sort((a, b) => a.x - b.x);
      expect(s[0].x, l.join()).toBeCloseTo(p.desk.width - footprint(s[1]).w - s[1].x, 0); expect(s[0].y).toBe(s[1].y); expect(s[0].y, l.join()).toBeGreaterThan(p.desk.depth / 2); expect(codes(p), l.join()).toEqual([]); seen.add(`${s[0].x} ${s[0].y}`);
    }
    expect(seen.size).toBe(1);
  });
});
