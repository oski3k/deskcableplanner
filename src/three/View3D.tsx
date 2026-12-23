import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useSolution, useStore } from '../state/store';
import { getSystem } from '../systems';
import { useT } from '../ui/i18n';
import { buildScene, COLORS, disposeTree } from './model';

type Ctx = { gl: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; ctl: OrbitControls; root: THREE.Group | null; draw(): void };

export default function View3D() {
  const box = useRef<HTMLDivElement>(null), ctx = useRef<Ctx | null>(null), [fail, setFail] = useState(false), [top, setTop] = useState(true), { t } = useT();
  const project = useStore(s => s.project), sol = useSolution(), sel = useStore(s => s.sel), lids = useStore(s => s.lids), set = useStore(s => s.set), solvedProject = useRef(project);
  useEffect(() => { solvedProject.current = useStore.getState().project; }, [sol]);

  const aim = (from: 'below' | 'side' | 'above') => { const c = ctx.current; if (!c) return; const D = solvedProject.current.desk, m = new THREE.Vector3(D.width / 2, D.depth / 2, -20), R = Math.max(D.width / Math.max(0.4, c.cam.aspect), D.depth) / (2 * Math.tan(c.cam.fov * Math.PI / 360)) * (from === 'below' ? 1.12 : 1.3); const v = { below: [0.12, 0.42, -0.9], side: [-0.35, -0.9, -0.25], above: [0.3, -0.75, 0.6] }[from]; c.cam.position.copy(m).add(new THREE.Vector3(...v).normalize().multiplyScalar(R)); c.ctl.target.copy(m); c.ctl.update(); c.draw(); };

  useEffect(() => {
    const el = box.current!; let gl: THREE.WebGLRenderer;
    try { gl = new THREE.WebGLRenderer({ antialias: true }); } catch { setFail(true); return; }
    gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.setClearColor(0xd7dfd9); el.appendChild(gl.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 5, 20000); cam.up.set(0, 0, 1);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xbfcfc6, 1.7)); const a = new THREE.DirectionalLight(0xffffff, 1.7), b = new THREE.DirectionalLight(0xffffff, 0.9); a.position.set(-1, -1.6, -2.4); b.position.set(2, 1, 3); scene.add(a, b);
    const ctl = new OrbitControls(cam, gl.domElement); let q = 0; const draw = () => { if (!q) q = requestAnimationFrame(() => { q = 0; gl.render(scene, cam); }); }; ctl.addEventListener('change', draw); ctl.minDistance = 80; ctl.maxDistance = 9000;
    const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); }, ro = new ResizeObserver(size); ro.observe(el); size();
    ctx.current = { gl, scene, cam, ctl, root: null, draw }; aim('below');
    let down: [number, number] = [0, 0]; const pd = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const pu = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || !ctx.current?.root) return;
      const r = gl.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
      const hit = ray.intersectObject(ctx.current.root, true).find(h => h.object.visible && (h.object as THREE.LineSegments).isLineSegments !== true), u = hit?.object.userData;
      useStore.getState().set({ sel: !u ? null : u.cable ? { t: 'cable', id: u.cable } : u.device ? { t: 'device', id: u.device } : u.kind === 'plates' && hit!.instanceId !== undefined ? { t: 'parts', ids: [u.ids[hit!.instanceId]] } : u.id ? { t: 'parts', ids: [u.id] } : u.kind === 'snaps' ? { t: 'parts', ids: [], key: 'snap' } : u.kind === 'screws' ? { t: 'parts', ids: [], key: 'screw' } : null });
    };
    gl.domElement.addEventListener('pointerdown', pd); gl.domElement.addEventListener('pointerup', pu);
    return () => { ro.disconnect(); ctl.dispose(); cancelAnimationFrame(q); if (ctx.current?.root) disposeTree(ctx.current.root); gl.dispose(); gl.domElement.remove(); ctx.current = null; };
  }, []);

  useEffect(() => {
    const c = ctx.current; if (!c) return;
    if (c.root) { c.scene.remove(c.root); disposeTree(c.root); c.root = null; }
    if (sol) { c.root = buildScene(solvedProject.current, sol, getSystem(solvedProject.current.system)); c.scene.add(c.root); }
    c.draw();
  }, [sol]);

  useEffect(() => {
    const c = ctx.current; if (!c?.root) return;
    const ids = new Set(sel?.t === 'parts' ? sel.ids : []), key = sel?.t === 'parts' ? sel.key : undefined, cable = sel?.t === 'cable' ? sel.id : null, dev = sel?.t === 'device' ? sel.id : null, col = new THREE.Color();
    c.root.traverse(o => {
      const m = o as THREE.Mesh, u = o.userData; if (!m.isMesh) return; const a = m.material as THREE.MeshStandardMaterial;
      const on = (u.id && ids.has(u.id)) || (u.cable && u.cable === cable) || (u.device && u.device === dev) || (u.kind === 'snaps' && key === 'snap') || (u.kind === 'screws' && key === 'screw');
      if (u.kind === 'plates') { const im = o as THREE.InstancedMesh; (u.ids as string[]).forEach((id, i) => { const p = u.plates.findIndex((q: { id: string }) => q.id === id); im.setColorAt(i, col.set(ids.has(id) ? COLORS.select : p % 2 ? COLORS.plate : COLORS.plate2)); }); im.instanceColor!.needsUpdate = true; return; }
      u.col ??= a.color.getHex(); a.color.set(on && !u.cable ? COLORS.select : u.col); a.emissive.set(on ? COLORS.select : 0); a.emissiveIntensity = on ? 0.25 : 0;
      const dim = cable !== null && u.cable && !on; a.transparent = dim || u.kind === 'desk'; a.opacity = dim ? 0.22 : u.kind === 'desk' ? (top ? 1 : 0.25) : 1; a.needsUpdate = true;
      if (u.kind === 'lid') o.visible = lids && !cable;
    });
    c.draw();
  }, [sol, sel, lids, top]);

  return <div className="view3d" ref={box}>
    {fail && <p className="empty">{t('Ta przeglądarka nie uruchomiła grafiki 3D. Widok 2D i lista części działają normalnie.', 'This browser could not start 3D graphics. The 2D view and part list still work.')}</p>}
    <div className="cam">
      <button onClick={() => aim('below')}>{t('Od spodu', 'From below')}</button><button onClick={() => aim('side')}>{t('Z przodu', 'From the front')}</button><button onClick={() => aim('above')}>{t('Z góry', 'From above')}</button>
      <label><input type="checkbox" checked={lids} onChange={e => set({ lids: e.target.checked })} />{t('Pokrywy', 'Lids')}</label><label><input type="checkbox" checked={top} onChange={e => setTop(e.target.checked)} />{t('Blat', 'Desktop')}</label>
    </div>
  </div>;
}
