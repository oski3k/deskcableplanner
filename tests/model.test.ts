import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { printer } from '../src/data/presets';
import { sampleProject, smallProject } from '../src/data/sample';
import { instructions } from '../src/engine/instructions';
import { printBeds } from '../src/engine/printbeds';
import { solve } from '../src/engine/solve';
import { multiboard as pack } from '../src/systems/multiboard';
import { buildScene } from '../src/three/model';
import { randomProject } from './random';

describe.each([['przykład', sampleProject()], ['małe', smallProject()], ['losowe 3', randomProject(3)], ['losowe 8', randomProject(8)]])('%s', (_, p) => {
  const sols = solve(p, undefined, 2).solutions;
  it('model 3D i lista części to te same sztuki', () => {
    for (const s of sols) {
      const root = buildScene(p, s, pack), count = new Map<string, number>(), inc = (k: string, n = 1) => count.set(k, (count.get(k) ?? 0) + n), size = new THREE.Box3();
      const base = new Set<string>(), lid = new Set<string>(), covers = new Set<string>();
      root.traverse(o => { const u = o.userData; if (u.kind === 'plates') u.plates.forEach((q: { key: string }) => inc(q.key)); if (u.kind === 'base') { inc(u.key); base.add(u.id); } if (u.kind === 'lid') lid.add(u.id); if (u.kind === 'holder') inc(u.key); if (u.kind === 'snaps') inc('snap', (o as THREE.InstancedMesh).count); if (u.kind === 'drop') u.keys.forEach(([k, n]: [string, number]) => inc(k, n)); if (u.kind === 'cover') covers.add(u.id); if (u.kind === 'screws') inc('screw', (o as THREE.InstancedMesh).count); });
      expect(Object.fromEntries(count)).toEqual(Object.fromEntries(s.bom.map(r => [r.key, r.qty]))); expect([...lid]).toEqual([...base]); expect([...covers]).toEqual(s.holders.filter(h => h.spec.shut).map(h => h.id));
      // obrys każdego kanału w modelu = zajęte pola
      root.traverse(o => { if (o.userData.kind !== 'base') return; const c = [...s.channels, ...s.spools].find(q => q.id === o.userData.id)!; size.setFromObject(o); const xs = c.cells.map(q => q[0]), ys = c.cells.map(q => q[1]); expect(size.max.x - size.min.x).toBeCloseTo((Math.max(...xs) - Math.min(...xs) + 1) * 25, 1); expect(size.max.y - size.min.y).toBeCloseTo((Math.max(...ys) - Math.min(...ys) + 1) * 25, 1); });
    }
  });
  it('stoły drukarki zawierają każdą sztukę raz, bez nakładania', () => {
    for (const id of ['bambu-256', 'ender3']) {
      const q = { ...p, printer: printer(id) }, s = solve(q, undefined, 1).solutions[0], beds = printBeds(s.bom, q.printer), n = beds.reduce((a, b) => a + b.items.length, 0);
      expect(n).toBe(s.bom.reduce((a, r) => a + r.qty * r.prints.length, 0));
      for (const b of beds) b.items.forEach((x, i) => { expect(x.x + x.w).toBeLessThanOrEqual(q.printer.x - 2 + 1e-6); expect(x.y + x.d).toBeLessThanOrEqual(q.printer.y - 2 + 1e-6); b.items.slice(i + 1).forEach(y => expect(x.x < y.x + y.w && y.x < x.x + x.w && x.y < y.y + y.d && y.y < x.y + x.d).toBe(false)); });
    }
  });
  it('instrukcja obejmuje każdy element i kabel, a strony się nie zamieniają', () => {
    const s = sols[0], st = instructions(p, s, pack), ids = new Set(st.flatMap(q => q.ids));
    for (const x of [...s.plates, ...s.channels, ...s.holders, ...s.spools, ...s.drops]) expect(ids.has(x.id), x.id).toBe(true);
    expect(st.filter(q => q.phase === 'cables').map(q => q.cables[0]).sort()).toEqual(s.routes.map(r => r.id).sort());
    for (const d of s.devices) { const q = st.find(x => x.id === `dev-${d.id}`); if (!q) continue; const left = d.rect.x + d.rect.w / 2 <= p.desk.width / 2; expect(q.lines[0].pl).toContain(left ? 'od lewej krawędzi' : 'od prawej krawędzi'); expect(q.lines[0].pl).toContain(left ? 'po prawej)' : 'po lewej)'); }
  });
});
