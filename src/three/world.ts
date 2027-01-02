import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Project, Solution } from '../engine/types';
import type { SystemPack } from '../systems/types';
import { chase, inOut, out, tween } from '../ui/motion';
import type { Proj } from '../ui/projection';
import { CUT } from './materials';
import { seenFrom } from '../engine/heights';
import { baseZ } from '../engine/plugs';
import { buildScene, disposeTree, type SceneOptions } from './model';
import { Stage } from './stage';

interface Pose { q: THREE.Quaternion; t: THREE.Vector3; h: number; fov: number }
export interface Frame { x: number; y: number; w: number; h: number }
export interface Pick { cable?: string | null; device?: string | null; ids?: Set<string>; key?: string | null; strength?: number }
/** The 2D drawing is the same model with a lens so long that perspective disappears. */
const FLAT = 0.6, LENS = 24.5;
/** Order of assembly: the delay (0..1) and the distance in mm from which a part arrives. */
const JOIN: Record<string, [number, number]> = { plates: [0, 0], nodes: [0, 0], screws: [0, 60], slots: [0, 60], holder: [0.08, 110], device: [0.14, 170], snaps: [0.2, 70], base: [0.26, 120], lid: [0.45, 160], cover: [0.45, 160], drop: [0.45, 120], bundle: [0.7, 20], cable: [0.42, 0], plug: [0.5, 24], strap: [0.45, 20] };
const LID_DROP = 70, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const KEY = { below: V(0.55, 0.62, -1).normalize(), above: V(-0.55, 0.62, 1).normalize() };
/** Parts that belong to one cable. */
const WIRE = new Set(['cable', 'strap', 'plug']);
const isLid = (o: THREE.Object3D) => o.userData.kind === 'lid';
type Mat = THREE.MeshStandardMaterial & { userData: { veil?: { value: number } } };
const mats = (o: THREE.Object3D, f: (m: Mat) => void) => o.traverse(q => { const m = (q as THREE.Mesh).material as Mat | undefined; if (m) f(m); });

