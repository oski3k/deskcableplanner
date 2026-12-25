import * as THREE from 'three';
import type { BomRow, Project, Solution } from '../engine/types';
import type { SystemPack } from '../systems/types';
import { projection } from '../ui/projection';
import { CUT } from './materials';
import { buildScene, disposeTree, thumbObject, type SceneOptions } from './model';
import { Stage } from './stage';

/** Jeden wspólny renderer do obrazków. Zlecenia idą po kolei, wynik to zwykły obrazek, który działa też na wydruku. */
let stage: Stage | null | undefined, tried = -Infinity, last: Promise<unknown> = Promise.resolve();
const queue = <T>(f: () => Promise<T>): Promise<T> => { const p = last.then(f, f); last = p.catch(() => {}); return p; };
/** Bez karty graficznej próbujemy znowu dopiero po chwili, a nie przy każdej części. */
const ready = () => { if (!stage && performance.now() - tried > 3000) { tried = performance.now(); try { stage = new Stage(); stage.cam.up.set(0, 0, 1); } catch { stage = null; } } return stage; };
/** Po utracie karty graficznej renderer oddaje puste zdjęcia, więc następne robi już nowy. */
const checked = (s: Stage, url: string) => { if (url && !s.gl.getContext().isContextLost()) return url; if (url) URL.revokeObjectURL(url); if (s.gl.getContext().isContextLost()) { s.dispose(); stage = undefined; tried = -Infinity; } return null; };
const cache = new Map<string, Promise<string | null>>();

export function thumb(r: BomRow, pack: SystemPack): Promise<string | null> {
  /* wkręt ma ten sam klucz przy każdej długości */ const id = r.thumb.screw ? `${r.key}:${r.thumb.screw}` : r.key, hit = cache.get(id); if (hit) return hit;
  const p = queue(async () => {
    const s = ready(); if (!s) return null;
    const o = thumbObject(r, pack), box = new THREE.Group(), w = new THREE.Group(); box.add(o); w.add(box); w.rotation.x = Math.PI; const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); o.position.sub(c); s.scene.add(w); w.updateMatrixWorld(true);
    // Płytki i proste kanały mają wspólną skalę, więc od razu widać, która część jest dłuższa.
    const P = pack.pitch, own = b.getSize(new THREE.Vector3()).length() / 2, size = r.thumb.plate ? Math.max(own * 0.95, P * 5.7) : r.thumb.channel?.kind === 'I' ? Math.max(own * 0.95, P * 4.6) : own * (r.thumb.snap ? 1.02 : 1.16), dir = new THREE.Vector3(...(r.thumb.screw ? [-0.9, -1.6, 0.75] : [-0.9, -1.5, 1.3])).normalize();
    s.size(480, 360); s.cam.fov = 24; s.cam.up.set(0, 0, 1); s.cam.position.copy(dir).multiplyScalar(size * 4.75); s.cam.lookAt(0, 0, 0); s.cam.near = size; s.cam.far = size * 12; s.cam.updateProjectionMatrix(); s.cam.updateMatrixWorld();
    const X = new THREE.Vector3().setFromMatrixColumn(s.cam.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(s.cam.matrixWorld, 1); s.axis.set(0, 0, 1); s.key.set(0, 0, 1).addScaledVector(Y, 0.62).addScaledVector(X, -0.55).normalize(); s.focus.set(0, 0, 0); s.exposure = r.thumb.plate ? 1.45 : 1;
    try { return checked(s, await s.photo(480, 360, 16)); } finally { s.scene.remove(w); disposeTree(o); }
  });
  // nieudana miniatura nie zostaje w pamięci, żeby następne wejście mogło ją zrobić
  const forget = () => { if (cache.get(id) === p) cache.delete(id); };
  cache.set(id, p); p.then(u => { if (!u) forget(); }, forget); return p;
}
/** Zdjęcie blatu od spodu do wydruku. Kadr to dokładnie podany prostokąt rysunku w mm. */
export const deskPhoto = (pr: Project, sol: Solution, pack: SystemPack, o: SceneOptions, f: { x: number; y: number; w: number; h: number }, width = 1800, lids = false): Promise<string | null> => queue(async () => {
  const s = ready(); if (!s) return null; const q = projection(pr, true), c = q.u(f.x + f.w / 2, f.y + f.h / 2), root = buildScene(pr, sol, pack, { gear: true, ...o }), D = pr.desk;
  root.children.forEach(n => { const u = n.userData; if ((u.kind === 'lid' && !lids) || (u.kind === 'cap' && u.side === 'above') || u.zone === 'top' || u.zone === 'floor') n.visible = false; });
  const keep = [CUT.uTop.value, CUT.uBack.value, CUT.uLow.value]; s.scene.add(root); s.size(width, width * f.h / f.w); const fov = 0.6, d = f.h / 2 / Math.tan(fov * Math.PI / 360);
  s.cam.fov = fov; s.cam.up.set(0, 1, 0); s.cam.position.set(c[0], c[1], -d); s.cam.lookAt(c[0], c[1], 0); s.cam.near = d - 1500; s.cam.far = d + 1500; s.cam.updateProjectionMatrix(); s.cam.updateMatrixWorld();
  s.axis.set(0, 0.02, -1).normalize(); s.key.set(0.55, 0.62, -1).normalize(); s.focus.set(D.width / 2, D.depth / 2, 0); s.exposure = 1.08;
  CUT.uTop.value = D.thickness + 30; CUT.uBack.value = 1e5; CUT.uLow.value = -1e5; try { return checked(s, await s.photo(width, width * f.h / f.w, 16, 'image/jpeg')); } finally { [CUT.uTop.value, CUT.uBack.value, CUT.uLow.value] = keep; s.scene.remove(root); disposeTree(root); }
});
