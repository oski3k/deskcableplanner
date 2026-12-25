import { describe, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { cutText, diamonds } from '../src/engine/diamonds';
import { buildGrid } from '../src/engine/grid';
import { instructions } from '../src/engine/instructions';
import { solve } from '../src/engine/solve';
import { multiboard as pack } from '../src/systems/multiboard';
import { bodies, placeTags, stepFrame, type Box, type Tag } from '../src/ui/labels';
import { projection } from '../src/ui/projection';
import { cableNeed, cableType, partsCsv, shopping } from '../src/ui/shopping';
import { benchProject } from './biurko';
import type { PlateInst, Project, Solution } from '../src/engine/types';

const metres = (v: number) => `${v / 1000} m`;
function office(): Project { let p = freshProject(); for (const t of ['laptop', 'dock', 'monitor', 'monitor', 'lamp']) p = addWired(p, t).project; p.obstacles = [{ id: 'o1', name: 'Leg', kind: 'leg', x: 30, y: 600, w: 60, d: 60, h: 700, margin: 10 }, { id: 'o2', name: 'Beam', kind: 'beam', x: 200, y: 330, w: 1000, d: 40, h: 40, margin: 10 }]; return p; }
const p = office(), sol = solve(p, undefined, 1).solutions[0], bench = benchProject(), benchSol = solve(bench, undefined, 1).solutions[0];
const cell = (s: string) => [...s.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"'));

describe('lista zakupów', () => {
  it('każdy kabel jest na niej dokładnie raz, a części do kupienia mają sztuki z listy części', () => {
    for (const [q, s] of [[p, sol], [bench, benchSol]] as [Project, Solution][]) {
      const l = shopping(q, s), cables = l.filter(w => !w.row && w.key !== 'straps'); expect(cables.flatMap(w => w.use).sort()).toEqual(q.cables.map(c => c.name).sort()); expect(cables.reduce((a, w) => a + w.qty, 0)).toBe(q.cables.length);
      expect(l.filter(w => w.row).map(w => [w.key, w.qty])).toEqual(s.bom.filter(r => r.group === 'buy').map(r => [r.key, r.qty])); expect(new Set(l.map(w => w.key)).size).toBe(l.length);
    }
  });
  it('kabel obrazu jest do kupienia i sięga, a przewód zasilający jest do sprawdzenia', () => {
    for (const c of p.cables) { const n = cableNeed(p, sol, c), r = sol.routes.find(q => q.id === c.id)!; if (c.kind === 'video') expect(n.act, c.name).toBe('buy'); if (c.kind === 'power') expect(n.act, c.name).toBe('check'); expect(n.length!, c.name).toBeGreaterThanOrEqual(r.needed); }
  });
  it('takie same kable są jedną pozycją', () => {
    const v = p.cables.find(c => c.kind === 'video')!, r = sol.routes.find(q => q.id === v.id)!, q = { ...p, cables: [...p.cables, { ...v, id: 'kopia', name: 'Copy' }] }, s = { ...sol, routes: [...sol.routes, { ...r, id: 'kopia' }] };
    // drugi monitor stoi lustrzanie, więc jego kabel może trafić do tej samej pozycji
    const item = shopping(q, s).find(w => w.use.includes('Copy'))!; expect(item.act).toBe('buy'); expect(item.use).toEqual(expect.arrayContaining([v.name, 'Copy'])); expect(item.qty).toBe(item.use.length); expect(item.qty).toBeGreaterThan(1);
  });
  it('podana długość: sięga to „have”, za krótki to „buy” z powodem, bez trasy długość nie jest zgadywana', () => {
    const c = p.cables.find(q => q.kind === 'power')!, own = (owned: number | null, s = sol) => shopping({ ...p, cables: p.cables.map(q => (q.id === c.id ? { ...q, owned } : q)) }, s).find(w => w.use.includes(c.name))!;
    expect(own(9000)).toMatchObject({ act: 'have', length: 9000 }); const bad = own(50); expect(bad.act).toBe('buy'); expect(bad.note).toContain('too short');
    expect(own(null, { ...sol, routes: sol.routes.filter(r => r.id !== c.id) })).toMatchObject({ length: null, note: expect.stringContaining('No route') });
  });
  it('kabel spoza wzorów nazywa tylko swoją kategorią', () => {
    const v = p.cables.find(c => c.kind === 'video')!; expect(cableType(v).name).toBe('DisplayPort cable'); expect(cableType({ ...v, plugA: { ...v.plugA, w: v.plugA.w + 11 } })).toMatchObject({ name: 'Video cable', ends: expect.stringContaining('not known') });
  });
  it('plik CSV ma te same sztuki i nazwy co lista', () => {
    const rows = partsCsv(p, sol, metres).replace('\ufeff', '').split('\r\n').map(cell), l = shopping(p, sol), print = sol.bom.filter(r => r.group !== 'buy');
    expect(rows.every(r => r.length === rows[0].length)).toBe(true); expect(rows.slice(1).map(r => [r[1], Number(r[3])])).toEqual([...l.map(w => [w.name, w.qty]), ...print.map(r => [r.info.name, r.qty])]);
    expect(rows.filter(r => r[0] === 'Buy').length).toBe(l.filter(w => w.act === 'buy').length);
  });
  it('nazwa z cudzego pliku nie staje się w arkuszu formułą, a liczby zostają liczbami', () => {
    const c = p.cables[0], out = (...names: string[]) => partsCsv({ ...p, cables: names.map(name => ({ ...c, name })) }, sol, metres), row = (...names: string[]) => cell(out(...names).split('\r\n')[1 + shopping(p, sol).filter(w => w.act === 'buy' && (w.row || w.key === 'straps')).length]);
    for (const v of ['=HYPERLINK("http://x","y")', '  =1+1', '+1', '-1', '@SUM(A1)']) expect(row(v)[5]).toBe(`'${v}`); expect(row('Lamp = left')[5]).toBe('Lamp = left'); expect(row('=1')[3]).toBe('1');
    // średnik, tabulator i koniec wiersza zaczynałyby nową komórkę albo wiersz
    expect(row('x;=1+1;')[5]).toBe('x, =1+1, '); expect(row('a\t=1\r\n=2\n=3')[5]).toBe('a, =1, =2, =3'); expect(out('x;=1+1;')).not.toMatch(/[;\t]/);
    const two = row('Lamp', '=1+1'); expect([two[3], two[5]]).toEqual(['2', "Lamp, '=1+1"]);
  });
});

describe('romby do usunięcia', () => {
  it('zostają dokładnie te z układu, a „custom” znaczy, że coś trzeba usunąć', () => {
    let n = 0; for (const s of [sol, sol.twin, benchSol, benchSol.twin]) for (const x of s?.plates ?? []) { const d = diamonds(x); expect(d.keep.length, x.id).toBe(x.teeth.length); expect(d.cut.length > 0, x.id).toBe(!!x.spec.custom); if (d.cut.length) { n++; expect(cutText(x)).not.toBe(''); } } expect(n).toBeGreaterThan(0);
  });
  it('płytki z jednego wiersza listy mają te same romby', () => {
    for (const s of [sol, sol.twin, benchSol, benchSol.twin]) for (const r of s?.bom ?? []) if (r.thumb.plate) expect(new Set(s!.plates.filter(x => r.ids.includes(x.id)).map(cutText)).size, r.key).toBe(1);
  });
  it('numeruje od dołu i od lewej w widoku z generatora', () => {
    // widok z góry jest odbity: prawa krawędź z generatora to mniejsze x
    const x = { i: 4, j: 2, spec: { nx: 3, ny: 2, borders: { right: false, top: false, left: true, bottom: true } }, teeth: [[4, 3], [6, 4]] } as unknown as PlateInst;
    expect(diamonds(x)).toEqual({ keep: [[3, 1], [1, 2]], cut: [[3, 2], [2, 2]] }); expect(cutText(x)).toBe('top edge no. 2 from the left; the top right corner');
  });
});

describe('numery i kadry na rysunku', () => {
  const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  it('kadr kroku obejmuje jego części, a numery nie zasłaniają otworów ani siebie', () => {
    for (const [pr, s] of [[p, sol], [bench, benchSol]] as [Project, Solution][]) {
      const g = buildGrid(pr, pack), q = projection(pr, true);
      for (const st of instructions(pr, s, pack)) {
        const l = bodies(s, g, q, new Set(st.ids)), all = l.flatMap(b => b.body); if (!l.length) continue; const x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y)), focus = { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x, h: Math.max(...all.map(b => b.y + b.h)) - y }, f = stepFrame(pr, focus, 100), k = f.w / 640;
        expect(f.x <= focus.x + 1 && f.y <= focus.y + 1 && f.x + f.w >= focus.x + focus.w - 1 && f.y + f.h >= focus.y + focus.h - 1, st.id).toBe(true);
        const holes: Box[] = s.plates.filter(o => st.ids.includes(o.id)).flatMap(o => o.screws.map(([a, b]) => { const c = q.p(g.ox + a * g.p, g.oy + b * g.p); return { x: c[0] - 7 * k, y: c[1] - 7 * k, w: 14 * k, h: 14 * k }; }));
        const tags = l.map((b): Tag => ({ id: b.id, body: b.body, w: 30 * k, h: 20 * k, at: [b.body.reduce((a, c) => a + c.x + c.w / 2, 0) / b.body.length, b.body.reduce((a, c) => a + c.y + c.h / 2, 0) / b.body.length] })), put = placeTags(tags, { holes, busy: [], area: f, gap: 4 * k }).map(o => ({ x: o.x - 15 * k, y: o.y - 10 * k, w: 30 * k, h: 20 * k }));
        expect(put.length).toBe(l.length); for (const b of put) { expect(holes.some(h => over(b, h)), st.id).toBe(false); expect(put.some(o => o !== b && over(b, o)), st.id).toBe(false); }
      }
    }
  });
  it('gdy miejsca brak, numer znika tylko wtedy, gdy podano najdłuższą linię', () => {
    const area = { x: 0, y: 0, w: 100, h: 40 }, t: Tag = { id: 'K1', body: [{ x: 0, y: 0, w: 10, h: 10 }], at: [5, 5], w: 30, h: 20 }, holes = [{ x: 0, y: 0, w: 60, h: 40 }];
    expect(placeTags([t], { holes, busy: [], area, gap: 2 }).length).toBe(1); expect(placeTags([t], { holes, busy: [], area, gap: 2, far: 20 }).length).toBe(0);
  });
});

it('krok 1 objaśnia każdą literę użytą w numerach', () => {
  for (const [q, s] of [[p, sol], [bench, benchSol]] as [Project, Solution][]) { const st = instructions(q, s, pack), text = st[0].lines.join(' '), used = new Set(st.flatMap(x => x.ids).filter(i => /^[A-Z]\d+$/.test(i)).map(i => i[0])); expect(used.size).toBeGreaterThan(1); for (const c of used) expect(text, c).toMatch(new RegExp(`\\b${c} [a-z]`)); }
});