export class World {
  readonly stage: Stage; private root: THREE.Group | null = null; private ctl!: OrbitControls; private pose: Pose = { q: new THREE.Quaternion(0, 1, 0, 0), t: V(), h: 1000, fov: FLAT };
  private flat = true; private desk = { w: 1600, d: 750, t: 25 }; private tall = 0; private side = -1; private lidK = 0; private lidsOn = false; private picked: Pick = {}; private lidOnly: Set<string> | null = null; private cableOnly: Set<string> | null = null; private stops = new Map<string, () => void>();
  /** called after every change of the frame in 3D */
  onOrbit: () => void = () => {};
  /** the distance the wheel zoom is heading for */ private goal = 0;
  constructor(private canvas: HTMLCanvasElement) {
    canvas.addEventListener('wheel', this.wheel, { passive: false }); // before OrbitControls, which would jump at every notch of the wheel
    this.stage = new Stage(canvas); this.stage.cam.up.set(0, 0, 0); this.orbit(-1);
  }
  /** Mouse rotation remembers the “up” axis at creation, so changing the side of the desktop requires new controls. */
  private orbit(up: 1 | -1) {
    const { cam } = this.stage; if (cam.up.z === up) return; this.ctl?.dispose(); cam.up.set(0, 0, up); const c = this.ctl = new OrbitControls(cam, this.canvas); c.enabled = false; c.minDistance = 120; c.maxDistance = 9000; c.zoomSpeed = 0.8;
    c.addEventListener('start', () => this.halt('pose')); c.addEventListener('change', () => { if (c.enabled && c === this.ctl) this.fromControls(); });
  }
  /** The wheel zooms smoothly: a notch changes only the target, and the camera reaches it frame by frame. */
  private wheel = (e: WheelEvent) => {
    if (!this.ctl.enabled) return; e.preventDefault(); e.stopImmediatePropagation(); const { cam } = this.stage, c = this.ctl, far = () => cam.position.distanceTo(c.target);
    const by = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey ? 10 : 1), going = this.stops.has('zoom'); this.goal = Math.min(c.maxDistance, Math.max(c.minDistance, (going ? this.goal : far()) * 0.95 ** (-by * 0.01 * c.zoomSpeed))); if (going) return;
    let done = false; const stop = chase(k => { const d = far(), n = k === 1 || Math.abs(Math.log(this.goal / d)) < 5e-4 ? this.goal : d * (this.goal / d) ** k; cam.position.sub(c.target).multiplyScalar(n / d).add(c.target); this.fromControls(); if (n === this.goal) { done = true; this.stops.delete('zoom'); } return done; }); if (!done) this.stops.set('zoom', stop);
  };
  private run(k: string, stop: () => void) { this.halt(k); this.stops.set(k, stop); }
  private halt(k: string) { this.stops.get(k)?.(); this.stops.delete(k); }
  size(w: number, h: number, ratio: number) { this.stage.size(w * ratio, h * ratio); this.apply(this.pose); }

  /* ---- camera ---- */
  private apply(p: Pose, controls = false) {
    this.pose = p; const { cam } = this.stage, d = p.h / 2 / Math.tan(p.fov * Math.PI / 360), z = V(0, 0, 1).applyQuaternion(p.q), D = this.desk;
    if (!controls) { cam.quaternion.copy(p.q); cam.position.copy(p.t).addScaledVector(z, d); }
    cam.fov = p.fov; const deep = Math.hypot(D.w, D.d) + 900; cam.near = Math.max(5, d - deep); cam.far = d + deep; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const s = smooth(-0.12, 0.35, z.z), free = this.flat ? 0 : Math.min(1, Math.log(p.fov / FLAT) / Math.log(LENS / FLAT)), st = this.stage, turned = s !== this.side;
    if (turned) { this.side = s; st.key.lerpVectors(KEY.below, KEY.above, s).normalize(); st.axis.set(0, 0.02 + Math.sin(Math.PI * s) * 0.5, -1 + 2 * s).normalize(); }
    // devices on the desktop disappear only in the flat drawing from below; in 3D they are visible from every side
    const up = Math.max(s, free), top = D.t + 30 + (up > 0.02 ? up * 1500 : 0), high = cam.up.z > 0, /* from above the whole path of a cable is visible, down to the outlet */ low = free > 0.5 && !high ? -170 : -1e5, cut = CUT.uTop.value !== top; CUT.uTop.value = top; CUT.uBack.value = 1e5; CUT.uLow.value = low;
    this.root?.children.forEach(o => { const u = o.userData; if (u.kind === 'cap') o.visible = (u.side === 'below') === s < 0.5; if (u.kind === 'device' && u.zone === 'top') { o.scale.z = Math.max(0.001, up); o.visible = up > 0.03; } if (u.kind === 'plug' && u.zone === 'top') o.visible = up > 0.03 && this.cableShown(o); if (u.zone === 'wall') o.visible = (high || free < 0.5) && this.cableShown(o); if (u.zone === 'floor') o.visible = high && free > 0.5 && this.cableShown(o); });
    st.mm = p.h / Math.max(1, st.gl.domElement.height); st.flat = this.flat && !controls && p.fov === FLAT ? { x: p.t.dot(V(1).applyQuaternion(p.q)), y: p.t.dot(V(0, 1).applyQuaternion(p.q)), h: p.h, id: p.q.toArray().map(v => v.toFixed(4)).join() } : null;
    st.draw(turned || cut);
  }
  private fromControls() { const { cam } = this.stage; this.apply({ q: cam.quaternion.clone(), t: this.ctl.target.clone(), h: 2 * cam.position.distanceTo(this.ctl.target) * Math.tan(cam.fov * Math.PI / 360), fov: cam.fov }, true); this.onOrbit(); }
  private fly(to: Pose, ms: number, bulge: number, done?: () => void) {
    const a = this.pose; this.halt('zoom'); this.ctl.enabled = false; const l = (x: number, y: number, k: number) => Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * k);
    this.run('pose', tween(ms, k => { const e = inOut(k); this.apply({ q: a.q.clone().slerp(to.q, e), t: a.t.clone().lerp(to.t, e), h: l(a.h, to.h, e) * (1 + 0.16 * bulge * Math.sin(Math.PI * e)), fov: l(a.fov, to.fov, e) + bulge * 22 * Math.sin(Math.PI * e) }); }, done));
  }
  private flatPose(q: Proj, f: Frame): Pose {
    const o = q.u(0, 0), a = q.u(1, 0), b = q.u(0, -1), c = q.u(f.x + f.w / 2, f.y + f.h / 2), x = V(a[0] - o[0], a[1] - o[1]), y = V(b[0] - o[0], b[1] - o[1]);
    return { q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y))), t: V(c[0], c[1]), h: f.h, fov: FLAT };
  }
  /** The drawing from below or from above. `turn` rotates the desktop in space, without it the frame changes at once. */
  flatView(q: Proj, f: Frame, turn: boolean, done?: () => void) { const p = this.flatPose(q, f); if (this.flat && !turn) { if (this.stops.has('pose') && !this.ctl.enabled) this.halt('pose'); this.halt('zoom'); this.ctl.enabled = false; this.apply(p); done?.(); return; } this.flat = true; this.fly(p, 900, Math.abs(this.pose.q.dot(p.q)) < 0.6 ? 1 : 0, done); }
  /** Positions the camera so that the whole box fits in the frame. */
  private fit(dir: THREE.Vector3, b: THREE.Box3, fov: number, margin: number): Pose {
    const z = dir.clone().normalize(), x = V().crossVectors(this.stage.cam.up, z).normalize(), y = V().crossVectors(z, x), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), t = b.getCenter(V()), k = Math.tan(fov * Math.PI / 360), asp = this.stage.cam.aspect; let d = 1000;
    for (let i = 0; i < 6; i++) {
      d = 0; const P: THREE.Vector3[] = []; for (let c = 0; c < 8; c++) { const v = V(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).sub(t); P.push(V(v.dot(x), v.dot(y), v.dot(z))); }
      for (const v of P) d = Math.max(d, v.z + Math.abs(v.x) / (k * asp * margin), v.z + Math.abs(v.y) / (k * margin));
      const sx = P.map(v => v.x / (d - v.z)), sy = P.map(v => v.y / (d - v.z)); t.addScaledVector(x, (Math.max(...sx) + Math.min(...sx)) / 2 * d).addScaledVector(y, (Math.max(...sy) + Math.min(...sy)) / 2 * d);
    }
    return { q, t, h: 2 * d * k, fov };
  }
  /** The 3D view. `steep` looks more from above, so that monitors do not cover the cables. Without `near` the whole desk lying with its top down, with `near` a close-up of the chosen place. */
  freeView(near: THREE.Box3 | null, done?: () => void, above = false, steep = false) {
    this.flat = false; this.orbit(above ? 1 : -1); /* the view from above does not go below the desktop, so it cannot be turned upside down */ this.ctl.maxPolarAngle = above ? Math.PI * 0.49 : Math.PI; const D = this.desk, c = near?.getCenter(V()), s = near?.getSize(V()), r = near ? Math.max(170, Math.hypot(s!.x, s!.y) * 0.62) : 0;
    const p = above ? this.fit(steep ? V(0.08, -0.56, 0.82) : V(0.2, -0.82, 0.54), new THREE.Box3(V(0, 0, 0), V(D.w, D.d, D.t + this.tall)), LENS, 0.94) : near ? this.fit(V(0.02, -0.52, -0.855), new THREE.Box3(V(c!.x - r, c!.y - r * 0.62, -40), V(c!.x + r, c!.y + r * 0.3, 0)), 21, 1.06) : this.fit(V(0.12, -0.665, -0.737), new THREE.Box3(V(0, 0, -52), V(D.w, D.d, D.t)), LENS, 0.92);
    this.fly(p, 1000, 0, () => { this.ctl.target.copy(p.t); this.ctl.enabled = true; this.ctl.update(); done?.(); });
  }
  dolly(k: number) { const p = this.pose; this.fly({ ...p, h: Math.min(6000, Math.max(120, p.h * k)) }, 260, 0, () => { this.ctl.target.copy(p.t); this.ctl.enabled = true; this.ctl.update(); }); }
  /** The area of a device, cable or part, for a close-up. */
  boxOf(p: Pick): THREE.Box3 | null { const b = new THREE.Box3(); this.root?.children.forEach(o => { const u = o.userData; if ((p.cable && u.cable === p.cable) || (p.device && u.device === p.device) || (u.id && p.ids?.has(u.id))) b.expandByObject(o); }); if (b.isEmpty()) return null; const D = this.desk; b.min.set(Math.max(0, b.min.x), Math.max(0, b.min.y), -60); b.max.set(Math.min(D.w, b.max.x), Math.min(D.d, b.max.y), 0); return b.min.x < b.max.x && b.min.y < b.max.y ? b : null; }

  /* ---- scene ---- */
  /** Replaces the model. `join`: 'all' assembles everything, a set assembles only the given parts, null shows it at once. */
  build(pr: Project, sol: Solution | null, pack: SystemPack, o: SceneOptions, join: 'all' | Set<string> | null) {
    this.halt('join'); if (this.root) { this.stage.scene.remove(this.root); disposeTree(this.root); }
    const D = pr.desk, root = this.root = buildScene(pr, sol, pack, o); this.stage.scene.add(root); this.desk = { w: D.width, d: D.depth, t: D.thickness }; this.tall = Math.max(0, ...pr.devices.filter(d => seenFrom(pr, d) === 'top').map(d => (d.zone === 'wall' ? baseZ(pr, d) - D.thickness : d.lift) + d.h)); this.stage.focus.set(D.width / 2, D.depth / 2, 0);
    const moving: { o: THREE.Object3D; z: number; at: number; by: number; n: number }[] = [];
    root.children.forEach(q => { const u = q.userData, j = JOIN[u.kind as string]; u.z = q.position.z; u.x = q.position.x; u.y = q.position.y; if (!j || !join || (u.kind === 'device' && u.zone !== 'under')) return; const id = (u.id ?? u.device ?? u.cable) as string | undefined; if (join !== 'all' && !(id && join.has(id))) return; if (!j[1] && u.kind !== 'cable') return; moving.push({ o: q, z: q.position.z, at: j[0], by: j[1], n: u.kind === 'cable' ? (q as THREE.Mesh).geometry.index!.count : 0 }); });
    this.veil(0); this.showLids(); this.showCables(); this.apply(this.pose); this.stage.draw(true); if (!moving.length) return;
    const step = (k: number) => { for (const { o: q, z, at, by, n } of moving) { const e = out(Math.min(1, Math.max(0, (k - at) / 0.55))); if (n) { const g = (q as THREE.Mesh).geometry; g.setDrawRange(0, Math.ceil(inOut(Math.min(1, Math.max(0, (k - at) / 0.58))) * n / 72) * 72); } else { const lid = isLid(q); q.position.z = z - by * (1 - e) - (lid ? LID_DROP * (1 - this.lidK) : 0); q.visible = e > 0 && (!lid || this.lidShown(q)) && this.cableShown(q) && /* the strap only on a finished coil */ (q.userData.kind !== 'strap' || k > 0.85); } } this.stage.draw(true); };
    step(0); this.run('join', tween(1500, step));
  }
  /** Moves a device or obstacle during dragging, without building the model again. */
  nudge(id: string, dx: number, dy: number, turn = 0) {
    for (const o of [...(this.root?.children ?? [])]) {
      const u = o.userData; if (u.device === id || u.obstacle === id || (u.kind === 'plug' && u.at === id)) { o.position.set(u.x + dx, u.y + dy, o.position.z); if (u.rot !== undefined) o.rotation.z = (u.rot as number) + turn * Math.PI / 180; }
      if (u.arm === id) { const n = (u.make as (x: number, y: number, r: number) => THREE.Group)(u.cx + dx, u.cy + dy, u.turn + turn); const was = o.children as THREE.Mesh[], now = n.children as THREE.Mesh[];
        // the same links in a new place: only the shape is replaced, because a new material in every frame is a stutter
        if (was.length === now.length) was.forEach((m, i) => { m.geometry.dispose(); m.geometry = now[i].geometry; (now[i].material as THREE.Material).dispose(); }); else { disposeTree(o); o.clear(); o.add(...now); } }
    }
    this.stage.draw(true);
  }
  private lidShown(o: THREE.Object3D) { return this.lidK > 0.01 && !this.picked.cable && (!this.lidOnly || this.lidOnly.has(o.userData.id as string)); }
  private showLids() { this.root?.children.forEach(o => { if (!isLid(o)) return; o.visible = this.lidShown(o); o.position.z = o.userData.z - LID_DROP * (1 - this.lidK); mats(o, m => { const t = this.lidK < 1; m.opacity = Math.min(1, this.lidK * 1.6); if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } }); }); }
  /** Shows or takes off the lids. `only` limits them to the parts already mounted. */
  lids(on: boolean, only: Set<string> | null = null) { this.lidOnly = only; if (on === this.lidsOn) { this.showLids(); this.stage.draw(true); return; } this.lidsOn = on; const a = this.lidK, b = on ? 1 : 0; this.run('lids', tween(480, k => { this.lidK = a + (b - a) * inOut(k); this.showLids(); this.stage.draw(true); })); }

  /** A cable, its strap or sleeve. The sleeve stays when at least one shown cable runs in it. */
  private cableShown(o: THREE.Object3D) { const u = o.userData, l = this.cableOnly; return !l || (u.kind === 'bundle' ? (u.cables as string[]).some(id => l.has(id)) : !WIRE.has(u.kind as string) || l.has(u.cable as string)); }
  private showCables() { this.root?.children.forEach(o => { if (WIRE.has(o.userData.kind as string) || o.userData.kind === 'bundle') o.visible = this.cableShown(o); }); this.apply(this.pose, this.ctl.enabled); }
  /** Leaves only the given cables in the model, null shows all. */
  only(ids: Set<string> | null) { if (ids === this.cableOnly) return; this.cableOnly = ids; this.showCables(); this.stage.draw(true); }

  /** Selection: everything except the chosen part fades to the page colour. */
  select(p: Pick) { this.picked = p; this.showLids(); this.veil(280); }
  private veil(ms: number) {
    const p = this.picked, any = !!(p.cable || p.device || p.key || p.ids?.size), k = any ? p.strength ?? 0.62 : 0, fade: { v: { value: number }; a: number; b: number }[] = [];
    this.root?.children.forEach(o => {
      const u = o.userData, im = o as THREE.InstancedMesh, has = (id: string) => !!p.ids?.has(id); let on = !!((u.id && has(u.id)) || (u.cable && u.cable === p.cable) || (p.cable && (u.cables as string[] | undefined)?.includes(p.cable)) || (u.device && (u.device === p.device || has(u.device))) || (u.kind === 'plug' && u.at === p.device) || (u.obstacle && has(u.obstacle)));
      if (im.isInstancedMesh) { const a = im.geometry.getAttribute('aV') as THREE.InstancedBufferAttribute, all = (p.key === 'snap' && u.kind === 'snaps') || (p.key === 'screw' && (u.kind === 'screws' || u.kind === 'slots')); (u.ids as string[]).forEach((id, i) => a.setX(i, all || has(id) ? 1 : 0)); a.needsUpdate = true; on = false; }
      mats(o, m => { const v = m.userData.veil; if (v) fade.push({ v, a: v.value, b: on ? 0 : k }); });
    });
    const set = (e: number) => { for (const f of fade) f.v.value = f.a + (f.b - f.a) * e; }; if (!ms) { set(1); return; }
    this.run('veil', tween(ms, t => { set(out(t)); this.stage.draw(true); }));
  }
  /** What is under the cursor in 3D. */
  pick(x: number, y: number): Record<string, unknown> | null {
    if (!this.root) return null; const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), this.stage.cam); const hit = ray.intersectObject(this.root, true).find(h => { if (h.object.userData.glass) return false; for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (!o.visible) return false; return true; }); if (!hit) return null;
    let o: THREE.Object3D | null = hit.object; while (o && !o.userData.kind) o = o.parent; const u = o?.userData; return u ? { ...u, id: u.ids && hit.instanceId !== undefined ? u.ids[hit.instanceId] : u.id } : null;
  }
  dispose() { [...this.stops.keys()].forEach(k => this.halt(k)); this.canvas.removeEventListener('wheel', this.wheel); this.ctl.dispose(); if (this.root) disposeTree(this.root); this.stage.dispose(); }
}
