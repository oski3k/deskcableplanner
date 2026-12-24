import * as THREE from 'three';
import { QUICK, OAK_PICTURE } from './materials';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = (i / b) | 0; } return r; };
const VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** Waga klatki „na żywo” na początku uśredniania, żeby obraz łagodnie przeszedł w dokładny. */
const LIVE = 6;
/**
 * Jakość obrazu w ruchu, od najlepszej: wygładzanie krawędzi, skala i uproszczone kształty. Obraz, który stoi, zawsze ma pełną rozdzielczość.
 * Bez karty graficznej (przeglądarka liczy obraz procesorem) najdroższe jest wygładzanie, dlatego znika przed ostrością.
 */
const LEVELS = [{ msaa: 4, k: 1, lite: false }, { msaa: 4, k: 0.75, lite: true }, { msaa: 0, k: 1, lite: true }, { msaa: 0, k: 0.7, lite: true }, { msaa: 0, k: 0.5, lite: true }] as const;
/** Klatka w ruchu dłuższa niż SLOW ms obniża jakość, długa seria krótszych niż FAST ją podnosi. */
const SLOW = 22, FAST = 7;

export interface Flat { x: number; y: number; h: number; id: string }
interface Shot { t: THREE.WebGLRenderTarget; f: Flat }
/**
 * Renderer z dwoma trybami. W ruchu: jedno światło z cieniem i niebo. Gdy obraz stoi: średnia z wielu kierunków światła,
 * która daje miękkie cienie i ciemne szczeliny jak na zdjęciu. Oba tryby mają tę samą jasność.
 */
