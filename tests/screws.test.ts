import { describe, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { buildScene } from '../src/three/model';
import { instructions } from '../src/engine/instructions';
import { screwFor } from '../src/engine/screws';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';
import { partsCsv, shopping, trial } from '../src/ui/shopping';

/** A height-adjustable desk with a computer on the floor, so it has a chain with its own screws. */
function desk(thickness: number): { p: Project; s: Solution } {
  let p = freshProject(); p.desk = { ...p.desk, sitStand: true, heightMin: 720, heightMax: 1180, thickness }; for (const t of ['pc-floor', 'monitor']) p = addWired(p, t).project;
  const s = solve(p, undefined, 1).solutions[0]; expect(validate(p, s, pack)).toEqual([]); return { p, s };
}
const buy = (q: ReturnType<typeof desk>, key: string) => shopping(q.p, q.s).find(w => w.key === key)!, lines = (q: ReturnType<typeof desk>) => instructions(q.p, q.s, pack).flatMap(x => x.lines).filter(l => l.startsWith('Screw length'));

/** Rows of the CSV file: what to do, the name and the quantity. */
const csv = (q: ReturnType<typeof desk>) => partsCsv(q.p, q.s, v => `${v}`).split('\r\n').map(l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"'))).map(r => [r[0], r[1], r[3]]);

describe('the screw length depends on the desktop thickness', () => {
  it('selection: the usual one when it fits, then a shorter one, and finally the shortest with a warning', () => {
    expect(screwFor(pack.screw, 25)).toEqual({ length: 15, enters: 12, safe: true }); expect(screwFor(pack.screw, 15).length).toBe(15); expect(screwFor(pack.screw, 12.7)).toEqual({ length: 12, enters: 9, safe: true }); expect(screwFor(pack.screw, 11)).toMatchObject({ length: 12, safe: false });
    expect(screwFor(pack.drop.chain.screw, 12.7)).toEqual({ length: 20, enters: 9, safe: true }); expect(screwFor(pack.drop.chain.screw, 10)).toMatchObject({ length: 16, safe: true });
  });
  it('a thick desktop: the list and instructions unchanged', () => { const q = desk(25); expect(q.s.drops.some(d => d.kind === 'chain')).toBe(true); expect(buy(q, 'screw')).toMatchObject({ name: 'Wood screw 4.0 × 15 mm (#8 × 5/8")', note: 'Drill a shallow pilot hole.' }); expect(buy(q, 'Z:screw').name).toBe('Wood screw 4.0 × 20 mm'); expect(lines(q)).toEqual([]); expect(shopping(q.p, q.s).some(w => w.act === 'avoid' || w.key === 'glue')).toBe(false); });
  it('a 12.7 mm desktop: the same shorter length in the list, the instructions and the model', () => {
    const q = desk(12.7), row = q.s.bom.find(r => r.key === 'screw')!; expect(row.thumb.screw).toBe(12); expect(buy(q, 'screw').name).toBe('Wood screw 4.0 × 12 mm'); expect(buy(q, 'screw').note).toContain('12.7 mm'); expect(buy(q, 'screw')).toMatchObject({ act: 'buy', qty: row.qty }); expect(shopping(q.p, q.s).some(w => w.act === 'avoid' || w.key === 'glue')).toBe(false); expect(lines(q).some(l => l.startsWith('Screw length: 12 mm.'))).toBe(true); expect(q.s.issues.some(i => i.code === 'screw-long')).toBe(false);
    let tall = 0; buildScene(q.p, q.s, pack, {}).traverse(o => { if (o.userData.kind === 'screws') { const g = (o as unknown as { geometry: { computeBoundingBox(): void; boundingBox: { min: { z: number }; max: { z: number } } } }).geometry; g.computeBoundingBox(); tall = g.boundingBox.max.z; } }); expect(tall).toBeCloseTo(12, 0);
  });
  it.each([8, 7])('a %i mm desktop: the list, instructions and notes say not to drive screws and what to use instead', t => {
    const q = desk(t), all = instructions(q.p, q.s, pack), say = `Do not drive screws into this ${t} mm desktop`, chain = !screwFor(pack.drop.chain.screw, t).safe; expect(chain).toBe(t === 7);
    for (const k of chain ? ['screw', 'Z:screw'] : ['screw']) { const w = buy(q, k); expect(w.note).toMatch(/^Do not buy these for this desk/); expect(w.note).toContain(say); expect(w.note).toContain('adhesive mounting'); expect(w.note).not.toContain('pilot hole'); expect(w.row!.avoid).toBe(true); }
    const plates = all.filter(x => x.phase === 'plates'), drop = all.find(x => x.title.startsWith('Fit the cable chain'))!; expect(plates.length).toBeGreaterThan(0);
    for (const x of chain ? [...plates, drop] : plates) { const s = x.lines.join(' '); expect(s).toContain(say); expect(s).toContain('adhesive mounting'); expect(s).not.toMatch(/pilot holes|Screw the top base/); expect(x.title).not.toContain('Screw'); }
    expect(drop.lines.some(l => l.startsWith('Screw the top base'))).toBe(!chain);
    for (const c of chain ? ['screw-long', 'chain-screw'] : ['screw-long']) { const i = q.s.issues.find(o => o.code === c)!; expect(i.text).toContain('Do not screw'); expect(i.fix).toContain('adhesive mounting'); }
    // unsafe screws are not a purchase and have no quantity, and in their place stands glued mounting, also without a quantity or load rating
    const l = shopping(q.p, q.s), bad = chain ? ['screw', 'Z:screw'] : ['screw'], glue = l.find(w => w.key === 'glue')!, file = csv(q); expect(l.filter(w => w.act === 'avoid').map(w => [w.key, w.qty])).toEqual(expect.arrayContaining(bad.map(k => [k, null]))); expect(l.filter(w => w.act === 'avoid').length).toBe(bad.length);
    expect(l.filter(w => w.act === 'buy' && w.row?.thumb.screw).map(w => w.key)).toEqual(chain ? [] : ['Z:screw']); expect(glue).toMatchObject({ act: 'buy', name: 'Adhesive mounting', qty: null }); expect(glue.note).toContain('the plates'); expect(glue.note.includes('chain base')).toBe(chain); expect(glue.note).toContain('no load rating');
    expect(file.filter(r => r[1].startsWith('Wood screw')).map(r => [r[0], r[2] === ''])).toEqual(chain ? [['Do not use', true], ['Do not use', true]] : [['Buy', false], ['Do not use', true]]); expect(file).toContainEqual(['Buy', 'Adhesive mounting', '']); expect(trial(q.p, q.s).some(x => x.row.avoid || x.row.thumb.screw)).toBe(false);
    const u = structuredClone(q.s); u.issues = []; expect(validate(q.p, u, pack).some(e => e.includes('through the desktop'))).toBe(true);
  });
});
