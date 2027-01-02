/* Live 3D scenes. One renderer draws every scene and hands the picture to the canvas in the page.
   The look follows the game: two-tone light, ink outlines, evening sky, walls made of pieces. */
window.World = (() => {
  const T = window.THREE, html = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(max-width: 860px)').matches;
  let gl;
  try { if (T) gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch {}
  if (!gl) { html.classList.add('no3d'); return null; }
  gl.outputEncoding = T.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.setPixelRatio(1);

  const col = h => new T.Color(h).convertSRGBToLinear(), V = (x, y, z) => new T.Vector3(x, y, z);
  let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
  const mix = (a, b, t) => a + (b - a) * t, ease = t => 1 - (1 - t) ** 3, sat = t => Math.max(0, Math.min(1, t));

  const tones = new T.DataTexture(new Uint8Array([96, 96, 255, 255]), 4, 1, T.LuminanceFormat); tones.magFilter = tones.minFilter = T.NearestFilter; tones.needsUpdate = true;
  const mats = {}, toon = h => mats[h] ||= new T.MeshToonMaterial({ color: col(h), gradientMap: tones });
  const ink = new T.MeshBasicMaterial({ color: col('#0d0f22'), side: T.BackSide });
  const glowPic = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.25, '#fff8dcd0'); r.addColorStop(1, '#ffe9a800'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
  const glow = () => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowPic, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.visible = false; return s; };

  const box = (x, y, z) => new T.BoxGeometry(x, y, z);
  const flat = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
  const tube = (a, b, h, n = 6) => flat(new T.CylinderGeometry(a, b, h, n));
  /** A mesh with the game's ink line around it. */
  function part(par, geo, color, x = 0, y = 0, z = 0, line = .025) {
    const m = new T.Mesh(geo, toon(color)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m);
    if (line) { geo.computeBoundingBox(); const s = geo.boundingBox.getSize(V(0, 0, 0)), o = new T.Mesh(geo, ink); o.scale.set(1 + 2 * line / s.x, 1 + 2 * line / s.y, 1 + 2 * line / s.z); m.add(o); }
    return m;
  }

  // The sky of the game (Battle/Sky), with its colours.
  function sky(scene) {
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: col('#1a3885') }, b: { value: col('#6b99db') }, c: { value: col('#ffb885') }, g: { value: col('#8f86bb') }, k: { value: col('#ffdbc7') } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 a,b,c,g,k;
        float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}
        float C(vec2 p){float s=0.,q=.5;for(int i=0;i<4;i++){s+=N(p)*q;p=p*2.1+3.7;q*=.5;}return s;}
        void main(){vec3 n=normalize(d);float h=n.y;vec3 o=mix(c,b,smoothstep(0.,.25,h));o=mix(o,a,smoothstep(.18,.75,h));o=mix(o,g,smoothstep(0.,-.08,h));
        if(h>.01){vec2 p=n.xz/(h+.14)*1.1;float q=C(p*vec2(1.,1.7));o=mix(o,k,smoothstep(.5,.56,q)*smoothstep(.01,.16,h)*.8);}
        gl_FragColor=vec4(o,1.);
        #include <encodings_fragment>
        }` });
    const s = new T.Mesh(new T.SphereGeometry(400, 24, 16), m); scene.add(s); return s;
  }
  function light(scene, from, size, at = V(0, 0, 0)) {
    const s = new T.DirectionalLight(col('#fff0d6'), 1.0); s.position.copy(at).add(from); s.target.position.copy(at); s.castShadow = true;
    s.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); const c = s.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 140; s.shadow.bias = -.0015; s.shadow.normalBias = .05;
    scene.add(s, s.target, new T.HemisphereLight(col('#a9b6ff'), col('#8a6a9a'), .62));
  }

  /** Every wall piece of a scene in one draw call. Pieces can fly off, land, and come back. */
  class Blocks {
    constructor(scene, max, material) {
      this.mesh = new T.InstancedMesh(box(1, 1, 1), material || new T.MeshToonMaterial({ color: 0xffffff, gradientMap: tones }), max);
      this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      this.mesh.count = 0; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
      this.all = []; this.live = new Set(); this.o = new T.Object3D();
    }
    add(p, s, color, info = {}) {
      const i = this.mesh.count++, b = { i, p, s, state: 0, r: null, ...info }; this.all.push(b);
      this.put(i, p, s, 0, 0, 0); this.mesh.setColorAt(i, col(color)); return b;
    }
    put(i, p, s, a, b, c) { const o = this.o; o.position.copy(p); o.scale.copy(s); o.rotation.set(a, b, c); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); }
    fly(b, v, wait = 0, life = 2.4, heal = 7) {
      if (b.state || b.fixed) return;
      b.state = 1; b.q = b.p.clone(); b.v = v; b.t = -wait; b.life = life + Math.random() * .8; b.heal = heal + Math.random() * 1.2; b.r = V(0, 0, 0); b.w = V(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4); this.live.add(b);
    }
    blast(at, size, power, wait = 0, heal = 7) {
      let n = 0;
      for (const b of this.all) { if (b.state || b.fixed) continue; const d = b.p.distanceTo(at); if (d > size * (.82 + Math.random() * .3)) continue; const v = b.p.clone().sub(at).normalize().multiplyScalar(power * (.35 + Math.random() * .7)); if (b.n) v.addScaledVector(b.n, power * (.5 + Math.random() * .6)); v.y += power * .35; this.fly(b, v, wait + d * .02, 2.4, heal); n++; }
      return n;
    }
    step(dt) {
      if (!this.live.size) return false;
      for (const b of this.live) {
        b.t += dt; if (b.t < 0) continue;
        if (b.t < b.life) {
          b.v.y -= 15 * dt; b.q.addScaledVector(b.v, dt); const low = Math.min(b.s.x, b.s.y, b.s.z) / 2 + .02;
          if (b.q.y < low) { b.q.y = low; b.v.y = Math.abs(b.v.y) > 1.5 ? -b.v.y * .32 : 0; b.v.x *= .6; b.v.z *= .6; b.w.multiplyScalar(.45); }
          b.r.addScaledVector(b.w, dt); const k = sat((b.life - b.t) / .35);
          this.put(b.i, b.q, b.s.clone().multiplyScalar(Math.max(k, .0001)), b.r.x, b.r.y, b.r.z);
        } else if (b.t < b.heal) { if (b.state !== 2) { b.state = 2; this.put(b.i, b.p, V(.0001, .0001, .0001), 0, 0, 0); } }
        else { const k = ease(sat((b.t - b.heal) / .5)); this.put(b.i, b.p, b.s.clone().multiplyScalar(Math.max(.0001, k)), 0, (1 - k) * 1.5, 0); if (k >= 1) { b.state = 0; this.live.delete(b); } }
      }
      this.mesh.instanceMatrix.needsUpdate = true; return true;
    }
  }
  /** Small light cubes: what a hit, a burst and a bail out leave behind. */
  class Bits {
    constructor(scene, max, mat) { this.b = new Blocks(scene, max, mat || new T.MeshBasicMaterial({ color: 0xffffff, fog: false })); this.b.mesh.castShadow = false; this.free = 0; this.max = max; for (let i = 0; i < max; i++) this.b.add(V(0, -50, 0), V(.0001, .0001, .0001), pick(['#ffffff', '#fff4dc', '#ffe9b0', '#dfeaff'])); }
    burst(at, n, power, size, up = 1) { for (let k = 0; k < n; k++) { const b = this.b.all[this.free++ % this.max]; this.b.live.delete(b); b.state = 0; b.p = at.clone().add(V((Math.random() - .5) * .6, (Math.random() - .5) * 1.4 * up, (Math.random() - .5) * .6)); const s = size * (.35 + Math.random()); b.s = V(s, s, s); this.b.fly(b, V((Math.random() - .5) * power, Math.random() * power * up, (Math.random() - .5) * power), 0, .7 + Math.random(), 1e9); b.once = true; } }
    step(dt) { const r = this.b.step(dt); for (const b of this.b.live) if (b.state === 2) { b.state = 0; this.b.live.delete(b); } return r; }
  }

  const LIT = ['#ffd9a3', '#ffd9a3', '#ffe4ba', '#ffcd8c', '#ffd9a3', '#35468f', '#2b3878'];
  /** A building: a dark core, floors, and a skin of pieces on the sides that are seen. sides: z (front), x (right), -x (left). */
  function building(scene, B, { x, z, w, d, h, kind = 'tower', color = '#b4452f', sides = ['z'] }) {
    const cell = kind === 'tower' ? 1.75 : 1.35, gap = kind === 'tower' ? .16 : .035, inset = .75;
    const core = new T.Mesh(box(w - inset * 2, h - .1, d - inset * 2), toon('#232757')); core.position.set(x, h / 2, z); core.castShadow = core.receiveShadow = true; scene.add(core);
    for (let y = 0; y <= h; y += cell * 2) B.add(V(x, Math.max(.06, y - .06), z), V(w - .34, .13, d - .34), '#6a66a0', { fixed: true });
    part(scene, box(w + .5, .45, d + .5), kind === 'tower' ? '#1c2150' : '#f2e6e0', x, h + .2, z, .05);
    for (const s of sides) {
      const along = s === 'z' ? w : d, n = Math.max(1, Math.round(along / cell)), cw = along / n, rows = Math.max(1, Math.round(h / cell)), ch = h / rows, dir = s === 'x' ? 1 : -1;
      for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
        const u = -along / 2 + (c + .5) * cw, y = (r + .5) * ch, win = kind !== 'tower' && r % 2 === 1 && c % 2 === 1 && c < n - 1;
        const p = s === 'z' ? V(x + u, y, z + d / 2 - .12) : V(x + dir * (w / 2 - .12), y, z + u), thick = win ? .1 : .26;
        const size = s === 'z' ? V(cw - gap, ch - gap, thick) : V(thick, ch - gap, cw - gap);
        const base = new T.Color(color), shade = .9 + R() * .2;
        const tint = kind === 'tower' ? pick(LIT) : win ? pick(['#9cc4f6', '#9cc4f6', '#ffe0ad']) : '#' + base.multiplyScalar(shade).getHexString();
        B.add(p, size, tint, { n: s === 'z' ? V(0, 0, 1) : V(dir, 0, 0), b: x + z * 1000, row: r });
      }
    }
  }
  function tree(scene, x, z, s = 1) {
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = R() * 6; scene.add(g);
    part(g, tube(.1, .16, 1.9, 5), '#6a4038', 0, .95, 0);
    for (const [a, b, c, r] of [[0, 2.5, 0, 1.05], [.75, 2.15, .3, .75], [-.65, 2.2, -.35, .8]]) { const m = part(g, new T.IcosahedronGeometry(r, 0), '#5f9a34', a, b, c, .04); m.scale.y = .72; m.rotation.y = R() * 3; }
  }
  function lamp(scene, x, z, dir = 1) { const g = new T.Group(); g.position.set(x, 0, z); scene.add(g); part(g, tube(.06, .1, 5, 6), '#2a2e5c', 0, 2.5, 0); part(g, box(1.4, .1, .14), '#2a2e5c', dir * .65, 5, 0); part(g, box(.5, .12, .26), '#fff0c4', dir * 1.2, 4.92, 0); }
  function car(scene, x, z, turn, color) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turn; scene.add(g);
    part(g, box(4.1, .62, 1.75), color, 0, .68, 0, .035); const top = part(g, flat(new T.CylinderGeometry(1.12, 1.6, .66, 4, 1)).rotateY(Math.PI / 4), color, -.2, 1.3, 0, .035); top.scale.z = .68;
    part(g, box(1.72, .4, 1.5), '#8fc0f4', -.2, 1.26, 0, 0); part(g, box(.06, .2, 1.4), '#fff3cf', 2.06, .74, 0, 0);
    for (const [a, b] of [[1.25, .8], [1.25, -.8], [-1.25, .8], [-1.25, -.8]]) part(g, tube(.38, .38, .28, 10).rotateX(Math.PI / 2), '#15172e', a, .38, b, 0);
  }
  const plane = (scene, w, d, color, x, y, z) => { const m = new T.Mesh(box(w, .1, d), toon(color)); m.position.set(x, y - .05, z); m.receiveShadow = true; scene.add(m); return m; };

  /* ---------- Views ---------- */
  const views = []; let clock = 0, loop = 0, RW = 1, RH = 1;
  const where = new IntersectionObserver(es => { for (const e of es) { const v = views.find(v => v.canvas === e.target); v.seen = e.isIntersecting; if (v.seen) { v.dirty = v.shade = true; wake(); } } }, { rootMargin: '60px' });
  function view(id, make) {
    const canvas = document.getElementById(id); if (!canvas) return null;
    const v = { canvas, ctx: canvas.getContext('2d'), scene: new T.Scene(), cam: new T.PerspectiveCamera(42, 1, .1, 900), seen: false, dirty: true, shade: true, mx: 0, my: 0, ex: 0, ey: 0, shake: 0, t: 0 };
    v.make = () => { Object.assign(v, make(v)); v.make = null; v.size(); };
    v.size = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      const k = Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.75, Math.sqrt(2.6e6 / (w * h))); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      v.cam.aspect = w / h; v.fit?.(w / h); v.cam.updateProjectionMatrix(); v.dirty = true; wake();
    };
    new ResizeObserver(() => v.make || v.size()).observe(canvas);
    if (matchMedia('(hover: hover)').matches && !still) (canvas.closest('section, header') || canvas).addEventListener('pointermove', e => { const b = canvas.getBoundingClientRect(); v.mx = (e.clientX - b.left) / b.width * 2 - 1; v.my = (e.clientY - b.top) / b.height * 2 - 1; wake(); });
    views.push(v); where.observe(canvas); return v;
  }
  function tick(now) {
    const dt = Math.max(0, Math.min(.05, (now - clock) / 1000)); clock = now; let again = false;
    for (const v of views) {
      if (!v.seen) continue;
      if (v.make) v.make();
      v.t += dt; v.ex += (v.mx - v.ex) * Math.min(1, dt * 4); v.ey += (v.my - v.ey) * Math.min(1, dt * 4); v.shake = Math.max(0, v.shake - dt * 1.8);
      const moving = v.frame(dt, v.t) || Math.abs(v.mx - v.ex) + Math.abs(v.my - v.ey) > .002 || v.shake > 0;
      if (!moving && !v.dirty) continue;
      v.dirty = false; again ||= moving;
      const w = v.canvas.width, h = v.canvas.height;
      if (w > RW || h > RH) { RW = Math.max(w, RW); RH = Math.max(h, RH); gl.setSize(RW, RH, false); }
      if (v.shade) { gl.shadowMap.needsUpdate = true; v.shade = false; }
      if (v.shake && !still) { v.cam.position.x += (Math.random() - .5) * v.shake * .25; v.cam.position.y += (Math.random() - .5) * v.shake * .25; }
      gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true); gl.render(v.scene, v.cam);
      v.ctx.drawImage(gl.domElement, 0, RH - h, w, h, 0, 0, w, h);
    }
    loop = again ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!loop) { clock = performance.now(); loop = requestAnimationFrame(tick); } };
  const ray = new T.Raycaster();
  /** Where a click meets a wall piece. */
  const aim = (v, B, e) => { const b = v.canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, v.cam); B.mesh.updateMatrixWorld(); return ray.intersectObject(B.mesh)[0]; };
  function boom(v, at, size) { v.flash.position.copy(at); v.flash.visible = true; v.flash.userData = { t: 0, size }; v.shake = .7; }
  const glowStep = (s, dt) => { if (!s.visible) return false; const u = s.userData; u.t += dt; const k = u.t / .32; s.scale.setScalar(u.size * (.5 + ease(sat(k)))); s.material.opacity = 1 - k; if (k >= 1) s.visible = false; return true; };

  /* ---------- 1. The street at the top of the page ---------- */
  const hero = view('street', v => {
    const S = v.scene, B = new Blocks(S, 5200), bits = new Bits(S, 220); S.fog = new T.Fog(col('#e3b3b4'), 34, 190); sky(S); light(S, V(-20, 30, 24), 34, V(4, 0, -12));
    plane(S, 15, 260, '#4b4778', 0, 0, -90); for (const s of [-1, 1]) { plane(S, 5, 260, '#bcb6e2', s * 10, .16, -90); plane(S, .3, 260, '#8d86bd', s * 7.6, .17, -90); }
    for (let z = 8; z > -150; z -= 6) plane(S, .22, 2.8, '#f4e7dc', 0, .012, z);
    for (let x = -6.4; x < 7; x += 1.6) plane(S, .85, 4, '#f4e7dc', x, .014, -14);
    const L = { sides: ['x', 'z'] }, Q = { sides: ['-x', 'z'] };
    for (const b of [
      { x: 18, z: -6, w: 11, d: 13, h: 9.5, kind: 'brick', color: '#b9492f', ...Q }, { x: 19, z: -23, w: 13, d: 14, h: 30, ...Q }, { x: 18.5, z: -40, w: 12, d: 14, h: 13, kind: 'brick', color: '#4f74c9', ...Q }, { x: 20, z: -60, w: 15, d: 17, h: 39, ...Q }, { x: 19, z: -82, w: 13, d: 15, h: 17, kind: 'brick', color: '#c9793d', ...Q },
      { x: -18, z: -4, w: 11, d: 12, h: 21, ...L }, { x: -18.5, z: -21, w: 12, d: 14, h: 11, kind: 'brick', color: '#c9793d', ...L }, { x: -20, z: -40, w: 15, d: 16, h: 34, ...L }, { x: -19, z: -61, w: 13, d: 15, h: 14, kind: 'brick', color: '#b9492f', ...L }, { x: -20, z: -84, w: 15, d: 15, h: 27, ...L }]) building(S, B, b);
    for (let i = 0; i < 30; i++) { const x = (i % 2 ? 1 : -1) * (i < 8 ? R() * 14 : 16 + R() * 100), h = 14 + R() * 46; const m = new T.Mesh(box(9 + R() * 12, h, 10), toon(pick(['#6f78bd', '#8b87c4', '#5a67ae']))); m.position.set(x, h / 2, -118 - R() * 55); S.add(m); }
    for (const [x, z, s] of [[9.6, 1, 1.25], [10, -14.5, 1.1], [-9.8, -13, 1.2], [9.8, -32, 1.3], [-9.8, -31, 1.2], [9.8, -50, 1.3], [-9.8, -52, 1.3]]) tree(S, x, z, s);
    for (const [x, z, d] of [[8.1, -7, -1], [-8.1, -7, 1], [8.1, -27, -1], [-8.1, -27, 1], [8.1, -47, -1], [-8.1, -47, 1]]) lamp(S, x, z, d);
    car(S, 5.4, -19, Math.PI / 2, '#e9503a'); car(S, -5.3, -9, -Math.PI / 2, '#3fb0d8'); car(S, -5.4, -28, -Math.PI / 2, '#f2c33c'); car(S, 3, -36, Math.PI / 2, '#efe9ff');
    // Cubes that hang in the air around the fighter.
    const drift = new Blocks(S, 90), air = [];
    for (let i = 0; i < 90; i++) { const a = R() * 6.28, r = 1.6 + R() * R() * 9, s = .07 + R() * R() * .42; air.push({ b: drift.add(V(4.4 + Math.cos(a) * r, 3.4 + Math.sin(a) * r * .62, 3 + (R() - .6) * 9), V(s, s * (.6 + R() * .7), s), pick(['#fff3df', '#ffffff', '#f6e6d2', '#c95a3c', '#ffd58c'])), a, k: .2 + R() * .6 }); }
    drift.mesh.castShadow = false;
    v.flash = glow(); S.add(v.flash);
    const pic = new T.Texture(), img = new Image(); img.onload = () => { pic.image = img; pic.encoding = T.sRGBEncoding; pic.needsUpdate = true; v.dirty = true; wake(); }; img.src = window.CUT?.jonah || '';
    const man = new T.Mesh(new T.PlaneGeometry(5.9 * 554 / 742, 5.9), new T.MeshBasicMaterial({ map: pic, transparent: true, alphaTest: .05, fog: false })); S.add(man);
    const blob = new T.Mesh(new T.CircleGeometry(1.5, 24), new T.MeshBasicMaterial({ color: col('#1b1a44'), transparent: true, opacity: .5, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.scale.y = .42; S.add(blob);
    let mx = 4.5, back = 14, high = 2.5, aimY = 4.1, first = !still;
    const hit = (at, size) => { B.blast(at, size, 8.5); bits.burst(at, 34, 11, .2); boom(v, at, 7); v.shade = true; };
    (v.canvas.closest('header') || v.canvas).addEventListener('click', e => { if (e.target.closest('a, button, p, h1')) return; const h = aim(v, B, e); if (h) { first = false; hit(h.point, 3.1); wake(); } });
    return {
      fit(a) { v.cam.fov = a < 1 ? 52 : 42; mx = a < 1 ? .5 : mix(2.4, 5, sat((a - 1) / 1.2)); back = a < 1 ? 13.5 : 14; },
      frame(dt, t) {
        if (first && t > 1.1) { first = false; hit(V(12.6, 6.6, -18.5), 4.2); }
        const go = B.step(dt); if (go) v.shade = true; bits.step(dt); glowStep(v.flash, dt);
        const s = still ? 0 : sat(scrollY / innerHeight), f = still ? 0 : Math.sin(t * .9) * .1;
        man.position.set(mx, 3.35 + f, 4.2); man.rotation.z = f * .12; blob.position.set(mx - .6, .04, 4); blob.material.opacity = .5 - f;
        for (const o of air) { const q = still ? 0 : t * o.k; drift.put(o.b.i, V(o.b.p.x - 4.4 + mx + Math.sin(q + o.a) * .25, o.b.p.y + Math.cos(q * .8 + o.a) * .3, o.b.p.z), o.b.s, q + o.a, q * .7, o.a); } drift.mesh.instanceMatrix.needsUpdate = true;
        v.cam.position.set(v.ex * 1.5, high - v.ey * .5 + s * 5, back - s * 5); v.cam.lookAt(v.ex * .4, aimY + s * 1.2, -18);
        return !still || go;
      }
    };
  });

  /* ---------- 2. The Horizon cut ---------- */
  const joint = (par, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); par.add(g); return g; };
  /** A low-poly fighter that faces +x. Its angles are set by pose(). */
  function person({ top, legs, hair, skin = '#c98a64', pad = '#1d2250', trim = '#7fd2ff', arm }) {
    const g = new T.Group(), hip = joint(g, 0, .92, 0), body = joint(hip, 0, .05, 0), limbs = { hip, body };
    part(hip, box(.3, .2, .42), legs, 0, -.02, 0); part(hip, box(.33, .09, .46), '#15183a', 0, .08, 0, .012);
    part(body, tube(.3, .2, .58, 7), top, 0, .33, 0).scale.z = 1.18; part(body, tube(.09, .1, .14), skin, 0, .67, 0, 0);
    const head = joint(body, .03, .85, 0); part(head, flat(new T.IcosahedronGeometry(.19, 1)), skin, 0, 0, 0).scale.y = 1.16; part(head, flat(new T.IcosahedronGeometry(.215, 1)), hair, -.045, .07, 0).scale.y = .95;
    for (const [n, z] of [['R', .3], ['L', -.3]]) {
      const a = limbs['a' + n] = joint(body, 0, .56, z * 1.12); part(a, box(.27, .24, .2), pad, 0, .0, z * .12); part(a, box(.29, .05, .22), trim, 0, -.13, z * .12, 0); part(a, tube(.085, .07, .34), top, 0, -.18, 0);
      const f = limbs['f' + n] = joint(a, 0, -.34, 0); part(f, tube(.075, .06, .3), '#171a38', 0, -.14, 0); part(f, box(.12, .13, .11), '#171a38', 0, -.33, 0);
      const l = limbs['l' + n] = joint(hip, 0, -.06, z * .42); part(l, tube(.125, .095, .44), legs, 0, -.2, 0); const k = limbs['k' + n] = joint(l, 0, -.42, 0); part(k, tube(.095, .075, .4), legs, 0, -.18, 0); part(k, tube(.1, .085, .2), '#15172e', 0, -.32, 0); part(k, box(.32, .12, .15), '#15172e', .07, -.4, 0);
    }
    const hand = limbs.hand = joint(limbs.fR, 0, -.34, 0);
    if (arm === 'gun') { part(hand, box(.1, .95, .13), '#e6ecff', 0, .3, 0); part(hand, box(.12, .3, .1), '#2a2e5c', -.1, .05, 0); }
    else {
      part(hand, tube(.03, .03, .3), '#171a38', 0, -.02, 0, .012); part(hand, box(.06, .05, .24), '#dfe6ff', 0, .14, 0, .012);
      const s = new T.Shape(); s.moveTo(-.035, 0); s.quadraticCurveTo(-.02, .75, .1, 1.45); s.quadraticCurveTo(.09, .7, .05, 0); const b = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false }), new T.MeshBasicMaterial({ color: col('#fff6df'), fog: false })); b.position.set(0, .15, -.01); hand.add(b); limbs.blade = b;
    }
    limbs.g = g; return limbs;
  }
  const POSES = { //  hip, lean, legs (front thigh, knee, back thigh, knee), sword arm, free arm, world angle of the weapon
    stand: [.9, -.1, .34, -.3, -.3, -.2, -.15, .45, .45, .9, 2.25], draw: [.8, .14, .72, -.85, -.6, -.25, 2.25, 1.0, 1.0, .7, 1.15], cut: [.7, -.5, 1.05, -1.0, -.95, -.05, 1.75, .1, -.7, .3, -1.5], gun: [.9, -.04, .25, -.25, -.28, -.12, 1.25, .15, 1.1, .5, -1.55]
  };
  function pose(f, p) { f.hip.position.y = p[0]; f.body.rotation.z = p[1]; f.lR.rotation.z = p[2]; f.kR.rotation.z = p[3]; f.lL.rotation.z = p[4]; f.kL.rotation.z = p[5]; f.aR.rotation.z = p[6]; f.fR.rotation.z = p[7]; f.aL.rotation.z = p[8]; f.fL.rotation.z = p[9]; f.hand.rotation.z = p[10] - p[1] - p[6] - p[7]; }

  let cut = null;
  const cutView = view('stage', v => {
    const S = v.scene, B = new Blocks(S, 2600), bits = new Bits(S, 420); S.fog = new T.Fog(col('#e3b3b4'), 30, 150); sky(S); light(S, V(-14, 26, 20), 36, V(18, 0, 0));
    plane(S, 200, 9, '#4b4778', 50, 0, .6); plane(S, 200, 4.4, '#bcb6e2', 50, .16, -6.1); plane(S, 200, .3, '#8d86bd', 50, .17, -3.8); plane(S, 200, 9, '#bcb6e2', 50, .16, 9.6);
    let at = -18; for (const [w, h, kind, color] of [[11, 17, 'tower'], [12, 8, 'brick', '#b9492f'], [13, 23, 'tower'], [11, 9.5, 'brick', '#4f74c9'], [12, 15, 'tower'], [12, 8, 'brick', '#c9793d'], [13, 26, 'tower']]) { building(S, B, { x: at + w / 2, z: -13, w, d: 9, h, kind, color, sides: ['z', '-x'] }); at += w + .8; }
    building(S, B, { x: 72, z: 0, w: 10, d: 17, h: 19, sides: ['-x'] });
    for (let i = 0; i < 16; i++) { const h = 20 + R() * 30, m = new T.Mesh(box(12, h, 12), toon(pick(['#6f78bd', '#8b87c4']))); m.position.set(20 + R() * 110, h / 2, -50 - R() * 40); S.add(m); }
    for (const x of [-5, 10, 21, 37, 48]) tree(S, x, -6.3, 1.05); for (const x of [3, 17, 31]) lamp(S, x, -4.5, 1); car(S, 29, -2.6, 0, '#3fb0d8'); car(S, 12.5, -2.7, Math.PI, '#f2c33c');
    for (const m of [10, 20, 30, 40]) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '700 104px Oswald, Impact, sans-serif'; g.textAlign = 'center'; g.fillText(m + ' m', 128, 104); const q = new T.Mesh(new T.PlaneGeometry(3.6, 1.8), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true })); q.rotation.x = -Math.PI / 2; q.position.set(m + .2, .03, 3.3); S.add(q); plane(S, .16, 7.6, '#f4e7dc', m, .015, .4); }
    const me = person({ top: '#f0b51f', legs: '#a98a62', hair: '#17131f', skin: '#7a4a35' }); S.add(me.g); pose(me, POSES.stand);
    const foes = [[6, '#e8324a', '#3a2036', 'gun', -.5], [15, '#2f8dff', '#27356a', 'blade', .5], [24, '#e8324a', '#3a2036', 'blade', -.4], [33, '#9a5cff', '#302a5c', 'gun', .4], [40, '#2f8dff', '#27356a', 'gun', -.3]].map(([m, top, legs, arm, z], i) => { const f = person({ top, legs, arm, hair: pick(['#e9e4ff', '#5a2a22', '#241b30', '#d8a24a']), trim: '#fff' }); f.g.position.set(m, 0, z); f.g.rotation.y = Math.PI; S.add(f.g); pose(f, POSES[arm === 'gun' ? 'gun' : 'stand']); const beam = new T.Mesh(new T.CylinderGeometry(.34, .34, 60, 8, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, fog: false, blending: T.AdditiveBlending })); beam.position.set(m, 30, z); beam.visible = false; S.add(beam); return { m, f, beam, gone: -1, arm }; });
    // The reach, painted on the road.
    const mark = new T.Mesh(box(1, .03, .2), new T.MeshBasicMaterial({ color: col('#52d6ff'), fog: false })); S.add(mark); const end = new T.Mesh(box(.3, .035, 3), mark.material); S.add(end);
    const wave = new T.Group(); wave.position.set(.5, 1.3, 0); wave.rotation.x = .22; wave.visible = false; S.add(wave);
    const shp = k => { const s = new T.Shape(); s.moveTo(0, -1); s.bezierCurveTo(.55, -.95, .95, -.4, 1, 0); s.bezierCurveTo(.95, .4, .55, .95, 0, 1); s.bezierCurveTo(k * .8, .7, k, .3, k, 0); s.bezierCurveTo(k, -.3, k * .8, -.7, 0, -1); return new T.ShapeGeometry(s, 14); };
    const arcs = [[.35, '#ffe27a', .5, 1.06], [.6, '#fff2b8', .85, 1], [.86, '#ffffff', 1, .97]].map(([k, c, o, s], i) => { const m = new T.Mesh(shp(k), new T.MeshBasicMaterial({ color: col(c), transparent: true, opacity: o, side: T.DoubleSide, depthWrite: false, fog: false, blending: i < 2 ? T.AdditiveBlending : T.NormalBlending })); m.rotation.x = -Math.PI / 2; m.position.y = i * .02; m.scale.set(s, s, 1); m.userData.o = o; wave.add(m); return m; });
    const star = glow(); S.add(star); v.flash = glow(); S.add(v.flash);
    let held = 0, hold = false, shot = null, now = POSES.stand.slice(), far = 42, near = false;
    const tip = V(0, 0, 0);
    cut = {
      press() { hold = true; held = 0; shot = null; v.shade = true; wave.visible = false; for (const e of foes) { e.gone = -1; e.f.g.visible = true; e.beam.visible = false; } wake(); },
      cancel() { hold = false; v.shade = true; wake(); },
      release(m, hit) { hold = false; shot = { t: 0, m: m || 2.4, hit, x: 0, real: m > 0 }; wake(); },
      reach(n) { far = n; v.dirty = true; wake(); }
    };
    return {
      fit(a) { near = a < 1.7; v.cam.fov = near ? 50 : 38; },
      frame(dt, t) {
        const want = hold ? POSES.draw : shot && shot.t < .55 ? POSES.cut : POSES.stand, k = Math.min(1, dt * (shot && shot.t < .2 ? 34 : hold ? 13 : 8));
        let busy = hold || !!shot; for (let i = 0; i < now.length; i++) { const d = want[i] - now[i]; if (Math.abs(d) > .004) busy = true; now[i] += d * k; } pose(me, now);
        if (hold) held += dt;
        const ready = hold ? held < .57 ? (held / .62) ** 2 * .55 : held <= .69 ? 1 : .22 : 0;
        star.visible = ready > .02; if (star.visible) { me.blade.updateWorldMatrix(true, false); tip.set(.06, .8, 0).applyMatrix4(me.blade.matrixWorld); star.position.copy(tip); star.scale.setScalar(ready === 1 ? 3.1 : 1.9 * ready + .3); star.material.opacity = ready === 1 ? 1 : .8; }
        if (shot) {
          shot.t += dt; const e = ease(sat(shot.t / .16)), x = shot.m * e, fade = 1 - sat((shot.t - .2) / .4), wide = shot.real ? 1.6 + shot.m * .07 : 1.1;
          wave.visible = fade > 0; wave.scale.set(Math.max(.1, x - .5), 1, wide); for (const a of arcs) a.material.opacity = a.userData.o * fade;
          if (shot.real && x > shot.x + .8) { for (const b of B.all) if (!b.fixed && !b.state && b.n && b.n.z === 1 && b.p.x > shot.x && b.p.x <= x && b.p.y > .8 && b.p.y < 3.4) B.fly(b, V(2 + Math.random() * 5, 1 + Math.random() * 4, 2 + Math.random() * 5), Math.random() * .08, 1.6, 4.5); shot.x = x; if (v.shake < .5) v.shake = .5; }
          for (const i of shot.hit) { const o = foes[i]; if (o.gone < 0 && shot.t > .06 && x >= o.m - .2) { o.gone = 0; o.f.g.visible = false; bits.burst(V(o.m, 1, o.f.g.position.z), 46, 6.5, .17, 1.2); o.beam.visible = true; } }
          if (shot.t > 2.4) { for (const o of foes) { o.gone = -1; o.f.g.visible = true; } shot = null; }
        }
        for (const o of foes) if (o.gone >= 0) { o.gone += dt; const f = 1 - o.gone / .5; o.beam.material.opacity = Math.max(0, f); o.beam.scale.set(.3 + f, 1, .3 + f); if (f <= 0) o.beam.visible = false; }
        mark.scale.x = far - .8; mark.position.set(.8 + (far - .8) / 2, .03, 1.9); end.position.set(far, .03, 1.9);
        const go = B.step(dt), b2 = bits.step(dt); busy ||= go || b2; if (busy) v.shade = true;
        const pull = hold && !still ? Math.min(held, .7) : 0, dx = v.ex * .8;
        if (near) { v.cam.position.set(-4.4 + pull * .3 + dx, 2.7, 5.6); v.cam.lookAt(8.5, 1.5, -1.8); } else { v.cam.position.set(-5 + pull * .5 + dx, 3.1 - v.ey * .4, 7.4); v.cam.lookAt(9.2, 1.15, -1.6); }
        return busy;
      }
    };
  });

  /* ---------- 3. A building to take down ---------- */
  const wall = view('wall', v => {
    const S = v.scene, B = new Blocks(S, 1500), bits = new Bits(S, 200); S.fog = new T.Fog(col('#e3b3b4'), 40, 170); sky(S); light(S, V(-13, 20, 22), 20, V(0, 2, 0));
    plane(S, 160, 26, '#4b4778', 0, 0, 15); plane(S, 160, 5, '#bcb6e2', 0, .16, 3.5); plane(S, 160, 40, '#a59ed0', 0, .1, -18);
    for (let i = 0; i < 22; i++) { const h = 12 + R() * 34, m = new T.Mesh(box(9 + R() * 6, h, 10), toon(pick(['#6f78bd', '#8b87c4', '#5a67ae']))); m.position.set((i - 11) * 9, h / 2, -42 - R() * 30); S.add(m); }
    const W = 16, F = 3, C = 1, rows = 9, cols = 16, brick = ['#b9492f', '#c2512f', '#ab4229', '#bd4c34'];
    const add = (x, y, z, a, b, c, color, o) => B.add(V(x, y, z), V(a, b, c), color, { row: Math.floor(y / C), ...o });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = -W / 2 + c + .5, y = r + .5, f = r % F, win = f === 1 && c % 4 !== 0 && c % 4 !== 3, door = r < 2 && (c === 7 || c === 8), line = f === 2 && r !== 8;
      add(x, y, 0, .97, .97, win ? .1 : .5, door ? '#27356a' : win ? pick(['#9cc4f6', '#b9d8ff', '#ffdfa6']) : line ? '#f2e6e0' : pick(brick), { n: V(0, 0, 1), face: true });
    }
    for (const s of [-1, 1]) for (let r = 0; r < rows; r++) for (let d = 0; d < 6; d++) add(s * W / 2, r + .5, -.75 - d, .4, .97, .97, pick(brick), { n: V(s, 0, 0) });
    for (let f = 1; f <= 3; f++) for (let c = 0; c < 8; c++) for (let d = 0; d < 3; d++) add(-7 + c * 2, f * F - .1, -1.25 - d * 2, 1.96, .2, 1.96, f === 3 ? '#efe2dc' : '#c69a6a', { slab: true });
    for (let r = 0; r < rows; r++) for (let c = 0; c < 8; c++) add(-7 + c * 2, r + .5, -6.6, 1.96, .97, .3, '#e9c9a0', {});
    for (let c = 0; c < 9; c++) add(-8 + c * 2, 9.22, 0, 1.96, .5, .8, '#f6ebe4', { n: V(0, 0, 1) });
    for (let i = 0; i < 10; i++) add(-6.5 + (i % 5) * 3.2, (i < 5 ? 0 : 3) + .5, -3 - R() * 2, 1.2, .8, .8, pick(['#3f74d6', '#4fb0a0', '#8a5a3c', '#f0c04a']), {});
    for (const c of [-6, -2, 2, 6]) add(c, 2.5, 1, 3.7, .16, 1.7, c % 4 ? '#f6ebe4' : '#e2482e', { n: V(0, 0, 1) });
    tree(S, -11.5, 3, 1.5); tree(S, 11.8, 3.2, 1.35); lamp(S, 9.6, 4.6, -1); car(S, -6.6, 8.2, .12, '#3fb0d8');
    v.flash = glow(); S.add(v.flash);
    const ground = B.all.filter(b => b.face && b.row < 3), above = B.all.filter(b => b.row >= 3 || b.slab); let down = 0;
    const say = document.getElementById('wallSay');
    const hit = p => {
      if (down > 0) return; B.blast(p, 1.75, 7.5, 0, 9); bits.burst(p, 26, 9, .16); boom(v, p, 5); v.shade = true;
      const gone = ground.filter(b => b.state).length / ground.length;
      if (gone > .5) { down = 9; for (const b of B.all) if (!b.state) { const up = above.includes(b); B.fly(b, V((Math.random() - .5) * 2.4, up ? 0 : 1, (Math.random() - .35) * 3), up ? .12 + b.row * .05 + Math.random() * .12 : Math.random() * .3, 3.4, 8); } v.shake = 1.5; if (say) say.textContent = 'The ground floor is gone, so everything above it comes down.'; }
      else if (say) say.textContent = `${Math.round(gone * 100)}% of the ground floor is gone. It falls at 50%.`;
      wake();
    };
    v.canvas.addEventListener('click', e => { const h = aim(v, B, e); if (h) hit(h.point); });
    const spots = [-6, -3, 0, 3, 6]; let n = 0; document.getElementById('shoot')?.addEventListener('click', () => { const x = spots[n++ % 5]; hit(V(x, 1.4, .3)); });
    let back = 20, side = 0;
    return {
      fit(a) { v.cam.fov = 38; back = a < 1.25 ? 27 : 29; side = a > 1.3 ? 5.2 : 0; },
      frame(dt) {
        if (down > 0) { down -= dt; if (down <= 0 && say) say.textContent = 'Built up again. Take it down once more.'; }
        const go = B.step(dt), b2 = bits.step(dt), f = glowStep(v.flash, dt); if (go) v.shade = true;
        v.cam.position.set(side - 6 + v.ex * 2, 3.6 - v.ey * .8, back); v.cam.lookAt(side, 4.3, -1); return go || b2 || f;
      }
    };
  });

  /* ---------- 4. The map: 25 areas of one kilometre, the seven town areas where they are in the game ---------- */
  let phase = null;
  const map = view('zone', v => {
    const S = v.scene, B = new Blocks(S, 2200); S.background = null; gl.setClearColor(0, 0); light(S, V(-26, 40, 22), 42);
    const town = ['0,0', '1,0', '0,-1', '-1,-1', '1,-1', '1,1', '-1,0'];
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
      const cx = x * 10, cz = -z * 10, key = x + ',' + z, isTown = town.includes(key), lake = key === '-2,1', farm = ['2,0', '2,-2', '-2,-1', '0,-2', '2,-1'].includes(key);
      part(S, box(9.85, 1.6, 9.85), isTown ? '#8f8cc4' : lake ? '#57a04a' : farm ? '#8fae45' : '#5f9a3f', cx, -.8, cz, .12);
      if (isTown) { const mid = key === '0,0' ? 1 : .5; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { if ((i === 2 || j === 3) && R() < .55) continue; const h = (.5 + R() * R() * 5) * (mid + R() * .35), s = 1 + R() * .35; B.add(V(cx - 4 + i * 1.6, h / 2, cz - 4 + j * 1.6), V(s, h, s), pick(['#ffd9a3', '#ffd9a3', '#3f5bc0', '#c14f33', '#f2e6e0', '#d98a46'])); } }
      else if (lake) { const w = new T.Mesh(tube(3.9, 3.9, .1, 9), toon('#5cc4ef')); w.position.set(cx, .06, cz); w.receiveShadow = true; S.add(w); }
      else if (farm) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) B.add(V(cx - 3.5 + i * 2.35, .06, cz - 2.3 + j * 4.6), V(2.1, .14, 4.2), pick(['#f0c04a', '#e0a63a', '#a8c24e']));
      if (!isTown) for (let i = 0; i < (farm ? 4 : lake ? 9 : 24); i++) { const a = R() * 6.28, r = lake ? 4.4 : R() * 4.5; const m = new T.Mesh(tree.geo ||= flat(new T.ConeGeometry(.48, 1.5, 5)), toon(pick(['#3d7a35', '#4a8a3a']))); m.position.set(cx + Math.cos(a) * r * .95, .75, cz + Math.sin(a) * r * .95); m.castShadow = true; S.add(m); }
    }
    for (const [x, z, s] of [[-20, -20, 4.4], [0, -20, 3.4], [20, -20, 3.8], [-10, -10, 2.8]]) { const m = part(S, flat(new T.ConeGeometry(s, s * .9, 6)), '#6f9a58', x, s * .42, z, .08); m.rotation.y = s; }
    const ring = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 72, 1, true), new T.MeshBasicMaterial({ color: col('#7fe3ff'), transparent: true, opacity: .34, side: T.DoubleSide, depthWrite: false })); S.add(ring);
    const rim = new T.Mesh(new T.TorusGeometry(1, .012, 5, 90), new T.MeshBasicMaterial({ color: 0xffffff })); rim.rotation.x = Math.PI / 2; S.add(rim); const rim2 = rim.clone(); S.add(rim2);
    const dead = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: V(0, 0, 40) }, k: { value: col('#e8402a') }, a: { value: 0 } }, vertexShader: 'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying vec2 p;uniform vec3 c,k;uniform float a;void main(){if(distance(p,c.xy)<c.z)discard;gl_FragColor=vec4(k,a);\n#include <encodings_fragment>\n}' });
    for (const y of [.3, 1.5, 3]) { const q = new T.Mesh(new T.PlaneGeometry(49.8, 49.8), dead); q.rotation.x = -Math.PI / 2; q.position.y = y; S.add(q); }
    const stops = [[0, 0, 36], [3, 3, 12], [6.5, .2, 5.5], [8.6, -1.2, 2]]; let at = 0, turn = .62, size = 50;
    return {
      fit(a) { v.cam.fov = 30; size = a < 1.1 ? 104 : 106; },
      frame(dt) {
        at = still ? 1 : (at + dt / 3.6) % 4.6; const i = Math.min(3, Math.floor(at)), k = i > 0 ? 1 - (1 - sat((at - i) / .55)) ** 2 : 0, a = stops[Math.max(0, i - 1)], b = stops[i], x = still ? b[0] : mix(a[0], b[0], k), z = still ? b[1] : mix(a[1], b[1], k), r = still ? b[2] : mix(a[2], b[2], k), tall = mix(3.5, 9, sat(1 - r / 14));
        ring.visible = rim.visible = rim2.visible = i > 0; ring.position.set(x, tall / 2, z); ring.scale.set(r, tall, r); rim.position.set(x, .12, z); rim2.position.set(x, tall, z); rim.scale.set(r, r, 3); rim2.scale.set(r, r, 3);
        dead.uniforms.c.value.set(x, z, r); dead.uniforms.a.value = i > 0 ? .16 : 0; phase?.(i);
        turn += still ? 0 : dt * .07; const q = turn + v.ex * .3; v.cam.position.set(Math.sin(q) * size * .72, size * (.62 - v.ey * .06), Math.cos(q) * size * .72); v.cam.lookAt(0, -1, 0); return !still;
      }
    };
  });
  if (map) { const draw = map.ctx.drawImage.bind(map.ctx); map.ctx.drawImage = (...a) => { map.ctx.clearRect(0, 0, map.canvas.width, map.canvas.height); draw(...a); }; }

  addEventListener('scroll', () => { if (hero.seen) wake(); }, { passive: true });
  document.fonts?.ready.then(() => { for (const v of views) v.dirty = true; });
  return { get cut() { return cut; }, onPhase(f) { phase = f; }, views, wake };
})();
