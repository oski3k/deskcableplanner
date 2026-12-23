import * as THREE from 'three';
import type { BomRow } from '../engine/types';
import type { SystemPack } from '../systems/types';
import { disposeTree, thumbObject } from './model';

let gl: THREE.WebGLRenderer | null | undefined;
const cache = new Map<string, string>();
/** Jeden wspólny renderer dla wszystkich miniatur; wynik to zwykły obrazek, który działa też na wydruku. */
export function thumb(r: BomRow, pack: SystemPack): string | null {
  const hit = cache.get(r.key); if (hit) return hit;
  if (gl === undefined) { try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setSize(192, 144, false); gl.setClearColor(0, 0); } catch { gl = null; } }
  if (!gl) return null;
  const scene = new THREE.Scene(), o = thumbObject(r, pack), cam = new THREE.OrthographicCamera(); scene.add(o, new THREE.HemisphereLight(0xffffff, 0x8a9a92, 2.1)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-2, -3, -4); scene.add(sun);
  const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2 || 1;
  cam.up.set(0, 0, -1); cam.position.copy(c).add(new THREE.Vector3(-0.75, -1, -1.05).normalize().multiplyScalar(R * 4)); cam.lookAt(c); cam.updateMatrixWorld();
  const inv = cam.matrixWorld.clone().invert(); let mx = 0, my = 0; for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(inv); mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y)); }
  const h = Math.max(my, mx * 0.75) * 1.08; cam.left = -h / 0.75; cam.right = h / 0.75; cam.top = h; cam.bottom = -h; cam.near = 0.1; cam.far = R * 8; cam.updateProjectionMatrix();
  gl.render(scene, cam); const url = gl.domElement.toDataURL('image/png'); disposeTree(o); cache.set(r.key, url); return url;
}
