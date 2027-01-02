import { describe, expect, it } from 'vitest';
import { cable, device, emptyProject } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
import { beside } from '../src/engine/drops';
import { buildGrid, cellRect } from '../src/engine/grid';
import { instructions } from '../src/engine/instructions';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import { coolLength, spoolRect, spoolSets, winding, woundBend } from '../src/engine/spools';
import type { Cable, Project, Rect, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { decodeProject, encodeProject } from '../src/state/io';
import { multiboard as pack } from '../src/systems/multiboard';
import { randomProject, strictProject } from './helpers/random-desks';

/** A single cable between devices at the two ends of the desktop. */
function one(type: string, owned: number, f: (p: Project) => void = () => {}): Project {
  const p = emptyProject(); p.devices.push(device('dock', 'a', 'Dock', 60, 600, { zone: 'top', pinned: true, airGap: 0 }), device('monitor', 'b', 'Monitor', 750, 500));
  p.cables.push({ ...cable(type, 'k', 'Cable', 'a.host', 'b.usb'), owned }); f(p); return p;
}
const best = (p: Project): Solution => { const r = solve(p, undefined, 2); for (const s of r.solutions) expect(validate(p, s, pack)).toEqual([]); return r.solutions[0]; };
const sets = (p: Project, c: Cable, spare: number) => spoolSets(p, pack, c, spare).sets.map(l => l.map(q => q.n));
const codes = (s: Solution) => s.issues.map(i => i.code);

describe('a spool for spare cable', () => {
  it('replaces a loose coil: it is in the list and has connectors, an assembly step and a lid', () => {
    const p = one('usbc', 3000), s = best(p), q = s.spools[0], r = s.routes[0]; expect(s.spools).toHaveLength(1); expect(q).toMatchObject({ id: 'S1', cable: 'k' }); expect(r.coil).toMatchObject({ why: null, spare: 3000 - r.needed }); expect(r.coil!.spools.map(w => w.id)).toEqual(['S1']);
    const row = s.bom.find(b => b.group === 'spools')!; expect(row).toMatchObject({ qty: 1, ids: ['S1'] }); expect(row.info.name).toMatch(/^Underware Cable Spool/); expect(row.info.author).toBe('JoshPrints'); expect(row.prints.map(x => x.label)).toEqual(['Base', 'Lid']);
    const st = instructions(p, s, pack); expect(st.find(x => x.id === 'spools')!.ids).toEqual(['S1']); expect(st.find(x => x.cables[0] === 'k')!.lines.some(l => l.includes('onto spool S1'))).toBe(true); expect(st.find(x => x.id === 'lids')!.ids).toContain('S1'); expect(st[0].lines.some(l => l.includes('strap'))).toBe(false);
  });
  it('the cable in the model makes loops within the outline of the spool', () => {
    const p = one('usbc', 3000), s = best(p), g = buildGrid(p, pack), b = spoolRect(g, s.spools[0]), l = cableShapes(p, s, g, pack).get('k')!, inside = l.filter(v => v[0] > b.x && v[0] < b.x + b.w && v[1] > b.y && v[1] < b.y + b.d);
    const own = inside.reduce((a, v, i) => a + (i ? Math.min(20, Math.hypot(v[0] - inside[i - 1][0], v[1] - inside[i - 1][1])) : 0), 0); expect(own).toBeGreaterThan(s.routes[0].coil!.spare * 0.6); for (const v of inside) expect(-v[2]).toBeLessThan(pack.plate.thickness + pack.channel.standoff + pack.spool!.height);
  });
  it('picks the smallest spool, and the capacity falls with the cable thickness', () => {
    const p = one('usbc', 3000), c = p.cables[0], w = (d: number, n: number) => winding(pack, { n }, { diameter: d, minBend: 4 * d, kind: 'data' }).capacity; expect(sets(p, c, 400)[0]).toEqual([3]); expect(w(4, 3)).toBeGreaterThan(w(6, 3)); expect(w(6, 6)).toBeGreaterThan(w(6, 3));
    const cap = winding(pack, { n: 3 }, c).capacity, top = winding(pack, { n: 6 }, c).capacity; expect(sets(p, c, cap + 1)[0]).toEqual([6]); expect(sets(p, c, top + 400)[0].length).toBeGreaterThan(1); expect(spoolSets(p, pack, c, 1e5)).toEqual({ sets: [], why: 'long' });
  });
  it('splits a large excess over several spools on the same cable', () => {
    const top = winding(pack, { n: 6 }, one('usbc', 0).cables[0]).capacity, need = solve(one('usbc', 0), undefined, 2).solutions[0].routes[0].needed, s = best(one('usbc', Math.round(need + top + 900)));
    expect(s.spools.length).toBeGreaterThan(1); expect(s.routes[0].coil!.spools).toHaveLength(s.spools.length); expect(new Set(s.spools.map(q => q.cable))).toEqual(new Set(['k'])); expect(s.routes[0].coil!.left).toBeLessThan(300);
  });
  it('two cables side by side: each winds on its own spool and at most passes straight through the other\'s', () => {
    const p = one('usbc', 2500); p.devices[0].ports.push({ ...p.devices[0].ports.find(q => q.id === 'host')!, id: 'h2', offset: 30 }); p.devices[1].ports.push({ ...p.devices[1].ports.find(q => q.id === 'usb')!, id: 'u2' });
    p.cables.push({ ...structuredClone(p.cables[0]), id: 'm', name: 'Second', from: { device: 'a', port: 'h2' }, to: { device: 'b', port: 'u2' } }); const s = best(p);
    expect(s.spools.map(q => q.cable).sort()).toEqual(['k', 'm']); for (const r of s.routes) expect(r.coil!.spools).toHaveLength(1); expect(s.spools.every(q => q.inline)).toBe(true); expect(s.spools.some(q => q.pass.length === 1)).toBe(true);
  });
  it('a radius given by the user is sacred, a typical one may be reduced on a spool to 4 diameters, and that has to be said', async () => {
    expect(woundBend(pack, { diameter: 7, minBend: 35, kind: 'data' })).toBe(28); expect(woundBend(pack, { diameter: 7, minBend: 35, bendKnown: true, kind: 'data' })).toBe(35);
    const p = one('hdmi', 0), c = p.cables[0], need = solve(p, undefined, 2).solutions[0].routes[0].needed; c.owned = Math.round(need) + 500; const s = best(p); expect(s.spools).toHaveLength(1); expect(codes(s)).toContain('spool-bend');
    c.bendKnown = true; const t = best(p); expect(t.spools).toHaveLength(0); expect(t.routes[0].coil).toMatchObject({ spools: [], why: 'stiff' }); expect(codes(t)).toContain('spool-stiff');
    expect(await decodeProject(await encodeProject(p))).toMatchObject({ cables: [{ bendKnown: true }] });
  });
  it('the higher the power and the thinner the cord, the less may be coiled', () => {
    const p = benchProject(), k = p.cables.find(c => c.to.device === 'strip')!, big = { n: 6 }, full = coolLength(p, pack, k, big); expect(full).toBeGreaterThan(500); expect(full).toBeLessThan(3000); expect(coolLength(p, pack, { ...k, diameter: 6 }, big)).toBeLessThan(full);
    const m = p.cables.find(c => c.kind === 'power' && c.from.device === 'strip' && p.devices.find(d => d.id === c.to.device)!.template === 'monitor')!, dev = p.devices.find(d => d.id === m.to.device)!; dev.watts = 40; const low = coolLength(p, pack, m, big); dev.watts = 450; expect(coolLength(p, pack, m, big)).toBeLessThan(low); expect(coolLength(p, pack, p.cables.find(c => c.kind !== 'power')!, big)).toBe(Infinity);
  });
  it('a height limit that is too low: a loose coil and a hint', () => { const s = best(one('usbc', 3000, p => { p.rules.maxHeight = 12; })); expect(s.spools).toEqual([]); expect(s.routes[0].coil).toMatchObject({ spools: [], why: 'low' }); expect(codes(s)).toContain('spool-low'); });
  it.each([false, true])('a loose coil lies at a channel or holder, and the instructions say which one (minimal grid: %s)', lean => {
    const p = benchProject(); p.rules.hide = false; p.rules.minimalGrid = lean; let n = 0;
    for (const s of solve(p, undefined, 1).solutions) { expect(validate(p, s, pack)).toEqual([]); const st = instructions(p, s, pack);
      for (const r of s.routes) if (r.coil?.at) { const { tie } = r.coil, l = st.find(x => x.cables[0] === r.id)!.lines.find(q => q.includes('left over'))!; if (!tie) { expect(codes(s)).toContain('coil-loose'); expect(l).toContain('adhesive cable clip'); continue; } n++; expect([...s.channels, ...s.holders].some(c => c.id === tie)).toBe(true); expect(l).toContain(` ${tie},`); } }
    expect(n).toBeGreaterThan(2);
  });
  it('the validator sees a coil with nothing to be tied to', () => { const p = one('usbc', 3000, q => { q.rules.hide = false; }), s = best(p), bad = (f: (c: NonNullable<Solution['routes'][0]['coil']>) => void) => { const t = structuredClone(s); f(t.routes[0].coil!); return validate(p, t, pack).length; }; expect(s.routes[0].coil!.tie).toMatch(/^[KU]\d+$/); expect(bad(c => { c.tie = null; })).toBe(2); expect(bad(c => { c.tie = 'K99'; })).toBe(1); });
  it('a coil has no `tie` if and only if none of its sides touches a channel or holder', () => {
    // desks where the place at a channel was taken by the cell in front of another cable's mouth
    let none = 0, some = 0;
    for (const n of [108, 129, 135, 168, 175]) {
      const p = (n % 2 ? strictProject : randomProject)(n), g = buildGrid(p, pack); if (n % 3 === 0) p.rules.hide = false; if (n % 2 === 0) p.cables = p.cables.map((c, i) => (i % 2 ? { ...c, owned: 3000 } : c));
      for (const v of solve(p, undefined, 1).solutions) for (const s of [v, v.twin!]) { expect(validate(p, s, pack), `${n} ${s.id}`).toEqual([]); for (const r of s.routes) if (r.coil?.at && !r.coil.spools.length) {
        const b = r.coil.box!, side = (o: Rect) => { const x = Math.max(o.x - b.x - b.w, b.x - o.x - o.w), y = Math.max(o.y - b.y - b.d, b.y - o.y - o.d); return (x < pack.pitch - 0.5 && y < -0.5) || (y < pack.pitch - 0.5 && x < -0.5); };
        const by = [...s.channels.filter(c => c.cells.some(q => beside(b, cellRect(g, q[0], q[1]), pack.pitch))), ...s.holders.filter(h => side(h.rect))].map(q => q.id);
        if (r.coil.tie) { some++; expect(by, `${n} ${r.id}`).toContain(r.coil.tie); } else { none++; expect(by, `${n} ${r.id}`).toEqual([]); }
      } }
    }
    expect(some).toBeGreaterThan(5); expect(none).toBeGreaterThan(0);
  }, 120000);
  it('a loose cable to a spool does not pass over another spool', () => {
    const p = benchProject(); for (const s of solve(p, undefined, 2).solutions) {
      expect(validate(p, s, pack)).toEqual([]); const g = buildGrid(p, pack), lines = cableShapes(p, s, g, pack);
      for (const q of s.spools) { const b = spoolRect(g, q); for (const o of s.spools) if (o.cable !== q.cable && !q.pass.includes(o.cable)) expect(lines.get(o.cable)!.filter(v => v[2] < 0 && v[0] > b.x + 8 && v[0] < b.x + b.w - 8 && v[1] > b.y + 8 && v[1] < b.y + b.d - 8).length, `${o.cable} over ${q.id}`).toBe(0); }
    }
  });
  it('a minimal grid reaches under a spool', () => { const s = best(one('usbc', 3000, p => { p.rules.minimalGrid = true; })); expect(s.spools).toHaveLength(1); });
  it('the validator sees a badly placed spool', () => {
    const p = one('usbc', 3000), s = best(p), bad = (f: (t: Solution) => void) => { const t = structuredClone(s); f(t); return validate(p, t, pack).length; };
    expect(bad(t => { t.spools[0].cells = t.spools[0].cells.map(([i, j]) => [i, j - 1]); })).toBeGreaterThan(0); expect(bad(t => { t.spools = []; })).toBeGreaterThan(0); expect(bad(t => { t.spools[0].snaps = [[0, 0]]; })).toBeGreaterThan(0);
    expect(bad(t => { t.routes[0].coil!.spools[0].r = 10; })).toBeGreaterThan(0); expect(bad(t => { t.spools[0].cells[8] = t.channels[0].cells[0]; })).toBeGreaterThan(0); expect(bad(t => { t.routes[0].coil!.spare += 9000; })).toBeGreaterThan(0);
  });
});
