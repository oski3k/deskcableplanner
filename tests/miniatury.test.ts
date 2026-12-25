import { expect, it, vi } from 'vitest';
import type { BomRow } from '../src/engine/types';
import { solve } from '../src/engine/solve';
import { smallProject } from '../src/data/sample';
import { multiboard } from '../src/systems/multiboard';

const photos: (string | Error)[] = [], left: number[] = [];
vi.mock('../src/three/stage', async () => {
  const THREE = await import('three');
  return { Stage: class { cam = new THREE.PerspectiveCamera(); scene = new THREE.Scene(); axis = new THREE.Vector3(); key = new THREE.Vector3(); focus = new THREE.Vector3(); exposure = 1; gl = { getContext: () => ({ isContextLost: () => false }) }; size() {} dispose() {} async photo() { const p = photos.shift() ?? ''; await Promise.resolve(); if (p instanceof Error) throw p; left.push(this.scene.children.length); return p; } } };
});
it('nieudana miniatura nie jest zapamiętywana, udana tak, a błąd zdjęcia nie zostawia niczego w scenie', async () => {
  const { thumb, deskPhoto } = await import('../src/three/thumbs'), p = smallProject(), sol = solve(p, undefined, 1).solutions[0], row = sol.bom[0] as BomRow;
  photos.push('', new Error('gpu'), 'blob:1'); expect(await thumb(row, multiboard)).toBeNull(); await expect(thumb(row, multiboard)).rejects.toThrow('gpu'); expect(await thumb(row, multiboard)).toBe('blob:1'); expect(await thumb(row, multiboard)).toBe('blob:1');
  photos.push(new Error('gpu'), 'blob:2'); const f = { x: 0, y: 0, w: 100, h: 100 }; await expect(deskPhoto(p, sol, multiboard, {}, f)).rejects.toThrow('gpu'); expect(await deskPhoto(p, sol, multiboard, {}, f)).toBe('blob:2'); expect(new Set(left)).toEqual(new Set([1]));
});
