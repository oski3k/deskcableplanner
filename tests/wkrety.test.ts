import { describe, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { buildScene } from '../src/three/model';
import { instructions } from '../src/engine/instructions';
import { screwFor } from '../src/engine/screws';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';
import { shopping } from '../src/ui/shopping';

/** Biurko regulowane z komputerem na podłodze, więc ma łańcuch z własnymi wkrętami. */
function desk(thickness: number): { p: Project; s: Solution } {
  let p = freshProject(); p.desk = { ...p.desk, sitStand: true, heightMin: 720, heightMax: 1180, thickness }; for (const t of ['pc-floor', 'monitor']) p = addWired(p, t).project;
  const s = solve(p, undefined, 1).solutions[0]; expect(validate(p, s, pack)).toEqual([]); return { p, s };
}
const buy = (q: ReturnType<typeof desk>, key: string) => shopping(q.p, q.s).find(w => w.key === key)!, lines = (q: ReturnType<typeof desk>) => instructions(q.p, q.s, pack).flatMap(x => x.lines).filter(l => l.startsWith('Screw length'));

describe('długość wkrętów zależy od grubości blatu', () => {
  it('dobór: zwykły, gdy się mieści, potem krótszy, a na końcu najkrótszy z ostrzeżeniem', () => {
    expect(screwFor(pack.screw, 25)).toEqual({ length: 15, enters: 12, safe: true }); expect(screwFor(pack.screw, 15).length).toBe(15); expect(screwFor(pack.screw, 12.7)).toEqual({ length: 12, enters: 9, safe: true }); expect(screwFor(pack.screw, 11)).toMatchObject({ length: 12, safe: false });
    expect(screwFor(pack.drop.chain.screw, 12.7)).toEqual({ length: 20, enters: 9, safe: true }); expect(screwFor(pack.drop.chain.screw, 10)).toMatchObject({ length: 16, safe: true });
  });
  it('gruby blat: lista i instrukcja bez zmian', () => { const q = desk(25); expect(q.s.drops.some(d => d.kind === 'chain')).toBe(true); expect(buy(q, 'screw')).toMatchObject({ name: 'Wood screw 4.0 × 15 mm (#8 × 5/8")', note: 'Drill a shallow pilot hole.' }); expect(buy(q, 'Z:screw').name).toBe('Wood screw 4.0 × 20 mm'); expect(lines(q)).toEqual([]); });
  it('blat 12,7 mm: ta sama krótsza długość na liście, w instrukcji i w modelu', () => {
    const q = desk(12.7), row = q.s.bom.find(r => r.key === 'screw')!; expect(row.thumb.screw).toBe(12); expect(buy(q, 'screw').name).toBe('Wood screw 4.0 × 12 mm'); expect(buy(q, 'screw').note).toContain('12.7 mm'); expect(lines(q).some(l => l.startsWith('Screw length: 12 mm.'))).toBe(true); expect(q.s.issues.some(i => i.code === 'screw-long')).toBe(false);
    let tall = 0; buildScene(q.p, q.s, pack, {}).traverse(o => { if (o.userData.kind === 'screws') { const g = (o as unknown as { geometry: { computeBoundingBox(): void; boundingBox: { min: { z: number }; max: { z: number } } } }).geometry; g.computeBoundingBox(); tall = g.boundingBox.max.z; } }); expect(tall).toBeCloseTo(12, 0);
  });
  it('blat 8 mm: lista, instrukcja i uwagi ostrzegają wprost', () => {
    const q = desk(8); expect(buy(q, 'screw').note).toContain('It may go through'); expect(lines(q).some(l => l.includes('It may go through'))).toBe(true); expect(q.s.issues.find(i => i.code === 'screw-long')!.fix).toBeTruthy();
    const t = structuredClone(q.s); t.issues = []; expect(validate(q.p, t, pack).some(e => e.includes('through the desktop'))).toBe(true);
  });
});
