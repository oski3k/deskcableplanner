import { describe, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { cutText, diamonds } from '../src/engine/diamonds';
import { buildGrid } from '../src/engine/grid';
import { instructions, touch } from '../src/engine/instructions';
import { lengthIssues } from '../src/engine/lengths';
import { solve } from '../src/engine/solve';
import { cableSwaps } from '../src/engine/swap';
import { multiboard as pack } from '../src/systems/multiboard';
import { bodies, placeTags, stepFrame, type Box, type Tag } from '../src/ui/labels';
import { projection } from '../src/ui/projection';
import { cableNeed, cableType, partsCsv, settingsOf, shopping, trial } from '../src/ui/shopping';
import { benchProject } from './helpers/bench-desk';
import type { PlateInst, Project, Solution } from '../src/engine/types';

const metres = (v: number) => `${v / 1000} m`;
function office(): Project { let p = freshProject(); for (const t of ['laptop', 'dock', 'monitor', 'monitor', 'lamp']) p = addWired(p, t).project; p.obstacles = [{ id: 'o1', name: 'Leg', kind: 'leg', x: 30, y: 600, w: 60, d: 60, h: 700, margin: 10 }, { id: 'o2', name: 'Beam', kind: 'beam', x: 200, y: 330, w: 1000, d: 40, h: 40, margin: 10 }]; return p; }
const p = office(), sol = solve(p, undefined, 1).solutions[0], bench = benchProject(), benchSol = solve(bench, undefined, 1).solutions[0];
const cell = (s: string) => [...s.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"'));

describe('shopping list', () => {
  it('every cable is on it exactly once, and parts to buy have the pieces from the parts list', () => {
    for (const [q, s] of [[p, sol], [bench, benchSol]] as [Project, Solution][]) {
      const l = shopping(q, s), cables = l.filter(w => !w.row && w.key !== 'straps'); expect(cables.flatMap(w => w.use).sort()).toEqual(q.cables.map(c => c.name).sort()); expect(cables.reduce((a, w) => a + w.qty!, 0)).toBe(q.cables.length);
      expect(l.filter(w => w.row).map(w => [w.key, w.qty])).toEqual(s.bom.filter(r => r.group === 'buy').map(r => [r.key, r.qty])); expect(new Set(l.map(w => w.key)).size).toBe(l.length);
    }
  });
  it('a video cable is to be bought and reaches, and a power cord is to be checked', () => {
    for (const c of p.cables) { const n = cableNeed(p, sol, c), r = sol.routes.find(q => q.id === c.id)!; if (c.kind === 'video') expect(n.act, c.name).toBe('buy'); if (c.kind === 'power') expect(n.act, c.name).toBe('check'); expect(n.length!, c.name).toBeGreaterThanOrEqual(r.needed); }
  });
  it('identical cables are one item', () => {
    const v = p.cables.find(c => c.kind === 'video')!, r = sol.routes.find(q => q.id === v.id)!, q = { ...p, cables: [...p.cables, { ...v, id: 'copy', name: 'Copy' }] }, s = { ...sol, routes: [...sol.routes, { ...r, id: 'copy' }] };
    // the other monitor stands mirrored, so its cable can go to the same item
    const item = shopping(q, s).find(w => w.use.includes('Copy'))!; expect(item.act).toBe('buy'); expect(item.use).toEqual(expect.arrayContaining([v.name, 'Copy'])); expect(item.qty).toBe(item.use.length); expect(item.qty).toBeGreaterThan(1);
  });
  it('a given length: reaching is “have”, too short is “buy” with a reason, and without a route the length is not guessed', () => {
    const c = p.cables.find(q => q.kind === 'power')!, own = (owned: number | null, s = sol) => shopping({ ...p, cables: p.cables.map(q => (q.id === c.id ? { ...q, owned } : q)) }, s).find(w => w.use.includes(c.name))!;
    expect(own(9000)).toMatchObject({ act: 'have', length: 9000 }); const bad = own(50); expect(bad.act).toBe('buy'); expect(bad.note).toContain('too short');
    expect(own(null, { ...sol, routes: sol.routes.filter(r => r.id !== c.id) })).toMatchObject({ length: null, note: expect.stringContaining('No route') });
  });
  it('a cable outside the templates is named only by its category', () => {
    const v = p.cables.find(c => c.kind === 'video')!; expect(cableType(v).name).toBe('DisplayPort cable'); expect(cableType({ ...v, plugA: { ...v.plugA, w: v.plugA.w + 11 } })).toMatchObject({ name: 'Video cable', ends: expect.stringContaining('not known') });
  });
  it('the CSV file has the same pieces and names as the list', () => {
    const rows = partsCsv(p, sol, metres).replace('\ufeff', '').split('\r\n').map(cell).filter(r => r[0] !== 'Print first'), l = shopping(p, sol), print = sol.bom.filter(r => r.group !== 'buy');
    expect(rows.every(r => r.length === rows[0].length)).toBe(true); expect(rows.slice(1).map(r => [r[1], Number(r[3])])).toEqual([...l.map(w => [w.name, w.qty]), ...print.map(r => [r.info.name, r.qty])]);
    expect(rows.filter(r => r[0] === 'Buy').length).toBe(l.filter(w => w.act === 'buy').length);
  });
  it('a name from someone else\'s file does not become a formula in a spreadsheet, and numbers stay numbers', () => {
    const c = p.cables[0], out = (...names: string[]) => partsCsv({ ...p, cables: names.map(name => ({ ...c, name })) }, sol, metres), row = (...names: string[]) => cell(out(...names).split('\r\n')[1 + trial(p, sol).length + shopping(p, sol).filter(w => w.act === 'buy' && (w.row || w.key === 'straps')).length]);
    for (const v of ['=HYPERLINK("http://x","y")', '  =1+1', '+1', '-1', '@SUM(A1)']) expect(row(v)[5]).toBe(`'${v}`); expect(row('Lamp = left')[5]).toBe('Lamp = left'); expect(row('=1')[3]).toBe('1');
    // a semicolon, a tab and a line end would start a new cell or row
    expect(row('x;=1+1;')[5]).toBe('x, =1+1, '); expect(row('a\t=1\r\n=2\n=3')[5]).toBe('a, =1, =2, =3'); expect(out('x;=1+1;')).not.toMatch(/[;\t]/);
    const two = row('Lamp', '=1+1'); expect([two[3], two[5]]).toEqual(['2', "Lamp, '=1+1"]);
  });
});

describe('a trial before the other prints', () => {
  it('these are pieces from the person\'s own list: two touching plates, a channel with a connector, snaps and a holder', () => {
    for (const [q, s] of [[p, sol], [p, sol.twin!], [bench, benchSol]] as [Project, Solution][]) {
      const l = trial(q, s), plates = l.filter(t => t.row.thumb.plate).flatMap(t => t.ids).map(id => s.plates.find(x => x.id === id)!); expect(l.length).toBeGreaterThan(2);
      for (const t of l) { expect(s.bom).toContain(t.row); expect(t.qty).toBeGreaterThan(0); expect(t.qty).toBeLessThanOrEqual(t.row.qty); expect(t.row.group).not.toBe('buy'); expect(t.ids.every(i => t.row.ids.includes(i))).toBe(true); expect(t.row.info.where).not.toBe(''); }
      expect(plates.length).toBe(2); expect(touch(plates[0], plates[1])).toBe(true); const chans = s.channels.filter(c => l.some(t => t.ids.includes(c.id))), holds = s.holders.filter(c => l.some(t => t.ids.includes(c.id))); expect(chans.length).toBeGreaterThan(0);
      expect(l.find(t => t.row.thumb.snap)!.qty).toBe([...chans, ...holds].reduce((a, c) => a + c.snaps.length, 0));
    }
  });
  it('comes first in the CSV file, with settings, and does not change the totals', () => {
    const rows = partsCsv(p, sol, metres).replace('\ufeff', '').split('\r\n').map(cell).slice(1), l = trial(p, sol), sum = (c: number, r = rows) => r.reduce((a, q) => a + Number(q[c]), 0), rest = rows.slice(l.length);
    expect(rows.slice(0, l.length).map(r => [r[0], r[1], r[3], r[4]])).toEqual(l.map(t => ['Print first', t.row.info.name, '', ''])); expect(rest.some(r => r[0] === 'Print first')).toBe(false);
    l.forEach((t, i) => { expect(rows[i][6]).toBe(settingsOf(t.row, sol).map(x => x.join('=')).join(', ').replace(/;/g, ',')); expect(rows[i][7]).toContain(`Print ${t.qty} first`); }); expect(sum(3)).toBe(sum(3, rest)); expect(sum(4)).toBe(sum(4, rest));
  });
});

describe('swapping owned cables', () => {
  // four identical video cables with known needs
  const v = p.cables.find(c => c.kind === 'video')!, r = sol.routes.find(q => q.id === v.id)!, make = (l: [number, number | null][]) => ({ q: { ...p, cables: l.map(([, owned], i) => ({ ...v, id: `v${i}`, name: `V${i}`, owned })) }, s: { ...sol, routes: l.map(([length], i) => ({ ...r, id: `v${i}`, length, needed: length + 200 })) } });
  const pairs = (l: [number, number | null][]) => { const { q, s } = make(l); return [...cableSwaps(q, s.routes)].map(([a, b]) => `${a}-${b.id}`); };
  it('the list talks about swapping instead of buying, the same as the advice in Layout', () => {
    const { q, s } = make([[1500, 1000], [700, 2000]]), l = shopping(q, s).filter(w => !w.row && w.key !== 'straps'), fix = lengthIssues(q, s.routes).find(i => i.code === 'too-short')!.fix!; expect(fix).toContain('Swap it with “V1”');
    expect(l.map(w => [w.act, w.length, w.use])).toEqual([['swap', 2000, ['V0']], ['swap', 1000, ['V1']]]); expect(l[0].note).toContain('Swap it with “V1”'); expect(l[0].swap!.map(c => c.id)).toEqual(['v0', 'v1']); expect(l[1].note).toContain('“V0”'); expect(l[1].swap).toBeUndefined();
    const csv = partsCsv(q, s, metres); expect(csv).toContain('"Swap","DisplayPort cable"'); expect(csv).not.toContain('"Buy","DisplayPort cable"');
    // after the swap there is nothing left to say
    const done = { ...q, cables: q.cables.map((c, i) => ({ ...c, owned: [2000, 1000][i] })) }; expect(cableSwaps(done, s.routes).size).toBe(0); expect(shopping(done, s).filter(w => !w.row && w.key !== 'straps').every(w => w.act === 'have')).toBe(true);
  });
  it('one cable is enough for one swap, and a cable that is too short takes precedence over one that only just reaches', () => {
    expect(pairs([[1500, 1000], [1500, 1000], [700, 2000]])).toEqual(['v0-v2']); expect(pairs([[1500, 1600], [1500, 1000], [700, 2000]])).toEqual(['v1-v2']);
    expect(pairs([[1500, 1000], [700, 3000], [700, 2000]])).toEqual(['v0-v2']); expect(pairs([[1500, 1000], [900, 2000]])).toEqual([]); expect(pairs([[1500, 1000], [700, null]])).toEqual([]);
  });
  it('does not move the strip lead or a power brick output', () => {
    const strip = p.devices.find(d => d.strip)!, lead = p.cables.find(c => c.to.device === strip.id)!, { q, s } = make([[1500, 1000], [700, 2000]]), as = (c: typeof lead) => ({ ...q, cables: q.cables.map(o => ({ ...c, id: o.id, name: o.name, owned: o.owned })) }); expect(cableSwaps(as(lead), s.routes).size).toBe(0);
    const mains = p.cables.find(c => c.from.device === strip.id)!; expect(cableSwaps(as(mains), s.routes).size).toBe(1);
  });
});

it('a screw for a thin desktop has a warning right at its item', () => {
  const at = (thickness: number) => { const q = { ...p, desk: { ...p.desk, thickness } }; return shopping(q, solve(q, undefined, 1).solutions[0]).find(w => w.key === 'screw')!; }; expect(at(25).warn).toBeUndefined(); expect(at(12.7).warn).toContain('Not longer'); expect(at(8).warn).toContain('Do not drive screws');
});

describe('diamonds to remove', () => {
  it('exactly those from the layout stay, and “custom” means that something has to be removed', () => {
    let n = 0; for (const s of [sol, sol.twin, benchSol, benchSol.twin]) for (const x of s?.plates ?? []) { const d = diamonds(x); expect(d.keep.length, x.id).toBe(x.teeth.length); expect(d.cut.length > 0, x.id).toBe(!!x.spec.custom); if (d.cut.length) { n++; expect(cutText(x)).not.toBe(''); } } expect(n).toBeGreaterThan(0);
  });
  it('plates from one row of the list have the same diamonds', () => {
    for (const s of [sol, sol.twin, benchSol, benchSol.twin]) for (const r of s?.bom ?? []) if (r.thumb.plate) expect(new Set(s!.plates.filter(x => r.ids.includes(x.id)).map(cutText)).size, r.key).toBe(1);
  });
  it('numbers from the bottom and from the left in the generator view', () => {
    // the view from above is mirrored: the right edge in the generator is the smaller x
    const x = { i: 4, j: 2, spec: { nx: 3, ny: 2, borders: { right: false, top: false, left: true, bottom: true } }, teeth: [[4, 3], [6, 4]] } as unknown as PlateInst;
    expect(diamonds(x)).toEqual({ keep: [[3, 1], [1, 2]], cut: [[3, 2], [2, 2]] }); expect(cutText(x)).toBe('top edge no. 2 from the left; the top right corner');
  });
});

describe('numbers and frames in the drawing', () => {
  const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  it('the frame of a step covers its parts, and numbers do not cover holes or each other', () => {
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
  it('when there is no room, a number disappears only when the longest line is given', () => {
    const area = { x: 0, y: 0, w: 100, h: 40 }, t: Tag = { id: 'K1', body: [{ x: 0, y: 0, w: 10, h: 10 }], at: [5, 5], w: 30, h: 20 }, holes = [{ x: 0, y: 0, w: 60, h: 40 }];
    expect(placeTags([t], { holes, busy: [], area, gap: 2 }).length).toBe(1); expect(placeTags([t], { holes, busy: [], area, gap: 2, far: 20 }).length).toBe(0);
  });
});

it('step 1 explains every letter used in the numbers', () => {
  for (const [q, s] of [[p, sol], [bench, benchSol]] as [Project, Solution][]) { const st = instructions(q, s, pack), text = st[0].lines.join(' '), used = new Set(st.flatMap(x => x.ids).filter(i => /^[A-Z]\d+$/.test(i)).map(i => i[0])); expect(used.size).toBeGreaterThan(1); for (const c of used) expect(text, c).toMatch(new RegExp(`\\b${c} [a-z]`)); }
});
