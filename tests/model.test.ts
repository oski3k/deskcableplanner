import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { smallProject } from '../src/data/sample';
import { benchProject } from './helpers/bench-desk';
import { instructions } from '../src/engine/instructions';
import { solve } from '../src/engine/solve';
import { multiboard as pack } from '../src/systems/multiboard';
import { buildScene } from '../src/three/model';
import { randomProject } from './helpers/random-desks';

describe.each([['example', benchProject()], ['small', smallProject()], ['random 3', randomProject(3)], ['random 8', randomProject(8)]])('%s', (_, p) => {
  const sols = solve(p, undefined, 2).solutions;
  it('the 3D model and the parts list are the same pieces', () => {
    for (const s of sols) {
      const root = buildScene(p, s, pack), count = new Map<string, number>(), inc = (k: string, n = 1) => count.set(k, (count.get(k) ?? 0) + n), size = new THREE.Box3();
      const base = new Set<string>(), lid = new Set<string>();
      root.traverse(o => { const u = o.userData; if (u.kind === 'plates') u.plates.forEach((q: { key: string }) => inc(q.key)); if (u.kind === 'base') { inc(u.key); base.add(u.id); } if (u.kind === 'lid') lid.add(u.id); if (u.kind === 'holder') inc(u.key); if (u.kind === 'snaps') inc('snap', (o as THREE.InstancedMesh).count); if (u.kind === 'drop') u.keys.forEach(([k, n]: [string, number]) => inc(k, n)); if (u.kind === 'screws') inc('screw', (o as THREE.InstancedMesh).count); });
      expect(Object.fromEntries(count)).toEqual(Object.fromEntries(s.bom.map(r => [r.key, r.qty]))); expect([...lid]).toEqual([...base]);
      // outline of every channel in the model = occupied cells
      root.traverse(o => { if (o.userData.kind !== 'base') return; const c = [...s.channels, ...s.spools].find(q => q.id === o.userData.id)!; size.setFromObject(o); const xs = c.cells.map(q => q[0]), ys = c.cells.map(q => q[1]); expect(size.max.x - size.min.x).toBeCloseTo((Math.max(...xs) - Math.min(...xs) + 1) * 25, 1); expect(size.max.y - size.min.y).toBeCloseTo((Math.max(...ys) - Math.min(...ys) + 1) * 25, 1); });
    }
  });
  it('the instructions cover every part and cable, and the sides are not swapped', () => {
    const s = sols[0], st = instructions(p, s, pack), ids = new Set(st.flatMap(q => q.ids));
    for (const x of [...s.plates, ...s.channels, ...s.holders, ...s.spools, ...s.drops]) expect(ids.has(x.id), x.id).toBe(true);
    expect(st.filter(q => q.phase === 'cables').map(q => q.cables[0]).sort()).toEqual(s.routes.map(r => r.id).sort());
    for (const d of s.devices) { const q = st.find(x => x.id === `dev-${d.id}`); if (!q) continue; const left = d.rect.x + d.rect.w / 2 <= p.desk.width / 2; expect(q.lines[0]).toContain(left ? 'from the left desk edge' : 'from the right desk edge'); /* the drawing on a phone is rotated, so the description mentions only the desk edges */ expect(q.lines[0]).not.toMatch(/on the (left|right)\)|picture/); }
  });
});