export class Stage {
  readonly gl: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(30, 1, 5, 1e5);
  /** oś „w górę” dla nieba i kierunek głównego światła */
  readonly axis = V(0, 0, -1); readonly key = V(0.55, 0.62, -1).normalize();
  readonly focus = V(); radius = 1000; close: { at: THREE.Vector3; r: number } | null = null;
  exposure = 1; total = 96;
  /** milimetry na piksel; decyduje, czy uproszczone kształty byłoby widać */ mm = 1; onFrame: () => void = () => {};
  private sun = new THREE.DirectionalLight(0xffffff, 1); private sky = new THREE.HemisphereLight(0xfff8f0, 0xf1e6d8, 0.42);
  private live: THREE.WebGLRenderTarget; private one: THREE.WebGLRenderTarget; private acc: THREE.WebGLRenderTarget;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private addM: THREE.ShaderMaterial; private edgeM: THREE.ShaderMaterial; private moveM: THREE.ShaderMaterial; private edge = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  /** Gotowe, dokładne obrazy płaskiego rysunku: ostatni kadr i najszerszy. Bez karty graficznej przesuwanie i powiększanie bierze je zamiast liczyć scenę od nowa. */
  private near: Shot | null = null; private wide: Shot | null = null; private reused = false; private wood: THREE.WebGLRenderTarget | null = null; /** kadr płaskiego rysunku w mm albo null w 3D i w trakcie obrotu */ flat: Flat | null = null;
  private outM: THREE.ShaderMaterial;
  private raf = 0; private n = 0; private sum = 0; private need = true; private shadow = true; private moved = 0; private batch = 2; private w = 1;
  private level = 0; private best = 0; private strikes = 0; private calmFrames = 0; private cost = 0; private busy = false; private rest = 0; private poll = 0; private part = 0; private bands = 3; private dead = false; private heavy = false; /** pytanie o klatkę przyszło spóźnione: zajęty był procesor, więc pomiar nic nie mówi o karcie */ private late = false; private held = new Set<unknown>(); private built = 0; readonly software: boolean; private h = 1;
  constructor(canvas?: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !canvas, powerPreference: 'high-performance' });
    const info = this.gl.extensions.get('WEBGL_debug_renderer_info') as WEBGL_debug_renderer_info | null, ctx = this.gl.getContext(); this.software = /basic render|swiftshader|llvmpipe|software/i.test(String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER)));
    const fine = matchMedia('(pointer: fine)').matches, size = fine && !this.software ? 4096 : 2048; if (!fine) this.total = 48; if (this.software) { this.total = 24; this.level = 3; this.best = 2; this.heavy = true; }
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false; this.gl.toneMapping = THREE.NoToneMapping; this.gl.setPixelRatio(1); this.gl.debug.checkShaderErrors = import.meta.env.DEV;
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(size, size); this.sun.shadow.bias = -0.00012; this.scene.add(this.sun, this.sun.target, this.sky);
    const half = { type: THREE.HalfFloatType }, wide = this.gl.extensions.has('EXT_float_blend') && this.gl.extensions.has('EXT_color_buffer_float');
    this.live = new THREE.WebGLRenderTarget(1, 1, { ...half, samples: LEVELS[this.level].msaa }); this.one = new THREE.WebGLRenderTarget(1, 1, half); this.acc = new THREE.WebGLRenderTarget(1, 1, { type: wide ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false });
    // Po awarii karty przeglądarka oddaje pusty kontekst: rysujemy wszystko od nowa.
    canvas?.addEventListener('webglcontextrestored', () => { this.busy = false; this.near = this.wide = this.wood = null; this.draw(true); });
    this.quad.frustumCulled = false; this.qs.add(this.quad);
    this.addM = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 1 } }, vertexShader: VERT, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform float k;void main(){gl_FragColor=min(texture2D(t,u),vec4(12.,12.,12.,1.))*k;}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
    this.outM = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, l: { value: null }, e: { value: 1 }, s: { value: 1 }, m: { value: 0 } }, vertexShader: VERT, fragmentShader: `varying vec2 u;uniform sampler2D t,l;uniform float e,s,m;
      void main(){vec4 a=texture2D(t,u)*s;if(m>0.)a+=texture2D(l,u)*m;vec3 c=a.a>.001?a.rgb/a.a*e:vec3(0.);float p=max(c.r,max(c.g,c.b)),q=.72;if(p>q){float n=1.-(1.-q)*(1.-q)/(p+1.-2.*q);c*=n/p;c=mix(c,vec3(n),1.-1./(.12*(p-n)+1.));}
      c=mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c*a.a,a.a);}`, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
    this.edgeM = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform vec2 px;
      float lu(vec4 c){return min(1.,sqrt(dot(c.rgb,vec3(.3,.59,.11))))+c.a*.5;}
      // Wygładzanie krawędzi wzdłuż ich kierunku (FXAA), gdy klatka w ruchu powstała bez MSAA.
      vec4 smoothEdge(){vec4 M=texture2D(t,u);float w=lu(texture2D(t,u+px*vec2(-1.,1.))),x=lu(texture2D(t,u+px)),y=lu(texture2D(t,u-px)),z=lu(texture2D(t,u+px*vec2(1.,-1.))),c=lu(M),lo=min(c,min(min(w,x),min(y,z))),hi=max(c,max(max(w,x),max(y,z)));
       if(hi-lo<.06)return M;vec2 d=vec2(-((w+x)-(y+z)),(w+y)-(x+z));d=clamp(d/(min(abs(d.x),abs(d.y))+max((w+x+y+z)*.03,.008)),-6.,6.)*px;
       vec4 A=.5*(texture2D(t,u-d*.1667)+texture2D(t,u+d*.1667)),B=.5*A+.25*(texture2D(t,u-d*.5)+texture2D(t,u+d*.5));float b=lu(B);return b<lo||b>hi?A:B;}
      void main(){gl_FragColor=smoothEdge();}`, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
    this.moveM = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, ra: { value: new THREE.Vector4() }, rb: { value: new THREE.Vector4() } }, vertexShader: VERT, fragmentShader: `varying vec2 u;uniform sampler2D a,b;uniform vec4 ra,rb;
      bool inside(vec2 p){return p.x>0.&&p.y>0.&&p.x<1.&&p.y<1.;}
      void main(){vec2 p=u*ra.xy+ra.zw,q=u*rb.xy+rb.zw;gl_FragColor=inside(p)?texture2D(a,p):inside(q)?texture2D(b,q):vec4(0.);}`, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
  }
  size(w: number, h: number) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (w === this.w && h === this.h) return; this.forget(); this.w = w; this.h = h; this.gl.setSize(w, h, false); this.fitLive(); for (const t of [this.one, this.acc]) t.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  private fitLive() { const q = LEVELS[this.level]; if (this.live.samples !== q.msaa) { this.live.samples = q.msaa; this.live.dispose(); } this.live.setSize(Math.max(1, Math.round(this.w * q.k)), Math.max(1, Math.round(this.h * q.k))); this.edge.setSize(this.live.width, this.live.height); }
  /** Prośba o nową klatkę. `shadow`, gdy coś się przesunęło względem światła. */
  draw(shadow = false) { this.need = true; this.shadow ||= shadow; if (shadow) this.forget(); this.moved = performance.now(); clearTimeout(this.rest); if (!this.queued) this.kick(); }
  /** Wolna karta nie dostaje nowej klatki, póki nie skończy poprzedniej. Inaczej obraz zostawałby coraz dalej za myszą. */
  private get queued() { return this.busy && this.cost > 12; }
  private kick() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.tick); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.rest); clearTimeout(this.poll); this.busy = false; }
  /** Mierzy, ile karta liczyła zlecone klatki. Pyta co chwilę zamiast czekać, więc strona cały czas odpowiada. */
  private watch(done: (ms: number) => void) {
    const gl = this.gl.getContext() as WebGL2RenderingContext, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(); let last = t0; gl.flush(); this.busy = true; this.late = false;
    const ask = () => { const now = performance.now(), ms = now - t0; if (now - last > 12) this.late = true; last = now; if (s && !gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && ms < 4000) { this.poll = window.setTimeout(ask, 1); return; } if (s) gl.deleteSync(s); this.busy = false; if (!this.dead) done(ms); };
    this.poll = window.setTimeout(ask, 1);
  }
  /** Dobiera jakość ruchu do zmierzonego czasu klatki. Poziom, który już raz się zacinał, nie wraca. */
  private govern(ms: number) {
    this.cost = ms; const made = this.gl.info.programs?.length ?? 0; if (made !== this.built) { this.built = made; return; } if (this.late) return; // kompilacja shaderów to nie jest zwykła klatka
    if (ms > SLOW) { this.calmFrames = 0; if (++this.strikes < 3 || this.level === LEVELS.length - 1) return; this.level = ms > 90 ? Math.max(3, this.level + 1) : this.level + 1; this.best = this.level; }
    else { this.strikes = 0; if (ms > FAST || this.level <= this.best) { this.calmFrames = 0; return; } if (++this.calmFrames < 90) return; this.level--; }
    this.strikes = this.calmFrames = 0; this.fitLive();
  }
  /** Zamienia drobne, powtarzalne części na uproszczone (`userData.lite`) albo z powrotem na pełne. */
  private lite(on: boolean) { this.scene.traverse(o => { const l = o.userData.lite as THREE.BufferGeometry | undefined; if (!l) return; const m = o as THREE.Mesh; o.userData.full ??= m.geometry; m.geometry = on ? l : o.userData.full as THREE.BufferGeometry; }); }
  private aim(dir: THREE.Vector3, at: THREE.Vector3, r: number) {
    const c = this.sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 10; c.far = 6000 + r; c.updateProjectionMatrix(); this.sun.shadow.normalBias = r / this.sun.shadow.mapSize.x * 1.6; }
    this.sun.target.position.copy(at); this.sun.position.copy(at).addScaledVector(dir, 3000 + r / 2); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld(); this.sky.position.copy(this.axis);
  }
  private renderLive() {
    this.sun.color.setRGB(1, 0.965, 0.91); this.sun.intensity = PI * 0.62; this.sky.intensity = 1.2; this.aim(this.key, this.focus, this.radius);
    this.gl.shadowMap.needsUpdate = this.shadow; this.shadow = false; const q = LEVELS[this.level]; this.lite(q.lite); if (this.heavy && q.lite) { this.oak(); QUICK.uFast.value = 1; } this.pass(this.live); QUICK.uFast.value = 0; QUICK.uOak.value = null; this.reused = false;
    if (!LEVELS[this.level].msaa) { this.edgeM.uniforms.t.value = this.live.texture; this.edgeM.uniforms.px.value.set(1 / this.live.width, 1 / this.live.height); this.blit(this.edgeM, this.edge); }
  }
  /** Słoje blatu w obrazku, liczone raz na rozmiar biurka. */
  private oak() {
    const w = Math.max(1, this.focus.x * 2), d = Math.max(1, this.focus.y * 2), a = QUICK.uArea.value; if (this.wood && a.z === w && a.w === d) { QUICK.uOak.value = this.wood.texture; return; } this.wood?.dispose(); a.set(0, 0, w, d);
    const W = 2048, t = this.wood = new THREE.WebGLRenderTarget(W, Math.min(2048, Math.round(W * d / w)), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), m = new THREE.ShaderMaterial({ uniforms: { area: { value: a } }, vertexShader: VERT, fragmentShader: OAK_PICTURE, blending: THREE.NoBlending, depthTest: false, depthWrite: false }); t.texture.wrapS = t.texture.wrapT = THREE.MirroredRepeatWrapping;
    this.blit(m, t); m.dispose(); QUICK.uOak.value = t.texture;
  }
  private get moving() { return LEVELS[this.level].msaa ? this.live : this.edge; }
  private forget() { for (const s of [this.near, this.wide]) s?.t.dispose(); this.near = this.wide = null; }
  /** Zapamiętuje dokładny obraz, żeby można go było przesuwać. */
  private remember(s: number, m: number) {
    const f = this.flat; if (!this.heavy || !f) return; const save = (o: Shot | null): Shot => { const t = o?.t ?? new THREE.WebGLRenderTarget(this.w, this.h, { depthBuffer: false }); this.show(this.acc, s, m, t); return { t, f: { ...f } }; };
    this.near = save(this.near); if (!this.wide || this.wide.f.id !== f.id || f.h >= this.wide.f.h * 0.99) this.wide = save(this.wide);
  }
  /** Przesunięty gotowy obraz zamiast nowej klatki. Zwraca false, gdy nie ma czego użyć. */
  private reuse() {
    const f = this.flat, a = this.near, b = this.wide; if (!this.heavy || !f || !a || !b || a.f.id !== f.id || b.f.id !== f.id) return false;
    const asp = this.w / this.h, set = (v: THREE.Vector4, o: Flat) => { const k = f.h / o.h; v.set(k, k, (f.x - o.x) / (o.h * asp) + (1 - k) / 2, (f.y - o.y) / o.h + (1 - k) / 2); }, u = this.moveM.uniforms;
    set(u.ra.value, a.f); set(u.rb.value, b.f); u.a.value = a.t.texture; u.b.value = b.t.texture; this.blit(this.moveM, null); return this.reused = true;
  }
  private pass(t: THREE.WebGLRenderTarget) { this.gl.setRenderTarget(t); this.gl.setClearColor(0, 0); this.gl.clear(); this.gl.render(this.scene, this.cam); this.keep(); }
  /** Trzyma gotowe shadery. Bez tego każda przebudowa modelu usuwałaby je i kompilowała od nowa, a to widoczne zacięcie. */
  private keep() { const l = this.gl.info.programs; if (l && l.length !== this.held.size) for (const p of l) if (!this.held.has(p)) { this.held.add(p); p.usedTimes++; } }
  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.autoClear = false; this.gl.render(this.qs, this.qc); this.gl.autoClear = true; }
  private put(t: THREE.WebGLRenderTarget, k: number) { this.addM.uniforms.t.value = t.texture; this.addM.uniforms.k.value = k; this.blit(this.addM, this.acc); this.sum += k; }
  /** Pokazuje obraz `t` razy `s`, w razie potrzeby zmieszany z klatką na żywo o wadze `m`. */
  private show(t: THREE.WebGLRenderTarget, s: number, m = 0, to: THREE.WebGLRenderTarget | null = null) { const u = this.outM.uniforms; u.t.value = t.texture; u.l.value = this.moving.texture; u.m.value = m; u.s.value = s; u.e.value = this.exposure * 1.3; this.blit(this.outM, to); }
  private clearAcc() { this.gl.setRenderTarget(this.acc); this.gl.setClearColor(0, 0); this.gl.clear(); this.sum = 0; this.n = 0; this.part = 0; }
  /** Światło i cień próbki numer i. */
  private light(i: number) {
    const a = halton(i + 1, 2), b = halton(i + 1, 3), ax = i % 2 ? this.axis : this.key, t = b * PI * 2, dir = ax.clone(), u = V().crossVectors(ax, Math.abs(ax.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0)).normalize(), v = V().crossVectors(ax, u);
    if (i % 2) { const c = 0.06 + a * 0.94, s = Math.sqrt(1 - c * c); dir.multiplyScalar(c).addScaledVector(u, Math.cos(t) * s).addScaledVector(v, Math.sin(t) * s); this.sun.color.setRGB(0.93, 0.965, 1); this.sun.intensity = PI; }
    else { const s = Math.sqrt(a) * 0.36; dir.addScaledVector(u, Math.cos(t) * s).addScaledVector(v, Math.sin(t) * s); this.sun.color.setRGB(1, 0.965, 0.91); this.sun.intensity = PI * 1.22; }
    this.sky.intensity = 0.42; const c = this.close; this.aim(dir.normalize(), c?.at ?? this.focus, c?.r ?? this.radius); this.gl.shadowMap.needsUpdate = true;
  }
  private jitter(i: number) { this.cam.setViewOffset(this.w, this.h, halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5, this.w, this.h); this.pass(this.one); this.cam.clearViewOffset(); }
  private sample() { const i = this.n++; this.light(i); this.jitter(i); this.put(this.one, 1); }
  /** Ta sama próbka w kawałkach: najpierw cień, potem obraz pasami. Bez karty graficznej cała próbka naraz wstrzymałaby stronę. */
  private slice() {
    const t = this.one, i = this.n, H = this.bands; t.scissorTest = true;
    if (!this.part) { this.lite(true); this.light(i); t.scissor.set(0, 0, 1, 1); }
    else { this.lite(this.mm > 0.45); const y = Math.floor((this.part - 1) * this.h / H); t.scissor.set(0, y, this.w, Math.floor(this.part * this.h / H) - y); }
    this.jitter(i); t.scissorTest = false; if (this.part++ < H) return false; this.part = 0; this.put(t, 1); this.n++; return true;
  }
  private tick = () => {
    this.raf = 0; if (this.need) { if (this.queued) return; this.need = false; this.n = -1; if (this.reuse()) { this.onFrame(); if (!this.busy) this.watch(ms => { this.cost = ms; if (this.need) this.kick(); }); this.settle(); return; }
      this.renderLive(); this.show(this.moving, 1); this.onFrame(); if (!this.busy) this.watch(ms => { this.govern(ms); if (this.need) this.kick(); }); this.settle(); return; }
    const left = 110 - (performance.now() - this.moved); if (left > 0) { this.settle(left); return; } if (this.busy) { this.settle(8); return; }
    const weak = LEVELS[this.level].lite; if (this.n < 0) { this.clearAcc(); if (!weak) this.put(this.live, LIVE); }
    let made = 0, ready = true; if (this.heavy) ready = this.slice(); else { this.lite(false); for (; made < this.batch && this.n < this.total; made++) this.sample(); }
    this.shadow = true;
    // Klatka na żywo o niższej jakości znika z obrazu płynnie, do zera na końcu uśredniania.
    if (ready && !(this.reused && this.n < 8)) { const m = weak && !this.reused ? LIVE * Math.max(0, 1 - this.n / Math.min(this.total, 24)) : 0, all = this.sum + m; this.show(this.acc, 1 / all, m / all); if (this.n >= this.total || this.n % 8 === 0) this.remember(1 / all, m / all); }
    this.watch(ms => { this.cost = ms; if (made) { const one = Math.max(0.2, ms / made); this.batch = Math.max(1, Math.min(8, Math.round(9 / one))); if (one > 16 && this.n > 2 && !this.late) { this.heavy = true; this.total = Math.min(this.total, 48); this.part = 0; } } else if (!this.part) this.bands = ms > 28 ? Math.min(8, this.bands + 1) : ms < 12 ? Math.max(2, this.bands - 1) : this.bands; if (this.need || this.n < this.total) this.kick(); });
  };
  /** Gdy obraz się zatrzyma, zaczyna się liczenie dokładnego. */
  private settle(ms = 110) { clearTimeout(this.rest); this.rest = window.setTimeout(() => this.kick(), ms); }
  /** Gotowe zdjęcie jako adres obrazka (miniatury i wydruk). Oddaje sterowanie co kilka próbek, żeby strona nie zamarła. */
  async photo(w: number, h: number, n: number, type = 'image/png'): Promise<string> {
    this.size(w, h); this.shadow = true; this.lite(false); this.clearAcc(); const t0 = performance.now();
    while (this.n < n && !(this.n >= 8 && performance.now() - t0 > 4000)) { for (let k = 0; k < (this.software ? 1 : 8) && this.n < n; k++) this.sample(); await new Promise<number>(r => this.watch(r)); }
    this.show(this.acc, 1 / this.sum); let c = this.gl.domElement;
    // JPEG nie ma przezroczystości, więc dostaje białe tło kartki.
    if (type === 'image/jpeg') { const p = document.createElement('canvas'); p.width = this.w; p.height = this.h; const x = p.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, p.width, p.height); x.drawImage(c, 0, 0); c = p; }
    return new Promise(r => c.toBlob(b => r(b ? URL.createObjectURL(b) : ''), type, 0.9));
  }
  dispose() { this.dead = true; this.stop(); this.forget(); this.wood?.dispose(); for (const t of [this.live, this.one, this.acc, this.edge]) t.dispose(); this.edgeM.dispose(); this.moveM.dispose(); this.sun.shadow.dispose(); this.addM.dispose(); this.outM.dispose(); this.quad.geometry.dispose(); this.gl.dispose(); }
}
