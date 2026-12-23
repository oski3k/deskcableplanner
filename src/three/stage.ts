import * as THREE from 'three';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = (i / b) | 0; } return r; };
const VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** Waga klatki „na żywo” na początku uśredniania, żeby obraz łagodnie przeszedł w dokładny. */
const LIVE = 6;

/**
 * Renderer z dwoma trybami. W ruchu: jedno światło z cieniem i niebo. Gdy obraz stoi: średnia z wielu kierunków światła,
 * która daje miękkie cienie i ciemne szczeliny jak na zdjęciu. Oba tryby mają tę samą jasność.
 */
export class Stage {
  readonly gl: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(30, 1, 5, 1e5);
  /** oś „w górę” dla nieba i kierunek głównego światła */
  readonly axis = V(0, 0, -1); readonly key = V(0.55, 0.62, -1).normalize();
  readonly focus = V(); radius = 1000; close: { at: THREE.Vector3; r: number } | null = null;
  exposure = 1; total = 96; onFrame: () => void = () => {};
  private sun = new THREE.DirectionalLight(0xffffff, 1); private sky = new THREE.HemisphereLight(0xfff8f0, 0xf1e6d8, 0.42);
  private live: THREE.WebGLRenderTarget; private one: THREE.WebGLRenderTarget; private acc: THREE.WebGLRenderTarget;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private addM: THREE.ShaderMaterial; private outM: THREE.ShaderMaterial;
  private raf = 0; private n = 0; private sum = 0; private need = true; private shadow = true; private moved = 0; private batch = 2; private slow = false; private w = 1; private h = 1;
  constructor(canvas?: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !canvas, powerPreference: 'high-performance' });
    const fine = matchMedia('(pointer: fine)').matches, size = fine ? 4096 : 2048; if (!fine) this.total = 48;
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false; this.gl.toneMapping = THREE.NoToneMapping; this.gl.setPixelRatio(1);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(size, size); this.sun.shadow.bias = -0.00012; this.scene.add(this.sun, this.sun.target, this.sky);
    const half = { type: THREE.HalfFloatType }, wide = this.gl.extensions.has('EXT_float_blend') && this.gl.extensions.has('EXT_color_buffer_float');
    this.live = new THREE.WebGLRenderTarget(1, 1, { ...half, samples: 4 }); this.one = new THREE.WebGLRenderTarget(1, 1, half); this.acc = new THREE.WebGLRenderTarget(1, 1, { type: wide ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false });
    this.quad.frustumCulled = false; this.qs.add(this.quad);
    this.addM = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 1 } }, vertexShader: VERT, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform float k;void main(){gl_FragColor=min(texture2D(t,u),vec4(12.,12.,12.,1.))*k;}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
    this.outM = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, e: { value: 1 }, s: { value: 1 } }, vertexShader: VERT, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float e,s;
      void main(){vec4 a=texture2D(t,u)*s;vec3 c=a.a>.001?a.rgb/a.a*e:vec3(0.);float p=max(c.r,max(c.g,c.b)),q=.72;if(p>q){float n=1.-(1.-q)*(1.-q)/(p+1.-2.*q);c*=n/p;c=mix(c,vec3(n),1.-1./(.12*(p-n)+1.));}
      c=mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c*a.a,a.a);}`, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
  }
  size(w: number, h: number) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.gl.setSize(w, h, false); for (const t of [this.live, this.one, this.acc]) t.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  /** Prośba o nową klatkę. `shadow`, gdy coś się przesunęło względem światła. */
  draw(shadow = false) { this.need = true; this.shadow ||= shadow; this.moved = performance.now(); if (!this.raf) this.raf = requestAnimationFrame(this.tick); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  private aim(dir: THREE.Vector3, at: THREE.Vector3, r: number) {
    const c = this.sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 10; c.far = 6000 + r; c.updateProjectionMatrix(); this.sun.shadow.normalBias = r / this.sun.shadow.mapSize.x * 1.6; }
    this.sun.target.position.copy(at); this.sun.position.copy(at).addScaledVector(dir, 3000 + r / 2); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld(); this.sky.position.copy(this.axis);
  }
  private renderLive() {
    this.sun.color.setRGB(1, 0.965, 0.91); this.sun.intensity = PI * 0.62; this.sky.intensity = 1.2; this.aim(this.key, this.focus, this.radius);
    this.gl.shadowMap.needsUpdate = this.shadow; this.shadow = false; this.pass(this.live);
  }
  private pass(t: THREE.WebGLRenderTarget) { this.gl.setRenderTarget(t); this.gl.setClearColor(0, 0); this.gl.clear(); this.gl.render(this.scene, this.cam); }
  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.autoClear = false; this.gl.render(this.qs, this.qc); this.gl.autoClear = true; }
  private put(t: THREE.WebGLRenderTarget, k: number) { this.addM.uniforms.t.value = t.texture; this.addM.uniforms.k.value = k; this.blit(this.addM, this.acc); this.sum += k; }
  private show(t: THREE.WebGLRenderTarget, s: number) { const u = this.outM.uniforms; u.t.value = t.texture; u.s.value = s; u.e.value = this.exposure * 1.3; this.blit(this.outM, null); }
  private clearAcc() { this.gl.setRenderTarget(this.acc); this.gl.setClearColor(0, 0); this.gl.clear(); this.sum = 0; this.n = 0; }
  private sample() {
    const i = this.n++, a = halton(i + 1, 2), b = halton(i + 1, 3), ax = i % 2 ? this.axis : this.key, t = b * PI * 2, dir = ax.clone(), u = V().crossVectors(ax, Math.abs(ax.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0)).normalize(), v = V().crossVectors(ax, u);
    if (i % 2) { const c = 0.06 + a * 0.94, s = Math.sqrt(1 - c * c); dir.multiplyScalar(c).addScaledVector(u, Math.cos(t) * s).addScaledVector(v, Math.sin(t) * s); this.sun.color.setRGB(0.93, 0.965, 1); this.sun.intensity = PI; }
    else { const s = Math.sqrt(a) * 0.36; dir.addScaledVector(u, Math.cos(t) * s).addScaledVector(v, Math.sin(t) * s); this.sun.color.setRGB(1, 0.965, 0.91); this.sun.intensity = PI * 1.22; }
    this.sky.intensity = 0.42; const c = this.close; this.aim(dir.normalize(), c?.at ?? this.focus, c?.r ?? this.radius); this.gl.shadowMap.needsUpdate = true;
    this.cam.setViewOffset(this.w, this.h, halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5, this.w, this.h); this.pass(this.one); this.cam.clearViewOffset(); this.put(this.one, 1);
  }
  private tick = () => {
    this.raf = 0; const next = () => { this.raf = requestAnimationFrame(this.tick); };
    if (this.need) { this.need = false; this.renderLive(); this.show(this.live, 1); this.n = -1; this.onFrame(); next(); return; }
    if (performance.now() - this.moved < 110) { next(); return; }
    const t0 = performance.now(); if (this.n < 0) { this.clearAcc(); this.put(this.live, LIVE); }
    const end = this.slow ? Math.min(10, this.total) : this.total; for (let k = 0; k < this.batch && this.n < end; k++) this.sample();
    this.shadow = true; this.show(this.acc, 1 / this.sum);
    // Odczyt jednego piksela czeka na kartę graficzną i mówi, ile naprawdę trwa próbka.
    this.gl.readRenderTargetPixels(this.acc, 0, 0, 1, 1, this.acc.texture.type === THREE.FloatType ? new Float32Array(4) : new Uint16Array(4));
    const ms = (performance.now() - t0) / this.batch; this.slow = ms > 70; this.batch = Math.max(1, Math.min(6, Math.round(14 / Math.max(1, ms)))); if (this.n < end) next();
  };
  /** Gotowe zdjęcie jako adres obrazka (miniatury i wydruk). Oddaje sterowanie co kilka próbek, żeby strona nie zamarła. */
  async photo(w: number, h: number, n: number, type = 'image/png'): Promise<string> {
    this.size(w, h); this.shadow = true; this.renderLive(); this.clearAcc(); const t0 = performance.now();
    while (this.n < n && !(this.n >= 8 && performance.now() - t0 > 4000)) { for (let k = 0; k < 8 && this.n < n; k++) this.sample(); this.gl.readRenderTargetPixels(this.acc, 0, 0, 1, 1, this.acc.texture.type === THREE.FloatType ? new Float32Array(4) : new Uint16Array(4)); await new Promise(r => setTimeout(r)); }
    this.show(this.acc, 1 / this.sum); let c = this.gl.domElement;
    // JPEG nie ma przezroczystości, więc dostaje białe tło kartki.
    if (type === 'image/jpeg') { const p = document.createElement('canvas'); p.width = this.w; p.height = this.h; const x = p.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, p.width, p.height); x.drawImage(c, 0, 0); c = p; }
    return new Promise(r => c.toBlob(b => r(b ? URL.createObjectURL(b) : ''), type, 0.9));
  }
  dispose() { this.stop(); for (const t of [this.live, this.one, this.acc]) t.dispose(); this.sun.shadow.dispose(); this.addM.dispose(); this.outM.dispose(); this.quad.geometry.dispose(); this.gl.dispose(); }
}
