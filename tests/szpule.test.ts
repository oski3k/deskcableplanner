import { describe, expect, it } from 'vitest';
import { cable, device, emptyProject, sampleProject } from '../src/data/sample';
import { buildGrid } from '../src/engine/grid';
import { instructions } from '../src/engine/instructions';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import { spoolRect, spoolsFor, winding, woundBend } from '../src/engine/spools';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { decodeProject, encodeProject } from '../src/state/io';
import { multiboard as pack } from '../src/systems/multiboard';

/** Jeden kabel między sprzętem na dwóch końcach blatu. */
function one(type: string, owned: number, f: (p: Project) => void = () => {}): Project {
  const p = emptyProject(); p.devices.push(device('dock', 'a', 'Stacja', 60, 600), device('monitor', 'b', 'Monitor', 750, 500));
  p.cables.push({ ...cable(type, 'k', 'Kabel', 'a.host', 'b.usb'), owned }); f(p); return p;
}
const best = (p: Project): Solution => { const r = solve(p, undefined, 2); for (const s of r.solutions) expect(validate(p, s, pack)).toEqual([]); return r.solutions[0]; };
const codes = (s: Solution) => s.issues.map(i => i.code);

describe('szpula na nadmiar kabla', () => {
  it('zastępuje luźny zwój: jest na liście, ma łączniki, krok montażu i pokrywę', () => {
    const p = one('usbc', 3000), s = best(p), q = s.spools[0], r = s.routes[0]; expect(s.spools).toHaveLength(1); expect(q).toMatchObject({ id: 'S1', cable: 'k' }); expect(r.coil).toMatchObject({ spool: 'S1', why: null, spare: 3000 - r.needed });
    const row = s.bom.find(b => b.group === 'spools')!; expect(row).toMatchObject({ qty: 1, ids: ['S1'] }); expect(row.info.name.pl).toMatch(/^Underware Cable Spool/); expect(row.info.author).toBe('JoshPrints'); expect(row.prints.map(x => x.label.pl)).toEqual(['Podstawa', 'Pokrywa']);
    const st = instructions(p, s, pack); expect(st.find(x => x.id === 'spools')!.ids).toEqual(['S1']); expect(st.find(x => x.cables[0] === 'k')!.lines.some(l => l.pl.includes('na szpulę S1'))).toBe(true); expect(st.find(x => x.id === 'lids')!.ids).toContain('S1'); expect(st[0].lines.some(l => l.pl.includes('opask'))).toBe(false);
  });
  it('kabel w modelu robi pętle w obrysie szpuli', () => {
    const p = one('usbc', 3000), s = best(p), g = buildGrid(p, pack), b = spoolRect(g, s.spools[0]), l = cableShapes(p, s, g, pack).get('k')!, inside = l.filter(v => v[0] > b.x && v[0] < b.x + b.w && v[1] > b.y && v[1] < b.y + b.d);
    const own = inside.reduce((a, v, i) => a + (i ? Math.min(20, Math.hypot(v[0] - inside[i - 1][0], v[1] - inside[i - 1][1])) : 0), 0); expect(own).toBeGreaterThan(s.routes[0].coil!.spare * 0.6); for (const v of inside) expect(-v[2]).toBeLessThan(pack.plate.thickness + pack.channel.standoff + pack.spool!.height);
  });
  it('dobiera najmniejszą szpulę, a pojemność spada z grubością kabla', () => {
    const p = one('usbc', 3000), c = p.cables[0], w = (d: number, n: number) => winding(pack, { n }, { diameter: d, minBend: 4 * d }).capacity; expect(spoolsFor(p, pack, c, 400).sizes.map(q => q.n)).toEqual([3, 6]); expect(w(4, 3)).toBeGreaterThan(w(6, 3)); expect(w(6, 6)).toBeGreaterThan(w(6, 3));
    const cap = winding(pack, { n: 3 }, c).capacity; expect(spoolsFor(p, pack, c, cap + 1).sizes.map(q => q.n)).toEqual([6, 3]); expect(spoolsFor(p, pack, c, 1e5)).toEqual({ sizes: [], why: 'long' });
    const top = winding(pack, { n: 6 }, c).capacity; expect(spoolsFor(p, pack, c, top + 200).sizes.map(q => q.n)).toEqual([6]); const s = best(one('usbc', Math.round(solve(p, undefined, 2).solutions[0].routes[0].needed + top + 200))); expect(s.routes[0].coil!.left).toBeGreaterThan(100); expect(instructions(p, s, pack).find(x => x.cables[0] === 'k')!.lines.some(l => l.pl.includes('jako luz przy wtyczkach'))).toBe(true);
  });
  it('promień podany przez użytkownika jest święty, typowy można na szpuli zmniejszyć do 4 średnic i trzeba to powiedzieć', async () => {
    expect(woundBend({ diameter: 7, minBend: 35 })).toBe(28); expect(woundBend({ diameter: 7, minBend: 35, bendKnown: true })).toBe(35);
    const p = one('hdmi', 0), c = p.cables[0], need = solve(p, undefined, 2).solutions[0].routes[0].needed; c.owned = Math.round(need) + 500; const s = best(p); expect(s.spools).toHaveLength(1); expect(codes(s)).toContain('spool-bend');
    c.bendKnown = true; const t = best(p); expect(t.spools).toHaveLength(0); expect(t.routes[0].coil).toMatchObject({ spool: null, why: 'stiff' }); expect(t.routes[0].coil!.inside).toHaveLength(2); expect(codes(t)).not.toContain('spool-stiff'); p.rules.hide = false; expect(best(p).routes[0].coil!.inside).toBeUndefined(); p.rules.hide = true;
    expect(await decodeProject(await encodeProject(p))).toMatchObject({ cables: [{ bendKnown: true }] });
  });
  it('przewód do mocnego sprzętu i przewód listwy zostają w luźnym zwoju', () => {
    const p = sampleProject(), k = p.cables.find(c => c.to.device === 'strip')!; expect(spoolsFor(p, pack, k, 500).why).toBe('hot');
    const m = p.cables.find(c => c.kind === 'power' && c.from.device === 'strip' && p.devices.find(d => d.id === c.to.device)!.template === 'monitor')!; expect(spoolsFor(p, pack, m, 400).why).toBeNull(); p.devices.find(d => d.id === m.to.device)!.watts = 450; expect(spoolsFor(p, pack, m, 400).why).toBe('hot');
  });
  it('za niski limit wysokości: zamiast szpuli płaskie pudełko', () => { const s = best(one('usbc', 3000, p => { p.rules.maxHeight = 12; })); expect(s.spools).toEqual([]); expect(s.routes[0].coil).toMatchObject({ spool: null, why: 'low' }); expect(s.routes[0].coil!.inside).toHaveLength(2); });
  it('wolny kabel do szpuli nie przechodzi nad inną szpulą', () => {
    const p = sampleProject(); for (const s of solve(p, undefined, 2).solutions) {
      expect(validate(p, s, pack)).toEqual([]); const g = buildGrid(p, pack), lines = cableShapes(p, s, g, pack);
      for (const q of s.spools) { const b = spoolRect(g, q); for (const o of s.spools) if (o !== q) expect(lines.get(o.cable)!.filter(v => v[2] < 0 && v[0] > b.x + 8 && v[0] < b.x + b.w - 8 && v[1] > b.y + 8 && v[1] < b.y + b.d - 8).length, `${o.cable} nad ${q.id}`).toBe(0); }
    }
  });
  it('oszczędna siatka sięga pod szpulę', () => { const s = best(one('usbc', 3000, p => { p.rules.minimalGrid = true; })); expect(s.spools).toHaveLength(1); });
  it('walidator widzi źle postawioną szpulę', () => {
    const p = one('usbc', 3000), s = best(p), bad = (f: (t: Solution) => void) => { const t = structuredClone(s); f(t); return validate(p, t, pack).length; };
    expect(bad(t => { t.spools[0].cells = t.spools[0].cells.map(([i, j]) => [i, j - 1]); })).toBeGreaterThan(0); expect(bad(t => { t.spools = []; })).toBeGreaterThan(0); expect(bad(t => { t.spools[0].snaps = [[0, 0]]; })).toBeGreaterThan(0);
    expect(bad(t => { t.routes[0].coil!.r = 10; })).toBeGreaterThan(0); expect(bad(t => { t.spools[0].cells[8] = t.channels[0].cells[0]; })).toBeGreaterThan(0); expect(bad(t => { t.routes[0].coil!.spare += 9000; })).toBeGreaterThan(0);
  });
});
